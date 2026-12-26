// Nơi duy nhất cộng EXP cho học viên. Mỗi lần cộng ghi cùng lúc ba chỗ trong transaction của nơi gọi: tổng EXP ở bảng users,
// tổng EXP tuần (để xếp hạng tuần) và một dòng xp_ledger cho biết nhận lúc nào, vì việc gì.
// users.xp luôn bằng tổng các dòng trong xp_ledger của người đó.
async function addXpInTransaction(tx, userId, xp, { kind, occurred_at = null, study_session_id = null } = {}) {
  if (!Number.isSafeInteger(xp) || xp <= 0) throw new TypeError('EXP cộng thêm phải là số nguyên dương.');
  // Lệnh UPDATE này cũng khóa dòng của học viên, nên hai khoản thưởng đến cùng lúc không đọc trùng một tổng tuần.
  const user = await tx.queryOne(
    'UPDATE users SET xp = xp + $2 WHERE id = $1 RETURNING xp, coin_balance', [userId, xp]
  );
  if (!user) throw new Error('Không tìm thấy người dùng.');
  await tx.execute(
    'INSERT INTO xp_ledger (user_id, kind, amount, occurred_at, study_session_id)'
      + ' VALUES ($1, $2, $3, COALESCE($4::timestamptz, clock_timestamp()), $5)',
    [userId, kind, xp, occurred_at, study_session_id]
  );
  // Quà chào mừng không phải do học mà có, nên không tính vào hạng tuần.
  if (kind === 'ONBOARDING_REWARD') return { ...user, week: null };

  // Tuần bắt đầu từ 00:00 thứ Hai theo giờ Việt Nam.
  const { at, week_start } = await tx.queryOne(
    "SELECT at::text, date_trunc('week', at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS week_start"
      + ' FROM (SELECT COALESCE($1::timestamptz, clock_timestamp()) AS at) AS instant', [occurred_at]
  );
  const previous = await tx.queryOne(
    'SELECT rank_xp AS xp, reached_at FROM weekly_xp_usage WHERE user_id = $1 AND week_start = $2::date AND rank_xp > 0',
    [userId, week_start]
  );
  await tx.execute(`
    INSERT INTO weekly_xp_usage AS w (user_id, week_start, xp, rank_xp, reached_at)
    VALUES ($1, $2::date, 0, $3, $4::timestamptz)
    ON CONFLICT (user_id, week_start) DO UPDATE
    SET rank_xp = w.rank_xp + EXCLUDED.rank_xp, reached_at = greatest(w.reached_at, EXCLUDED.reached_at)
  `, [userId, week_start, xp, at]);
  return { ...user, week: { week_start, previous: previous ?? null } };
}

module.exports = { addXpInTransaction };
