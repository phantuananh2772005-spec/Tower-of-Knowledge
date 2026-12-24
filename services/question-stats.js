// Per-learner history of each question (all versions of an edited question share one lineage).
// Every mode calls this inside the transaction that saves the answer, so the row is never ahead of
// or behind the stored answer. Read by the tower (which questions to practise again), the Daily
// challenge and Memory cards (what to review) and the admin's learner page.
const { nextReviewWeight } = require('../core/rules/adaptive.rules');

// `study` ({ seconds, lookups }) is given by the tower only: those answers also move the review weight.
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

// { [question id]: { weight, streak } } for the questions this learner has met, in any version.
async function readReviewState(tx, userId, questionIds) {
  const rows = await tx.query(
    'SELECT q.id, st.review_weight, st.streak FROM questions q'
      + ' JOIN user_question_stats st ON st.lineage_id = q.lineage_id AND st.user_id = $1 WHERE q.id = ANY($2::uuid[])',
    [userId, questionIds]
  );
  return Object.fromEntries(rows.map(row => [row.id, { weight: Number(row.review_weight), streak: row.streak }]));
}

module.exports = { recordQuestionAnswer, readReviewState };
