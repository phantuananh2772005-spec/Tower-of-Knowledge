// Daily challenge: enrolled subjects only, ~70% review, one pack a day, leaderboard by accuracy.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const db = require('../database/db');
const auth = require('../services/auth.service');
const adminContent = require('../services/admin-content.service');
const daily = require('../services/daily-challenge.service');
const { recordQuestionAnswer } = require('../services/question-stats');

after(() => db.close());

const discardFixtures = new Error('Rollback daily challenge fixtures');

function serializer() {
  let tail = Promise.resolve();
  return work => {
    const result = tail.then(work);
    tail = result.then(() => {}, () => {});
    return result;
  };
}

async function withRolledBackDatabase(work) {
  await db.verifyRuntime();
  const original = { ...db };
  await original.transaction(async raw => {
    const queueQuery = serializer();
    const queueTransaction = serializer();
    const tx = {
      query: (sql, values) => queueQuery(() => raw.query(sql, values)),
      queryOne: (sql, values) => queueQuery(() => raw.queryOne(sql, values)),
      execute: (sql, values) => queueQuery(() => raw.execute(sql, values))
    };
    let savepoint = 0;
    Object.assign(db, tx, {
      transaction: operation => queueTransaction(async () => {
        const name = 'daily_test_' + (++savepoint);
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
      })
    });
    try {
      await work(tx);
    } finally {
      Object.assign(db, original);
    }
    throw discardFixtures;
  }).then(
    () => assert.fail('The test transaction must roll back.'),
    error => { if (error !== discardFixtures) throw error; }
  );
}

async function subjectWithQuestions(slug, count) {
  const subject = await adminContent.createCourse({ slug, name: 'Môn thử thách ' + slug });
  const chapter = await adminContent.createChapter({ subject_id: subject.id, title: 'Chương' });
  const milestone = await adminContent.createCheckpoint({ chapter_id: chapter.id, title: 'Mốc' });
  const questions = [];
  for (let index = 1; index <= count; index++) {
    questions.push(await adminContent.createQuestion({
      milestone_id: milestone.id, stem: 'Câu ' + index + ' của ' + slug, explanation: 'Giải thích',
      options: ['Ba', 'Một', 'Hai', 'Năm'].map((text, position) => ({ position, text, is_correct: position === 2 }))
    }));
  }
  return { subject, questions };
}

test('pack choice: review first (wrong answers before old ones), new questions fill the rest', () => {
  const at = minutes => new Date(Date.UTC(2026, 0, 1, 0, minutes));
  const pool = [
    ...Array.from({ length: 6 }, (_, i) => ({ id: 'weak' + i, seen: true, weak: true, last_seen_at: at(50 + i) })),
    ...Array.from({ length: 20 }, (_, i) => ({ id: 'old' + i, seen: true, weak: false, last_seen_at: at(i) })),
    ...Array.from({ length: 20 }, (_, i) => ({ id: 'new' + i, seen: false, weak: false, last_seen_at: null }))
  ];
  const { ids, reviewIds } = daily.choosePack(pool, 10);
  assert.equal(ids.length, 10);
  assert.equal(new Set(ids).size, 10);
  assert.equal(reviewIds.size, 7);
  assert.equal(ids.filter(id => id.startsWith('new')).length, 3);
  // The 14 best review candidates are the 6 wrong ones and the 8 oldest correct ones.
  for (const id of reviewIds) assert.ok(id.startsWith('weak') || Number(id.slice(3)) < 8, id);

  const fewNew = daily.choosePack(pool.filter(q => q.seen || q.id === 'new0'), 10);
  assert.equal(fewNew.ids.length, 10);
  assert.equal(fewNew.reviewIds.size, 9);
  const nothingSeen = daily.choosePack(pool.filter(q => !q.seen), 10);
  assert.equal(nothingSeen.reviewIds.size, 0);
  assert.equal(nothingSeen.ids.length, 10);
  assert.equal(daily.choosePack(pool.slice(0, 4), 10).ids.length, 4);
});

