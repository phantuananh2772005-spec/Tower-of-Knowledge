// Lật Thẻ Trí Nhớ: lật hai thẻ để tìm cặp. Cặp thẻ lấy từ câu hỏi của các môn đã đăng ký, ưu tiên mốc đã học tới.
// Trình duyệt chỉ nhận chữ trên thẻ, không nhận cặp nào đi với cặp nào, nên không xem trước đáp án được.
const { randomInt, randomUUID } = require('node:crypto');
const db = require('../database/db');
const { awardRepeatXpInTransaction } = require('./economy.service');
const { mutateCoinsInTransaction } = require('./wallet.service');

// Bàn 6, 8 hoặc 10 cặp; mỗi ngày 5 ván đầu có thưởng; bàn chơi giữ trong bộ nhớ máy chủ tối đa 1 giờ.
const PAIR_COUNTS = [6, 8, 10];
const REWARDED_RUNS_PER_DAY = 5;
const MAX_MOVES = 200;
const GAME_TTL_MS = 60 * 60 * 1000;
const MAX_GAMES = 2000;
const FRONT_LIMIT = 140;
const BACK_LIMIT = 90;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const games = new Map();

function shuffle(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

// Gộp khoảng trắng thừa trong chữ của thẻ.
const clean = text => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '');
// Chữ quá dài thì không nằm vừa trên thẻ.
const fits = (front, back) => front && back && front.length <= FRONT_LIMIT && back.length <= BACK_LIMIT;

// Đổi một câu hỏi thành cặp thẻ: câu nối cho tối đa hai cặp, câu điền từ và trắc nghiệm cho một cặp.
function pairsOf(question) {
  if (question.type === 'MATCHING') {
    return shuffle(question.payload.pairs).slice(0, 2)
      .map(pair => ({ front: clean(pair.left), back: clean(pair.right) }));
  }
  if (question.type === 'FILL_BLANK') {
    return [{ front: clean(question.payload.sentence_template).replace('{blank}', '_____'), back: clean(question.payload.blank_answer) }];
  }
  // Đề có hình thì không ghép được thành thẻ chữ.
  if (question.stem.includes('](/assets/')) return [];
  const correct = (question.options || []).find(option => option.is_correct);
  return [{ front: clean(question.stem), back: clean(correct?.text) }];
}

// Lấy đủ số cặp, bỏ qua cặp trùng chữ với cặp đã có để không có hai đáp án đúng.
function buildBoard(questions, pairCount) {
  const used = new Set();
  const pairs = [];
  for (const question of questions) {
    for (const pair of pairsOf(question)) {
      const keys = [pair.front.toLowerCase(), pair.back.toLowerCase()];
      if (!fits(pair.front, pair.back) || keys[0] === keys[1] || keys.some(key => used.has(key))) continue;
      keys.forEach(key => used.add(key));
      pairs.push({ ...pair, type: question.type });
      if (pairs.length === pairCount) return pairs;
    }
  }
  return pairs;
}

// Câu hỏi của các môn đã đăng ký, kèm đã học tới mốc đó chưa.
function enrolledQuestions(connection, userId, subjectId) {
  return connection.query(`
    SELECT q.id, q.subject_id, q.type, q.stem, q.payload, q.options,
           EXISTS (SELECT 1 FROM milestone_progress mp WHERE mp.user_id = $1 AND mp.milestone_id = q.milestone_id) AS reached
    FROM v_question_bank q
    JOIN enrollments e ON e.subject_id = q.subject_id AND e.user_id = $1
    WHERE q.is_active AND q.type IN ('MATCHING', 'FILL_BLANK', 'MULTIPLE_CHOICE')
      AND ($2::uuid IS NULL OR q.subject_id = $2)
  `, [userId, subjectId]);
}

// Ngày theo giờ Việt Nam.
function vietnamDay(connection) {
  return connection.queryOne("SELECT (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS day");
}

// Hôm nay còn bao nhiêu ván được thưởng.
async function rewardsLeft(connection, userId, day) {
  const { count } = await connection.queryOne(
    'SELECT count(*)::int AS count FROM memory_game_runs WHERE user_id = $1 AND play_date = $2::date AND coins_awarded > 0',
    [userId, day]
  );
  return Math.max(0, REWARDED_RUNS_PER_DAY - count);
}

// Các lựa chọn trước khi chơi: môn, cỡ bàn, số ván còn thưởng.
async function getOptions(userId) {
  const rows = await db.query(`
    SELECT s.id, s.name, count(q.id)::int AS question_count
    FROM enrollments e JOIN subjects s ON s.id = e.subject_id AND s.status = 'ACTIVE'
    LEFT JOIN v_question_bank q ON q.subject_id = s.id AND q.is_active
      AND q.type IN ('MATCHING', 'FILL_BLANK', 'MULTIPLE_CHOICE')
    WHERE e.user_id = $1 GROUP BY s.id, s.name, s.sort_order ORDER BY s.sort_order, s.name
  `, [userId]);
  const { day } = await vietnamDay(db);
  return {
    pair_counts: PAIR_COUNTS,
    subjects: rows.filter(row => row.question_count > 0),
    rewards_left: await rewardsLeft(db, userId, day),
    rewarded_runs_per_day: REWARDED_RUNS_PER_DAY
  };
}

// Bỏ các ván quá hạn khỏi bộ nhớ.
function expireGames(now = Date.now()) {
  for (const [id, game] of games) if (game.expires <= now) games.delete(id);
}

