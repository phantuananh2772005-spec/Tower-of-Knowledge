// Pet skills in matches: once per match, help shaped by the question type, never a damage boost.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const db = require('../database/db');
const auth = require('../services/auth.service');
const arena = require('../services/arena.service');

after(() => db.close());

const discardFixtures = new Error('Rollback pet skill fixtures');

async function withRolledBackDatabase(work) {
  await db.verifyRuntime();
  const original = { ...db };
  let savepoints = 0;
  await assert.rejects(original.transaction(async tx => {
    Object.assign(db, tx, {
      async transaction(operation) {
        const name = 'pet_skill_test_' + (++savepoints);
        await tx.execute('SAVEPOINT ' + name);
        try {
          const result = await operation(tx);
          await tx.execute('RELEASE SAVEPOINT ' + name);
          return result;
        } catch (error) {
          await tx.execute('ROLLBACK TO SAVEPOINT ' + name);
          await tx.execute('RELEASE SAVEPOINT ' + name);
          throw error;
        }
      }
    });
    try {
      await work(tx);
    } finally {
      Object.assign(db, original);
    }
    throw discardFixtures;
  }), error => error === discardFixtures);
}

async function seedSubject(tx, tag, questionCount) {
  const subject = await tx.queryOne(
    "INSERT INTO subjects (slug, name, sort_order, status) VALUES ($1, 'Round count test', 99, 'ACTIVE') RETURNING id",
    ['petskill-' + tag]
  );
  const chapter = await tx.queryOne(
    "INSERT INTO chapters (subject_id, title, sort_order, status) VALUES ($1, 'Chương', 1, 'ACTIVE') RETURNING id",
    [subject.id]
  );
  const milestone = await tx.queryOne(
    "INSERT INTO milestones (chapter_id, title, kind, status, sort_order, reward_xp, reward_coins, step_count,"
      + " questions_per_step) VALUES ($1, 'Mốc', 'QUIZ', 'ACTIVE', 1, 0, 0, 1, 1) RETURNING id",
    [chapter.id]
  );
  for (let index = 1; index <= questionCount; index++) {
    const question = await tx.queryOne(
      "INSERT INTO questions (milestone_id, type, bloom_level, step_no, difficulty, stem, explanation, status)"
        + " VALUES ($1, 'MULTIPLE_CHOICE', 'REMEMBER', 1, 1, $2, 'Giải', 'ACTIVE') RETURNING id",
      [milestone.id, 'Đề ' + index]
    );
    await tx.execute(
      "INSERT INTO question_options (question_id, position, text, is_correct) VALUES"
        + " ($1, 0, 'a', false), ($1, 1, 'b', false), ($1, 2, 'đúng', true), ($1, 3, 'c', false)",
      [question.id]
    );
  }
  const players = [];
  for (const name of ['first', 'second', 'third']) {
    players.push(await auth.createAccount(tx, {
      username: 'ps-' + name + '-' + tag, email: 'ps-' + name + '-' + tag + '@example.test',
      display_name: 'Người đấu', password_hash: 'fixture-password-hash'
    }));
  }
  return { subjectId: subject.id, players };
}

test('each question type gets its own kind of help', () => {
  const mc = arena.petSkillHint({ type: 'MULTIPLE_CHOICE', options: [
    { position: 0, text: 'a', is_correct: false }, { position: 1, text: 'b', is_correct: true },
    { position: 2, text: 'c', is_correct: false }, { position: 3, text: 'd', is_correct: false }] });
  assert.equal(mc.skill, 'ELIMINATE');
  assert.equal(mc.hint.positions.length, 2);
  assert.ok(!mc.hint.positions.includes(1), 'never removes the right answer');

  const fill = arena.petSkillHint({ type: 'FILL_BLANK', payload: { blank_answer: 'JOIN', options: ['join', 'WHERE', 'GROUP', 'ORDER', 'LIMIT'] } });
  assert.equal(fill.skill, 'FILTER_WORDS');
  assert.equal(fill.hint.words.length, 2);
  assert.ok(!fill.hint.words.some(word => word.toLowerCase() === 'join'));

  const pairs = [{ left: 'PK', right: 'Khóa chính' }, { left: 'FK', right: 'Khóa ngoại' }];
  const matching = arena.petSkillHint({ type: 'MATCHING', payload: { pairs } });
  assert.equal(matching.skill, 'REVEAL_PAIR');
  assert.ok(pairs.some(pair => pair.left === matching.hint.pair.left && pair.right === matching.hint.pair.right));

  const ordering = arena.petSkillHint({ type: 'ORDERING', payload: { correct_order: ['SELECT', '*', 'FROM'], distractors: ['WHERE'] } });
  assert.deepEqual([ordering.skill, ordering.hint.token], ['REVEAL_FIRST', 'SELECT']);
});

test('a pet helps once per match, the hint stays private, and the helped turn earns no fast bonus', async () => {
  await withRolledBackDatabase(async tx => {
    const { subjectId, players } = await seedSubject(tx, randomUUID(), 10);
    const [first, second] = players;
    const match = await arena.createMatch(first.id, second.id, subjectId, 'CASUAL', 10);
    assert.deepEqual(match.pet_skills, []);

    await assert.rejects(arena.usePetSkill(match.id, second.id, 2), /chưa tới lượt/);
    const used = await arena.usePetSkill(match.id, first.id, 1);
    assert.equal(used.skill, 'ELIMINATE');
    assert.equal(used.replayed, false);
    assert.ok(used.pet_name);
    assert.equal(used.hint.texts.length, 2);
    assert.ok(!used.hint.texts.includes('đúng'), 'never removes the right answer');
    const again = await arena.usePetSkill(match.id, first.id, 1);
    assert.equal(again.replayed, true);
    assert.deepEqual(again.hint, used.hint);
    await assert.rejects(arena.usePetSkill(match.id, first.id, 2), /đã dùng kỹ năng/);

    const mine = await arena.getMatchState(match.id, first.id);
    const theirs = await arena.getMatchState(match.id, second.id);
    assert.deepEqual(mine.pet_skills[0].hint, used.hint);
    assert.equal(theirs.pet_skills.length, 1);
    assert.equal(theirs.pet_skills[0].user_id, first.id);
    assert.ok(!('hint' in theirs.pet_skills[0]), 'the opponent never sees the hint');

    const timing = await tx.queryOne('SELECT v1_arena_base_damage() AS base, v1_arena_fast_bonus() AS bonus');
    const helped = await arena.submitTurnAnswer({ match_id: match.id, user_id: first.id, round_no: 1, selected_option_position: 2 });
    assert.equal(helped.is_correct, true);
    assert.equal(helped.damage, timing.base, 'no fast bonus with the pet skill');
    assert.equal(helped.is_critical, false);
    const plain = await arena.submitTurnAnswer({ match_id: match.id, user_id: second.id, round_no: 1, selected_option_position: 2 });
    assert.equal(plain.damage, timing.base + timing.bonus);
    assert.equal(plain.is_critical, true);
    await assert.rejects(arena.usePetSkill(match.id, second.id, 1), /đã trả lời/);
  });
});
