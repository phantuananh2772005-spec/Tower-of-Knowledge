const db = require('../database/db');
const petPresentation = require('../config/pets.json');
const { deriveUserLevel } = require('../core/rules/economy.rules');
const { mutateCoinsInTransaction } = require('./wallet.service');
const energyRules = require('../core/rules/pet-energy.rules');

function formatPet(pet) {
  if (!pet?.id) return null;
  const presentation = petPresentation.find(entry => entry.serverId === pet.id);
  return {
    ...pet,
    frontend_id: presentation?.id ?? pet.id,
    icon: presentation?.icon ?? '🐾',
    strength: presentation?.strength ?? null
  };
}

// What the learner's equipped pet does while they study (config/pets.json), or null.
async function getEquippedStrength(conn, userId) {
  const user = await conn.queryOne('SELECT equipped_pet_id FROM users WHERE id = $1', [userId]);
  return petPresentation.find(entry => entry.serverId === user?.equipped_pet_id)?.strength ?? null;
}

async function lockUser(tx, userId) {
  const user = await tx.queryOne(
    'SELECT id, role, xp, coin_balance, disabled_at FROM users WHERE id = $1 FOR UPDATE',
    [userId]
  );
  if (!user || user.disabled_at != null || user.role === 'SYSTEM') {
    throw new Error('Tài khoản không khả dụng.');
  }
  return user;
}

async function lockPet(tx, petId) {
  const pet = await tx.queryOne('SELECT * FROM pets WHERE id = $1 FOR SHARE', [petId]);
  if (!pet) throw new Error('Không tìm thấy linh thú này.');
  return pet;
}

function checkRequiredRole(user, pet) {
  if (pet.required_role !== null && user.role !== pet.required_role) {
    throw new Error('Linh thú này dành riêng cho Quản trị viên.');
  }
}

async function readCatalog(conn, userId) {
  const pets = await conn.query(`
    SELECT p.*, up.user_id IS NOT NULL AS owned,
           COALESCE(u.equipped_pet_id = p.id, false) AS equipped
    FROM pets AS p
    LEFT JOIN users AS u ON u.id = $1
    LEFT JOIN user_pets AS up ON up.user_id = u.id AND up.pet_id = p.id
    WHERE p.status = 'ACTIVE' OR up.user_id IS NOT NULL
    ORDER BY p.price_coins, p.id
  `, [userId]);
  return pets.map(formatPet);
}

async function listPets(userId = null) {
  if (userId === null) return readCatalog(db, null);
  return db.transaction(async tx => {
    const user = await lockUser(tx, userId);
    if (user.role === 'ADMIN') {
      // The role grants eligible catalog pets without creating a purchase.
      await tx.execute(`
        INSERT INTO user_pets (user_id, pet_id)
        SELECT $1, p.id
        FROM pets AS p
        WHERE required_role = 'ADMIN' AND status = 'ACTIVE' AND minimum_level <= $2
        ORDER BY p.id
        FOR SHARE OF p
        ON CONFLICT (user_id, pet_id) DO NOTHING
      `, [user.id, deriveUserLevel(user.xp)]);
    }
    return readCatalog(tx, userId);
  });
}

async function buyPet(petId, userId) {
  return db.transaction(async tx => {
    const user = await lockUser(tx, userId);
    const pet = await lockPet(tx, petId);
    checkRequiredRole(user, pet);

    const alreadyOwned = { pet_id: pet.id, already_owned: true, coin_balance: user.coin_balance };
    if (await tx.queryOne('SELECT pet_id FROM user_pets WHERE user_id = $1 AND pet_id = $2', [userId, petId])) {
      return alreadyOwned;
    }
    if (pet.status !== 'ACTIVE') throw new Error('Linh thú này đã ngừng bán.');
    if (deriveUserLevel(user.xp) < pet.minimum_level) {
      throw new Error(`Cần đạt Cấp ${pet.minimum_level} để mở khóa linh thú này.`);
    }

    const price = pet.required_role === 'ADMIN' ? 0 : pet.price_coins;
    if (user.coin_balance < price) throw new Error(`Bạn cần thêm ${price - user.coin_balance} Xu.`);

    const ownership = await tx.queryOne(`
      INSERT INTO user_pets (user_id, pet_id)
      VALUES ($1, $2)
      ON CONFLICT (user_id, pet_id) DO NOTHING
      RETURNING pet_id
    `, [user.id, pet.id]);
    if (!ownership) return alreadyOwned;

    const wallet = price > 0
      ? await mutateCoinsInTransaction(tx, user.id, -price, 'PET_PURCHASE', { note: `Mua linh thú: ${pet.name}` })
      : user;
    return { pet_id: pet.id, already_owned: false, coin_balance: wallet.coin_balance };
  });
}

