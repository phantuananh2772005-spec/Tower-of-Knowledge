// Weekly rank: EXP earned while studying ranks learners, the result screen gets the climb, the home
// page tells who passed the learner, and a finished week pays its top three exactly once.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const db = require('../database/db');
const auth = require('../services/auth.service');
const adminContent = require('../services/admin-content.service');
const courses = require('../services/course.service');
const sessions = require('../services/course-sessions.service');
const quests = require('../services/quest.service');
const weekly = require('../services/weekly-rank.service');
const { addXpInTransaction } = require('../services/xp.service');

after(() => db.close());

const discardFixtures = new Error('Rollback weekly rank fixtures');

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
        const name = 'weekly_test_' + (++savepoint);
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

async function playStep(userId, milestoneId, stepNo, wrongAt = []) {
  const session = await sessions.startSession(milestoneId, userId, { kind: 'STEP', step_no: stepNo });
  const answers = [];
  for (const [index, question] of session.questions.entries()) {
    const right = question.options.find(option => option.text === 'Hai').position;
    answers.push(await sessions.answer(milestoneId, userId, session.id, {
      position: question.position, attempt_no: index + 1, seconds: 3,
      selected_option_position: wrongAt.includes(index) ? (right + 1) % 4 : right
    }));
  }
  return { answers, result: await sessions.finish(milestoneId, userId, session.id, { finish_kind: 'SUBMITTED' }) };
}

test('studying moves the weekly rank, and a finished week pays once', async () => {
  const tag = randomUUID().slice(0, 8);
  await withRolledBackDatabase(async tx => {
    // Start from an empty week, whatever the local database holds (everything is rolled back).
    await tx.execute("UPDATE users SET disabled_at = clock_timestamp() WHERE role = 'LEARNER'");
    const { subject, questions } = await subjectWithQuestions('weekly-' + tag, 12);
    const milestoneId = (await tx.queryOne('SELECT milestone_id AS id FROM questions WHERE id = $1', [questions[0].id])).id;
    await tx.execute('SET CONSTRAINTS ALL IMMEDIATE');
    const people = {};
    for (const name of ['an', 'binh', 'chi', 'dung']) {
      people[name] = (await auth.register({ username: name + '_' + tag, password: 'nebulasky', display_name: name })).user.id;
    }
    await courses.enrollCourse(subject.slug, people.an);
    const give = (name, xp) => db.transaction(inner => addXpInTransaction(inner, people[name], xp, { kind: 'DAILY_QUEST_REWARD' }));
    await give('binh', 100);
    await give('chi', 15);

    // The starter gift adds EXP but no weekly rank.
    await quests.awardOnboarding(people.an);
    assert.equal((await weekly.getBoard(people.an)).me, null);

    // First EXP of the week: on the board, no climb to show. Combo grows along the step.
    const first = await playStep(people.an, milestoneId, 1);
    assert.ok(first.result.xp_awarded > 0);
    const { rank, previous_rank, climbed, next } = first.result.weekly_rank;
    assert.deepEqual([rank, previous_rank, climbed], [3, null, false]);
    assert.deepEqual([next.display_name, next.xp_needed], ['chi', 15 - first.result.xp_awarded + 1]);
    assert.deepEqual(first.answers.map(answer => answer.streak), first.answers.map((_, index) => index + 1));
    if (first.answers.length >= 3) assert.equal(first.answers[2].boss_hit.combo, 1.25);
    assert.ok(first.answers.every(answer => answer.boss_hit.pet_bonus > 0), 'Sparky adds damage to every hit');
    await weekly.markSeen(people.an);

    // Redoing a finished step gives no EXP, so the rank is not mentioned.
    const redo = await playStep(people.an, milestoneId, 1);
    assert.deepEqual([redo.result.xp_awarded, redo.result.weekly_rank], [0, null]);

    // The next step passes chi.
    const second = await playStep(people.an, milestoneId, 2);
    const climb = second.result.weekly_rank;
    assert.deepEqual([climb.previous_rank, climb.rank, climb.climbed], [3, 2, true]);
    assert.deepEqual(climb.neighbours.map(row => [row.display_name, row.is_me, row.passed]),
      [['binh', false, false], ['an', true, false], ['chi', false, true]]);
    await weekly.markSeen(people.an);
    assert.equal((await weekly.getHome(people.an)).passed, null);

    // Chi and dung pass back while an is away.
    await give('chi', 50);
    await give('dung', 40);
    const home = await weekly.getHome(people.an);
    assert.equal(home.me.rank, 4);
    assert.deepEqual(home.passed, { by: 'dung', count: 2, previous_rank: 2 });
    assert.deepEqual([home.me.next.display_name, home.me.next.xp_needed], ['dung', 40 - home.me.xp + 1]);
    assert.equal(home.last_week, null);
    await weekly.markSeen(people.an);
    assert.equal((await weekly.getHome(people.an)).passed, null, 'told once');

    // A tie does not pass whoever got there first.
    await give('an', 40 - home.me.xp);
    assert.equal((await weekly.getBoard(people.an)).me.rank, 4);

    // Someone already ahead who scores again is not mistaken for the one who passed.
    await give('binh', 5);
    await give('an', 12); // passes dung
    await weekly.markSeen(people.an);
    // The two times are compared in milliseconds: the next points must fall in a later one.
    await new Promise(resolve => setTimeout(resolve, 5));
    await give('binh', 5);
    await give('dung', 200);
    assert.deepEqual((await weekly.getHome(people.an)).passed, { by: null, count: 1, previous_rank: 3 });
    await weekly.markSeen(people.an);

    // The same standings a week earlier: ranks are stored, the top three are paid once, the summary
    // shows once.
    await tx.execute('INSERT INTO weekly_xp_usage (user_id, week_start, xp, rank_xp, reached_at)'
      + " SELECT user_id, week_start - 7, 0, rank_xp, reached_at - interval '7 days' FROM weekly_xp_usage WHERE user_id = ANY($1)",
    [Object.values(people)]);
    await Promise.all([weekly.settleWeeks(), weekly.settleWeeks()]);
    const monday = await weekly.getHome(people.an);
    assert.deepEqual([monday.last_week.rank, monday.last_week.coins_awarded, monday.last_week.top.length], [4, 0, 3]);
    const winner = await weekly.getHome(people.dung);
    assert.deepEqual([winner.last_week.rank, winner.last_week.coins_awarded], [1, weekly.REWARD_COINS[0]]);
    const wallet = await tx.queryOne('SELECT coin_balance FROM users WHERE id = $1', [people.dung]);
    assert.equal(winner.last_week.coin_balance, wallet.coin_balance);
    await weekly.markSeen(people.dung);
    assert.equal((await weekly.getHome(people.dung)).last_week, null);
    const paid = await tx.query("SELECT user_id, delta FROM coin_ledger WHERE kind = 'WEEKLY_RANK_REWARD'"
      + ' AND user_id = ANY($1) ORDER BY delta DESC', [Object.values(people)]);
    assert.deepEqual(paid, [
      { user_id: people.dung, delta: 100 }, { user_id: people.binh, delta: 60 }, { user_id: people.chi, delta: 40 }
    ]);
  });
});
