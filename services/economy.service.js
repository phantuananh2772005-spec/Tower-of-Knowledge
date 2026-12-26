// EXP có giới hạn theo tuần và lịch sử giao dịch Xu.
// EXP học lần đầu trên tháp không bị giới hạn. EXP từ các chế độ chơi lại được nhiều lần (đấu trường, Cực Hạn,
// thử thách ngày, lật thẻ, Boss) dùng chung một hạn mức mỗi tuần, để không ai cày một trò để lên cấp.

const db = require('../database/db');
const { addXpInTransaction } = require('./xp.service');

// Tuần này đã nhận bao nhiêu EXP chơi lại và còn được nhận bao nhiêu. Tuần bắt đầu 0 giờ thứ Hai, giờ Việt Nam.
async function getRepeatExperienceQuota(userId, connection = db, { occurred_at = null } = {}) {
  return connection.queryOne(`
    WITH quota AS (
      SELECT date_trunc(
          'week',
          COALESCE($2::timestamptz, clock_timestamp()) AT TIME ZONE 'Asia/Ho_Chi_Minh'
        )::date AS week_start,
        v1_weekly_xp_limit() AS limit_xp
    )
    SELECT q.week_start::text, COALESCE(u.xp, 0) AS used_xp, q.limit_xp,
      q.limit_xp - COALESCE(u.xp, 0) AS remaining_xp
    FROM quota AS q
    LEFT JOIN weekly_xp_usage AS u ON u.user_id = $1 AND u.week_start = q.week_start
  `, [userId, occurred_at]);
}

// Cộng EXP chơi lại, vượt hạn mức thì chỉ cộng phần còn lại. Chạy trong transaction của nơi gọi.
async function awardRepeatXpInTransaction(tx, userId, requestedXp, { kind, occurred_at = null, study_session_id = null } = {}) {
  if (!Number.isSafeInteger(requestedXp) || requestedXp < 0) {
    throw new TypeError('EXP thi đấu phải là số nguyên không âm.');
  }

  // Một khóa trên dòng người dùng bảo vệ cả hạn mức lẫn tổng EXP, kể cả khi có nhiều yêu cầu cùng lúc.
  const user = await tx.queryOne('SELECT xp FROM users WHERE id = $1 FOR UPDATE', [userId]);
  if (!user) throw new Error('Không tìm thấy người dùng.');

  const quota = await getRepeatExperienceQuota(userId, tx, { occurred_at });
  const xpAwarded = Math.min(requestedXp, quota.remaining_xp);
  if (xpAwarded > 0) {
    await tx.execute(`
      INSERT INTO weekly_xp_usage (user_id, week_start, xp) VALUES ($1, $2::date, $3)
      ON CONFLICT (user_id, week_start)
      DO UPDATE SET xp = weekly_xp_usage.xp + EXCLUDED.xp
    `, [userId, quota.week_start, xpAwarded]);

    await addXpInTransaction(tx, userId, xpAwarded, { kind, occurred_at, study_session_id });
  }

  return {
    week_start: quota.week_start,
    used_xp: quota.used_xp + xpAwarded,
    limit_xp: quota.limit_xp,
    remaining_xp: quota.remaining_xp - xpAwarded,
    xp_awarded: xpAwarded,
    total_xp: user.xp + xpAwarded
  };
}

// Các lần cộng trừ Xu gần nhất, tối đa 100 dòng.
async function getTransactionHistory(userId, limit = 20) {
  const parsedLimit = Number.parseInt(limit, 10);
  const rowLimit = Number.isNaN(parsedLimit) ? 20 : Math.min(100, Math.max(1, parsedLimit));
  const rows = await db.query(`
    SELECT id, user_id, kind, delta, occurred_at, note, match_id, milestone_id, season_no, balance_after
    FROM v_coin_history
    WHERE user_id = $1
    ORDER BY id DESC
    LIMIT $2::integer
  `, [userId, rowLimit]);
  return rows.map(row => ({ ...row, balance_after: Number(row.balance_after) }));
}

module.exports = { getRepeatExperienceQuota, awardRepeatXpInTransaction, getTransactionHistory };
