// Ví Xu. Đây là nơi duy nhất được phép thay đổi số dư Xu của người dùng.
// Mỗi lần đổi đều ghi một dòng vào sổ coin_ledger, nên số dư luôn bằng tổng các dòng trong sổ và đối soát được.

const { applyCoinChange } = require('../core/rules/economy.rules');

// Cộng (delta dương) hoặc trừ (delta âm) Xu, chạy bên trong transaction của nơi gọi.
// kind là lý do (thưởng trận, mua thú cưng...); match_id, pet_id... cho biết khoản này thuộc về việc nào.
async function mutateCoinsInTransaction(tx, userId, delta, kind, {
  note = null, match_id = null, milestone_id = null, season_no = null, occurred_at = null,
  pet_id = null, study_session_id = null, actor_id = null
} = {}) {
  if (!Number.isSafeInteger(delta)) throw new Error('Số Xu thay đổi phải là số nguyên.');

  // FOR UPDATE khóa dòng của người dùng: hai giao dịch cùng lúc phải xếp hàng, không thể tiêu một khoản Xu hai lần.
  const user = await tx.queryOne('SELECT coin_balance FROM users WHERE id = $1 FOR UPDATE', [userId]);
  if (!user) throw new Error('Người dùng không tồn tại.');
  const change = applyCoinChange(user.coin_balance, delta);
  if (!change.isSuccess) throw new Error(change.errorMessage);

  // Ghi sổ và cập nhật số dư trong cùng một transaction: hoặc cả hai cùng lưu, hoặc không có gì được lưu.
  const entry = await tx.queryOne(
    'INSERT INTO coin_ledger (user_id, kind, delta, note, match_id, milestone_id, season_no, occurred_at,'
      + ' pet_id, study_session_id, actor_id)'
      + ' VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::timestamptz, clock_timestamp()), $9, $10, $11) RETURNING id',
    [userId, kind, delta, note, match_id, milestone_id, season_no, occurred_at,
      pet_id, study_session_id, actor_id]
  );
  const updated = await tx.queryOne(
    'UPDATE users SET coin_balance = $1 WHERE id = $2 RETURNING coin_balance',
    [change.newCoins, userId]
  );
  return { coin_balance: updated.coin_balance, ledger_id: entry.id };
}

module.exports = { mutateCoinsInTransaction };
