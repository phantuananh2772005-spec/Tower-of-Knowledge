// Thử thách hằng ngày: mỗi ngày một gói câu từ các môn đã đăng ký, phần lớn là ôn lại, xếp hạng theo tỉ lệ đúng.
const { randomInt } = require('node:crypto');
const db = require('../database/db');
const { answerFeedback, gradeQuestion, presentQuestion } = require('./study-questions');
const { awardRepeatXpInTransaction } = require('./economy.service');
const { mutateCoinsInTransaction } = require('./wallet.service');
const { recordQuestionAnswer } = require('./question-stats');
const { strikeBoss } = require('./world-boss.service');

// Ba cỡ gói, trong đó khoảng 70% là câu đã gặp. Mỗi câu đúng được 2 Xu và 5 EXP.
const PACK_SIZES = [10, 20, 30];
const REVIEW_SHARE = 0.7;
const COINS_PER_CORRECT = 2;
const XP_PER_CORRECT = 5;
const LEADERBOARD_SIZE = 20;
const QUESTION_COLUMNS = 'q.id, q.lineage_id, q.subject_id, q.type, q.stem, q.bloom_level, q.difficulty,'
  + ' q.payload, q.explanation, q.options';

function shuffle(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

// Ngày hôm nay theo giờ Việt Nam.
function vietnamToday(connection) {
  return connection.queryOne(
    "SELECT (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS day, clock_timestamp() AS now"
  );
}

// Khóa người chơi để bấm bắt đầu hai lần không tạo hai gói.
async function lockLearner(tx, userId) {
  const user = await tx.queryOne(
    "SELECT id, coin_balance, xp FROM users WHERE id = $1 AND disabled_at IS NULL"
      + " AND role IN ('LEARNER', 'ADMIN') FOR UPDATE",
    [userId]
  );
  if (!user) throw new Error('Không tìm thấy người chơi đang hoạt động.');
  return user;
}

// Mọi câu đang dùng của các môn đã đăng ký, kèm lịch sử của người học: đã gặp chưa, lần gần nhất có sai không.
function candidatePool(connection, userId) {
  return connection.query(`
    SELECT q.id, q.subject_id, st.lineage_id IS NOT NULL AS seen,
           (st.last_wrong_at IS NOT NULL
             AND (st.last_correct_at IS NULL OR st.last_wrong_at > st.last_correct_at)) AS weak,
           st.last_seen_at
    FROM v_question_bank q
    JOIN enrollments e ON e.subject_id = q.subject_id AND e.user_id = $1
    LEFT JOIN user_question_stats st ON st.user_id = $1 AND st.lineage_id = q.lineage_id
    WHERE q.is_active
  `, [userId]);
}

// Chọn câu cho gói: khoảng 70% ôn lại và 30% câu mới. Phần ôn ưu tiên câu lần gần nhất trả lời sai,
// rồi đến câu lâu chưa gặp. Một bên không đủ thì lấy bên kia bù vào.
function choosePack(pool, packSize) {
  const seen = pool.filter(question => question.seen).sort((a, b) =>
    Number(b.weak) - Number(a.weak) || new Date(a.last_seen_at) - new Date(b.last_seen_at));
  const fresh = shuffle(pool.filter(question => !question.seen));
  const reviewTarget = Math.round(packSize * REVIEW_SHARE);
  const reviewWanted = Math.max(reviewTarget, packSize - fresh.length);
  // Câu sai luôn được đưa vào trước; phần còn lại xáo trong nhóm lâu chưa gặp để các ngày không trùng nhau.
  const weak = seen.filter(question => question.weak).slice(0, reviewWanted);
  const rest = seen.filter(question => !question.weak);
  const slots = reviewWanted - weak.length;
  const review = [...weak, ...shuffle(rest.slice(0, slots * 2)).slice(0, slots)];
  const picked = fresh.slice(0, packSize - review.length);
  const reviewIds = new Set(review.map(question => question.id));
  return {
    ids: shuffle([...review, ...picked]).slice(0, packSize).map(question => question.id),
    reviewIds
  };
}

// Các câu đã phát của gói.
async function issuedQuestions(connection, sessionId) {
  return connection.query(
    'SELECT issued.position, ' + QUESTION_COLUMNS
      + ' FROM study_session_questions issued JOIN v_question_bank q ON q.id = issued.question_id'
      + ' WHERE issued.session_id = $1 ORDER BY issued.position',
    [sessionId]
  );
}

// Các câu đã trả lời.
async function readAnswers(connection, sessionId) {
  return connection.query(
    'SELECT attempt_no, question_position, is_correct, selected_option_position, submitted_text, response'
      + ' FROM session_answers WHERE session_id = $1 ORDER BY attempt_no',
    [sessionId]
  );
}

// Thông tin gói gửi cho màn hình; điểm và phần thưởng chỉ có khi đã nộp.
function publicRun(run) {
  if (!run) return null;
  const finished = Boolean(run.finished_at);
  return {
    challenge_date: run.challenge_date, pack_size: run.pack_size, question_count: run.question_count,
    review_count: run.review_count, started_at: run.started_at, finished_at: run.finished_at,
    answer_count: finished ? run.answer_count : undefined,
    correct_count: finished ? run.correct_count : undefined,
    accuracy_percent: finished ? Math.round(100 * run.correct_count / run.question_count) : undefined,
    duration_seconds: finished ? run.duration_seconds : undefined,
    coins_awarded: finished ? run.coins_awarded : undefined,
    xp_awarded: finished ? run.xp_awarded : undefined
  };
}

// Gói đang làm dở: câu hỏi và các câu đã trả lời, để tải lại trang vẫn làm tiếp được.
async function runState(connection, run) {
  const questions = await issuedQuestions(connection, run.session_id);
  const answers = await readAnswers(connection, run.session_id);
  const byPosition = new Map(questions.map(question => [question.position, question]));
  return {
    ...publicRun(run),
    questions: questions.map(question => presentQuestion(question, run.session_id)),
    answers: answers.map(answer => ({
      position: answer.question_position,
      is_correct: answer.is_correct,
      selected_option_position: answer.selected_option_position,
      submitted_text: answer.submitted_text,
      response: answer.response,
      ...answerFeedback(byPosition.get(answer.question_position))
    }))
  };
}

const RUN_COLUMNS = 'user_id, challenge_date::text AS challenge_date, session_id, pack_size, question_count,'
  + ' review_count, started_at, finished_at, answer_count, correct_count, duration_seconds, coins_awarded, xp_awarded';

// Gói của một ngày.
function readRun(connection, userId, day, lock = '') {
  return connection.queryOne(
    'SELECT ' + RUN_COLUMNS + ' FROM daily_challenge_runs WHERE user_id = $1 AND challenge_date = $2::date' + lock,
    [userId, day]
  );
}

// Màn hình chính của thử thách: hôm nay đã làm chưa, có bao nhiêu câu để ôn.
async function getToday(userId) {
  return db.transaction(async tx => {
    const { day } = await vietnamToday(tx);
    const run = await readRun(tx, userId, day);
    const pool = await candidatePool(tx, userId);
    const subjects = new Set(pool.map(question => question.subject_id));
    return {
      challenge_date: day,
      pack_sizes: PACK_SIZES,
      available_count: pool.length,
      review_available: pool.filter(question => question.seen).length,
      subject_count: subjects.size,
      run: run ? (run.finished_at ? publicRun(run) : await runState(tx, run)) : null
    };
  });
}

// Mở gói hôm nay. Mỗi ngày một gói; đã mở mà chưa xong thì trả lại gói đó.
async function startRun(userId, packSize) {
  if (!PACK_SIZES.includes(packSize)) throw new Error('Gói thử thách chỉ có 10, 20 hoặc 30 câu.');
  return db.transaction(async tx => {
    await lockLearner(tx, userId);
    const { day } = await vietnamToday(tx);
    const existing = await readRun(tx, userId, day, ' FOR UPDATE');
    if (existing?.finished_at) throw new Error('Hôm nay bạn đã hoàn thành thử thách. Hẹn gặp lại ngày mai!');
    if (existing) return runState(tx, existing);

    const pool = await candidatePool(tx, userId);
    if (!pool.length) throw new Error('Hãy đăng ký ít nhất một môn có câu hỏi để nhận thử thách hằng ngày.');
    const { ids, reviewIds } = choosePack(pool, packSize);
    // Giữ các câu đã chọn để quản trị viên không ẩn chúng trong lúc phát gói.
    const locked = await tx.query(
      "SELECT id FROM questions WHERE id = ANY($1::uuid[]) AND status = 'ACTIVE' FOR SHARE", [ids]
    );
    if (locked.length !== ids.length) throw new Error('Ngân hàng câu hỏi vừa thay đổi. Hãy thử lại.');

    const session = await tx.queryOne(
      "INSERT INTO study_sessions (user_id, kind, started_at) VALUES ($1, 'DAILY', clock_timestamp()) RETURNING id, started_at",
      [userId]
    );
    await tx.execute(
      'INSERT INTO study_session_questions (session_id, position, question_id)'
        + ' SELECT $1, seq::integer, question_id FROM unnest($2::uuid[]) WITH ORDINALITY AS issued(question_id, seq)',
      [session.id, ids]
    );
    const run = await tx.queryOne(
      'INSERT INTO daily_challenge_runs (user_id, challenge_date, session_id, pack_size, question_count, review_count, started_at)'
        + ' VALUES ($1, $2::date, $3, $4, $5, $6, $7) RETURNING ' + RUN_COLUMNS,
      [userId, day, session.id, packSize, ids.length, ids.filter(id => reviewIds.has(id)).length, session.started_at]
    );
    return runState(tx, run);
  });
}

// Lấy gói đang làm của hôm nay, chưa mở hoặc đã xong thì báo lỗi.
async function openRun(tx, userId) {
  await lockLearner(tx, userId);
  const { day, now } = await vietnamToday(tx);
  const run = await readRun(tx, userId, day, ' FOR UPDATE');
  if (!run) throw new Error('Hôm nay bạn chưa mở gói thử thách nào.');
  if (run.finished_at) throw new Error('Thử thách hôm nay đã kết thúc.');
  return { run, now };
}

const answerFields = new Set(['position', 'selected_option_position', 'submitted_text', 'response']);

// Chấm và lưu một câu, mỗi câu chỉ trả lời một lần. Câu đúng còn gây sát thương lên Boss mùa.
async function answerQuestion(userId, submission = {}) {
  if (Object.keys(submission).some(key => !answerFields.has(key))
    || !Number.isInteger(submission.position) || submission.position < 1) {
    throw new Error('Lượt trả lời không hợp lệ.');
  }
  return db.transaction(async tx => {
    const { run } = await openRun(tx, userId);
    const questions = await issuedQuestions(tx, run.session_id);
    const question = questions.find(item => item.position === submission.position);
    if (!question) throw new Error('Câu hỏi không thuộc gói hôm nay.');
    const answers = await readAnswers(tx, run.session_id);
    if (answers.some(answer => answer.question_position === question.position)) {
      throw new Error('Câu này đã được trả lời.');
    }
    const { selected_option_position, submitted_text, response } = submission;
    const graded = gradeQuestion(question, { selected_option_position, submitted_text, response });
    await tx.execute(
      'INSERT INTO session_answers (session_id, attempt_no, question_position, is_correct,'
        + ' selected_option_position, submitted_text, response) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [run.session_id, answers.length + 1, question.position, graded.is_correct,
        graded.selected_option_position, graded.submitted_text, graded.response]
    );
    await recordQuestionAnswer(tx, userId, question.id, graded.is_correct);
    const bossHit = graded.is_correct ? await strikeBoss(tx, userId, question.id) : null;
    return {
      boss_hit: bossHit?.damage ? bossHit : null,
      position: question.position,
      is_correct: graded.is_correct,
      ...answerFeedback(question),
      answered: answers.length + 1,
      correct: answers.filter(answer => answer.is_correct).length + Number(graded.is_correct),
      question_count: run.question_count
    };
  });
}