async function equipPet(petId, userId) {
  return db.transaction(async tx => {
    const user = await lockUser(tx, userId);
    const pet = await lockPet(tx, petId);
    checkRequiredRole(user, pet);

    const owned = await tx.queryOne('SELECT pet_id FROM user_pets WHERE user_id = $1 AND pet_id = $2', [userId, petId]);
    if (!owned) throw new Error('Bạn chưa sở hữu linh thú này.');
    await tx.execute('UPDATE users SET equipped_pet_id = $1 WHERE id = $2', [pet.id, user.id]);
    return { equipped_pet: formatPet(pet), energy: await getPetEnergy(user.id, tx) };
  });
}

// Strokes the user made today (Vietnam day); the daily limit is per user, not per pet.
async function strokesToday(conn, userId) {
  const row = await conn.queryOne(
    "SELECT count(*)::int AS n FROM coin_ledger WHERE user_id = $1 AND kind = 'PET_STROKE'"
      + " AND occurred_at >= ((clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::timestamp"
      + " AT TIME ZONE 'Asia/Ho_Chi_Minh')",
    [userId]
  );
  return row?.n ?? 0;
}

// Pet energy is worked out from what the pet did, so it needs no column of its own: arena skill uses
// (match_pet_skills) spend it; feeding and stroking (coin_ledger, the pet's id in the note) restore it.
// A pet starts full, and anything older than the window has long refilled (empty to full takes 20 hours).
const ENERGY_SINCE = '2026-12-18T00:00:00Z';
const ENERGY_WINDOW_DAYS = 30;
const careNote = (action, petId) => (action === 'feed' ? 'Cho Pet ăn' : 'Vuốt ve Pet') + ' · ' + petId;

async function readPetEnergyRow(conn, userId, petId) {
  const { now, owned, events } = await conn.queryOne(
    `WITH since AS (
       SELECT greatest($5::timestamptz, clock_timestamp() - make_interval(days => $6)) AS at
     ), events AS (
       SELECT s.used_at AS at, 'skill' AS action
       FROM match_players AS p JOIN match_pet_skills AS s ON s.match_id = p.match_id AND s.slot = p.slot, since
       WHERE p.user_id = $1 AND s.pet_id = $2 AND s.used_at >= since.at
       UNION ALL
       SELECT l.occurred_at, CASE l.kind WHEN 'PET_FEED' THEN 'feed' ELSE 'stroke' END
       FROM coin_ledger AS l, since
       WHERE l.user_id = $1 AND l.occurred_at >= since.at
         AND ((l.kind = 'PET_FEED' AND l.note = $3) OR (l.kind = 'PET_STROKE' AND l.note = $4))
     )
     SELECT clock_timestamp() AS now,
       EXISTS (SELECT 1 FROM user_pets WHERE user_id = $1 AND pet_id = $2) AS owned,
       (SELECT coalesce(json_agg(json_build_object('at', at, 'action', action) ORDER BY at), '[]'::json) FROM events) AS events`,
    [userId, petId, careNote('feed', petId), careNote('pet', petId), ENERGY_SINCE, ENERGY_WINDOW_DAYS]
  );
  return owned ? { pet_id: petId, now, ...energyRules.replayEnergy(events, now) } : null;
}

