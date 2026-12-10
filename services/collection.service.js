// Thư viện: every pet (also hidden, event and admin ones), every accessory and the achievements,
// each with whether this user has it and how it is unlocked. Read-only; achievements are worked out
// from data the app already records, so they need no table of their own.
const db = require('../database/db');
const petPresentation = require('../config/pets.json');
const { deriveUserLevel } = require('../core/rules/economy.rules');

const ACHIEVEMENTS = [
  { id: 'first_step', icon: '👣', name: 'Bước chân đầu tiên', stat: 'milestones', target: 1, how: 'Hoàn thành 1 mốc học bất kỳ.' },
  { id: 'climber', icon: '🧗', name: 'Người leo tháp', stat: 'milestones', target: 10, how: 'Hoàn thành 10 mốc học.' },
  { id: 'tower_master', icon: '🏯', name: 'Chủ nhân tầng tháp', stat: 'milestones', target: 30, how: 'Hoàn thành 30 mốc học.' },
  { id: 'level_5', icon: '⭐', name: 'Ngôi sao đang lên', stat: 'level', target: 5, how: 'Đạt Cấp 5.' },
  { id: 'level_10', icon: '🌟', name: 'Học giả', stat: 'level', target: 10, how: 'Đạt Cấp 10.' },
  { id: 'streak_7', icon: '🔥', name: 'Lửa bền bỉ', stat: 'streak', target: 7, how: 'Giữ chuỗi học tập 7 ngày liên tiếp.' },
  { id: 'first_win', icon: '⚔️', name: 'Chiến thắng đầu tiên', stat: 'ranked_wins', target: 1, how: 'Thắng 1 trận Đấu hạng.' },
  { id: 'champion', icon: '🏆', name: 'Nhà vô địch', stat: 'ranked_wins', target: 10, how: 'Thắng 10 trận Đấu hạng.' },
  { id: 'extreme', icon: '💥', name: 'Vượt giới hạn', stat: 'extreme_runs', target: 1, how: 'Nhận thưởng từ một lượt Thi Đấu Cực Hạn.' },
  { id: 'quests_5', icon: '📜', name: 'Chăm chỉ mỗi ngày', stat: 'quests', target: 5, how: 'Nhận thưởng 5 nhiệm vụ hằng ngày.' },
  { id: 'pets_3', icon: '🐾', name: 'Người sưu tầm', stat: 'pets', target: 3, how: 'Sở hữu 3 linh vật.' },
  { id: 'items_2', icon: '🎩', name: 'Nhà tạo mẫu', stat: 'items', target: 2, how: 'Sở hữu 2 vật phẩm hoặc phụ kiện.' },
  { id: 'saver', icon: '💰', name: 'Hũ Xu đầy', stat: 'coins', target: 500, how: 'Có 500 Xu cùng một lúc.' }
];

function petHow(pet) {
  if (pet.id.startsWith('bot_')) return { kind: 'hidden', how: 'Linh vật ẩn của đối thủ máy trong Đấu trường. Hiện chưa thể sở hữu.' };
  if (pet.required_role === 'ADMIN') return { kind: 'special', how: 'Dành riêng cho Quản trị viên.' };
  if (pet.status !== 'ACTIVE') return { kind: 'event', how: 'Linh vật sự kiện. Chỉ mở khi sự kiện diễn ra.' };
  if (pet.price_coins === 0) return { kind: 'shop', how: 'Bạn đồng hành mặc định khi bắt đầu.' };
  const level = pet.minimum_level > 1 ? ` (cần Cấp ${pet.minimum_level})` : '';
  return { kind: 'shop', how: `Mua trong Cửa hàng với ${pet.price_coins} Xu${level}.` };
}

function itemHow(item) {
  if (item.status !== 'ACTIVE') return { kind: 'event', how: 'Vật phẩm sự kiện. Chỉ mở khi sự kiện diễn ra.' };
  const parts = [`Mua trong Cửa hàng với ${item.price_coins} Xu`];
  if (item.minimum_level > 1) parts.push(`cần Cấp ${item.minimum_level}`);
  if (item.pet_name) parts.push(`cần có ${item.pet_name}`);
  return { kind: 'shop', how: parts.join(', ') + '.' };
}

async function getCollection(userId) {
  const [pets, items, stats] = await Promise.all([
    db.query(`
      SELECT p.id, p.name, p.description, p.image_path, p.price_coins, p.minimum_level, p.required_role, p.status,
             up.user_id IS NOT NULL AS owned
      FROM pets AS p LEFT JOIN user_pets AS up ON up.pet_id = p.id AND up.user_id = $1
      ORDER BY (p.status <> 'ACTIVE'), (p.required_role IS NOT NULL), p.price_coins, p.id`, [userId]),
    db.query(`
      SELECT a.id, a.name, a.description, a.price_coins, a.minimum_level, a.status, a.pet_id, a.slot,
             p.name AS pet_name, ua.user_id IS NOT NULL AS owned
      FROM accessories AS a LEFT JOIN pets AS p ON p.id = a.pet_id
      LEFT JOIN user_accessories AS ua ON ua.accessory_id = a.id AND ua.user_id = $1
      ORDER BY (a.status <> 'ACTIVE'), a.price_coins, a.id`, [userId]),
    db.queryOne(`
      SELECT u.xp, u.streak_days, u.coin_balance,
        (SELECT count(*) FROM milestone_progress WHERE user_id = u.id AND completed_at IS NOT NULL)::int AS milestones,
        (SELECT count(*) FROM match_players AS mp JOIN matches AS m ON m.id = mp.match_id
          WHERE mp.user_id = u.id AND m.mode = 'RANKED' AND mp.result = 'WIN')::int AS ranked_wins,
        (SELECT count(*) FROM coin_ledger WHERE user_id = u.id AND kind = 'EXTREME_REWARD')::int AS extreme_runs,
        (SELECT count(*) FROM quest_claims WHERE user_id = u.id)::int AS quests,
        (SELECT count(*) FROM user_pets WHERE user_id = u.id)::int AS pets,
        (SELECT count(*) FROM user_accessories WHERE user_id = u.id)::int AS items
      FROM users AS u WHERE u.id = $1 AND u.disabled_at IS NULL`, [userId])
  ]);
  if (!stats) throw new Error('Người dùng không tồn tại.');
  const values = { ...stats, level: deriveUserLevel(stats.xp), streak: stats.streak_days, coins: stats.coin_balance };
  return {
    pets: pets.map(pet => {
      const look = petPresentation.find(entry => entry.serverId === pet.id);
      return { id: pet.id, name: pet.name, description: pet.description, image: pet.image_path,
        icon: look?.icon ?? '🐾', owned: pet.owned, ...petHow(pet) };
    }),
    items: items.map(item => ({ id: item.id, name: item.name, description: item.description, slot: item.slot,
      pet_id: item.pet_id, pet_name: item.pet_name, owned: item.owned, ...itemHow(item) })),
    achievements: ACHIEVEMENTS.map(({ stat, ...entry }) => {
      const progress = Math.min(Number(values[stat]) || 0, entry.target);
      return { ...entry, progress, unlocked: progress >= entry.target };
    })
  };
}

module.exports = { getCollection, ACHIEVEMENTS };
