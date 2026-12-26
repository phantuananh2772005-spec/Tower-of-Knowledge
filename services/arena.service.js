// Nghiệp vụ của Đấu trường 1v1: tạo trận, chấm từng lượt, tính máu, kỹ năng thú cưng, kết thúc trận và trả thưởng.
// Mọi con số ảnh hưởng kết quả đều tính ở đây rồi lưu vào cơ sở dữ liệu; trình duyệt chỉ hiển thị.
// Ba chế độ: RANKED (đấu hạng, có điểm hạng), CASUAL (giao hữu với bạn), PRACTICE (đấu với bot).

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
// Đấu hạng chỉ ghép người chọn cùng số câu, nên chỉ có ba mức cố định cho dễ gặp nhau.
const RANKED_ROUND_COUNTS = [10, 20, 30];
const MIN_FREE_ROUNDS = 5;
// Máu tăng theo số câu (10 câu thì 100 máu), để trận dài hay ngắn vẫn giữ cùng nhịp.
const hpForRounds = rounds => rounds * 10;

// Kiểm tra số câu người chơi chọn: đấu hạng 10, 20 hoặc 30; giao hữu và đấu bot từ 5 đến 30.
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
// Cộng thêm 5 giây cho hiệu ứng mở màn và độ trễ mạng trước khi coi là hết giờ.
const ROUND_GRACE_SECONDS = 5;

// Thời gian hiệu ứng trước khi câu hỏi hiện ra, không tính vào thời gian trả lời.
const introSecondsFor = roundNo => (roundNo === 1 ? 2.2 : 0.6);
// Màn hình trận đấu dùng đúng bảng thời gian này (public/js/arena-bot.js).
const roundDeadlineSeconds = question => ArenaBot.roundSeconds(question.type, question.stem) + ROUND_GRACE_SECONDS;
const secondsBetween = (from, to) => (new Date(to).getTime() - new Date(from).getTime()) / 1000;

// Kỹ năng thú cưng: mỗi trận dùng một lần, ở câu chưa trả lời. Cách giúp tùy dạng câu hỏi.
// Câu có dùng kỹ năng thì không được cộng điểm trả lời nhanh, nên kỹ năng chỉ cứu câu khó chứ không làm đòn mạnh hơn.
const PET_SKILLS = {
  MULTIPLE_CHOICE: { skill: 'ELIMINATE', name: 'Loại trừ', description: 'Bỏ đi 2 phương án sai' },
  FILL_BLANK: { skill: 'FILTER_WORDS', name: 'Lọc từ', description: 'Bỏ đi một nửa số từ sai' },
  MATCHING: { skill: 'REVEAL_PAIR', name: 'Ghép mồi', description: 'Ghép sẵn một cặp đúng' },
  ORDERING: { skill: 'REVEAL_FIRST', name: 'Mở đầu', description: 'Đặt sẵn thẻ đầu tiên' }
};

