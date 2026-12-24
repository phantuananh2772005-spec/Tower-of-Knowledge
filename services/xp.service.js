// The one place that adds EXP to a learner: the lifetime total on users and the week's total that the
// weekly rank is read from are always written together, in the caller's transaction.
async function addXpInTransaction(tx, userId, xp, { occurred_at = null, ranked = true } = {}) {
  if (!Number.isSafeInteger(xp) || xp <= 0) throw new TypeError('EXP cộng thêm phải là số nguyên dương.');
  // Also locks the learner, so two awards at once cannot read the same weekly total.
  const user = await tx.queryOne(
    'UPDATE users SET xp = xp + $2 WHERE id = $1 RETURNING xp, coin_balance', [userId, xp]
  );
  if (!user) throw new Error('Không tìm thấy người dùng.');
  if (!ranked) return { ...user, week: null };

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
