// Pet energy: the bar on the pet page is a real resource. Using the pet skill in a match costs
// energy, it refills over time, feeding (10 coins) and stroking (3 times a day) restore it.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const db = require('../database/db');
const auth = require('../services/auth.service');
const arena = require('../services/arena.service');
const pets = require('../services/pet.service');
const rules = require('../core/rules/pet-energy.rules');
const { tirePet } = require('./pet-energy-fixture');
const { mutateCoinsInTransaction } = require('../services/wallet.service');

after(() => db.close());

const discardFixtures = new Error('Rollback pet energy fixtures');

async function withRolledBackDatabase(work) {
  await db.verifyRuntime();
  const original = { ...db };
  let savepoints = 0;
  await assert.rejects(original.transaction(async tx => {
    Object.assign(db, tx, {
      async transaction(operation) {
        const name = 'pet_energy_test_' + (++savepoints);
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
    ['petenergy-' + tag]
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
  let questionId;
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
    questionId = question.id;
  }
  const players = [];
  for (const name of ['first', 'second', 'third']) {
    players.push(await auth.createAccount(tx, {
      username: 'pe-' + name + '-' + tag, email: 'pe-' + name + '-' + tag + '@example.test',
      display_name: 'Người đấu', password_hash: 'fixture-password-hash'
    }));
  }
  return { subjectId: subject.id, questionId, players };
}


const HOUR = 60 * 60 * 1000;
const t0 = new Date('2026-12-18T00:00:00Z');
const at = hours => new Date(t0.getTime() + hours * HOUR);

test('energy refills 5 points an hour, stops at 100 and keeps partial progress', () => {
  assert.equal(rules.currentEnergy(40, t0, at(2)).value, 50);
  assert.equal(rules.currentEnergy(40, t0, at(100)).value, 100);
  assert.equal(rules.currentEnergy(0, t0, at(20)).value, 100, 'empty to full in 20 hours');
  // 30 minutes later: 2 points gained, 6 minutes carried into the next point.
  const half = rules.currentEnergy(40, t0, at(0.5));
  assert.equal(half.value, 42);
  assert.equal(half.anchor.getTime(), t0.getTime() + 24 * 60000);
  const spent = rules.changeEnergy(40, t0, at(0.5), -25);
  assert.deepEqual([spent.before, spent.value], [42, 17]);
  assert.equal(rules.currentEnergy(spent.value, spent.anchor, at(0.5 + 0.1)).value, 18, 'the carried 6 minutes still count');
  // Leaving full: the refill clock starts at that moment, not at the old timestamp.
  const fromFull = rules.changeEnergy(100, t0, at(5), -25);
  assert.equal(fromFull.anchor.getTime(), at(5).getTime());
  assert.equal(rules.changeEnergy(90, t0, t0, 40).value, 100, 'never above 100');
  assert.equal(rules.changeEnergy(10, t0, t0, -25).value, 0, 'never below 0');
  assert.equal(rules.minutesUntilFull(95, t0, t0), 60);
  const view = rules.describeEnergy(20, t0, t0, 2);
  assert.deepEqual([view.label, view.can_use_skill, view.strokes_left], ['Kiệt sức', false, 1]);
  assert.equal(rules.describeEnergy(100, t0, t0).label, 'Sung sức');
});

test('feeding and stroking restore energy with their own limits', async () => {
  await withRolledBackDatabase(async tx => {
    const { subjectId, questionId, players: [player, other] } = await seedSubject(tx, randomUUID(), 1);
    const start = await pets.getPetEnergy(player.id);
    assert.equal(start.value, 100, 'a new pet starts full');
    assert.equal(start.strokes_left, rules.STROKES_PER_DAY);

    await assert.rejects(pets.carePet(player.id, 'feed'), /đầy/, 'a full pet is not fed');
    await tirePet(tx, { userId: player.id, opponentId: other.id, questionId, subjectId, uses: 3 });
    assert.equal((await pets.getPetEnergy(player.id)).value, 25);
    await assert.rejects(pets.carePet(player.id, 'feed'), /10 Xu/, 'feeding needs coins');

    await mutateCoinsInTransaction(tx, player.id, 25, 'ADMIN_ADJUSTMENT', { note: 'pet energy fixture' });
    const fed = await pets.carePet(player.id, 'feed');
    assert.equal(fed.coin_balance, 15);
    assert.equal(fed.energy.value, 65);
    assert.equal(fed.gained, rules.ENERGY_FEED_GAIN);

    for (let index = 1; index <= rules.STROKES_PER_DAY; index++) {
      const stroked = await pets.carePet(player.id, 'pet');
      assert.equal(stroked.energy.value, Math.min(100, 65 + index * rules.ENERGY_STROKE_GAIN));
      assert.equal(stroked.energy.strokes_left, rules.STROKES_PER_DAY - index);
      assert.equal(stroked.coin_balance, 15, 'stroking is free');
    }
    await assert.rejects(pets.carePet(player.id, 'pet'), /3 lần/);
    assert.equal((await pets.getPetEnergy(player.id)).value, 95);
    assert.equal((await auth.getCurrentUser(player.id)).pet_energy.value, 95, '/me carries the energy');
  });
});

test('the arena pet skill costs energy and is refused when the pet is tired', async () => {
  await withRolledBackDatabase(async tx => {
    const { subjectId, questionId, players: [first, second, third] } = await seedSubject(tx, randomUUID(), 10);
    const match = await arena.createMatch(first.id, second.id, subjectId, 'CASUAL', 10);
    const used = await arena.usePetSkill(match.id, first.id, 1);
    assert.equal(used.energy.value, 100 - rules.ENERGY_SKILL_COST);
    const replay = await arena.usePetSkill(match.id, first.id, 1);
    assert.equal(replay.replayed, true);
    assert.equal((await pets.getPetEnergy(first.id)).value, 100 - rules.ENERGY_SKILL_COST, 'a replay costs nothing');

    await tirePet(tx, { userId: second.id, opponentId: first.id, questionId, subjectId, uses: 4 });
    await assert.rejects(arena.usePetSkill(match.id, second.id, 1), /Pet đã mệt/);
    const state = await arena.getMatchState(match.id, second.id);
    assert.equal(state.pet_skills.filter(entry => entry.user_id === second.id).length, 0, 'nothing recorded when refused');
    assert.equal((await pets.getPetEnergy(second.id)).value, 0);

    // Energy that has refilled over time counts: empty 5 hours ago means 25 now.
    await tirePet(tx, { userId: third.id, opponentId: first.id, questionId, subjectId, uses: 4, hoursAgo: 5 });
    const other = await arena.createMatch(third.id, first.id, subjectId, 'CASUAL', 10);
    const helped = await arena.usePetSkill(other.id, third.id, 1);
    assert.equal(helped.energy.value, 0);
  });
});