// Lấy ngẫu nhiên count phần tử (trộn kiểu Fisher-Yates trên bản sao).
function sample(items, count, random = Math.random) {
  const pool = [...items];
  for (let index = pool.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return pool.slice(0, count);
}

// Tạo gợi ý cho câu đang mở: bỏ hai phương án sai, bỏ nửa số từ sai, ghép sẵn một cặp, hoặc đặt sẵn thẻ đầu.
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

// Bốc ngẫu nhiên câu hỏi đang mở của môn.
async function selectActiveQuestions(tx, subjectId, count = DEFAULT_ROUNDS) {
  const questions = await tx.query(
    'SELECT q.id FROM v_question_bank q WHERE q.subject_id = $1 AND q.is_active ORDER BY random() LIMIT $2',
    [subjectId, count]
  );
  return questions.map(question => question.id);
}

// Đưa một câu hỏi vào trận. Kiểm lại câu đó thuộc đúng môn và còn đang dùng;
// FOR SHARE giữ cho quản trị viên không ẩn câu hỏi đúng lúc trận đang được tạo.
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

// Khóa cả hai người chơi theo thứ tự id. Luôn khóa cùng một thứ tự thì hai trận kết thúc cùng lúc không chờ vòng nhau (deadlock).
async function lockedUsers(tx, ids) {
  return tx.query(
    'SELECT id, role, disabled_at FROM users WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
    [ids]
  );
}

// Máu, số câu đúng, sát thương của hai người. Máu không lưu cột riêng mà tính từ các lượt trả lời (view v_match_player_stats),
// nên không bao giờ lệch với lịch sử lượt.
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

// Các câu hỏi đã giao cho trận, kèm nội dung và phương án.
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

// Câu hỏi gửi ra màn hình. Kèm đáp án để trình duyệt tô đúng/sai ngay khi bấm; máy chủ vẫn tự chấm lại.
function publicRound(question, matchId) {
  const { position, ...dto } = presentQuestionWithKey({ ...question, position: question.round_no }, matchId);
  return { round_no: position, ...dto };
}

// Toàn bộ trạng thái trận để gửi cho màn hình.
// slim = true bỏ nội dung câu hỏi: màn hình đã có từ đầu trận, gửi lại sau mỗi lượt là phần nặng nhất nên không cần.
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
  // Câu hiện tại là câu đầu tiên chưa đủ hai lượt trả lời.
  const pending = rounds.find(round => (countByRound.get(round.round_no) || 0) < 2);
  // Ai cũng thấy đối thủ đã dùng kỹ năng, nhưng nội dung gợi ý chỉ trả về cho chính người dùng.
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

// Đọc trận đấu; lock cho phép khóa dòng (FOR SHARE khi đọc, FOR UPDATE khi sắp thay đổi).
async function loadMatch(connection, matchId, lock = '') {
  requireUuid(matchId, 'Không tìm thấy trận đấu.');
  const match = await connection.queryOne(
    'SELECT ' + matchColumns + ' FROM matches WHERE id = $1' + lock,
    [matchId]
  );
  if (!match) throw new Error('Không tìm thấy trận đấu.');
  return match;
}

// Trạng thái trận cho một người chơi (dùng khi mở lại trang hoặc nối lại mạng).
function getMatchState(matchId, participantId) {
  return db.transaction(async tx => {
    const match = await loadMatch(tx, matchId, ' FOR SHARE');
    return matchState(tx, match, participantId);
  });
}

// Tách hàm chọn câu hỏi ra làm tham số để kiểm thử đưa vào bộ câu cố định.
function createArenaService({ selectRoundQuestions = selectActiveQuestions } = {}) {
  // Tạo trận: kiểm môn, chọn câu hỏi, khóa hai người chơi, ghi trận và các câu trong một transaction.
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
      // Hàm chọn chỉ đưa ra ứng viên; từng câu vẫn phải qua kiểm tra của openRound.
      const selected = await selectRoundQuestions(tx, subject.id, wanted);
      if (!Array.isArray(selected) || !selected.length) throw new Error('Môn học chưa có câu hỏi để thi đấu.');
      if (selected.length > wanted || new Set(selected).size !== selected.length) {
        throw new Error('Danh sách câu hỏi của trận không hợp lệ.');
      }
      // Môn ít câu hơn số đã chọn thì chơi hết số câu đang có, nhưng máu vẫn theo số câu đã chọn,
      // để môn ít câu không biến thành trận một đòn là thua.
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
      // Bot chọn ngẫu nhiên thì giữ bí mật: màn hình vẫn chơi đúng kiểu đó nhưng không ghi tên.
      const hidden = options.botVariant === ArenaBot.RANDOM;
      return { ...state, local_bot: { ...practiceTicket(match.id, botVariant), hidden } };
    });
  }
  return { createMatch };
}

// Khung chung cho mọi thay đổi của trận: khóa dòng trận trước rồi mới xử lý.
// Hai người trả lời cùng một lúc sẽ được xử lý lần lượt, nên máu và kết quả không bị tính sai.
async function withMatchLock(matchId, work) {
  requireUuid(matchId, 'Không tìm thấy trận đấu.');
  return db.transaction(async tx => {
    // Chế độ không đổi sau khi tạo trận nên đọc trước không cần khóa. Đấu hạng phải khóa mùa giải trước rồi mới khóa trận,
    // cùng thứ tự với việc chốt mùa, để không bị deadlock.
    const existing = await tx.queryOne('SELECT mode FROM matches WHERE id = $1', [matchId]);
    if (!existing) throw new Error('Không tìm thấy trận đấu.');
    if (existing.mode === 'RANKED') await acquireArenaSeasonLock(tx);
    const match = await loadMatch(tx, matchId, ' FOR UPDATE');
    return work(tx, match);
  });
}

