const db = require('../database/db');
const { deriveUserLevel } = require('../core/rules/economy.rules');
const { mutateCoinsInTransaction } = require('./wallet.service');
const { hatFits, isRetired } = require('../config/pet-hats');

async function lockUser(tx, userId) {
  const user = await tx.queryOne(
    'SELECT xp, coin_balance FROM users WHERE id = $1 AND disabled_at IS NULL FOR UPDATE',
    [userId]
  );
  if (!user) throw new Error('Người dùng không tồn tại.');
  return user;
}

async function readActiveAccessory(tx, accessoryId) {
  if (typeof accessoryId !== 'string' || !accessoryId.trim()) {
    throw new Error('Mã phụ kiện không hợp lệ.');
  }
  const accessory = await tx.queryOne(
    `SELECT a.id, a.name, a.description, a.price_coins, a.minimum_level, a.status, a.pet_id, a.slot,
            a.unlock_source, p.name AS pet_name
     FROM accessories AS a LEFT JOIN pets AS p ON p.id = a.pet_id
     WHERE a.id = $1 FOR SHARE OF a`,
    [accessoryId]
  );
  if (!accessory) throw new Error('Không tìm thấy phụ kiện.');
  if (accessory.status !== 'ACTIVE' || isRetired(accessory.id)) throw new Error('Phụ kiện đang tạm khóa.');
  return accessory;
}

// Every item, with whether the user owns it and which of their pets wear it.
async function listItems(userId) {
  const rows = await db.query(
    `SELECT a.id, a.name, a.description, a.price_coins, a.minimum_level, a.status, a.pet_id, a.slot,
            a.icon, a.set_id, s.name AS set_name, s.icon AS set_icon, a.unlock_source, a.unlock_ref,
            a.event_starts_at, a.event_ends_at, ua.acquired_at,
            p.name AS pet_name,
            ua.accessory_id IS NOT NULL AS owned,
            (a.pet_id IS NULL OR up.pet_id IS NOT NULL) AS pet_owned,
            COALESCE((SELECT array_agg(upa.pet_id ORDER BY upa.pet_id) FROM user_pet_accessories AS upa
                      WHERE upa.user_id = u.id AND upa.accessory_id = a.id), '{}') AS worn_by,
            EXISTS (SELECT 1 FROM user_pet_accessories AS upa
                    WHERE upa.user_id = u.id AND upa.accessory_id = a.id AND upa.pet_id = u.equipped_pet_id) AS equipped
     FROM users AS u
     CROSS JOIN accessories AS a
     LEFT JOIN pets AS p ON p.id = a.pet_id
     LEFT JOIN accessory_sets AS s ON s.id = a.set_id
     LEFT JOIN user_accessories AS ua ON ua.user_id = u.id AND ua.accessory_id = a.id
     LEFT JOIN user_pets AS up ON up.user_id = u.id AND up.pet_id = a.pet_id
     WHERE u.id = $1 AND u.disabled_at IS NULL
     ORDER BY a.status, s.sort_order NULLS LAST, a.slot DESC, a.price_coins, a.id`,
    [userId]
  );
  return rows.filter(row => !isRetired(row.id));
}