// Tạo ván mới: chọn cặp, xáo thẻ. Mỗi người chỉ giữ một ván, mở ván mới thì ván cũ mất.
async function startGame(userId, { subject_id = null, pair_count } = {}) {
  if (!PAIR_COUNTS.includes(pair_count)) throw new Error('Bàn chơi chỉ có 6, 8 hoặc 10 cặp thẻ.');
  if (subject_id !== null && (typeof subject_id !== 'string' || !UUID.test(subject_id))) throw new Error('Môn học không hợp lệ.');
  const questions = await enrolledQuestions(db, userId, subject_id);
  if (!questions.length) throw new Error('Hãy đăng ký một môn có câu hỏi để chơi Lật Thẻ.');
  const ordered = [...shuffle(questions.filter(q => q.reached)), ...shuffle(questions.filter(q => !q.reached))];
  const pairs = buildBoard(ordered, pair_count);
  if (pairs.length < 3) throw new Error('Môn này chưa đủ câu hỏi để tạo bàn lật thẻ.');

  expireGames();
  for (const [id, game] of games) if (game.userId === userId) games.delete(id);
  if (games.size >= MAX_GAMES) throw new Error('Phòng chơi đang bận. Hãy thử lại sau.');
  const cards = shuffle(pairs.flatMap((pair, index) => [
    { id: randomUUID().slice(0, 8), pair: index, text: pair.front, side: 'FRONT', type: pair.type },
    { id: randomUUID().slice(0, 8), pair: index, text: pair.back, side: 'BACK', type: pair.type }
  ]));
  const id = randomUUID();
  const now = Date.now();
  games.set(id, {
    userId, subjectId: subject_id, cards, found: new Set(), moves: 0, startedAt: now, expires: now + GAME_TTL_MS
  });
  return {
    game_id: id,
    pair_count: pairs.length,
    reached_count: Math.min(pairs.length, questions.filter(q => q.reached).length),
    cards: cards.map(({ id: cardId, text, side }) => ({ id: cardId, text, side }))
  };
}

// Ván phải còn hạn và đúng là của người này.
function ownGame(userId, gameId) {
  const game = typeof gameId === 'string' ? games.get(gameId) : null;
  if (!game || game.userId !== userId || game.expires <= Date.now()) throw new Error('Ván lật thẻ đã hết hạn. Hãy mở ván mới.');
  return game;
}

// Lật hai thẻ: máy chủ cho biết có khớp không và đếm số lượt.
function flipPair(userId, { game_id, first, second } = {}) {
  const game = ownGame(userId, game_id);
  const a = game.cards.find(card => card.id === first);
  const b = game.cards.find(card => card.id === second);
  if (!a || !b || a === b) throw new Error('Hai thẻ không hợp lệ.');
  if (game.found.has(a.pair) || game.found.has(b.pair)) throw new Error('Thẻ này đã được ghép.');
  if (game.found.size === game.cards.length / 2) throw new Error('Ván đã hoàn thành.');
  if (game.moves >= MAX_MOVES) throw new Error('Ván đã quá số lượt cho phép. Hãy mở ván mới.');
  game.moves++;
  const match = a.pair === b.pair;
  if (match) game.found.add(a.pair);
  return { match, moves: game.moves, pairs_found: game.found.size, done: game.found.size === game.cards.length / 2 };
}

// Kết thúc khi đã tìm đủ cặp: mỗi cặp 1 Xu và 3 EXP; lật ít lượt (không quá 1,5 lần số cặp) được thêm Xu.
async function finishGame(userId, { game_id } = {}) {
  const game = ownGame(userId, game_id);
  const pairCount = game.cards.length / 2;
  if (game.found.size !== pairCount) throw new Error('Bạn chưa lật hết các cặp thẻ.');
  games.delete(game_id);
  const durationSeconds = Math.round((Date.now() - game.startedAt) / 1000);
  const sharp = game.moves <= Math.ceil(pairCount * 1.5);
  return db.transaction(async tx => {
    await tx.queryOne('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const { day } = await vietnamDay(tx);
    const left = await rewardsLeft(tx, userId, day);
    let coins = 0;
    let xp = 0;
    if (left > 0) {
      coins = pairCount + (sharp ? Math.ceil(pairCount / 2) : 0);
      await mutateCoinsInTransaction(tx, userId, coins, 'MEMORY_GAME_REWARD', { note: 'Thưởng Lật Thẻ Trí Nhớ' });
      xp = (await awardRepeatXpInTransaction(tx, userId, pairCount * 3, { kind: 'MEMORY_GAME_REWARD' })).xp_awarded;
    }
    await tx.execute(
      'INSERT INTO memory_game_runs (id, user_id, subject_id, play_date, pair_count, moves, duration_seconds,'
        + ' coins_awarded, xp_awarded, finished_at) VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, clock_timestamp())',
      [game_id, userId, game.subjectId, day, pairCount, game.moves, durationSeconds, coins, xp]
    );
    return {
      pair_count: pairCount, moves: game.moves, duration_seconds: durationSeconds, sharp,
      coins_awarded: coins, xp_awarded: xp, rewards_left: Math.max(0, left - (coins > 0 ? 1 : 0))
    };
  });
}

module.exports = { PAIR_COUNTS, buildBoard, getOptions, startGame, flipPair, finishGame, _games: games };