// Người gửi phải là một trong hai người chơi của trận.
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

// Câu chỉ được mở khi mọi câu trước đã đủ hai lượt. Trả về thời điểm lượt cuối để tính giờ.
async function precedingTurns(tx, matchId, roundNo) {
  const previous = await tx.queryOne(
    'SELECT count(*)::int AS attempts, max(answered_at) AS last_at'
      + ' FROM match_answers WHERE match_id = $1 AND round_no < $2',
    [matchId, roundNo]
  );
  if (previous.attempts !== (roundNo - 1) * 2) throw new Error('Câu hỏi này chưa tới lượt.');
  return previous.last_at;
}

// Lượt đã lưu của người này ở câu này (null nếu chưa trả lời).
async function existingTurn(tx, matchId, roundNo, slot) {
  return tx.queryOne(
    'SELECT is_correct, damage, response_seconds, answered_at FROM match_answers'
      + ' WHERE match_id = $1 AND round_no = $2 AND slot = $3',
    [matchId, roundNo, slot]
  );
}

// Câu nối cặp: kiểm một cặp vừa nối có đúng không, chưa tính là đã nộp bài.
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

// Xét trận đã có kết quả chưa. Hết máu trước thì thua ngay (KNOCKOUT).
// Đủ câu mà cả hai còn máu thì so lần lượt: máu còn lại, số câu đúng, tổng sát thương; bằng hết thì hòa.
// Trả về null nếu trận còn tiếp tục.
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

// Cộng hoặc trừ điểm hạng của môn trong mùa hiện tại, không để xuống dưới 0. Trả về số điểm thực sự thay đổi.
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

// Kết thúc trận: ghi thắng/thua/hòa, trả EXP, Xu và điểm hạng trong cùng transaction với việc đóng trận.
async function finishMatch(tx, match, players, outcome) {
  const { at } = await tx.queryOne('SELECT clock_timestamp() AS at');
  const ranked = match.mode === 'RANKED';
  const season = ranked ? await syncArenaSeason(tx, at) : null;
  const participants = await lockedUsers(tx, players.map(player => player.user_id));
  // Cả hai phải trả lời ít nhất một câu thì mới có thưởng, để không ai lập trận rồi bỏ để lấy Xu.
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

// Gọi sau mỗi lượt: có kết quả thì kết thúc trận, chưa thì trả lại trận như cũ.
async function settleIfResolved(tx, match, known = null) {
  if (match.status !== 'ACTIVE') return match;
  const players = known ?? await playerStats(tx, match.id);
  const rounds = await tx.queryOne('SELECT count(*)::int AS total FROM match_rounds WHERE match_id = $1', [match.id]);
  const outcome = concludedOutcome(players, rounds.total);
  return outcome ? finishMatch(tx, match, players, outcome) : match;
}

// Tạo câu trả lời cho bot: đáp án đúng, hoặc hết giờ nếu lượt đó bot phải sai.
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

// Gói kết quả một lượt để gửi về màn hình.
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

// Sát thương (12), thưởng nhanh (3) và mốc nhanh (5 giây) là hằng số trong cơ sở dữ liệu, chỉ cần đọc một lần.
let turnRules = null;
async function loadTurnRules(tx) {
  turnRules ??= await tx.queryOne(
    'SELECT v1_arena_base_damage() AS damage, v1_arena_fast_bonus() AS bonus, v1_arena_fast_answer_seconds() AS fast_seconds'
  );
  return turnRules;
}

// Gom mọi thứ cần biết để chấm một lượt vào một câu truy vấn: người chơi, các lượt trước, lượt đã lưu, có dùng kỹ năng không.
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

// Chấm một lượt trả lời. Thứ tự: khóa trận, kiểm người chơi và lượt, chấm đúng/sai, tính sát thương, lưu,
// rồi xét trận đã kết thúc chưa. botAccuracy chỉ có khi lượt này là của bot.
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
    // Lượt này đã lưu rồi (trình duyệt gửi lại do mạng chậm): trả đúng kết quả cũ, không tính lần hai.
    const { prior } = player;
    if (prior) return turnResult(player, round_no, prior, await matchState(tx, match, undefined, { slim: true }), timing, true);
    if (match.status !== 'ACTIVE') throw new Error('Trận đấu đã kết thúc.');

    if (player.attempts !== (round_no - 1) * 2) throw new Error('Câu hỏi này chưa tới lượt.');
    const question = await requireRoundQuestion(tx, match.id, round_no);
    const submission = botAccuracy === undefined ? input : botSubmission(question, botAccuracy);
    const graded = gradeQuestion(question, submission);
    const { at } = player;
    // Thời gian do màn hình của người chơi đo (answer_ms), nên mạng chậm không làm mất điểm trả lời nhanh.
    // Không có số này (lượt của bot) thì máy chủ tự đo.
    const elapsed = answer_ms !== undefined ? answer_ms / 1000
      : Math.max(0, secondsBetween(player.last_at ?? match.started_at, at) - introSecondsFor(round_no));
    const responseSeconds = Math.round(elapsed * 1000) / 1000;
    // Trả lời sau khi hết giờ thì tính là sai.
    if (responseSeconds > roundDeadlineSeconds(question)) graded.is_correct = false;
    // Đúng được 12 sát thương; trong 5 giây và không dùng kỹ năng thì thêm 3.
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
    // Trận kết thúc thì đọc lại người chơi vì vừa có thêm kết quả và phần thưởng.
    const state = await matchState(tx, updatedMatch, undefined,
      { slim: true, players: updatedMatch.status === 'ACTIVE' ? players : null });
    // Đáp án chỉ trả trong phản hồi riêng của người vừa trả lời, không phát chung cho cả phòng.
    return { ...turnResult(player, round_no, saved, state, timing, false),
      feedback: answerFeedback(question) };
  });
}

