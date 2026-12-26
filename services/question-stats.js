// Lịch sử trả lời của từng người với từng câu hỏi. Mọi phiên bản của một câu đã sửa dùng chung một lineage_id,
// nên sửa câu hỏi không làm mất lịch sử. Mọi chế độ chơi gọi hàm này trong transaction lưu câu trả lời.
const { nextReviewWeight } = require('../core/rules/adaptive.rules');

// Cộng số lần gặp, số lần đúng, chuỗi đúng. study ({ seconds, lookups }) chỉ có khi học trên tháp
// và làm thay đổi trọng số ôn lại.
async function recordQuestionAnswer(tx, userId, questionId, isCorrect, study = null) {
  const stats = await tx.queryOne(
    'INSERT INTO user_question_stats AS s (user_id, lineage_id, attempts, correct, streak,'
      + ' last_seen_at, last_correct_at, last_wrong_at)'
      + ' SELECT $1, q.lineage_id, 1, $3::boolean::int, $3::boolean::int, t.at,'
      + ' CASE WHEN $3::boolean THEN t.at END, CASE WHEN $3::boolean THEN NULL ELSE t.at END'
      + ' FROM questions q CROSS JOIN (SELECT clock_timestamp() AS at) t WHERE q.id = $2'
      + ' ON CONFLICT (user_id, lineage_id) DO UPDATE SET'
      + ' attempts = s.attempts + 1,'
      + ' correct = s.correct + EXCLUDED.correct,'
      + ' streak = CASE WHEN EXCLUDED.correct = 1 THEN s.streak + 1 ELSE 0 END,'
      + ' last_seen_at = EXCLUDED.last_seen_at,'
      + ' last_correct_at = COALESCE(EXCLUDED.last_correct_at, s.last_correct_at),'
      + ' last_wrong_at = COALESCE(EXCLUDED.last_wrong_at, s.last_wrong_at)'
      + ' RETURNING lineage_id, streak, review_weight',
    [userId, questionId, Boolean(isCorrect)]
  );
  if (study) {
    const weight = nextReviewWeight(Number(stats.review_weight), stats.streak, { is_correct: isCorrect, ...study });
    await tx.execute('UPDATE user_question_stats SET review_weight = $3 WHERE user_id = $1 AND lineage_id = $2',
      [userId, stats.lineage_id, weight]);
  }
}

// Trọng số ôn lại của các câu người học đã gặp: { mã câu: { weight, streak } }.
async function readReviewState(tx, userId, questionIds) {
  const rows = await tx.query(
    'SELECT q.id, st.review_weight, st.streak FROM questions q'
      + ' JOIN user_question_stats st ON st.lineage_id = q.lineage_id AND st.user_id = $1 WHERE q.id = ANY($2::uuid[])',
    [userId, questionIds]
  );
  return Object.fromEntries(rows.map(row => [row.id, { weight: Number(row.review_weight), streak: row.streak }]));
}

module.exports = { recordQuestionAnswer, readReviewState };
