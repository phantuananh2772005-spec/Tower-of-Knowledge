// Lật Thẻ Trí Nhớ: boards from enrolled questions, server-side pair checks, capped daily rewards.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const db = require('../database/db');
const auth = require('../services/auth.service');
const adminContent = require('../services/admin-content.service');
const memory = require('../services/memory-cards.service');

after(() => db.close());

const discardFixtures = new Error('Rollback memory card fixtures');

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
        const name = 'memory_test_' + (++savepoint);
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


test('board pairs keep every text unique and skip overlong cards', () => {
  const board = memory.buildBoard([
    { type: 'MATCHING', payload: { pairs: [{ left: 'PK', right: 'Khóa chính' }, { left: 'FK', right: 'Khóa ngoại' }] } },
    { type: 'FILL_BLANK', payload: { sentence_template: 'Lệnh {blank} xóa bảng.', blank_answer: 'DROP' } },
    { type: 'MULTIPLE_CHOICE', stem: 'Khóa chính là gì?', options: [{ text: 'PK', is_correct: true }] },
    { type: 'MULTIPLE_CHOICE', stem: 'x'.repeat(200), options: [{ text: 'Dài', is_correct: true }] },
    { type: 'MULTIPLE_CHOICE', stem: 'Lệnh tạo bảng?', options: [{ text: 'CREATE TABLE', is_correct: true }] }
  ], 10);
  const texts = board.flatMap(pair => [pair.front, pair.back].map(text => text.toLowerCase()));
  assert.equal(new Set(texts).size, texts.length);
  assert.ok(board.some(pair => pair.front === 'Lệnh _____ xóa bảng.' && pair.back === 'DROP'));
  assert.ok(!board.some(pair => pair.front.length > 140));
  assert.ok(!board.some(pair => pair.front === 'Khóa chính là gì?'), 'PK is already on the board');
  assert.equal(board.length, 4);
});

test('a game is checked on the server and only rewarded a few times a day', async () => {
  const tag = randomUUID().slice(0, 8);
  await withRolledBackDatabase(async tx => {
    const subject = await adminContent.createCourse({ slug: 'memory-' + tag, name: 'Môn lật thẻ' });
    const chapter = await adminContent.createChapter({ subject_id: subject.id, title: 'Chương' });
    const milestone = await adminContent.createCheckpoint({ chapter_id: chapter.id, title: 'Mốc' });
    for (let index = 1; index <= 8; index++) {
      await adminContent.createQuestion({
        milestone_id: milestone.id, stem: 'Câu hỏi số ' + index, explanation: 'Giải',
        options: ['Sai ' + index, 'Đáp án ' + index, 'Không ' + index, 'Chưa ' + index]
          .map((text, position) => ({ position, text, is_correct: position === 1 }))
      });
    }
    await tx.execute('SET CONSTRAINTS ALL IMMEDIATE');
    const learner = await auth.register({ username: 'memory_' + tag, password: 'nebulasky' });
    const outsider = await auth.register({ username: 'memory_x_' + tag, password: 'nebulasky' });
    await tx.execute('INSERT INTO enrollments (user_id, subject_id) VALUES ($1, $2)', [learner.user.id, subject.id]);

    await assert.rejects(memory.startGame(outsider.user.id, { pair_count: 6 }), /đăng ký một môn/);
    await assert.rejects(memory.startGame(learner.user.id, { pair_count: 7 }), /6, 8 hoặc 10/);
    const options = await memory.getOptions(learner.user.id);
    assert.equal(options.subjects.length, 1);
    assert.equal(options.rewards_left, 5);

    const play = async (careful) => {
      const game = await memory.startGame(learner.user.id, { pair_count: 6, subject_id: subject.id });
      assert.equal(game.pair_count, 6);
      assert.equal(game.cards.length, 12);
      assert.ok(game.cards.every(card => !('pair' in card)), 'the pairing key stays on the server');
      await assert.rejects(memory.finishGame(learner.user.id, { game_id: game.game_id }), /chưa lật hết/);
      // The test peeks at the server key to play; a wrong guess first costs a move.
      const key = memory._games.get(game.game_id).cards;
      const byPair = new Map();
      for (const card of key) byPair.set(card.pair, [...(byPair.get(card.pair) || []), card.id]);
      const groups = [...byPair.values()];
      if (!careful) {
        const miss = await memory.flipPair(learner.user.id, { game_id: game.game_id, first: groups[0][0], second: groups[1][0] });
        assert.equal(miss.match, false);
      }
      for (const [first, second] of groups) {
        const result = await memory.flipPair(learner.user.id, { game_id: game.game_id, first, second });
        assert.equal(result.match, true);
      }
      assert.throws(() => memory.flipPair(outsider.user.id, { game_id: game.game_id, first: groups[0][0], second: groups[0][1] }), /hết hạn/);
      return memory.finishGame(learner.user.id, { game_id: game.game_id });
    };

    const perfect = await play(true);
    assert.equal(perfect.moves, 6);
    assert.equal(perfect.sharp, true);
    assert.equal(perfect.coins_awarded, 9);
    assert.equal(perfect.rewards_left, 4);
    const sloppy = await play(false);
    assert.equal(sloppy.moves, 7);
    assert.equal(sloppy.coins_awarded, 9);
    for (let run = 0; run < 3; run++) await play(true);
    const unpaid = await play(true);
    assert.equal(unpaid.coins_awarded, 0);
    assert.equal(unpaid.xp_awarded, 0);
    const ledger = await tx.queryOne(
      "SELECT count(*)::int AS paid, sum(delta)::int AS coins FROM coin_ledger WHERE user_id = $1 AND kind = 'MEMORY_GAME_REWARD'",
      [learner.user.id]
    );
    assert.deepEqual(ledger, { paid: 5, coins: 45 });
    const runs = await tx.queryOne('SELECT count(*)::int AS runs FROM memory_game_runs WHERE user_id = $1', [learner.user.id]);
    assert.equal(runs.runs, 6);
  });
});
