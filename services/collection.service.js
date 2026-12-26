// Thư viện sưu tập: toàn bộ thú cưng, phụ kiện theo bộ và thành tựu, kèm việc người dùng đã có chưa và cách nhận.
// Phụ kiện mở bằng thành tựu, cấp độ hoặc hạng mùa được trao ngay khi mở Thư viện; quà sự kiện thì tự bấm nhận.
const db = require('../database/db');
const petPresentation = require('../config/pets.json');
const ACHIEVEMENTS = require('../config/achievements');
const { deriveUserLevel } = require('../core/rules/economy.rules');

// Ngày hiển thị theo giờ Việt Nam.
const dateVN = value => new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const SEASON_HOW = { 1: 'Đứng hạng 1 khi một mùa giải kết thúc.', 3: 'Lọt top 3 khi một mùa giải kết thúc.',
  10: 'Lọt top 10 khi một mùa giải kết thúc.' };

// Sự kiện sắp mở, đang mở hay đã kết thúc.
function eventState(item, now = Date.now()) {
  if (item.unlock_source !== 'EVENT') return null;
  const start = new Date(item.event_starts_at).getTime(), end = new Date(item.event_ends_at).getTime();
  return now < start ? 'upcoming' : now >= end ? 'ended' : 'active';
}

// Câu mô tả cách nhận một phụ kiện.
function itemHow(item) {
  if (item.status !== 'ACTIVE') return 'Đang tạm khóa.';
  switch (item.unlock_source) {
    case 'ACHIEVEMENT': {
      const goal = ACHIEVEMENTS.find(entry => entry.id === item.unlock_ref);
      return goal ? `Đạt thành tựu «${goal.name}»: ${goal.how}` : 'Phần thưởng thành tựu.';
    }
    case 'LEVEL': return `Tự mở khi đạt Cấp ${item.unlock_ref}.`;
    case 'SEASON': return SEASON_HOW[item.unlock_ref] || 'Có tên trên bảng xếp hạng khi mùa giải kết thúc.';
    case 'EVENT': {
      const state = eventState(item);
      if (state === 'active') return `Sự kiện đang diễn ra đến hết ${dateVN(new Date(item.event_ends_at) - 1)}. Nhận miễn phí trong Thư viện.`;
      if (state === 'upcoming') return `Sự kiện mở từ ${dateVN(item.event_starts_at)} đến ${dateVN(new Date(item.event_ends_at) - 1)}.`;
      return 'Sự kiện đã kết thúc. Có thể quay lại trong dịp sau.';
    }
    default: {
      const parts = [`Mua trong Cửa hàng với ${item.price_coins} Xu`];
      if (item.minimum_level > 1) parts.push(`cần Cấp ${item.minimum_level}`);
      if (item.pet_name) parts.push(`cần có ${item.pet_name}`);
      return parts.join(', ') + '.';
    }
  }
}

// Câu mô tả cách nhận một thú cưng.
function petHow(pet) {
  if (pet.id.startsWith('bot_')) return { kind: 'hidden', how: 'Linh vật ẩn của đối thủ máy trong Đấu trường. Hiện chưa thể sở hữu.' };
  if (pet.required_role === 'ADMIN') return { kind: 'special', how: 'Dành riêng cho Quản trị viên.' };
  if (pet.status !== 'ACTIVE') return { kind: 'event', how: 'Linh vật sự kiện. Chỉ mở khi sự kiện diễn ra.' };
  if (pet.price_coins === 0) return { kind: 'shop', how: 'Bạn đồng hành mặc định khi bắt đầu.' };
  const level = pet.minimum_level > 1 ? ` (cần Cấp ${pet.minimum_level})` : '';
  return { kind: 'shop', how: `Mua trong Cửa hàng với ${pet.price_coins} Xu${level}.` };
}