// Lượt của người chơi.
function submitTurnAnswer(input) {
  return submitTurn(input);
}

// Lượt của bot, chỉ máy chủ gọi được.
function submitBotTurn(matchId, botId, roundNo, willAnswerCorrectly) {
  if (typeof willAnswerCorrectly !== 'boolean') throw new Error('Mô phỏng lượt của bot không hợp lệ.');
  return submitTurn({ match_id: matchId, user_id: botId, round_no: roundNo }, willAnswerCorrectly);
}

// Dùng kỹ năng thú cưng cho câu đang mở. Bấm lại ở cùng một câu thì trả lại gợi ý cũ, không trừ thêm năng lượng.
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
    // Trận với bot chơi trên trình duyệt chưa lưu lượt nào cho đến khi kết thúc, nên không kiểm lượt trước được.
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
    // Trừ năng lượng của thú cưng; không đủ thì báo lỗi và không ghi gì.
    const energy = await petService.spendSkillEnergy(tx, player.user_id, pet.id);
    await tx.execute(
      'INSERT INTO match_pet_skills (match_id, slot, round_no, pet_id, skill, hint, used_at)'
        + ' VALUES ($1, $2, $3, $4, $5, $6, clock_timestamp())',
      [match.id, player.slot, roundNo, pet.id, help.skill, help.hint]
    );
    return { match_id: match.id, user_id: player.user_id, round_no: roundNo, ...help, pet_name: pet.name, energy, replayed: false };
  });
}

// ---- Trận với bot chơi ngay trên trình duyệt ----
// Lúc tạo trận, máy chủ phát một "vé": kiểu bot, hạt giống (seed) sinh nước đi của bot và chữ ký chống sửa.
// Trong trận không cần gửi gì lên. Hết trận trình duyệt gửi mọi câu trả lời một lần, máy chủ dùng lại đúng hạt giống đó
// để diễn lại trận, nên máu, đòn đánh và người thắng ra y như trên màn hình mà không phải tin số liệu trình duyệt gửi.
const ticketSecret = () => process.env.JWT_SECRET || 'local-practice';
// HMAC-SHA256 với khóa bí mật của máy chủ: không biết khóa thì không tự tạo được vé.
const ticketDigest = (label, matchId, variantId) =>
  createHmac('sha256', ticketSecret()).update(label + ':' + String(matchId).toLowerCase() + ':' + variantId).digest();

