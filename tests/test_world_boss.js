// Seasonal world boss: correct answers in enrolled subjects hit one shared boss, capped per day;
// the kill pays every contributor once and spawns a stronger boss.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const db = require('../database/db');
const auth = require('../services/auth.service');
const adminContent = require('../services/admin-content.service');
const daily = require('../services/daily-challenge.service');
const boss = require('../services/world-boss.service');

after(() => db.close());

const discardFixtures = new Error('Rollback world boss fixtures');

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
        const name = 'boss_test_' + (++savepoint);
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

test('reward grows with damage and the top three get a bonus', () => {
  assert.equal(boss.rewardCoins(6, 9), 30);
  assert.equal(boss.rewardCoins(250, 4), 55);
  assert.equal(boss.rewardCoins(5000, 4), 100);
  assert.equal(boss.rewardCoins(300, 1), 110);
});

test('correct answers hit the boss, the day is capped, and a kill pays everyone once', async () => {
  const tag = randomUUID().slice(0, 8);
  await withRolledBackDatabase(async tx => {
    const own = await subjectWithQuestions('boss-own-' + tag, 12);
    const other = await subjectWithQuestions('boss-other-' + tag, 2);
    await tx.execute('SET CONSTRAINTS ALL IMMEDIATE');
    const hero = await auth.register({ username: 'boss_a_' + tag, password: 'nebulasky' });
    const helper = await auth.register({ username: 'boss_b_' + tag, password: 'nebulasky' });
    await tx.execute('INSERT INTO enrollments (user_id, subject_id) VALUES ($1, $2)', [hero.user.id, own.subject.id]);

    // Questions outside the learner's own subjects do nothing.
    assert.equal(await boss.strikeBoss(tx, hero.user.id, other.questions[0].id), null);

    // A correct daily-challenge answer deals damage through the normal answer path.
    const run = await daily.startRun(hero.user.id, 10);
    const first = run.questions[0];
    const right = first.options.find(option => option.text === 'Hai').position;
    const answer = await daily.answerQuestion(hero.user.id, { position: first.position, selected_option_position: right });
    assert.ok(answer.boss_hit.damage > 0);
    const second = run.questions[1];
    const wrong = await daily.answerQuestion(hero.user.id, {
      position: second.position, selected_option_position: (second.options.find(o => o.text === 'Hai').position + 1) % 4
    });
    assert.equal(wrong.boss_hit, null);

    const before = await boss.getBossState(hero.user.id);
    assert.equal(before.me.damage, answer.boss_hit.damage);
    assert.equal(before.me.hits, 1);
    assert.ok(before.top.some(row => row.user_id === hero.user.id));

    // The daily cap trims the last hit of the day.
    const day = await tx.queryOne("SELECT (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS day");
    await tx.execute('UPDATE world_boss_daily_damage SET damage = $3 WHERE user_id = $1 AND day = $2::date',
      [hero.user.id, day.day, boss.DAILY_DAMAGE_CAP - 2]);
    const trimmed = await boss.strikeBoss(tx, hero.user.id, own.questions[5].id);
    assert.equal(trimmed.damage, 2);
    assert.equal(trimmed.capped, true);
    const blocked = await boss.strikeBoss(tx, hero.user.id, own.questions[6].id);
    assert.equal(blocked.damage, 0);
    await tx.execute('UPDATE world_boss_daily_damage SET damage = 0 WHERE user_id = $1 AND day = $2::date', [hero.user.id, day.day]);

    // Someone else has nearly finished the boss; the hero's next hit brings it down.
    const { boss: alive } = await boss.ensureBoss(tx);
    const dealt = await tx.queryOne('SELECT coalesce(sum(damage), 0)::int AS damage FROM world_boss_hits WHERE boss_id = $1', [alive.id]);
    await tx.execute('INSERT INTO world_boss_hits (boss_id, user_id, damage, hits, last_hit_at) VALUES ($1, $2, $3, 40, clock_timestamp())',
      [alive.id, helper.user.id, alive.max_hp - dealt.damage - 1]);
    const kill = await boss.strikeBoss(tx, hero.user.id, own.questions[7].id);
    assert.equal(kill.defeated, true);
    assert.equal(kill.hp_left, 0);

    const after = await boss.getBossState(hero.user.id);
    assert.equal(after.boss.tier, alive.tier + 1);
    assert.ok(after.boss.max_hp > alive.max_hp, 'the next boss is stronger');
    assert.equal(after.boss.hp, after.boss.max_hp);
    assert.equal(after.fallen[0].tier, alive.tier);
    assert.ok(after.fallen[0].coins_awarded >= 30);

    await boss.settleRewards();
    const paid = await tx.query(
      "SELECT user_id, count(*)::int AS n FROM coin_ledger WHERE kind = 'WORLD_BOSS_REWARD' AND user_id = ANY($1) GROUP BY user_id",
      [[hero.user.id, helper.user.id]]
    );
    assert.equal(paid.length, 2);
    assert.ok(paid.every(row => row.n === 1), 'each contributor is paid exactly once');
    const top = await tx.queryOne(
      "SELECT delta FROM coin_ledger WHERE kind = 'WORLD_BOSS_REWARD' AND user_id = $1", [helper.user.id]
    );
    assert.ok(top.delta >= 80, 'the biggest hitter gets the top bonus');
  });
});