async function purchaseItem(userId, accessoryId) {
  return db.transaction(async tx => {
    const user = await lockUser(tx, userId);
    const item = await readActiveAccessory(tx, accessoryId);
    const owned = await tx.queryOne(
      'SELECT 1 FROM user_accessories WHERE user_id = $1 AND accessory_id = $2',
      [userId, accessoryId]
    );
    if (owned) return { already_owned: true, coin_balance: user.coin_balance };
    if (item.unlock_source !== 'SHOP') {
      throw new Error(`${item.name} không bán trong Cửa hàng. Xem cách nhận trong Thư viện.`);
    }

    if (item.pet_id) {
      const hasPet = await tx.queryOne(
        'SELECT 1 FROM user_pets WHERE user_id = $1 AND pet_id = $2', [userId, item.pet_id]
      );
      if (!hasPet) throw new Error(`Cần sở hữu ${item.pet_name} để mua phụ kiện này.`);
    }
    if (deriveUserLevel(user.xp) < item.minimum_level) {
      throw new Error(`Cần đạt Cấp ${item.minimum_level} để mở khóa phụ kiện này.`);
    }
    if (user.coin_balance < item.price_coins) {
      throw new Error(`Bạn cần thêm ${item.price_coins - user.coin_balance} Xu để mở khóa phụ kiện này.`);
    }

    let coinBalance = user.coin_balance;
    if (item.price_coins > 0) {
      const wallet = await mutateCoinsInTransaction(tx, userId, -item.price_coins, 'ACCESSORY_PURCHASE', {
        note: `Mua phụ kiện: ${item.name}`
      });
      coinBalance = wallet.coin_balance;
    }
    await tx.execute(
      'INSERT INTO user_accessories (user_id, accessory_id) VALUES ($1, $2)',
      [userId, accessoryId]
    );
    return { already_owned: false, coin_balance: coinBalance };
  });
}

async function readWorn(tx, userId, petId) {
  return tx.query(
    `SELECT a.id, a.name, a.description, a.status, a.pet_id, a.slot, a.icon
     FROM user_pet_accessories AS upa JOIN accessories AS a ON a.id = upa.accessory_id
     WHERE upa.user_id = $1 AND upa.pet_id = $2 ORDER BY a.slot`,
    [userId, petId]
  );
}

/**
 * Put an item on a pet, or take items off.
 * accessoryId null removes the item in `slot` (or every item when no slot is given).
 * petId defaults to the pet the user has with them now.
 */
async function equipItem(userId, accessoryId, { petId = null, slot = null } = {}) {
  return db.transaction(async tx => {
    await lockUser(tx, userId);
    let pet = petId;
    if (pet === null) {
      pet = (await tx.queryOne('SELECT equipped_pet_id FROM users WHERE id = $1', [userId]))?.equipped_pet_id;
      if (!pet) throw new Error('Hãy chọn một linh vật đồng hành trước.');
    } else if (typeof pet !== 'string' || !pet.trim()) {
      throw new Error('Mã linh vật không hợp lệ.');
    }
    const hasPet = await tx.queryOne('SELECT 1 FROM user_pets WHERE user_id = $1 AND pet_id = $2', [userId, pet]);
    if (!hasPet) throw new Error('Bạn chưa sở hữu linh vật này.');

    if (accessoryId === null) {
      if (slot !== null && !['HEAD', 'AURA'].includes(slot)) throw new Error('Ô phụ kiện không hợp lệ.');
      await tx.execute(
        'DELETE FROM user_pet_accessories WHERE user_id = $1 AND pet_id = $2 AND ($3::text IS NULL OR slot = $3)',
        [userId, pet, slot]
      );
    } else {
      const accessory = await readActiveAccessory(tx, accessoryId);
      const owned = await tx.queryOne(
        'SELECT 1 FROM user_accessories WHERE user_id = $1 AND accessory_id = $2',
        [userId, accessoryId]
      );
      if (!owned) throw new Error('Bạn chưa sở hữu phụ kiện này.');
      if (accessory.pet_id && accessory.pet_id !== pet) {
        throw new Error(`${accessory.name} chỉ dành cho ${accessory.pet_name}.`);
      }
      // A shared hat goes only on the pets it was fitted to (config/pet-hats.js).
      if (accessory.slot === 'HEAD' && !accessory.pet_id && !hatFits(pet, accessory.id)) {
        throw new Error('Mũ này không hợp với linh vật này.');
      }
      await tx.execute(
        `INSERT INTO user_pet_accessories (user_id, pet_id, slot, accessory_id) VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, pet_id, slot) DO UPDATE SET accessory_id = EXCLUDED.accessory_id`,
        [userId, pet, accessory.slot, accessoryId]
      );
    }
    return { pet_id: pet, equipped_accessories: await readWorn(tx, userId, pet) };
  });
}

module.exports = { listItems, purchaseItem, equipItem };
