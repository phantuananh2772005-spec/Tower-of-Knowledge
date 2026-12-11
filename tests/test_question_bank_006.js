// Migration 006: stricter question checks, version lineage, the shared bank view and learner stats.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const db = require('../database/db');
const auth = require('../services/auth.service');
const content = require('../services/admin-content.service');
const { recordQuestionAnswer } = require('../services/question-stats');

after(() => db.close());

const discard = new Error('Rollback 006 fixtures');

async function rolledBack(work) {
  await db.verifyRuntime();
  const original = { ...db };
  let savepoints = 0;
  await assert.rejects(original.transaction(async tx => {
    Object.assign(db, tx, {
      async transaction(operation) {
        const name = 'q006_' + (++savepoints);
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
    throw discard;
  }), error => error === discard);
}

async function seedMilestone(tx) {
  const tag = randomUUID().slice(0, 8);
  const subject = await tx.queryOne(
    "INSERT INTO subjects (slug, name, sort_order, status) VALUES ($1, 'Q006', 99, 'ACTIVE') RETURNING id",
    ['q006-' + tag]
  );
  const chapter = await tx.queryOne(
    "INSERT INTO chapters (subject_id, title, sort_order, status) VALUES ($1, 'C', 1, 'ACTIVE') RETURNING id",
    [subject.id]
  );
  const milestone = await tx.queryOne(
    "INSERT INTO milestones (chapter_id, title, kind, status, sort_order, reward_xp, reward_coins, step_count,"
      + " questions_per_step) VALUES ($1, 'M', 'QUIZ', 'ACTIVE', 1, 0, 0, 1, 1) RETURNING id",
    [chapter.id]
  );
  return { subjectId: subject.id, milestoneId: milestone.id, tag };
}

const rejectsInsert = (tx, label, sql, params) => tx.execute('SAVEPOINT bad').then(
  () => assert.rejects(tx.execute(sql, params), /check|violat/i, label)
).then(() => tx.execute('ROLLBACK TO SAVEPOINT bad'));

test('ambiguous questions are refused by the database', { timeout: 30000 }, async () => {
  await rolledBack(async tx => {
    const { milestoneId } = await seedMilestone(tx);
    const insert = "INSERT INTO questions (milestone_id, type, bloom_level, step_no, difficulty, stem, payload)"
      + " VALUES ($1, $2, 'REMEMBER', 1, 1, 'Đề', $3)";
    await rejectsInsert(tx, 'ordering distractor equals a correct card', insert,
      [milestoneId, 'ORDERING', { prompt: 'p', correct_order: ['a', 'b'], distractors: ['B'] }]);
    await rejectsInsert(tx, 'duplicate ordering cards', insert,
      [milestoneId, 'ORDERING', { prompt: 'p', correct_order: ['a', 'a'], distractors: [] }]);
    await rejectsInsert(tx, 'matching with two equal right sides', insert,
      [milestoneId, 'MATCHING', { pairs: [{ left: 'x', right: 'r' }, { left: 'y', right: 'r ' }] }]);
    await rejectsInsert(tx, 'duplicate fill options', insert,
      [milestoneId, 'FILL_BLANK', { sentence_template: 'A {blank}', options: ['b', 'B'], blank_answer: 'b' }]);

    await tx.execute('SAVEPOINT mcq');
    const mcq = await tx.queryOne(
      "INSERT INTO questions (milestone_id, type, bloom_level, step_no, difficulty, stem)"
        + " VALUES ($1, 'MULTIPLE_CHOICE', 'REMEMBER', 1, 1, 'Ba phương án') RETURNING id", [milestoneId]
    );
    await tx.execute(
      "INSERT INTO question_options (question_id, position, text, is_correct) VALUES ($1, 0, 'a', true), ($1, 1, 'b', false), ($1, 2, 'c', false)",
      [mcq.id]
    );
    await assert.rejects(tx.execute('SET CONSTRAINTS ALL IMMEDIATE'), /four distinct options/);
    await tx.execute('ROLLBACK TO SAVEPOINT mcq');
  });
});

test('an edited question keeps its lineage and learner stats follow every mode answer', { timeout: 30000 }, async () => {
  await rolledBack(async tx => {
    const { milestoneId, subjectId, tag } = await seedMilestone(tx);
    const original = await content.createQuestion({
      milestone_id: milestoneId, type: 'FILL_BLANK', stem: 'Điền từ',
      payload: { sentence_template: 'Khóa {blank}', options: ['chính', 'phụ'], blank_answer: 'chính' }
    });
    assert.equal(original.lineage_id, original.id);
    const edited = await content.updateQuestion(original.id, { stem: 'Điền từ (sửa chính tả)' });
    assert.notEqual(edited.id, original.id);
    assert.equal(edited.replaces_question_id, original.id);
    assert.equal(edited.lineage_id, original.id);

    const bank = await tx.query('SELECT id, is_active, subject_id FROM v_question_bank WHERE lineage_id = $1 ORDER BY is_active', [original.id]);
    assert.deepEqual(bank.map(row => [row.id, row.is_active, row.subject_id]),
      [[original.id, false, subjectId], [edited.id, true, subjectId]]);

    const learner = await auth.createAccount(tx, {
      username: 'q006-' + tag, email: 'q006-' + tag + '@example.test',
      display_name: 'Người học', password_hash: 'fixture-password-hash'
    });
    await recordQuestionAnswer(tx, learner.id, original.id, true);
    await recordQuestionAnswer(tx, learner.id, edited.id, true);
    let stats = await tx.queryOne('SELECT * FROM user_question_stats WHERE user_id = $1', [learner.id]);
    assert.deepEqual([stats.lineage_id, stats.last_question_id, stats.attempts, stats.correct, stats.streak],
      [original.id, edited.id, 2, 2, 2]);
    assert.equal(stats.last_wrong_at, null);
    await recordQuestionAnswer(tx, learner.id, edited.id, false);
    stats = await tx.queryOne('SELECT * FROM user_question_stats WHERE user_id = $1', [learner.id]);
    assert.deepEqual([stats.attempts, stats.correct, stats.streak], [3, 2, 0]);
    assert.ok(stats.last_wrong_at && stats.last_correct_at);
  });
});
