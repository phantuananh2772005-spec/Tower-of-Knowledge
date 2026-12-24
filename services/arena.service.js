const db = require('../database/db');
const arenaRules = require('../public/js/arena-rules');
const { acquireArenaSeasonLock, syncArenaSeason } = require('./arena-season.service');
const { awardRepeatXpInTransaction } = require('./economy.service');
const petService = require('./pet.service');
const { formatPet } = petService;
const { answerFeedback, correctAnswer, gradeQuestion, pairMatches, presentQuestionWithKey } = require('./study-questions');
const { mutateCoinsInTransaction } = require('./wallet.service');
const { recordQuestionAnswer } = require('./question-stats');
const { createHmac, timingSafeEqual } = require('node:crypto');
const ArenaBot = require('../public/js/arena-bot');

const MAX_ROUNDS = 30;
const DEFAULT_ROUNDS = 10;
// Ranked players are only paired with others who picked the same length, so ranked offers fixed sizes.
const RANKED_ROUND_COUNTS = [10, 20, 30];
const MIN_FREE_ROUNDS = 5;
// HP grows with the match length so a full match keeps the same pace as the classic 10 rounds / 100 HP.
const hpForRounds = rounds => rounds * 10;

function normalizeRoundCount(mode, value) {
  if (value === undefined || value === null) return DEFAULT_ROUNDS;
  const allowed = mode === 'RANKED'
    ? RANKED_ROUND_COUNTS.includes(value)
    : Number.isInteger(value) && value >= MIN_FREE_ROUNDS && value <= MAX_ROUNDS;
  if (!allowed) throw new Error(mode === 'RANKED' ? 'Đấu hạng chỉ có 10, 20 hoặc 30 câu.' : 'Số câu phải từ 5 đến 30.');
  return value;
}
const MODES = ['RANKED', 'CASUAL', 'PRACTICE'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const answerFields = new Set([
  'match_id', 'user_id', 'round_no', 'selected_option_position', 'submitted_text', 'response', 'answer_ms'
]);
const MAX_ANSWER_MS = 60_000;
const matchColumns = 'id, subject_id, mode, status, started_at, finished_at, finish_reason, season_no, round_count, initial_hp';
// Seconds a player has to answer each round, by question type (the battle screen shows the same timer).
const ROUND_SECONDS = { MULTIPLE_CHOICE: 10, FILL_BLANK: 12, ORDERING: 16, MATCHING: 18 };
// Extra time for the intro animation on the client and network delay before a round counts as missed.
const ROUND_GRACE_SECONDS = 5;

const introSecondsFor = roundNo => (roundNo === 1 ? 2.2 : 0.6);
const roundDeadlineSeconds = question => (ROUND_SECONDS[question.type] ?? 10) + ROUND_GRACE_SECONDS;
const secondsBetween = (from, to) => (new Date(to).getTime() - new Date(from).getTime()) / 1000;

// Pet skill: once per match, on a round the player has not answered. The help depends on the question
// type, and a turn played with it earns no fast-answer bonus, so it rescues a hard round without
// turning into extra damage.
const PET_SKILLS = {
  MULTIPLE_CHOICE: { skill: 'ELIMINATE', name: 'Loại trừ', description: 'Bỏ đi 2 phương án sai' },
  FILL_BLANK: { skill: 'FILTER_WORDS', name: 'Lọc từ', description: 'Bỏ đi một nửa số từ sai' },
  MATCHING: { skill: 'REVEAL_PAIR', name: 'Ghép mồi', description: 'Ghép sẵn một cặp đúng' },
  ORDERING: { skill: 'REVEAL_FIRST', name: 'Mở đầu', description: 'Đặt sẵn thẻ đầu tiên' }
};

function sample(items, count, random = Math.random) {
  const pool = [...items];
  for (let index = pool.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return pool.slice(0, count);
}

function petSkillHint(question, random = Math.random) {
  const entry = PET_SKILLS[question.type];
  if (!entry) throw new Error('Dạng câu hỏi không hợp lệ.');
  const fold = text => String(text).trim().toLowerCase();
  let hint;
  if (question.type === 'MULTIPLE_CHOICE') {
    const wrong = sample(question.options.filter(option => !option.is_correct), 2, random);
    hint = { positions: wrong.map(option => option.position), texts: wrong.map(option => option.text) };
  } else if (question.type === 'FILL_BLANK') {
    const wrong = question.payload.options.filter(word => fold(word) !== fold(question.payload.blank_answer));
    hint = { words: sample(wrong, Math.max(1, Math.floor(wrong.length / 2)), random) };
  } else if (question.type === 'MATCHING') {
    const [pair] = sample(question.payload.pairs, 1, random);
    hint = { pair: { left: pair.left, right: pair.right } };
  } else {
    hint = { token: question.payload.correct_order[0] };
  }
  return { skill: entry.skill, name: entry.name, description: entry.description, hint };
}

function requireUuid(value, message) {
  if (typeof value !== 'string' || !UUID.test(value)) throw new Error(message);
}

function requireRound(roundNo) {
  if (!Number.isInteger(roundNo) || roundNo < 1 || roundNo > MAX_ROUNDS) {
    throw new Error('Thứ tự câu hỏi không hợp lệ.');
  }
}

async function selectActiveQuestions(tx, subjectId, count = DEFAULT_ROUNDS) {
  const questions = await tx.query(
    'SELECT q.id FROM v_question_bank q WHERE q.subject_id = $1 AND q.is_active ORDER BY random() LIMIT $2',
    [subjectId, count]
  );
  return questions.map(question => question.id);
}

async function openRound(tx, match, questionId, roundNo) {
  requireUuid(questionId, 'Câu hỏi không thuộc môn của trận hoặc đã ngừng sử dụng.');
  const selectedQuestion = await tx.queryOne(
    "SELECT q.id FROM subjects s JOIN chapters c ON c.subject_id = s.id"
      + " JOIN milestones m ON m.chapter_id = c.id JOIN questions q ON q.milestone_id = m.id"
      + " WHERE s.id = $1 AND q.id = $2 AND s.status = 'ACTIVE' AND c.status = 'ACTIVE'"
      + " AND m.status = 'ACTIVE' AND q.status = 'ACTIVE' FOR SHARE OF s, c, m, q",
    [match.subject_id, questionId]
  );
  if (!selectedQuestion) throw new Error('Câu hỏi không thuộc môn của trận hoặc đã ngừng sử dụng.');

  await tx.execute(
    'INSERT INTO match_rounds (match_id, round_no, question_id) VALUES ($1, $2, $3)',
    [match.id, roundNo, questionId]
  );
}

async function lockedUsers(tx, ids) {
  return tx.query(
    'SELECT id, role, disabled_at FROM users WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
    [ids]
  );
}

async function playerStats(connection, matchId) {
  const rows = await connection.query(
    'SELECT p.slot, p.user_id, p.result, p.coins_awarded, p.xp_awarded, p.rating_delta, p.hp, p.max_hp,'
      + ' p.correct_count, p.answer_count, p.total_damage, u.username, u.display_name, u.role,'
      + ' to_jsonb(pet) AS pet FROM v_match_player_stats p JOIN users u ON u.id = p.user_id'
      + ' LEFT JOIN pets pet ON pet.id = u.equipped_pet_id WHERE p.match_id = $1 ORDER BY p.slot',
    [matchId]
  );
  return rows.map(player => ({
    ...player,
    pet: formatPet(player.pet),
    correct_count: Number(player.correct_count),
    answer_count: Number(player.answer_count),
    total_damage: Number(player.total_damage)
  }));
}

async function issuedRounds(connection, matchId, roundNo = null) {
  return connection.query(
    'SELECT r.round_no, q.id, q.type, q.stem, q.bloom_level, q.difficulty, q.payload, q.options'
      + ' FROM match_rounds r JOIN v_question_bank q ON q.id = r.question_id'
      + ' WHERE r.match_id = $1 AND ($2::smallint IS NULL OR r.round_no = $2) ORDER BY r.round_no',
    [matchId, roundNo]
  );
}

async function requireRoundQuestion(tx, matchId, roundNo) {
  const [question] = await issuedRounds(tx, matchId, roundNo);
  if (!question) throw new Error('Không tìm thấy câu hỏi này trong trận.');
  return question;
}

function publicRound(question, matchId) {
  const { position, ...dto } = presentQuestionWithKey({ ...question, position: question.round_no }, matchId);
  return { round_no: position, ...dto };
}

// A turn result goes out on every answer, so it leaves out the questions (slim): clients got them when the match
// started, and building and sending all of them again each turn was the heaviest part of a turn.
async function matchState(connection, match, participantId, { slim = false, players: known = null } = {}) {
  const players = known ?? await playerStats(connection, match.id);
  if (participantId && !players.some(player => player.user_id === participantId)) {
    throw new Error('Bạn không thuộc trận đấu này.');
  }
  const rounds = slim
    ? await connection.query('SELECT round_no FROM match_rounds WHERE match_id = $1 ORDER BY round_no', [match.id])
    : (await issuedRounds(connection, match.id)).map(question => publicRound(question, match.id));
  const turns = (await connection.query(
    'SELECT a.round_no, p.user_id, a.is_correct, a.damage, a.response_seconds, a.answered_at'
      + ' FROM match_answers a JOIN match_players p ON p.match_id = a.match_id AND p.slot = a.slot'
      + ' WHERE a.match_id = $1 ORDER BY a.round_no, a.answered_at, a.slot',
    [match.id]
  )).map(turn => ({ ...turn, response_seconds: Number(turn.response_seconds) }));

  const countByRound = new Map();
  for (const turn of turns) countByRound.set(turn.round_no, (countByRound.get(turn.round_no) || 0) + 1);
  const pending = rounds.find(round => (countByRound.get(round.round_no) || 0) < 2);
  // Everyone sees who used a pet skill and when; only the player who used it gets the hint back.
  const petSkills = (await connection.query(
    'SELECT p.user_id, s.round_no, s.skill, s.hint FROM match_pet_skills s'
      + ' JOIN match_players p ON p.match_id = s.match_id AND p.slot = s.slot WHERE s.match_id = $1 ORDER BY s.used_at',
    [match.id]
  )).map(({ hint, ...used }) => (participantId && used.user_id === participantId ? { ...used, hint } : used));
  return {
    ...match,
    players,
    ...(slim ? {} : { rounds }),
    turns,
    pet_skills: petSkills,
    winner_id: players.find(player => player.result === 'WIN')?.user_id ?? null,
    current_round_no: match.status === 'ACTIVE' ? pending?.round_no ?? null : null
  };
}

async function loadMatch(connection, matchId, lock = '') {
  requireUuid(matchId, 'Không tìm thấy trận đấu.');
  const match = await connection.queryOne(
    'SELECT ' + matchColumns + ' FROM matches WHERE id = $1' + lock,
    [matchId]
  );
  if (!match) throw new Error('Không tìm thấy trận đấu.');
  return match;
}

function getMatchState(matchId, participantId) {
  return db.transaction(async tx => {
    const match = await loadMatch(tx, matchId, ' FOR SHARE');
    return matchState(tx, match, participantId);
  });
}

function createArenaService({ selectRoundQuestions = selectActiveQuestions } = {}) {
  async function createMatch(player1Id, player2Id, subjectId, mode = 'PRACTICE', roundCount = DEFAULT_ROUNDS, options = {}) {
    requireUuid(player1Id, 'Không tìm thấy người chơi thứ nhất.');
    requireUuid(player2Id, 'Không tìm thấy người chơi thứ hai.');
    requireUuid(subjectId, 'Môn thi đấu không hợp lệ.');
    if (player1Id.toLowerCase() === player2Id.toLowerCase()) throw new Error('Trận đấu cần hai người chơi khác nhau.');
    if (!MODES.includes(mode)) throw new Error('Chế độ đấu không hợp lệ.');
    const wanted = normalizeRoundCount(mode, roundCount);
    const botVariant = options.botVariant == null ? null : ArenaBot.pick(options.botVariant);
    if (options.botVariant != null && (mode !== 'PRACTICE' || !botVariant)) {
      throw new Error('Kiểu đấu với Bot không hợp lệ.');
    }
    const initialHp = (botVariant && ArenaBot.VARIANTS[botVariant].hp) || hpForRounds(wanted);

    return db.transaction(async tx => {
      const subject = await tx.queryOne("SELECT id FROM subjects WHERE id = $1 AND status = 'ACTIVE' FOR SHARE", [subjectId]);
      if (!subject) throw new Error('Không tìm thấy môn thi đấu đang mở.');
      // The selector supplies candidates only. Every issued question must clear the same scope check.
      const selected = await selectRoundQuestions(tx, subject.id, wanted);
      if (!Array.isArray(selected) || !selected.length) throw new Error('Môn học chưa có câu hỏi để thi đấu.');
      if (selected.length > wanted || new Set(selected).size !== selected.length) {
        throw new Error('Danh sách câu hỏi của trận không hợp lệ.');
      }
      // A subject with fewer questions than asked plays every question it has,
      // but HP follows the length the players chose so a short bank never turns into a one-hit K.O.
      const rounds = selected.length;
      const match = await tx.queryOne(
        'INSERT INTO matches (subject_id, mode, status, started_at, round_count, initial_hp)'
          + " VALUES ($1, $2, 'ACTIVE', clock_timestamp(), $3, $4) RETURNING " + matchColumns,
        [subject.id, mode, rounds, initialHp]
      );
      const participants = await lockedUsers(tx, [player1Id, player2Id]);
      if (participants.length !== 2 || participants.some(player => player.disabled_at)) {
        throw new Error('Người chơi không tồn tại hoặc không còn hoạt động.');
      }
      if (mode !== 'PRACTICE' && participants.some(player => player.role === 'SYSTEM')) {
        throw new Error('Chế độ này chỉ dành cho hai người chơi thật.');
      }
      await tx.execute(
        'INSERT INTO match_players (match_id, slot, user_id) VALUES ($1, 1, $2), ($1, 2, $3)',
        [match.id, player1Id, player2Id]
      );

      for (const [index, questionId] of selected.entries()) await openRound(tx, match, questionId, index + 1);
      const state = await matchState(tx, match);
      if (!botVariant) return state;
      // A random pick stays a surprise: the screen plays it but does not name it.
      const hidden = options.botVariant === ArenaBot.RANDOM;
      return { ...state, local_bot: { ...practiceTicket(match.id, botVariant), hidden } };
    });
  }
  return { createMatch };
}

async function withMatchLock(matchId, work) {
  requireUuid(matchId, 'Không tìm thấy trận đấu.');
  return db.transaction(async tx => {
    // Mode is fixed after match creation, so the unlocked read is safe before acquiring the season lock.
    const existing = await tx.queryOne('SELECT mode FROM matches WHERE id = $1', [matchId]);
    if (!existing) throw new Error('Không tìm thấy trận đấu.');
    if (existing.mode === 'RANKED') await acquireArenaSeasonLock(tx);
    const match = await loadMatch(tx, matchId, ' FOR UPDATE');
    return work(tx, match);
  });
}

async function requirePlayer(tx, matchId, userId) {
  requireUuid(userId, 'Bạn không thuộc trận đấu này.');
  const player = await tx.queryOne(
    'SELECT p.slot, p.user_id, u.role FROM match_players p JOIN users u ON u.id = p.user_id'
      + ' WHERE p.match_id = $1 AND p.user_id = $2',
    [matchId, userId]
  );
  if (!player) throw new Error('Bạn không thuộc trận đấu này.');
  return player;
}

async function precedingTurns(tx, matchId, roundNo) {
  const previous = await tx.queryOne(
    'SELECT count(*)::int AS attempts, max(answered_at) AS last_at'
      + ' FROM match_answers WHERE match_id = $1 AND round_no < $2',
    [matchId, roundNo]
  );
  if (previous.attempts !== (roundNo - 1) * 2) throw new Error('Câu hỏi này chưa tới lượt.');
  return previous.last_at;
}

async function existingTurn(tx, matchId, roundNo, slot) {
  return tx.queryOne(
    'SELECT is_correct, damage, response_seconds, answered_at FROM match_answers'
      + ' WHERE match_id = $1 AND round_no = $2 AND slot = $3',
    [matchId, roundNo, slot]
  );
}

function checkArenaPair(matchId, userId, roundNo, pair) {
  requireRound(roundNo);
  if (!pair || Object.keys(pair).some(name => name !== 'left' && name !== 'right')) {
    throw new Error('Cặp trả lời không hợp lệ.');
  }
  return db.transaction(async tx => {
    const match = await loadMatch(tx, matchId, ' FOR SHARE');
    if (match.status !== 'ACTIVE') throw new Error('Trận đấu đã kết thúc.');
    const player = await requirePlayer(tx, match.id, userId);
    await precedingTurns(tx, match.id, roundNo);
    if (await existingTurn(tx, match.id, roundNo, player.slot)) throw new Error('Lượt trả lời đã hoàn thành.');
    const question = await requireRoundQuestion(tx, match.id, roundNo);
    return { matches: pairMatches(question, pair.left, pair.right) };
  });
}

function concludedOutcome(players, roundCount) {
  const [first, second] = players;
  if (first.hp <= 0 && second.hp > 0) return { winnerId: second.user_id, reason: 'KNOCKOUT' };
  if (second.hp <= 0 && first.hp > 0) return { winnerId: first.user_id, reason: 'KNOCKOUT' };
  if (first.hp <= 0 && second.hp <= 0) return { winnerId: null, reason: 'DRAW' };
  if (!roundCount || players.some(player => player.answer_count < roundCount)) return null;

  const advantage = first.hp - second.hp || first.correct_count - second.correct_count
    || first.total_damage - second.total_damage;
  if (!advantage) return { winnerId: null, reason: 'DRAW' };
  return { winnerId: advantage > 0 ? first.user_id : second.user_id, reason: 'TIMEOUT' };
}

async function assignRating(tx, match, userId, seasonNo, result, hp) {
  const previous = await tx.queryOne(
    'SELECT points FROM rank_scores WHERE user_id = $1 AND subject_id = $2 AND season_no = $3',
    [userId, match.subject_id, seasonNo]
  );
  const before = previous?.points ?? 0;
  const after = Math.max(0, before + arenaRules.delta(result, hp, match.initial_hp));
  await tx.execute(
    'INSERT INTO rank_scores (user_id, subject_id, season_no, points) VALUES ($1, $2, $3, $4)'
      + ' ON CONFLICT (user_id, subject_id, season_no) DO UPDATE SET points = EXCLUDED.points',
    [userId, match.subject_id, seasonNo, after]
  );
  return after - before;
}

async function finishMatch(tx, match, players, outcome) {
  const { at } = await tx.queryOne('SELECT clock_timestamp() AS at');
  const ranked = match.mode === 'RANKED';
  const season = ranked ? await syncArenaSeason(tx, at) : null;
  const participants = await lockedUsers(tx, players.map(player => player.user_id));
  const provedParticipation = players.every(player => player.answer_count > 0);
  for (const participant of participants) {
    const player = players.find(entry => entry.user_id === participant.id);
    const result = !outcome.winnerId ? 'DRAW' : outcome.winnerId === player.user_id ? 'WIN' : 'LOSE';
    const earns = provedParticipation && participant.role !== 'SYSTEM';
    let rating = 0;
    let xpAwarded = 0;
    if (earns) {
      const reward = arenaRules.rewards(match.mode, result);
      if (ranked && participants.every(entry => entry.role !== 'SYSTEM')) {
        rating = await assignRating(tx, match, player.user_id, season.season_no, result, player.hp);
      }
      if (reward.exp > 0) {
        xpAwarded = (await awardRepeatXpInTransaction(tx, player.user_id, reward.exp, { kind: 'MATCH_REWARD', occurred_at: at })).xp_awarded;
      }
      if (reward.coins > 0) {
        await mutateCoinsInTransaction(tx, player.user_id, reward.coins, 'MATCH_REWARD', {
          match_id: match.id, note: match.mode + ' · ' + result, occurred_at: at
        });
      }
    }
    await tx.execute(
      'UPDATE match_players SET result = $1, xp_awarded = $2, rating_delta = $3 WHERE match_id = $4 AND slot = $5',
      [result, xpAwarded, rating, match.id, player.slot]
    );
  }
  return tx.queryOne(
    "UPDATE matches SET status = 'FINISHED', finished_at = $1, finish_reason = $2, season_no = $3"
      + ' WHERE id = $4 RETURNING ' + matchColumns,
    [at, outcome.reason, season?.season_no ?? null, match.id]
  );
}

async function settleIfResolved(tx, match, known = null) {
  if (match.status !== 'ACTIVE') return match;
  const players = known ?? await playerStats(tx, match.id);
  const rounds = await tx.queryOne('SELECT count(*)::int AS total FROM match_rounds WHERE match_id = $1', [match.id]);
  const outcome = concludedOutcome(players, rounds.total);
  return outcome ? finishMatch(tx, match, players, outcome) : match;
}

function botSubmission(question, willAnswerCorrectly) {
  if (!willAnswerCorrectly) return { response: { kind: 'TIMEOUT' } };
  const expected = correctAnswer(question);
  switch (question.type) {
    case 'MULTIPLE_CHOICE': return { selected_option_position: expected };
    case 'FILL_BLANK': return { submitted_text: expected };
    case 'MATCHING': return { response: { kind: 'MATCHING', pairs: expected } };
    case 'ORDERING': return { response: { kind: 'ORDERING', tokens: expected } };
    default: throw new Error('Dạng câu hỏi không hợp lệ.');
  }
}

function turnResult(player, roundNo, saved, state, timing, replayed) {
  return {
    match_id: state.id,
    user_id: player.user_id,
    round_no: roundNo,
    is_correct: saved.is_correct,
    damage: saved.damage,
    is_critical: saved.is_correct && saved.damage > timing.damage,
    replayed,
    match_ended: state.status !== 'ACTIVE',
    match_state: state
  };
}

// These damage rules are constants in the database, so one read is enough.
let turnRules = null;
async function loadTurnRules(tx) {
  turnRules ??= await tx.queryOne(
    'SELECT v1_arena_base_damage() AS damage, v1_arena_fast_bonus() AS bonus, v1_arena_fast_answer_seconds() AS fast_seconds'
  );
  return turnRules;
}

// Everything a turn needs to know about this player and round, in one read.
async function turnContext(tx, matchId, userId, roundNo) {
  requireUuid(userId, 'Bạn không thuộc trận đấu này.');
  const context = await tx.queryOne(
    'SELECT p.slot, p.user_id, u.role, clock_timestamp() AS at, before.attempts, before.last_at,'
      + ' CASE WHEN mine.slot IS NOT NULL THEN jsonb_build_object(\'is_correct\', mine.is_correct, \'damage\', mine.damage,'
      + ' \'response_seconds\', mine.response_seconds) END AS prior,'
      + ' EXISTS (SELECT 1 FROM match_pet_skills s WHERE s.match_id = p.match_id AND s.slot = p.slot AND s.round_no = $3) AS helped'
      + ' FROM match_players p JOIN users u ON u.id = p.user_id'
      + ' CROSS JOIN LATERAL (SELECT count(*)::int AS attempts, max(a.answered_at) AS last_at FROM match_answers a'
      + ' WHERE a.match_id = p.match_id AND a.round_no < $3) before'
      + ' LEFT JOIN match_answers mine ON mine.match_id = p.match_id AND mine.round_no = $3 AND mine.slot = p.slot'
      + ' WHERE p.match_id = $1 AND p.user_id = $2',
    [matchId, userId, roundNo]
  );
  if (!context) throw new Error('Bạn không thuộc trận đấu này.');
  return context;
}

function submitTurn(input, botAccuracy) {
  if (!input || Object.keys(input).some(name => !answerFields.has(name))) {
    throw new Error('Yêu cầu trả lời có trường không hỗ trợ.');
  }
  const { match_id, user_id, round_no, answer_ms } = input;
  requireRound(round_no);
  if (answer_ms !== undefined && (!Number.isInteger(answer_ms) || answer_ms < 0 || answer_ms > MAX_ANSWER_MS)) {
    throw new Error('Thời gian trả lời không hợp lệ.');
  }
  return withMatchLock(match_id, async (tx, match) => {
    const player = await turnContext(tx, match.id, user_id, round_no);
    if ((botAccuracy === undefined) === (player.role === 'SYSTEM')) {
      throw new Error('Người chơi không được gửi lượt qua luồng này.');
    }
    const timing = await loadTurnRules(tx);
    const { prior } = player;
    if (prior) return turnResult(player, round_no, prior, await matchState(tx, match, undefined, { slim: true }), timing, true);
    if (match.status !== 'ACTIVE') throw new Error('Trận đấu đã kết thúc.');

    if (player.attempts !== (round_no - 1) * 2) throw new Error('Câu hỏi này chưa tới lượt.');
    const question = await requireRoundQuestion(tx, match.id, round_no);
    const submission = botAccuracy === undefined ? input : botSubmission(question, botAccuracy);
    const graded = gradeQuestion(question, submission);
    const { at } = player;
    // The player's own screen times the answer (answer_ms), so a slow connection or server never costs the
    // fast-answer bonus. Without it (bot, older page) the time is measured here, network delay included.
    const elapsed = answer_ms !== undefined ? answer_ms / 1000
      : Math.max(0, secondsBetween(player.last_at ?? match.started_at, at) - introSecondsFor(round_no));
    const responseSeconds = Math.round(elapsed * 1000) / 1000;
    // An answer that arrives after the round's timer ran out counts as a timeout, not a hit.
    if (responseSeconds > roundDeadlineSeconds(question)) graded.is_correct = false;
    const fast = responseSeconds <= timing.fast_seconds && !player.helped;
    const damage = graded.is_correct ? timing.damage + (fast ? timing.bonus : 0) : 0;
    const saved = await tx.queryOne(
      'INSERT INTO match_answers (match_id, round_no, slot, is_correct, response_seconds, damage, answered_at)'
        + ' VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING is_correct, damage, response_seconds',
      [match.id, round_no, player.slot, graded.is_correct, responseSeconds, damage, at]
    );
    if (player.role !== 'SYSTEM') await recordQuestionAnswer(tx, player.user_id, question.id, graded.is_correct);

    const players = await playerStats(tx, match.id);
    const updatedMatch = await settleIfResolved(tx, match, players);
    // Finishing adds results and rewards, so those players are read again.
    const state = await matchState(tx, updatedMatch, undefined,
      { slim: true, players: updatedMatch.status === 'ACTIVE' ? players : null });
    // The answer key goes back only in this player's own reply (never in the socket broadcast).
    return { ...turnResult(player, round_no, saved, state, timing, false),
      feedback: answerFeedback(question) };
  });
}

function submitTurnAnswer(input) {
  return submitTurn(input);
}

function submitBotTurn(matchId, botId, roundNo, willAnswerCorrectly) {
  if (typeof willAnswerCorrectly !== 'boolean') throw new Error('Mô phỏng lượt của bot không hợp lệ.');
  return submitTurn({ match_id: matchId, user_id: botId, round_no: roundNo }, willAnswerCorrectly);
}

function usePetSkill(matchId, userId, roundNo) {
  requireRound(roundNo);
  return withMatchLock(matchId, async (tx, match) => {
    const player = await requirePlayer(tx, match.id, userId);
    if (player.role === 'SYSTEM') throw new Error('Bot không dùng kỹ năng thú cưng.');
    const used = await tx.queryOne(
      'SELECT round_no, skill, hint FROM match_pet_skills WHERE match_id = $1 AND slot = $2',
      [match.id, player.slot]
    );
    if (used && used.round_no === roundNo) {
      const entry = Object.values(PET_SKILLS).find(item => item.skill === used.skill);
      return { match_id: match.id, user_id: player.user_id, round_no: roundNo, skill: used.skill, name: entry.name,
        description: entry.description, hint: used.hint, replayed: true };
    }
    if (used) throw new Error('Thú cưng đã dùng kỹ năng trong trận này rồi.');
    if (match.status !== 'ACTIVE') throw new Error('Trận đấu đã kết thúc.');
    // A match against the bot played on the player's screen saves no answer until it ends.
    const localPractice = match.mode === 'PRACTICE'
      && !(await tx.queryOne('SELECT 1 AS any FROM match_answers WHERE match_id = $1 LIMIT 1', [match.id]));
    if (!localPractice) {
      await precedingTurns(tx, match.id, roundNo);
      if (await existingTurn(tx, match.id, roundNo, player.slot)) throw new Error('Bạn đã trả lời câu này rồi.');
    } else if (roundNo > (await tx.queryOne('SELECT count(*)::int AS n FROM match_rounds WHERE match_id = $1', [match.id])).n) {
      throw new Error('Không tìm thấy câu hỏi này trong trận.');
    }
    const pet = await tx.queryOne(
      'SELECT p.id, p.name FROM users u JOIN pets p ON p.id = u.equipped_pet_id WHERE u.id = $1', [player.user_id]
    );
    if (!pet) throw new Error('Hãy chọn một thú cưng đồng hành để dùng kỹ năng.');
    const question = await requireRoundQuestion(tx, match.id, roundNo);
    const help = petSkillHint(question);
    // Costs the pet's energy; throws (and nothing is recorded) when the pet is too tired.
    const energy = await petService.spendSkillEnergy(tx, player.user_id, pet.id);
    await tx.execute(
      'INSERT INTO match_pet_skills (match_id, slot, round_no, pet_id, skill, hint, used_at)'
        + ' VALUES ($1, $2, $3, $4, $5, $6, clock_timestamp())',
      [match.id, player.slot, roundNo, pet.id, help.skill, help.hint]
    );
    return { match_id: match.id, user_id: player.user_id, round_no: roundNo, ...help, pet_name: pet.name, energy, replayed: false };
  });
}

// ---- Local practice matches (against the bot, played on the player's screen) ----
// The server hands out a ticket when the match is created: the bot variant, a seed for the bot's moves and a
// signature. Nothing is sent during the match; at the end the player sends every answer at once and the server
// replays the match with the same bot moves, so HP, hits and the winner come out exactly as on the screen.
const ticketSecret = () => process.env.JWT_SECRET || 'local-practice';
const ticketDigest = (label, matchId, variantId) =>
  createHmac('sha256', ticketSecret()).update(label + ':' + String(matchId).toLowerCase() + ':' + variantId).digest();

function practiceTicket(matchId, variantId) {
  const v = ArenaBot.variant(variantId);
  return {
    variant: v.id,
    seed: ticketDigest('seed', matchId, v.id).readUInt32BE(0),
    token: ticketDigest('ticket', matchId, v.id).subarray(0, 16).toString('hex'),
    time_scale: v.timeScale
  };
}

function checkTicket(matchId, variantId, token) {
  if (!ArenaBot.VARIANTS[variantId] || typeof token !== 'string' || !/^[0-9a-f]{32}$/.test(token)) return false;
  const expected = ticketDigest('ticket', matchId, variantId).subarray(0, 16);
  return timingSafeEqual(expected, Buffer.from(token, 'hex'));
}

// How much of the replayed match must have passed in real time (tests set factor to 0).
const localPracticePace = { factor: 0.8, slackMs: 5000 };
const LOCAL_TURN_FIELDS = new Set(['round_no', 'selected_option_position', 'submitted_text', 'response', 'answer_ms']);

function settleLocalPractice(matchId, userId, input) {
  const { variant: variantId, token, turns, surrender = false } = input || {};
  if (!Array.isArray(turns) || turns.length > MAX_ROUNDS || typeof surrender !== 'boolean') {
    throw new Error('Kết quả trận đấu không hợp lệ.');
  }
  return withMatchLock(matchId, async (tx, match) => {
    const human = await requirePlayer(tx, match.id, userId);
    if (match.mode !== 'PRACTICE' || human.role === 'SYSTEM') throw new Error('Chỉ trận đấu với Bot mới gửi kết quả theo cách này.');
    if (!checkTicket(match.id, variantId, token)) throw new Error('Vé trận đấu với Bot không hợp lệ.');
    // Sent again after a lost reply: the match is already settled, hand back the same result.
    if (match.status !== 'ACTIVE') return matchState(tx, match, userId);
    const saved = await tx.queryOne('SELECT count(*)::int AS total FROM match_answers WHERE match_id = $1', [match.id]);
    if (saved.total) throw new Error('Trận này đang được chấm theo từng lượt, không gửi cả trận được.');

    const players = await playerStats(tx, match.id);
    const bot = players.find(player => player.user_id !== human.user_id);
    const rounds = await issuedRounds(tx, match.id);
    const timing = await loadTurnRules(tx);
    const helped = await tx.queryOne(
      'SELECT round_no FROM match_pet_skills WHERE match_id = $1 AND slot = $2', [match.id, human.slot]
    );
    const next = ArenaBot.rng(practiceTicket(match.id, variantId).seed);
    const { at } = await tx.queryOne('SELECT clock_timestamp() AS at');
    const startedAt = new Date(match.started_at).getTime();

    let humanHp = match.initial_hp;
    let botHp = match.initial_hp;
    let combo = 0;
    let playedMs = 0;
    const rows = [];
    for (const question of rounds) {
      if (humanHp <= 0 || botHp <= 0) break;
      const turn = turns[question.round_no - 1];
      if (!turn) {
        if (surrender) break;
        throw new Error('Thiếu câu trả lời hiệp ' + question.round_no + '.');
      }
      if (typeof turn !== 'object' || Object.keys(turn).some(name => !LOCAL_TURN_FIELDS.has(name))
          || turn.round_no !== question.round_no || !Number.isInteger(turn.answer_ms)
          || turn.answer_ms < 0 || turn.answer_ms > MAX_ANSWER_MS) {
        throw new Error('Câu trả lời hiệp ' + question.round_no + ' không hợp lệ.');
      }
      const move = ArenaBot.turn({ variantId, next, type: question.type, stem: question.stem,
        myHp: humanHp, botHp, userCombo: combo });
      const { round_no, answer_ms, ...submission } = turn;
      let graded;
      try {
        graded = gradeQuestion(question, Object.keys(submission).length ? submission : { response: { kind: 'TIMEOUT' } });
      } catch {
        // An answer that is not even on this question's board (old page, edited request) simply misses.
        graded = { is_correct: false };
      }
      const limitMs = ArenaBot.roundMs(question.type, variantId) + ROUND_GRACE_SECONDS * 1000;
      const correct = graded.is_correct && answer_ms <= limitMs;
      const fast = answer_ms / 1000 <= timing.fast_seconds && helped?.round_no !== round_no;
      const humanDamage = correct ? timing.damage + (fast ? timing.bonus : 0) : 0;
      const botDamage = move.correct ? timing.damage + (move.ms / 1000 <= timing.fast_seconds ? timing.bonus : 0) : 0;
      combo = correct ? combo + 1 : 0;
      botHp -= humanDamage;
      humanHp -= botDamage;
      const roundMs = Math.max(answer_ms, move.ms);
      rows.push({ question, slot: human.slot, correct, seconds: answer_ms / 1000, damage: humanDamage, offset: playedMs + answer_ms });
      rows.push({ question, slot: bot.slot, correct: move.correct, seconds: move.ms / 1000, damage: botDamage, offset: playedMs + move.ms });
      playedMs += roundMs + 1000;
    }
    // A whole match cannot be sent faster than it can be played (the bot's own thinking time alone sets a floor).
    if (rows.length && at.getTime() - startedAt + localPracticePace.slackMs < (playedMs - 1000) * localPracticePace.factor) {
      throw new Error('Trận đấu chưa thể kết thúc nhanh như vậy.');
    }
    for (const row of rows) {
      const answeredAt = new Date(Math.min(at.getTime(), startedAt + row.offset));
      await tx.execute(
        'INSERT INTO match_answers (match_id, round_no, slot, is_correct, response_seconds, damage, answered_at)'
          + ' VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [match.id, row.question.round_no, row.slot, row.correct, Math.round(row.seconds * 1000) / 1000, row.damage, answeredAt]
      );
      if (row.slot === human.slot) await recordQuestionAnswer(tx, human.user_id, row.question.id, row.correct);
    }
    const after = await playerStats(tx, match.id);
    let finished;
    if (surrender && humanHp > 0 && botHp > 0) {
      finished = await finishMatch(tx, match, after, { winnerId: bot.user_id, reason: 'FORFEIT' });
    } else {
      const outcome = concludedOutcome(after, rounds.length);
      if (!outcome) throw new Error('Trận đấu chưa kết thúc.');
      finished = await finishMatch(tx, match, after, outcome);
    }
    return matchState(tx, finished, userId);
  });
}

function surrenderMatch(matchId, userId) {
  return withMatchLock(matchId, async (tx, match) => {
    const loser = await requirePlayer(tx, match.id, userId);
    if (match.status !== 'ACTIVE') return matchState(tx, match);
    const players = await playerStats(tx, match.id);
    const other = players.find(player => player.slot !== loser.slot);
    const finished = await finishMatch(tx, match, players, { winnerId: other.user_id, reason: 'FORFEIT' });
    return matchState(tx, finished);
  });
}

// When the open round is past its deadline, record a timeout for whoever has not answered,
// so a player who stops answering (but stays connected) cannot stall the match forever.
async function expireOverdueRound(tx, match) {
  if (match.status !== 'ACTIVE') return [];
  const open = await tx.queryOne(
    'SELECT r.round_no FROM match_rounds r WHERE r.match_id = $1 AND (SELECT count(*) FROM match_answers a'
      + ' WHERE a.match_id = r.match_id AND a.round_no = r.round_no) < 2 ORDER BY r.round_no LIMIT 1',
    [match.id]
  );
  if (!open) return [];
  const previousAt = await precedingTurns(tx, match.id, open.round_no);
  const question = await requireRoundQuestion(tx, match.id, open.round_no);
  const { at } = await tx.queryOne('SELECT clock_timestamp() AS at');
  const deadline = roundDeadlineSeconds(question);
  const elapsed = secondsBetween(previousAt ?? match.started_at, at) - introSecondsFor(open.round_no);
  if (elapsed <= deadline) return [];

  const missing = await tx.query(
    'SELECT p.slot, p.user_id FROM match_players p WHERE p.match_id = $1 AND NOT EXISTS ('
      + 'SELECT 1 FROM match_answers a WHERE a.match_id = p.match_id AND a.round_no = $2 AND a.slot = p.slot)'
      + ' ORDER BY p.slot',
    [match.id, open.round_no]
  );
  for (const player of missing) {
    await tx.execute(
      'INSERT INTO match_answers (match_id, round_no, slot, is_correct, response_seconds, damage, answered_at)'
        + ' VALUES ($1, $2, $3, false, $4, 0, $5)',
      [match.id, open.round_no, player.slot, deadline, at]
    );
  }
  return missing.map(player => ({ user_id: player.user_id, round_no: open.round_no }));
}

function concludeIfResolved(matchId, userId) {
  return withMatchLock(matchId, async (tx, match) => {
    await requirePlayer(tx, match.id, userId);
    const expiredTurns = await expireOverdueRound(tx, match);
    const state = await matchState(tx, await settleIfResolved(tx, match));
    return { ...state, expired_turns: expiredTurns };
  });
}

// Matches left open when a tab was closed for good or the server restarted. Nobody can return to them after
// this long, so they are closed without a winner or rewards. Runs once at start-up.
function closeAbandonedMatches() {
  return db.execute(
    "UPDATE matches SET status = 'CANCELLED', finish_reason = 'CANCELLED', finished_at = clock_timestamp()"
      + " WHERE status = 'ACTIVE' AND started_at < clock_timestamp() - interval '6 hours'"
  );
}

module.exports = {
  closeAbandonedMatches,
  ...createArenaService(),
  RANKED_ROUND_COUNTS,
  normalizeRoundCount,
  createArenaService,
  getMatchState,
  checkArenaPair,
  submitTurnAnswer,
  settleLocalPractice,
  practiceTicket,
  localPracticePace,
  submitBotTurn,
  usePetSkill,
  petSkillHint,
  PET_SKILLS,
  surrenderMatch,
  concludeIfResolved
};