// Nộp gói: tính số câu đúng, thời gian, trả Xu và EXP rồi báo thứ hạng.
async function finishRun(userId) {
  return db.transaction(async tx => {
    const { run, now } = await openRun(tx, userId);
    const answers = await readAnswers(tx, run.session_id);
    const correct = answers.filter(answer => answer.is_correct).length;
    const duration = Math.max(0, Math.round((now - run.started_at) / 1000));
    const coins = correct * COINS_PER_CORRECT;
    let wallet = null;
    if (coins) {
      wallet = await mutateCoinsInTransaction(tx, userId, coins, 'DAILY_CHALLENGE_REWARD', {
        note: 'Thưởng Thử thách hằng ngày ' + run.challenge_date, occurred_at: now
      });
    }
    const xp = correct ? await awardRepeatXpInTransaction(tx, userId, correct * XP_PER_CORRECT, {
      kind: 'DAILY_CHALLENGE_REWARD', occurred_at: now, study_session_id: run.session_id
    }) : null;
    await tx.execute(
      "UPDATE study_sessions SET finished_at = $2, finish_kind = 'SUBMITTED' WHERE id = $1", [run.session_id, now]
    );
    const finished = await tx.queryOne(
      'UPDATE daily_challenge_runs SET finished_at = $3, answer_count = $4, correct_count = $5, duration_seconds = $6,'
        + ' coins_awarded = $7, xp_awarded = $8 WHERE user_id = $1 AND challenge_date = $2::date RETURNING ' + RUN_COLUMNS,
      [userId, run.challenge_date, now, answers.length, correct, duration, coins, xp?.xp_awarded ?? 0]
    );
    const board = await leaderboardIn(tx, run.challenge_date, userId);
    return {
      ...publicRun(finished),
      rank: board.me?.rank ?? null,
      wallet: { coin_balance: wallet?.coin_balance ?? null, total_xp: xp?.total_xp ?? null }
    };
  });
}

