// Schema reform (migrations 012 and 013): EXP ledger, review weight per question lineage, ledger sources.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const db = require('../database/db');
const auth = require('../services/auth.service');
const adminContent = require('../services/admin-content.service');
const courses = require('../services/course.service');
const sessions = require('../services/course-sessions.service');
const quests = require('../services/quest.service');
const admin = require('../services/admin.service');
const pets = require('../services/pet.service');
const themes = require('../services/theme.service');
const { readReviewState } = require('../services/question-stats');

after(() => db.close());

const discardFixtures = new Error('Rollback schema reform fixtures');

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
        const name = 'reform_test_' + (++savepoint);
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

test('study writes the ledgers and the review weight, and an edited question is not forgotten', async () => {
  const tag = randomUUID().slice(0, 8);
  await withRolledBackDatabase(async tx => {
    const { subject, questions } = await subjectWithQuestions('reform-' + tag, 12);
    const milestoneId = questions[0].milestone_id;
    await tx.execute('SET CONSTRAINTS ALL IMMEDIATE');
    const { user } = await auth.register({ username: 'reform_' + tag, password: 'nebulasky', display_name: 'Người học' });
    await courses.enrollCourse(subject.slug, user.id);
    await quests.awardOnboarding(user.id);

    const { result } = await playStep(user.id, milestoneId, 1, [0]);
    assert.ok(result.passed && result.xp_awarded > 0);

    const ledger = await tx.query('SELECT kind, amount, study_session_id FROM xp_ledger WHERE user_id = $1 ORDER BY id', [user.id]);
    assert.deepEqual(ledger.map(row => row.kind), ['ONBOARDING_REWARD', 'MILESTONE_REWARD']);
    assert.deepEqual([ledger[1].amount, ledger[1].study_session_id], [result.xp_awarded, result.id]);
    const total = await tx.queryOne('SELECT xp, (SELECT sum(amount)::int FROM xp_ledger WHERE user_id = u.id) AS ledger FROM users u WHERE id = $1', [user.id]);
    assert.equal(total.xp, total.ledger);
    const week = await tx.queryOne('SELECT rank_xp FROM weekly_xp_usage WHERE user_id = $1', [user.id]);
    assert.equal(week.rank_xp, result.xp_awarded, 'the week counts study, not the starter gift');
    const session = await tx.queryOne('SELECT started_at, finished_at FROM study_sessions WHERE id = $1', [result.id]);
    assert.ok(session.started_at && session.started_at <= session.finished_at);

    const missed = await tx.queryOne(
      'SELECT q.question_id AS id FROM study_session_questions q WHERE q.session_id = $1 AND q.position = 1', [result.id]);
    const before = (await readReviewState(tx, user.id, [missed.id]))[missed.id];
    assert.deepEqual(before, { weight: 2, streak: 0 });
    await tx.execute('SET CONSTRAINTS ALL DEFERRED');
    const edited = await adminContent.updateQuestion(missed.id, { stem: 'Câu đã sửa chính tả ' + tag });
    assert.notEqual(edited.id, missed.id);
    assert.deepEqual((await readReviewState(tx, user.id, [edited.id]))[edited.id], before);
    const profile = await admin.getLearnerDeepTelemetry(user.id);
    assert.equal(profile.weaknesses.find(row => row.question_id === missed.id).weight, 2);

    const next = await sessions.startSession(milestoneId, user.id, { kind: 'STEP', step_no: 2 });
    assert.ok(next.questions.some(question => question.id === edited.id), 'the missed question comes back after the edit');

    await tx.execute('SAVEPOINT append_only');
    await assert.rejects(tx.execute('UPDATE xp_ledger SET amount = 1 WHERE user_id = $1', [user.id]));
    await tx.execute('ROLLBACK TO SAVEPOINT append_only');
  });
});

test('coin entries name their pet and administrator in columns', async () => {
  const tag = randomUUID().slice(0, 8);
  await withRolledBackDatabase(async tx => {
    const { user } = await auth.register({ username: 'reform_a_' + tag, password: 'nebulasky', display_name: 'Người học' });
    const { user: boss } = await auth.register({ username: 'reform_b_' + tag, password: 'nebulasky', display_name: 'Quản trị cũ' });
    await admin.adjustUserCoins(user.id, 1000, 'Quà', boss.id);
    await tx.execute("UPDATE users SET display_name = 'Quản trị mới' WHERE id = $1", [boss.id]);
    const entry = (await admin.getAllTransactions()).find(row => row.user_id === user.id && row.kind === 'ADMIN_ADJUSTMENT');
    assert.equal(entry.note, 'Quà (bởi Quản trị mới)', 'the administrator is followed by id, not by an old name');

    await pets.buyPet('pet_kitsune', user.id);
    await pets.carePet(user.id, 'pet');
    await themes.buyTheme(user.id, 'theme_sakura');
    const rows = await tx.query('SELECT kind, pet_id FROM coin_ledger WHERE user_id = $1 ORDER BY id', [user.id]);
    assert.deepEqual(rows.slice(1).map(row => [row.kind, row.pet_id]),
      [['PET_PURCHASE', 'pet_kitsune'], ['PET_STROKE', 'pet_sparky'], ['THEME_PURCHASE', null]]);
  });
});