// Các số liệu dùng để xét thành tựu, đếm từ dữ liệu có sẵn nên không cần bảng riêng.
async function readStats(conn, userId) {
  const stats = await conn.queryOne(`
    SELECT u.xp, u.streak_days, u.coin_balance,
      (SELECT count(*) FROM milestone_progress WHERE user_id = u.id AND completed_at IS NOT NULL)::int AS milestones,
      (SELECT count(*) FROM match_players AS mp JOIN matches AS m ON m.id = mp.match_id
        WHERE mp.user_id = u.id AND m.mode = 'RANKED' AND mp.result = 'WIN')::int AS ranked_wins,
      (SELECT count(*) FROM coin_ledger WHERE user_id = u.id AND kind = 'EXTREME_REWARD')::int AS extreme_runs,
      (SELECT count(*) FROM coin_ledger WHERE user_id = u.id AND kind = 'PET_FEED')::int AS feeds,
      (SELECT count(*) FROM quest_claims WHERE user_id = u.id)::int AS quests,
      (SELECT count(*) FROM user_pets WHERE user_id = u.id)::int AS pets,
      (SELECT count(*) FROM user_accessories WHERE user_id = u.id)::int AS items,
      (SELECT min(rank) FROM season_results WHERE user_id = u.id)::int AS best_season_rank
    FROM users AS u WHERE u.id = $1 AND u.disabled_at IS NULL`, [userId]);
  if (!stats) throw new Error('Người dùng không tồn tại.');
  return { ...stats, level: deriveUserLevel(stats.xp), streak: stats.streak_days, coins: stats.coin_balance };
}

// Tiến độ từng thành tựu (danh sách ở config/achievements.js).
function achievementProgress(values) {
  return ACHIEVEMENTS.map(({ stat, ...entry }) => {
    const progress = Math.min(Number(values[stat]) || 0, entry.target);
    return { ...entry, progress, unlocked: progress >= entry.target };
  });
}

// Trao mọi phụ kiện đã đủ điều kiện, trả về các món vừa trao. Có rồi thì bỏ qua nên gọi lại bao nhiêu lần cũng được.
async function grantEarnedRewards(tx, userId) {
  const granted = [];
  // Có thêm phụ kiện lại có thể hoàn thành thành tựu "sở hữu N món", nên xét lại tối đa ba vòng.
  for (let round = 0; round < 3; round++) {
    const values = await readStats(tx, userId);
    const unlocked = achievementProgress(values).filter(entry => entry.unlocked).map(entry => entry.id);
    const rows = await tx.query(`
      INSERT INTO user_accessories (user_id, accessory_id, acquired_via)
      SELECT $1, a.id, a.unlock_source FROM accessories AS a
      WHERE a.status = 'ACTIVE' AND (
        (a.unlock_source = 'ACHIEVEMENT' AND a.unlock_ref = ANY($2::text[]))
        OR (a.unlock_source = 'LEVEL' AND a.unlock_ref::int <= $3)
        OR (a.unlock_source = 'SEASON' AND $4::int IS NOT NULL AND a.unlock_ref::int >= $4::int))
      ON CONFLICT (user_id, accessory_id) DO NOTHING
      RETURNING accessory_id`, [userId, unlocked, values.level, values.best_season_rank]);
    if (!rows.length) break;
    granted.push(...rows.map(row => row.accessory_id));
  }
  return granted;
}

