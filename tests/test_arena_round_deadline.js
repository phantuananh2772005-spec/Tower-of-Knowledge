// Round deadlines and dropped connections in the 1v1 arena.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { after, test } = require('node:test');
const express = require('express');
const { Server } = require('socket.io');
const { io: connect } = require('socket.io-client');
const db = require('../database/db');
const auth = require('../services/auth.service');
const arena = require('../services/arena.service');
const arenaRoutes = require('../routes/arena.routes');
const { initArenaSocket } = require('../sockets/arena.socket');
const { responseFormatter } = require('../middlewares/response.middleware');

after(() => db.close());

const discardFixtures = new Error('Rollback arena deadline fixtures');

async function withRolledBackDatabase(work) {
  await db.verifyRuntime();
  const original = { ...db };
  let savepoints = 0;
  await assert.rejects(original.transaction(async tx => {
    Object.assign(db, tx, {
      async transaction(operation) {
        const name = 'deadline_test_' + (++savepoints);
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

async function seedMatch(tx, tag) {
  const subject = await tx.queryOne(
    "INSERT INTO subjects (slug, name, sort_order, status) VALUES ($1, 'Deadline test', 99, 'ACTIVE') RETURNING id",
    ['deadline-' + tag]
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
  const question = await tx.queryOne(
    "INSERT INTO questions (milestone_id, type, bloom_level, step_no, difficulty, stem, explanation, status)"
      + " VALUES ($1, 'MULTIPLE_CHOICE', 'REMEMBER', 1, 1, 'Đề', 'Giải', 'ACTIVE') RETURNING id",
    [milestone.id]
  );
  await tx.execute(
    "INSERT INTO question_options (question_id, position, text, is_correct) VALUES"
      + " ($1, 0, 'a', false), ($1, 1, 'b', false), ($1, 2, 'đúng', true), ($1, 3, 'c', false)",
    [question.id]
  );
  const players = [];
  for (const name of ['first', 'second']) {
    players.push(await auth.createAccount(tx, {
      username: 'dl-' + name + '-' + tag, email: 'dl-' + name + '-' + tag + '@example.test',
      display_name: 'Người đấu', password_hash: 'fixture-password-hash'
    }));
  }
  const match = await arena.createMatch(players[0].id, players[1].id, subject.id, 'CASUAL');
  return { match, players };
}

// Round 1 of a multiple-choice question closes 2.2s intro + 10s timer + 5s grace after the match starts.
const pastRoundOneDeadline = () => new Promise(resolve => setTimeout(resolve, 17600));

test('an answer after the round deadline deals no damage', { timeout: 30000 }, async () => {
  await withRolledBackDatabase(async tx => {
    const { match, players } = await seedMatch(tx, randomUUID());
    await pastRoundOneDeadline();
    const late = await arena.submitTurnAnswer({
      match_id: match.id, user_id: players[0].id, round_no: 1, selected_option_position: 2
    });
    assert.equal(late.is_correct, false);
    assert.equal(late.damage, 0);
  });
});

test('conclude closes an overdue round as a timeout for the player who never answered', { timeout: 30000 }, async () => {
  await withRolledBackDatabase(async tx => {
    const { match, players } = await seedMatch(tx, randomUUID());
    const hit = await arena.submitTurnAnswer({
      match_id: match.id, user_id: players[0].id, round_no: 1, selected_option_position: 2
    });
    assert.equal(hit.is_correct, true);

    const early = await arena.concludeIfResolved(match.id, players[0].id);
    assert.deepEqual(early.expired_turns, []);
    assert.equal(early.status, 'ACTIVE');

    await pastRoundOneDeadline();
    const closed = await arena.concludeIfResolved(match.id, players[0].id);
    assert.deepEqual(closed.expired_turns, [{ user_id: players[1].id, round_no: 1 }]);
    assert.equal(closed.status, 'FINISHED');
    assert.equal(closed.winner_id, players[0].id);
  });
});

test('a dropped socket can rejoin; only a lasting disconnect forfeits', { timeout: 60000 }, async () => {
  await withRolledBackDatabase(async tx => {
    const { match, players } = await seedMatch(tx, randomUUID());
    const [firstToken, secondToken] = players.map(player => auth.generateToken(player));
    const app = express();
    const server = createServer(app);
    const io = new Server(server);
    initArenaSocket(io);
    app.set('io', io);
    app.use(express.json(), responseFormatter);
    app.use('/api/arena', arenaRoutes);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    const clients = [];
    const open = async token => {
      const client = connect(origin, { auth: { token }, transports: ['websocket'], reconnection: false });
      clients.push(client);
      await once(client, 'connect');
      const reply = await client.timeout(5000).emitWithAck('join_match_room', { match_id: match.id });
      assert.equal(reply.ok, true, JSON.stringify(reply));
      return client;
    };
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    try {
      const first = await open(firstToken);
      const second = await open(secondToken);
      const notices = [];
      second.on('opponent_connection', notice => notices.push(notice));

      first.close();
      await wait(500);
      assert.equal(notices.at(-1)?.connected, false);
      const back = await open(firstToken);
      await wait(300);
      assert.equal(notices.at(-1)?.connected, true);
      await wait(16000);
      assert.equal((await arena.getMatchState(match.id)).status, 'ACTIVE');

      const ended = once(second, 'match_ended', { signal: AbortSignal.timeout(20000) });
      back.close();
      const [{ match: finished }] = await ended;
      assert.equal(finished.finish_reason, 'FORFEIT');
      assert.equal(finished.winner_id, players[1].id);
    } finally {
      for (const client of clients) client.close();
      await new Promise(resolve => io.close(resolve));
    }
  });
});