// Xếp hạng trong ngày: tỉ lệ đúng trước, bằng nhau thì gói nhiều câu hơn, rồi làm nhanh hơn, rồi xong sớm hơn.
async function leaderboardIn(connection, day, userId) {
  const rows = await connection.query(`
    SELECT r.user_id, u.display_name, u.username, r.pack_size, r.question_count, r.correct_count,
           r.duration_seconds, round(100.0 * r.correct_count / r.question_count)::int AS accuracy_percent,
           rank() OVER (ORDER BY r.correct_count::numeric / r.question_count DESC, r.question_count DESC,
                        r.duration_seconds, r.finished_at)::int AS rank
    FROM daily_challenge_runs r JOIN users u ON u.id = r.user_id
    WHERE r.challenge_date = $1::date AND r.finished_at IS NOT NULL AND u.disabled_at IS NULL
    ORDER BY rank, r.user_id
  `, [day]);
  const view = row => ({
    rank: row.rank, user_id: row.user_id, display_name: row.display_name || row.username,
    pack_size: row.pack_size, question_count: row.question_count, correct_count: row.correct_count,
    accuracy_percent: row.accuracy_percent, duration_seconds: row.duration_seconds
  });
  const me = userId ? rows.find(row => row.user_id === userId) : null;
  return { challenge_date: day, player_count: rows.length, top: rows.slice(0, LEADERBOARD_SIZE).map(view), me: me ? view(me) : null };
}

// Bảng xếp hạng của một ngày, mặc định hôm nay.
async function getLeaderboard(userId, date = null) {
  if (date !== null && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date))) {
    throw new Error('Ngày không hợp lệ.');
  }
  const day = date ?? (await vietnamToday(db)).day;
  return leaderboardIn(db, day, userId);
}

module.exports = { PACK_SIZES, choosePack, getToday, startRun, answerQuestion, finishRun, getLeaderboard };