// Phát vé cho một trận. Hạt giống và chữ ký đều sinh từ mã trận nên máy chủ tính lại được, không cần lưu.
function practiceTicket(matchId, variantId) {
  const v = ArenaBot.variant(variantId);
  return {
    variant: v.id,
    seed: ticketDigest('seed', matchId, v.id).readUInt32BE(0),
    token: ticketDigest('ticket', matchId, v.id).subarray(0, 16).toString('hex'),
    time_scale: v.timeScale
  };
}

// Kiểm chữ ký của vé. timingSafeEqual so sánh trong thời gian cố định, tránh bị dò từng ký tự.
function checkTicket(matchId, variantId, token) {
  if (!ArenaBot.VARIANTS[variantId] || typeof token !== 'string' || !/^[0-9a-f]{32}$/.test(token)) return false;
  const expected = ticketDigest('ticket', matchId, variantId).subarray(0, 16);
  return timingSafeEqual(expected, Buffer.from(token, 'hex'));
}

// Trận diễn lại phải khớp ít nhất 80% thời gian thật đã trôi qua (kiểm thử đặt factor bằng 0).
const localPracticePace = { factor: 0.8, slackMs: 5000 };
const LOCAL_TURN_FIELDS = new Set(['round_no', 'selected_option_position', 'submitted_text', 'response', 'answer_ms']);

// Nhận cả trận đấu với bot, diễn lại từng câu, lưu các lượt rồi trả thưởng.
function settleLocalPractice(matchId, userId, input) {
  const { variant: variantId, token, turns, surrender = false } = input || {};
  if (!Array.isArray(turns) || turns.length > MAX_ROUNDS || typeof surrender !== 'boolean') {
    throw new Error('Kết quả trận đấu không hợp lệ.');
  }
  return withMatchLock(matchId, async (tx, match) => {
    const human = await requirePlayer(tx, match.id, userId);
    if (match.mode !== 'PRACTICE' || human.role === 'SYSTEM') throw new Error('Chỉ trận đấu với Bot mới gửi kết quả theo cách này.');
    if (!checkTicket(match.id, variantId, token)) throw new Error('Vé trận đấu với Bot không hợp lệ.');
    // Gửi lại vì mất phản hồi: trận đã chốt rồi thì trả lại đúng kết quả đó.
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

    // Diễn lại trận: mỗi câu chấm câu trả lời của người chơi và sinh nước đi của bot từ hạt giống.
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
        // Câu trả lời không thuộc câu hỏi này (dữ liệu bị sửa) thì tính là sai.
        graded = { is_correct: false };
      }
      const limitMs = ArenaBot.roundMs(question.type, variantId, question.stem) + ROUND_GRACE_SECONDS * 1000;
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
    // Chống gửi khống: trận không thể kết thúc nhanh hơn thời gian cần để chơi.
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

// Đầu hàng hoặc mất kết nối quá lâu: người kia thắng với lý do FORFEIT.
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

// Câu đã quá giờ mà có người chưa trả lời: ghi cho người đó một lượt sai,
// để người vẫn nối mạng nhưng không trả lời không giữ trận mãi được.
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

// Màn hình gọi khi đợi đối thủ quá lâu: đóng câu quá giờ rồi xét kết quả trận.
function concludeIfResolved(matchId, userId) {
  return withMatchLock(matchId, async (tx, match) => {
    await requirePlayer(tx, match.id, userId);
    const expiredTurns = await expireOverdueRound(tx, match);
    const state = await matchState(tx, await settleIfResolved(tx, match));
    return { ...state, expired_turns: expiredTurns };
  });
}

// Trận bị bỏ dở (tắt hẳn trình duyệt, máy chủ khởi động lại) quá 6 giờ thì hủy, không tính thắng thua hay thưởng.
// Chạy một lần lúc máy chủ khởi động.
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