// Dữ liệu của cả màn hình Thư viện.
async function getCollection(userId) {
  return db.transaction(async tx => {
    const newRewards = await grantEarnedRewards(tx, userId);
    const [pets, items, sets, values] = await Promise.all([
      tx.query(`
        SELECT p.id, p.name, p.description, p.image_path, p.price_coins, p.minimum_level, p.required_role, p.status,
               up.user_id IS NOT NULL AS owned
        FROM pets AS p LEFT JOIN user_pets AS up ON up.pet_id = p.id AND up.user_id = $1
        ORDER BY (p.status <> 'ACTIVE'), (p.required_role IS NOT NULL), p.price_coins, p.id`, [userId]),
      tx.query(`
        SELECT a.id, a.name, a.description, a.price_coins, a.minimum_level, a.status, a.pet_id, a.slot, a.icon,
               a.set_id, a.unlock_source, a.unlock_ref, e.starts_at AS event_starts_at, e.ends_at AS event_ends_at,
               p.name AS pet_name, ua.user_id IS NOT NULL AS owned, ua.acquired_at, ua.acquired_via
        FROM accessories AS a
        LEFT JOIN accessory_sets AS s ON s.id = a.set_id
        LEFT JOIN events AS e ON e.code = a.event_code
        LEFT JOIN pets AS p ON p.id = a.pet_id
        LEFT JOIN user_accessories AS ua ON ua.accessory_id = a.id AND ua.user_id = $1
        ORDER BY s.sort_order NULLS LAST, a.slot, a.price_coins,
          CASE a.unlock_source WHEN 'LEVEL' THEN a.unlock_ref::int WHEN 'SEASON' THEN -a.unlock_ref::int END, a.id`, [userId]),
      tx.query('SELECT id, name, description, icon, sort_order FROM accessory_sets ORDER BY sort_order, id'),
      readStats(tx, userId)
    ]);
    const shapedItems = items.map(item => ({
      id: item.id, name: item.name, description: item.description, slot: item.slot, icon: item.icon,
      set_id: item.set_id, pet_id: item.pet_id, pet_name: item.pet_name, owned: item.owned,
      source: item.unlock_source, source_ref: item.unlock_ref, event_state: eventState(item),
      acquired_at: item.acquired_at, how: itemHow(item),
      kind: item.unlock_source === 'EVENT' ? 'event' : item.unlock_source === 'SHOP' ? 'shop' : item.unlock_source.toLowerCase()
    }));
    return {
      new_rewards: newRewards,
      pets: pets.map(pet => {
        const look = petPresentation.find(entry => entry.serverId === pet.id);
        return { id: pet.id, name: pet.name, description: pet.description, image: pet.image_path,
          icon: look?.icon ?? '🐾', owned: pet.owned, ...petHow(pet) };
      }),
      sets: sets.map(set => {
        const members = shapedItems.filter(item => item.set_id === set.id);
        return { ...set, total: members.length, owned: members.filter(item => item.owned).length };
      }),
      items: shapedItems,
      achievements: achievementProgress(values).map(entry => ({
        ...entry,
        rewards: shapedItems.filter(item => item.source === 'ACHIEVEMENT' && item.source_ref === entry.id)
          .map(item => ({ id: item.id, name: item.name, icon: item.icon }))
      }))
    };
  });
}

// Nhận quà của một sự kiện đang diễn ra.
async function claimEvent(userId, eventRef) {
  if (typeof eventRef !== 'string' || !/^[a-z0-9_]{1,40}$/.test(eventRef)) throw new Error('Mã sự kiện không hợp lệ.');
  return db.transaction(async tx => {
    const items = await tx.query(`
      SELECT a.id FROM accessories AS a JOIN events AS e ON e.code = a.event_code
      WHERE e.code = $1 AND a.status = 'ACTIVE'
        AND CURRENT_TIMESTAMP >= e.starts_at AND CURRENT_TIMESTAMP < e.ends_at`, [eventRef]);
    if (!items.length) throw new Error('Sự kiện này chưa mở hoặc đã kết thúc.');
    const rows = await tx.query(`
      INSERT INTO user_accessories (user_id, accessory_id, acquired_via)
      SELECT $1, unnest($2::text[]), 'EVENT'
      ON CONFLICT (user_id, accessory_id) DO NOTHING RETURNING accessory_id`, [userId, items.map(item => item.id)]);
    const more = await grantEarnedRewards(tx, userId);
    return { claimed: rows.map(row => row.accessory_id), new_rewards: more };
  });
}

module.exports = { getCollection, claimEvent, grantEarnedRewards, ACHIEVEMENTS };