test('one pack a day from enrolled subjects, graded once, ranked by accuracy', async () => {
  const tag = randomUUID().slice(0, 8);
  await withRolledBackDatabase(async tx => {
    const own = await subjectWithQuestions('daily-own-' + tag, 14);
    const other = await subjectWithQuestions('daily-other-' + tag, 5);
    await tx.execute('SET CONSTRAINTS ALL IMMEDIATE');
    const first = await auth.register({ username: 'daily_a_' + tag, password: 'nebulasky' });
    const second = await auth.register({ username: 'daily_b_' + tag, password: 'nebulasky' });
    const outsider = await auth.register({ username: 'daily_c_' + tag, password: 'nebulasky' });
    for (const learner of [first, second]) {
      await tx.execute('INSERT INTO enrollments (user_id, subject_id) VALUES ($1, $2)', [learner.user.id, own.subject.id]);
    }
    // The first learner has met 8 questions before, 3 of them answered wrong last time.
    for (const [index, question] of own.questions.slice(0, 8).entries()) {
      await recordQuestionAnswer(tx, first.user.id, question.id, index >= 3);
    }

    await assert.rejects(daily.startRun(outsider.user.id, 10), /đăng ký ít nhất một môn/);
    await assert.rejects(daily.startRun(first.user.id, 15), /10, 20 hoặc 30/);
    const today = await daily.getToday(first.user.id);
    assert.equal(today.available_count, 14);
    assert.equal(today.review_available, 8);
    assert.equal(today.run, null);

    const run = await daily.startRun(first.user.id, 10);
    assert.equal(run.question_count, 10);
    assert.equal(run.review_count, 7);
    assert.equal(run.questions.length, 10);
    const ownIds = new Set(own.questions.map(q => q.id));
    assert.ok(run.questions.every(q => ownIds.has(q.id)), 'only enrolled subjects');
    assert.ok(!JSON.stringify(run.questions).includes('is_correct'));
    const weakIds = own.questions.slice(0, 3).map(q => q.id);
    assert.ok(weakIds.every(id => run.questions.some(q => q.id === id)), 'wrong answers come back');
    assert.deepEqual((await daily.startRun(first.user.id, 20)).questions.map(q => q.id), run.questions.map(q => q.id));

    const correctPosition = q => q.options.find(option => option.text === 'Hai').position;
    for (const [index, question] of run.questions.entries()) {
      const pick = index < 8 ? correctPosition(question) : (correctPosition(question) + 1) % 4;
      const result = await daily.answerQuestion(first.user.id, { position: question.position, selected_option_position: pick });
      assert.equal(result.is_correct, index < 8);
      assert.equal(result.correct_option_position, correctPosition(question));
    }
    await assert.rejects(daily.answerQuestion(first.user.id, {
      position: run.questions[0].position, selected_option_position: 0
    }), /đã được trả lời/);
    const resumed = await daily.getToday(first.user.id);
    assert.equal(resumed.run.answers.length, 10);

    const done = await daily.finishRun(first.user.id);
    assert.equal(done.correct_count, 8);
    assert.equal(done.accuracy_percent, 80);
    assert.equal(done.coins_awarded, 16);
    assert.ok(done.rank >= 1);
    await assert.rejects(daily.startRun(first.user.id, 10), /đã hoàn thành/);
    await assert.rejects(daily.finishRun(first.user.id), /đã kết thúc/);

    // The second learner answers a 20 pack (only 14 exist) with every answer right: higher accuracy wins.
    const big = await daily.startRun(second.user.id, 20);
    assert.equal(big.question_count, 14);
    for (const question of big.questions) {
      await daily.answerQuestion(second.user.id, { position: question.position, selected_option_position: correctPosition(question) });
    }
    const perfect = await daily.finishRun(second.user.id);
    assert.equal(perfect.accuracy_percent, 100);
    // Real runs from today may already be on the board, so compare the two fixtures with each other.
    const board = await daily.getLeaderboard(first.user.id);
    const ours = board.top.filter(row => [first.user.id, second.user.id].includes(row.user_id));
    assert.deepEqual(ours.map(row => row.user_id), [second.user.id, first.user.id]);
    assert.ok(perfect.rank < board.me.rank);
    assert.equal(board.me.accuracy_percent, 80);

    const ledger = await tx.queryOne(
      "SELECT sum(delta)::int AS coins FROM coin_ledger WHERE user_id = $1 AND kind = 'DAILY_CHALLENGE_REWARD'", [first.user.id]
    );
    assert.equal(ledger.coins, 16);
    const stats = await tx.queryOne(
      'SELECT sum(attempts)::int AS attempts FROM user_question_stats WHERE user_id = $1', [first.user.id]
    );
    assert.equal(stats.attempts, 18);
    void other;
  });
});
