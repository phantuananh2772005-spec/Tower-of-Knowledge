// Quick reactions in online matches: fixed IDs only, participants only, authenticated sender,
// a cooldown that also holds for concurrent packets, and nothing once the match has ended.
const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');
const { Server } = require('socket.io');
const { io: client } = require('socket.io-client');
const register = require('../sockets/match-reactions');

const MATCH = '11111111-2222-4333-8444-555555555555';
const ALICE = 'aaaaaaaa-0000-4000-8000-000000000001';
const BOB = 'bbbbbbbb-0000-4000-8000-000000000002';
const OUTSIDER = 'cccccccc-0000-4000-8000-000000000003';

test('reactions reach both players only, with the real sender and a cooldown', { timeout: 15000 }, async () => {
  const server = http.createServer();
  const io = new Server(server);
  const cooldowns = new Map();
  let status = 'ACTIVE';
  const sockets = [];
  const db = { query: async () => [{ status, user_id: ALICE }, { status, user_id: BOB }] };
  io.on('connection', socket => {
    socket.user = { id: socket.handshake.auth.testUser };
    register(io, socket, db, cooldowns);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    for (const id of [ALICE, BOB, OUTSIDER]) {
      const socket = client('http://127.0.0.1:' + server.address().port, { auth: { testUser: id }, reconnection: false });
      await new Promise(resolve => socket.once('connect', resolve));
      sockets.push(socket);
    }
    const [alice, bob, outsider] = sockets;
    const received = [[], [], []];
    sockets.forEach((socket, index) => socket.on('match_reaction', event => received[index].push(event)));
    const send = (socket, payload) => new Promise((resolve, reject) =>
      socket.timeout(1000).emit('match_reaction', payload, (error, value) => (error ? reject(error) : resolve(value))));

    assert.equal((await send(alice, { match_id: MATCH, reaction: 'hello', sender: BOB, text: 'untrusted' })).ok, true);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal(received[0].length, 1);
    assert.equal(received[1].length, 1);
    assert.equal(received[2].length, 0);
    assert.deepEqual(received[1][0], { match_id: MATCH, sender: ALICE, reaction: 'hello' });

    assert.equal((await send(alice, { match_id: MATCH, reaction: 'nice' })).reason, 'cooldown');
    assert.equal((await send(bob, { match_id: MATCH, reaction: '<script>' })).reason, 'invalid');
    assert.equal((await send(outsider, { match_id: MATCH, reaction: 'hello' })).reason, 'forbidden');
    status = 'FINISHED';
    assert.equal((await send(bob, { match_id: MATCH, reaction: 'wow' })).reason, 'ended');

    status = 'ACTIVE';
    cooldowns.delete(ALICE);
    const results = await Promise.all([
      send(alice, { match_id: MATCH, reaction: 'nice' }),
      send(alice, { match_id: MATCH, reaction: 'cheer' })
    ]);
    assert.equal(results.filter(result => result.ok).length, 1);
  } finally {
    sockets.forEach(socket => socket.disconnect());
    await new Promise(resolve => io.close(resolve));
  }
});
