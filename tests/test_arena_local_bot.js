// Matches against the bot played on the player's screen: one request at the end, replayed exactly by the server.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const db = require('../database/db');
const auth = require('../services/auth.service');
const arena = require('../services/arena.service');
const ArenaBot = require('../public/js/arena-bot');

after(() => db.close());
// Played instantly here; the pace check has its own test below.
arena.localPracticePace.factor = 0;

const discardFixtures = new Error('Rollback local bot fixtures');

async function withRolledBackDatabase(work) {
  await db.verifyRuntime();
  const original = { ...db };
  let savepoints = 0;
  await assert.rejects(original.transaction(async tx => {
    Object.assign(db, tx, {
      async transaction(operation) {
        const name = 'local_bot_test_' + (++savepoints);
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
    ['localbot-' + tag]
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
      username: 'lb-' + name + '-' + tag, email: 'lb-' + name + '-' + tag + '@example.test',
      display_name: 'Người đấu', password_hash: 'fixture-password-hash'
    }));
  }
  return { subjectId: subject.id, players };
}


// Plays a match the way the battle screen does: the bot moves from the seeded sequence, the player answers
// right on `rightRounds`. Returns what the screen shows (HP) and the answers it sends at the end.
function playOnScreen(match, { rightRounds, answerMs = 3000, stopAfter = Infinity, helpedRound = null }) {
  const ticket = match.local_bot;
  const next = ArenaBot.rng(ticket.seed);
  let my = match.initial_hp;
  let op = match.initial_hp;
  let combo = 0;
  const turns = [];
  for (const round of match.rounds) {
    if (my <= 0 || op <= 0 || round.round_no > stopAfter) break;
    const move = ArenaBot.turn({ variantId: ticket.variant, next, type: round.type, stem: round.stem, myHp: my, botHp: op, userCombo: combo });
    const right = rightRounds.includes(round.round_no);
    const wrong = round.options.find(option => option.position !== round.key.correct_option_position).position;
    turns.push({ round_no: round.round_no, answer_ms: answerMs,
      selected_option_position: right ? round.key.correct_option_position : wrong });
    const fast = answerMs <= 5000 && helpedRound !== round.round_no;
    op -= right ? 12 + (fast ? 3 : 0) : 0;
    my -= move.correct ? 12 + (move.ms <= 5000 ? 3 : 0) : 0;
    combo = right ? combo + 1 : 0;
  }
  return { my: Math.max(0, my), op: Math.max(0, op), turns };
}

async function setup(tx, tag, variant = 'normal', rounds = 10) {
  const { subjectId, players } = await seedSubject(tx, tag, 12);
  const bot = await tx.queryOne("SELECT id FROM users WHERE role = 'SYSTEM' AND disabled_at IS NULL ORDER BY username LIMIT 1");
  const match = await arena.createMatch(players[0].id, bot.id, subjectId, 'PRACTICE', rounds, { botVariant: variant });
  return { match, player: players[0], bot };
}

test('the server replays a bot match and gets the same HP and winner as the screen', async () => {
  await withRolledBackDatabase(async tx => {
    for (const [index, variant] of Object.keys(ArenaBot.VARIANTS).entries()) {
      const { match, player } = await setup(tx, 'replay' + index, variant);
      assert.equal(match.local_bot.variant, variant);
      assert.equal(match.initial_hp, ArenaBot.VARIANTS[variant].hp ?? 100);
      const screen = playOnScreen(match, { rightRounds: [1, 2, 4, 5, 7, 8, 9, 10] });
      const settled = await arena.settleLocalPractice(match.id, player.id,
        { variant, token: match.local_bot.token, turns: screen.turns });
      assert.equal(settled.status, 'FINISHED');
      const me = settled.players.find(p => p.user_id === player.id);
      const bot = settled.players.find(p => p.user_id !== player.id);
      assert.equal(me.hp, screen.my, variant + ': player HP matches the screen');
      assert.equal(bot.hp, screen.op, variant + ': bot HP matches the screen');
      const expected = screen.my <= 0 && screen.op <= 0 ? 'DRAW' : screen.op <= 0 ? 'WIN' : screen.my <= 0 ? 'LOSE'
        : screen.my > screen.op ? 'WIN' : screen.my < screen.op ? 'LOSE' : me.result;
      assert.equal(me.result, expected, variant + ': result');
      assert.ok(settled.turns.length >= 2);
      // Sending it again (lost reply) returns the same finished match.
      const again = await arena.settleLocalPractice(match.id, player.id,
        { variant, token: match.local_bot.token, turns: screen.turns });
      assert.equal(again.players.find(p => p.user_id === player.id).hp, me.hp);
    }
  });
});

test('sudden death ends at the knockout and only needs the rounds played', async () => {
  await withRolledBackDatabase(async tx => {
    const { match, player } = await setup(tx, 'sudden', 'sudden');
    const screen = playOnScreen(match, { rightRounds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
    assert.ok(screen.turns.length <= 3, 'three fast hits knock out 36 HP');
    const settled = await arena.settleLocalPractice(match.id, player.id,
      { variant: 'sudden', token: match.local_bot.token, turns: screen.turns });
    assert.ok(['KNOCKOUT', 'DRAW'].includes(settled.finish_reason), 'a knockout (or both at once)');
    assert.equal(settled.players.find(p => p.user_id === player.id).hp, screen.my);
  });
});

test('a forged ticket, a different variant or an impossible pace is refused', async () => {
  await withRolledBackDatabase(async tx => {
    const { match, player } = await setup(tx, 'forged');
    const screen = playOnScreen(match, { rightRounds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
    await assert.rejects(arena.settleLocalPractice(match.id, player.id,
      { variant: 'normal', token: '0'.repeat(32), turns: screen.turns }), /Vé trận đấu/);
    await assert.rejects(arena.settleLocalPractice(match.id, player.id,
      { variant: 'easy', token: match.local_bot.token, turns: screen.turns }), /Vé trận đấu/);
    await assert.rejects(arena.settleLocalPractice(match.id, player.id,
      { variant: 'normal', token: match.local_bot.token, turns: screen.turns.slice(0, 4) }), /Thiếu câu trả lời/);
    arena.localPracticePace.factor = 0.8;
    try {
      await assert.rejects(arena.settleLocalPractice(match.id, player.id,
        { variant: 'normal', token: match.local_bot.token, turns: screen.turns }), /nhanh như vậy/);
    } finally {
      arena.localPracticePace.factor = 0;
    }
  });
});

test('surrender keeps the answers played so far and gives the win to the bot', async () => {
  await withRolledBackDatabase(async tx => {
    const { match, player } = await setup(tx, 'surrender');
    const screen = playOnScreen(match, { rightRounds: [1, 2, 3], stopAfter: 3 });
    const settled = await arena.settleLocalPractice(match.id, player.id,
      { variant: 'normal', token: match.local_bot.token, turns: screen.turns, surrender: true });
    assert.equal(settled.finish_reason, 'FORFEIT');
    assert.equal(settled.players.find(p => p.user_id === player.id).result, 'LOSE');
    assert.equal(settled.turns.filter(turn => turn.user_id === player.id).length, 3);
  });
});

test('a pet skill works mid-match with nothing saved yet, and that round earns no fast bonus', async () => {
  await withRolledBackDatabase(async tx => {
    const { match, player } = await setup(tx, 'petskill');
    const pet = await tx.queryOne('SELECT id FROM pets ORDER BY id LIMIT 1');
    await tx.execute('INSERT INTO user_pets (user_id, pet_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [player.id, pet.id]);
    await tx.execute('UPDATE users SET equipped_pet_id = $2 WHERE id = $1', [player.id, pet.id]);
    const used = await arena.usePetSkill(match.id, player.id, 3);
    assert.equal(used.round_no, 3);
    const screen = playOnScreen(match, { rightRounds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], helpedRound: 3 });
    const settled = await arena.settleLocalPractice(match.id, player.id,
      { variant: 'normal', token: match.local_bot.token, turns: screen.turns });
    assert.equal(settled.players.find(p => p.user_id !== player.id).hp, screen.op);
    assert.equal(settled.turns.find(turn => turn.round_no === 3 && turn.user_id === player.id).damage, 12);
  });
});

test('matches from the queue and other modes still refuse a bot variant', async () => {
  await withRolledBackDatabase(async tx => {
    const { subjectId, players } = await seedSubject(tx, 'modes', 12);
    await assert.rejects(arena.createMatch(players[0].id, players[1].id, subjectId, 'RANKED', 10, { botVariant: 'easy' }), /Kiểu đấu/);
    const bot = await tx.queryOne("SELECT id FROM users WHERE role = 'SYSTEM' LIMIT 1");
    await assert.rejects(arena.createMatch(players[0].id, bot.id, subjectId, 'PRACTICE', 10, { botVariant: 'nope' }), /Kiểu đấu/);
    const classic = await arena.createMatch(players[0].id, bot.id, subjectId, 'PRACTICE', 10);
    assert.equal(classic.local_bot, undefined, 'older pages keep the server-side bot');
  });
});

test('a random bot style is one of the five, and is marked so the screen does not name it', async () => {
  await withRolledBackDatabase(async tx => {
    const { subjectId, players } = await seedSubject(tx, 'random', 12);
    const bot = await tx.queryOne("SELECT id FROM users WHERE role = 'SYSTEM' LIMIT 1");
    const match = await arena.createMatch(players[0].id, bot.id, subjectId, 'PRACTICE', 10, { botVariant: 'random' });
    assert.ok(ArenaBot.VARIANTS[match.local_bot.variant]);
    assert.equal(match.local_bot.hidden, true);
    const screen = playOnScreen(match, { rightRounds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
    const settled = await arena.settleLocalPractice(match.id, players[0].id,
      { variant: match.local_bot.variant, token: match.local_bot.token, turns: screen.turns });
    assert.equal(settled.players.find(p => p.user_id === players[0].id).hp, screen.my);
    const chosen = await arena.createMatch(players[1].id, bot.id, subjectId, 'PRACTICE', 10, { botVariant: 'hard' });
    assert.equal(chosen.local_bot.hidden, false);
  });
});

test('questions with a diagram or a long stem get extra reading time', () => {
  const short = 'Actor là gì?';
  assert.equal(ArenaBot.roundSeconds('MULTIPLE_CHOICE', short), 10);
  assert.equal(ArenaBot.roundSeconds('MULTIPLE_CHOICE', short + '\n![Hình](/assets/learn/uml/par.svg)'), 20);
  assert.equal(ArenaBot.roundSeconds('MATCHING', 'a'.repeat(110)), 20);
  assert.equal(ArenaBot.roundSeconds('MULTIPLE_CHOICE', 'a'.repeat(900)), 18);
  assert.equal(ArenaBot.roundMs('MULTIPLE_CHOICE', 'blitz', short), 6000);
});