/** Năng lượng của linh thú đang đồng hành (null nếu chưa có). */
async function getPetEnergy(userId, conn = db) {
  const user = await conn.queryOne('SELECT equipped_pet_id FROM users WHERE id = $1', [userId]);
  if (!user?.equipped_pet_id) return null;
  const row = await readPetEnergyRow(conn, userId, user.equipped_pet_id);
  if (!row) return null;
  return { pet_id: row.pet_id, ...energyRules.describeEnergy(row.energy, row.energy_at, row.now, await strokesToday(conn, userId)) };
}

/**
 * Kiểm tra năng lượng trước khi dùng kỹ năng ở Đấu trường. Chạy trong transaction của trận đấu;
 * chính bản ghi match_pet_skills mà trận đấu lưu ngay sau đó là lần trừ năng lượng.
 * Ném lỗi nếu Pet không đủ năng lượng.
 */
async function spendSkillEnergy(tx, userId, petId) {
  // Two matches at once must not spend the same energy.
  await tx.queryOne('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
  const row = await readPetEnergyRow(tx, userId, petId);
  if (!row) throw new Error('Bạn chưa sở hữu linh thú này.');
  const change = energyRules.changeEnergy(row.energy, row.energy_at, row.now, -energyRules.ENERGY_SKILL_COST);
  if (change.before < energyRules.ENERGY_SKILL_COST) {
    throw new Error(`Pet đã mệt (${change.before}/${energyRules.ENERGY_MAX} năng lượng, cần ${energyRules.ENERGY_SKILL_COST}). Hãy cho Pet ăn hoặc chờ hồi.`);
  }
  return { pet_id: petId, ...energyRules.describeEnergy(change.value, change.anchor, row.now, await strokesToday(tx, userId)) };
}

async function carePet(userId, action) {
  if (action !== 'feed' && action !== 'pet') throw new Error('Thao tác chăm sóc không hợp lệ.');
  return db.transaction(async tx => {
    const user = await lockUser(tx, userId);
    const { equipped_pet_id: petId } = await tx.queryOne('SELECT equipped_pet_id FROM users WHERE id = $1', [user.id]);
    if (!petId) throw new Error('Hãy chọn một linh thú đồng hành trước.');
    const row = await readPetEnergyRow(tx, user.id, petId);
    if (!row) throw new Error('Bạn chưa sở hữu linh thú này.');
    const feeding = action === 'feed';
    const strokes = await strokesToday(tx, user.id);
    const now = energyRules.currentEnergy(row.energy, row.energy_at, row.now);

    if (feeding) {
      if (now.value >= energyRules.ENERGY_MAX) throw new Error('Pet đang no, năng lượng đã đầy.');
      if (user.coin_balance < energyRules.FEED_COST_COINS) {
        throw new Error(`Bạn cần ${energyRules.FEED_COST_COINS} Xu để cho Pet ăn.`);
      }
    } else if (strokes >= energyRules.STROKES_PER_DAY) {
      throw new Error(`Hôm nay bạn đã vuốt ve Pet ${energyRules.STROKES_PER_DAY} lần rồi, mai quay lại nhé.`);
    }

    const gain = feeding ? energyRules.ENERGY_FEED_GAIN : energyRules.ENERGY_STROKE_GAIN;
    const change = energyRules.changeEnergy(row.energy, row.energy_at, row.now, gain);
    const { coin_balance } = await mutateCoinsInTransaction(
      tx, user.id, feeding ? -energyRules.FEED_COST_COINS : 0, feeding ? 'PET_FEED' : 'PET_STROKE',
      { note: careNote(action, petId) }
    );
    const energy = energyRules.describeEnergy(change.value, change.anchor, row.now, strokes + (feeding ? 0 : 1));
    return { action, coin_balance, gained: change.value - change.before, energy: { pet_id: petId, ...energy } };
  });
}

module.exports = { listPets, buyPet, equipPet, carePet, formatPet, getEquippedStrength, getPetEnergy, spendSkillEnergy };
