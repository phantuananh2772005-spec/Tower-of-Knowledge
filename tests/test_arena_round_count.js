// Players pick how many questions a match has; HP scales with that count and ranked pairs only equal counts.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { after, test } = require('node:test');
const { Server } = require('socket.io');
const { io: connect } = require('socket.io-client');
const db = require('../database/db');
const auth = require('../services/auth.service');
const arena = require('../services/arena.service');
const { initArenaSocket } = require('../sockets/arena.socket');

after(() => db.close());

const discardFixtures = new Error('Rollback arena round count fixtures');

async function withRolledBackDatabase(work) {
  await db.verifyRuntime();
  const original = { ...db };
  let savepoints = 0;
  await assert.rejects(original.transaction(async tx => {
    Object.assign(db, tx, {
      async transaction(operation) {
        const name = 'round_count_test_' + (++savepoints);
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
    ['rounds-' + tag]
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
      username: 'rc-' + name + '-' + tag, email: 'rc-' + name + '-' + tag + '@example.test',
      display_name: 'Người đấu', password_hash: 'fixture-password-hash'
    }));
  }
  return { subjectId: subject.id, players };
}

test('round counts: ranked offers 10/20/30, other modes 5..30, default 10', () => {
  assert.equal(arena.normalizeRoundCount('RANKED', undefined), 10);
  assert.equal(arena.normalizeRoundCount('RANKED', 20), 20);
  assert.throws(() => arena.normalizeRoundCount('RANKED', 15));
  assert.equal(arena.normalizeRoundCount('CASUAL', 5), 5);
  assert.equal(arena.normalizeRoundCount('PRACTICE', 30), 30);
  assert.throws(() => arena.normalizeRoundCount('CASUAL', 4));
  assert.throws(() => arena.normalizeRoundCount('CASUAL', 31));
  assert.throws(() => arena.normalizeRoundCount('CASUAL', '10'));
});

test('a 20-question match opens 20 rounds with 200 HP; a short subject plays what it has at the chosen HP', async () => {
  await withRolledBackDatabase(async tx => {
    const { subjectId, players } = await seedSubject(tx, randomUUID(), 25);
    const long = await arena.createMatch(players[0].id, players[1].id, subjectId, 'CASUAL', 20);
    assert.equal(long.round_count, 20);
    assert.equal(long.initial_hp, 200);
    assert.equal(long.rounds.length, 20);
    assert.deepEqual(long.players.map(player => player.max_hp), [200, 200]);

    const capped = await arena.createMatch(players[0].id, players[2].id, subjectId, 'CASUAL', 30);
    assert.equal(capped.round_count, 25);
    assert.equal(capped.initial_hp, 300);

    const classic = await arena.createMatch(players[1].id, players[2].id, subjectId, 'CASUAL');
    assert.equal(classic.round_count, 10);
    assert.equal(classic.initial_hp, 100);

    await assert.rejects(arena.createMatch(players[0].id, players[1].id, subjectId, 'RANKED', 15));
  });
});

test('ranked queue pairs only players who picked the same question count', { timeout: 30000 }, async () => {
  await withRolledBackDatabase(async tx => {
    const { subjectId, players } = await seedSubject(tx, randomUUID(), 25);
    const server = createServer();
    const io = new Server(server);
    initArenaSocket(io);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    const clients = [];
    const open = async player => {
      const client = connect(origin, { auth: { token: auth.generateToken(player) }, transports: ['websocket'], reconnection: false });
      clients.push(client);
      await once(client, 'connect');
      return client;
    };
    try {
      const [ten, twenty, alsoTwenty] = await Promise.all(players.map(open));
      const waitingTen = once(ten, 'queue_waiting', { signal: AbortSignal.timeout(5000) });
      ten.emit('join_queue', { subject_id: subjectId, round_count: 10 });
      await waitingTen;
      const waitingTwenty = once(twenty, 'queue_waiting', { signal: AbortSignal.timeout(5000) });
      twenty.emit('join_queue', { subject_id: subjectId, round_count: 20 });
      await waitingTwenty;

      const found = once(twenty, 'match_found', { signal: AbortSignal.timeout(10000) });
      alsoTwenty.emit('join_queue', { subject_id: subjectId, round_count: 20 });
      const [payload] = await found;
      const match = payload.match || payload;
      assert.equal(match.mode, 'RANKED');
      assert.equal(match.round_count, 20);
      const ids = match.players.map(player => player.user_id).sort();
      assert.deepEqual(ids, [players[1].id, players[2].id].sort());
    } finally {
      for (const client of clients) client.close();
      await new Promise(resolve => io.close(resolve));
    }
  });
});
