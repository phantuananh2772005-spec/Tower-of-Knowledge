// Test helper: makes a pet tired by recording arena skill uses (25 energy each), since energy is
// worked out from what the pet did rather than stored.
async function tirePet(tx, { userId, opponentId, questionId, subjectId, uses, hoursAgo = 0 }) {
  const { pet_id: petId } = await tx.queryOne('SELECT equipped_pet_id AS pet_id FROM users WHERE id = $1', [userId]);
  for (let index = 0; index < uses; index++) {
    const match = await tx.queryOne(
      "INSERT INTO matches (subject_id, mode, status, started_at, round_count, initial_hp)"
        + " VALUES ($1, 'CASUAL', 'ACTIVE', clock_timestamp(), 10, 100) RETURNING id",
      [subjectId]
    );
    await tx.execute('INSERT INTO match_players (match_id, slot, user_id) VALUES ($1, 1, $2), ($1, 2, $3)',
      [match.id, userId, opponentId]);
    await tx.execute('INSERT INTO match_rounds (match_id, round_no, question_id) VALUES ($1, 1, $2)', [match.id, questionId]);
    await tx.execute(
      "INSERT INTO match_pet_skills (match_id, slot, round_no, pet_id, skill, hint, used_at)"
        + " VALUES ($1, 1, 1, $2, 'ELIMINATE', '{}', clock_timestamp() - make_interval(hours => $3))",
      [match.id, petId, hoursAgo]
    );
  }
}

module.exports = { tirePet };
