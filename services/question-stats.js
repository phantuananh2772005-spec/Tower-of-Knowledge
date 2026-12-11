// Per-learner history of each question (all versions of an edited question share one lineage).
// Every mode calls this inside the transaction that saves the answer, so the row is never ahead of
// or behind the stored answer. Used later for review picks (Daily challenge, Memory cards).

async function recordQuestionAnswer(tx, userId, questionId, isCorrect) {
  await tx.execute(
    'INSERT INTO user_question_stats AS s (user_id, lineage_id, last_question_id, attempts, correct, streak,'
      + ' first_seen_at, last_seen_at, last_correct_at, last_wrong_at)'
      + ' SELECT $1, q.lineage_id, q.id, 1, $3::boolean::int, $3::boolean::int, t.at, t.at,'
      + ' CASE WHEN $3::boolean THEN t.at END, CASE WHEN $3::boolean THEN NULL ELSE t.at END'
      + ' FROM questions q CROSS JOIN (SELECT clock_timestamp() AS at) t WHERE q.id = $2'
      + ' ON CONFLICT (user_id, lineage_id) DO UPDATE SET'
      + ' last_question_id = EXCLUDED.last_question_id,'
      + ' attempts = s.attempts + 1,'
      + ' correct = s.correct + EXCLUDED.correct,'
      + ' streak = CASE WHEN EXCLUDED.correct = 1 THEN s.streak + 1 ELSE 0 END,'
      + ' last_seen_at = EXCLUDED.last_seen_at,'
      + ' last_correct_at = COALESCE(EXCLUDED.last_correct_at, s.last_correct_at),'
      + ' last_wrong_at = COALESCE(EXCLUDED.last_wrong_at, s.last_wrong_at)',
    [userId, questionId, Boolean(isCorrect)]
  );
}

module.exports = { recordQuestionAnswer };
