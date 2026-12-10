// UI themes: whole-app looks sold in the Shop for Xu (or claimed during a timed event).
// A user owns any number of themes and wears at most one; null means the default look.
const db = require('../database/db');
const { deriveUserLevel } = require('../core/rules/economy.rules');
const { mutateCoinsInTransaction } = require('./wallet.service');

function eventOpen(theme, now = Date.now()) {
  return theme.unlock_source === 'EVENT'
    && now >= new Date(theme.event_starts_at).getTime() && now < new Date(theme.event_ends_at).getTime();
}

async function listThemes(userId) {
  const rows = await db.query(
    `SELECT t.id, t.name, t.tagline, t.description, t.icon, t.price_coins, t.minimum_level, t.status,
            t.unlock_source, t.event_starts_at, t.event_ends_at,
            ut.theme_id IS NOT NULL AS owned, COALESCE(ut.equipped, false) AS equipped, ut.acquired_at
     FROM users AS u
     CROSS JOIN ui_themes AS t
     LEFT JOIN user_ui_themes AS ut ON ut.user_id = u.id AND ut.theme_id = t.id
     WHERE u.id = $1 AND u.disabled_at IS NULL AND (t.status = 'ACTIVE' OR ut.theme_id IS NOT NULL)
     ORDER BY t.sort_order, t.id`,
    [userId]
  );
  return { themes: rows, equipped: rows.find(row => row.equipped)?.id ?? null };
}

async function lockUser(tx, userId) {
  const user = await tx.queryOne(
    'SELECT xp, coin_balance FROM users WHERE id = $1 AND disabled_at IS NULL FOR UPDATE', [userId]
  );
  if (!user) throw new Error('Người dùng không tồn tại.');
  return user;
}

async function readTheme(tx, themeId) {
  if (typeof themeId !== 'string' || !/^theme_[a-z0-9_]+$/.test(themeId)) throw new Error('Mã chủ đề không hợp lệ.');
  const theme = await tx.queryOne('SELECT * FROM ui_themes WHERE id = $1', [themeId]);
  if (!theme) throw new Error('Không tìm thấy chủ đề.');
  return theme;
}

/** Buy a theme with Xu, or claim an event theme while its event runs. Wears it right away. */
async function buyTheme(userId, themeId) {
  return db.transaction(async tx => {
    const user = await lockUser(tx, userId);
    const theme = await readTheme(tx, themeId);
    const owned = await tx.queryOne('SELECT 1 FROM user_ui_themes WHERE user_id = $1 AND theme_id = $2', [userId, themeId]);
    if (owned) return { already_owned: true, coin_balance: user.coin_balance };
    if (theme.status !== 'ACTIVE') throw new Error('Chủ đề này đang tạm khóa.');
    if (deriveUserLevel(user.xp) < theme.minimum_level) {
      throw new Error(`Cần đạt Cấp ${theme.minimum_level} để mở chủ đề này.`);
    }

    let via = 'SHOP';
    let coinBalance = user.coin_balance;
    if (theme.unlock_source === 'EVENT') {
      if (!eventOpen(theme)) throw new Error('Sự kiện của chủ đề này chưa mở hoặc đã kết thúc.');
      via = 'EVENT';
    } else {
      if (user.coin_balance < theme.price_coins) {
        throw new Error(`Bạn cần thêm ${theme.price_coins - user.coin_balance} Xu để mua chủ đề này.`);
      }
      if (theme.price_coins > 0) {
        const wallet = await mutateCoinsInTransaction(tx, userId, -theme.price_coins, 'ACCESSORY_PURCHASE', {
          note: `Mua chủ đề giao diện: ${theme.name}`
        });
        coinBalance = wallet.coin_balance;
      }
    }
    await tx.execute('UPDATE user_ui_themes SET equipped = false WHERE user_id = $1 AND equipped', [userId]);
    await tx.execute(
      'INSERT INTO user_ui_themes (user_id, theme_id, acquired_via, equipped) VALUES ($1, $2, $3, true)',
      [userId, themeId, via]
    );
    return { already_owned: false, coin_balance: coinBalance, equipped: themeId };
  });
}

/** Wear an owned theme, or go back to the default look with null. */
async function equipTheme(userId, themeId) {
  return db.transaction(async tx => {
    await lockUser(tx, userId);
    if (themeId !== null) {
      await readTheme(tx, themeId);
      const owned = await tx.queryOne('SELECT 1 FROM user_ui_themes WHERE user_id = $1 AND theme_id = $2', [userId, themeId]);
      if (!owned) throw new Error('Bạn chưa sở hữu chủ đề này.');
    }
    await tx.execute('UPDATE user_ui_themes SET equipped = false WHERE user_id = $1 AND equipped', [userId]);
    if (themeId !== null) {
      await tx.execute('UPDATE user_ui_themes SET equipped = true WHERE user_id = $1 AND theme_id = $2', [userId, themeId]);
    }
    return { equipped: themeId };
  });
}

module.exports = { listThemes, buyTheme, equipTheme };
