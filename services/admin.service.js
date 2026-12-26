// Phần quản trị: số liệu tổng quan, quản lý tài khoản, điều chỉnh Xu, theo dõi việc học và các số liệu cần chú ý.
// Phần soạn nội dung (môn, chương, mốc, câu hỏi, thú cưng) nằm ở admin-content.service.js.

const db = require('../database/db');
const content = require('./admin-content.service');
const { deriveRankTitle } = require('../core/rules/economy.rules');
const { replayExtreme, extremePrompt } = require('../core/rules/extreme.rules');
const { mutateCoinsInTransaction } = require('./wallet.service');

// Các cột được phép gửi ra trang quản trị; không có mật khẩu băm.
const USER_COLUMNS = [
  'id', 'username', 'email', 'display_name', 'role', 'xp', 'coin_balance',
  'streak_days', 'last_active_date', 'created_at', 'disabled_at'
];
const userColumns = USER_COLUMNS.join(', ');
const qualifiedUserColumns = USER_COLUMNS.map(column => 'u.' + column).join(', ');

// Thêm danh hiệu suy ra từ EXP.
function formatUser(user) {
  return { ...user, rank_title: deriveRankTitle(user.xp) };
}

// Các con số tổng: người dùng, môn, câu hỏi, trận đấu, cùng 5 người mới và 5 trận gần nhất.
async function getSystemStats() {
  const [overview, recentUsers, recentMatches] = await Promise.all([
    db.queryOne(`
      SELECT (SELECT count(*) FROM users)::integer AS user_count,
             (SELECT count(*) FROM subjects)::integer AS subject_count,
             (SELECT count(*) FROM chapters)::integer AS chapter_count,
             (SELECT count(*) FROM milestones)::integer AS milestone_count,
             (SELECT count(*) FROM questions)::integer AS question_count,
             (SELECT count(*) FROM matches)::integer AS match_count,
             (SELECT count(*) FROM v_study_session_stats
                WHERE kind = 'EXTREME' AND finished_at IS NOT NULL AND answer_count > 0)::integer AS extreme_session_count,
             (SELECT count(*) FROM coin_ledger)::integer AS transaction_count,
             (SELECT count(*) FROM users WHERE role = 'LEARNER')::integer AS learner_count,
             (SELECT count(*) FROM subjects WHERE status = 'ACTIVE')::integer AS active_subject_count,
             (SELECT count(*) FROM questions WHERE status = 'ACTIVE')::integer AS active_question_count,
             (SELECT coalesce(sum(coin_balance), 0) FROM users) AS coin_balance_total
    `),
    db.query('SELECT ' + userColumns + " FROM users WHERE role <> 'SYSTEM' ORDER BY created_at DESC, id DESC LIMIT 5"),
    db.query(`
      SELECT m.id, m.subject_id, m.mode, m.status, m.started_at, m.finished_at, m.finish_reason,
             p.user_id AS winner_id, u.display_name AS winner_display_name
      FROM matches m
      LEFT JOIN match_players p ON p.match_id = m.id AND p.result = 'WIN'
      LEFT JOIN users u ON u.id = p.user_id
      ORDER BY m.started_at DESC, m.id DESC LIMIT 5
    `)
  ]);
  return {
    overview: { ...overview, coin_balance_total: Number(overview.coin_balance_total) },
    recent_users: recentUsers.map(formatUser),
    recent_matches: recentMatches
  };
}

// Danh sách tài khoản, mới tạo đứng trước.
async function listUsers() {
  const users = await db.query('SELECT ' + userColumns + ' FROM users ORDER BY created_at DESC, id DESC');
  return users.map(formatUser);
}

// Khóa chung cho thao tác trên tài khoản, rồi kiểm lại người thao tác vẫn là quản trị viên.
// Nhờ khóa này, hai quản trị viên hạ quyền nhau cùng lúc cũng không làm hệ thống mất hết quản trị viên.
async function lockManagedUser(tx, userId, actorId) {
  // Khóa để các thay đổi xếp hàng: hai người cùng lúc không thể gỡ mất quản trị viên cuối cùng.
  await tx.queryOne("SELECT pg_advisory_xact_lock(hashtextextended('app_v1.admin.accounts', 0))");
  if (actorId) {
    const actor = await tx.queryOne('SELECT role, disabled_at FROM users WHERE id = $1', [actorId]);
    if (actor?.role !== 'ADMIN' || actor.disabled_at) throw new Error('Không có quyền quản trị.');
  }
  const user = await tx.queryOne('SELECT ' + userColumns + ' FROM users WHERE id = $1 FOR UPDATE', [userId]);
  if (!user) throw new Error('Người dùng không tồn tại.');
  if (user.role === 'SYSTEM') throw new Error('Không thể thay đổi tài khoản hệ thống.');
  return user;
}

// Không cho tự hạ quyền hoặc tự khóa, và luôn phải còn ít nhất một quản trị viên đang hoạt động.
async function requireOtherAdmin(tx, user, actorId) {
  if (user.role !== 'ADMIN' || user.disabled_at) return;
  if (user.id === actorId) throw new Error('Không thể hạ quyền hoặc vô hiệu hóa tài khoản của chính bạn.');
  const other = await tx.queryOne(
    "SELECT 1 FROM users WHERE role = 'ADMIN' AND disabled_at IS NULL AND id <> $1 LIMIT 1",
    [user.id]
  );
  if (!other) throw new Error('Phải giữ ít nhất một quản trị viên đang hoạt động.');
}

// Đổi vai trò. Tăng session_version để người đó phải đăng nhập lại với quyền mới.
async function updateUserRole(userId, role, actorId) {
  if (!['LEARNER', 'ADMIN'].includes(role)) throw new Error('Vai trò không hợp lệ.');
  return db.transaction(async tx => {
    const user = await lockManagedUser(tx, userId, actorId);
    if (user.role === role) return formatUser(user);
    if (role === 'LEARNER') await requireOtherAdmin(tx, user, actorId);
    const changed = await tx.queryOne(
      'UPDATE users SET role = $2, session_version = session_version + 1 WHERE id = $1 RETURNING ' + userColumns,
      [userId, role]
    );
    return formatUser(changed);
  });
}

// Khóa hoặc mở tài khoản. Khóa thì phiên đang mở và mã khôi phục mật khẩu đều hết hiệu lực. Dữ liệu học vẫn giữ nguyên.
async function setUserDisabled(userId, disabled, actorId) {
  if (typeof disabled !== 'boolean') throw new Error('Trạng thái tài khoản không hợp lệ.');
  return db.transaction(async tx => {
    const user = await lockManagedUser(tx, userId, actorId);
    if (Boolean(user.disabled_at) === disabled) return formatUser(user);
    if (disabled) await requireOtherAdmin(tx, user, actorId);
    const changed = await tx.queryOne(
      'UPDATE users SET disabled_at = CASE WHEN $2 THEN clock_timestamp() ELSE NULL END,'
        + ' session_version = session_version + 1 WHERE id = $1 RETURNING ' + userColumns,
      [userId, disabled]
    );
    if (disabled) await tx.execute('DELETE FROM password_resets WHERE user_id = $1', [userId]);
    return formatUser(changed);
  });
}

// Cộng hoặc trừ Xu, có ghi lý do và ai đã làm vào sổ giao dịch.
async function adjustUserCoins(userId, delta, note, adminId = null) {
  if (!Number.isSafeInteger(delta) || delta === 0 || delta < -2147483648 || delta > 2147483647) {
    throw new Error('Số Xu điều chỉnh phải là số nguyên hợp lệ và khác 0.');
  }
  if (note != null && typeof note !== 'string') throw new Error('Lý do điều chỉnh không hợp lệ.');
  return db.transaction(async tx => {
    const reason = note?.trim() || 'Điều chỉnh bởi quản trị viên';
    return mutateCoinsInTransaction(tx, userId, delta, 'ADMIN_ADJUSTMENT', { note: reason, actor_id: adminId });
  });
}

// Đổi số giây thành dạng dễ đọc: 1g 5p 20s.
function formatDuration(seconds) {
  if (seconds == null) return null;
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const remainder = total % 60 + 's';
  if (minutes >= 60) return Math.floor(minutes / 60) + 'g ' + minutes % 60 + 'p ' + remainder;
  return minutes ? minutes + 'p ' + remainder : remainder;
}

// PostgreSQL trả số thập phân dưới dạng chuỗi, đổi lại thành số.
function numeric(value) {
  return value == null ? null : Number(value);
}

// Viết câu trả lời dạng nối cặp hoặc sắp xếp thành một dòng chữ.
function answerText(value) {
  if (!Array.isArray(value)) return value;
  return value.map(item => typeof item === 'string' ? item : item.left + ' ↔ ' + item.right).join(' → ');
}

// Một câu trả lời để quản trị viên đọc: người học chọn gì, đáp án đúng là gì, tra lý thuyết mấy lần.
function formatAttempt(row) {
  const { payload, selected_text, option_answer, session_kind, ...attempt } = row;
  const response = attempt.response;
  let submitted = selected_text ?? attempt.submitted_text;
  if (response?.kind === 'TIMEOUT') submitted = 'Hết giờ';
  if (response?.kind === 'MATCHING') submitted = answerText(response.pairs);
  if (response?.kind === 'ORDERING') submitted = answerText(response.tokens);
  let expected = option_answer ?? payload?.blank_answer ?? payload?.pairs ?? payload?.correct_order;
  if (session_kind === 'EXTREME' && attempt.type === 'MATCHING') expected = payload.pairs[0].right;
  return {
    ...attempt,
    stem: session_kind === 'EXTREME' ? extremePrompt({ ...attempt, payload }) : attempt.stem,
    seconds: numeric(attempt.seconds),
    answer_text: submitted,
    correct_answer_text: answerText(expected),
    lookup_count: attempt.lookups.length
  };
}

// Mọi câu trả lời của các phiên học, gom theo phiên.
async function loadAttempts(sessionIds) {
  if (!sessionIds.length) return new Map();
  const rows = await db.query(`
    SELECT a.session_id, a.attempt_no, a.question_position, q.id AS question_id, s.kind AS session_kind,
           q.type, q.bloom_level, q.difficulty, q.stem, q.explanation, q.payload,
           a.is_correct, a.seconds, a.selected_option_position, a.submitted_text, a.response,
           chosen.text AS selected_text, expected.text AS option_answer,
           coalesce(events.lookups, '[]'::jsonb) AS lookups
    FROM session_answers a
    JOIN study_sessions s ON s.id = a.session_id
    JOIN study_session_questions issued
      ON issued.session_id = a.session_id AND issued.position = a.question_position
    JOIN questions q ON q.id = issued.question_id
    LEFT JOIN question_options chosen
      ON chosen.question_id = q.id AND chosen.position = a.selected_option_position
    LEFT JOIN question_options expected ON expected.question_id = q.id AND expected.is_correct
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object(
        'lookup_no', l.lookup_no, 'opened_at', l.opened_at,
        'duration_seconds', l.duration_seconds, 'offset_seconds', l.offset_seconds,
        'context', l.context
      ) ORDER BY l.lookup_no) AS lookups
      FROM session_answer_lookups l WHERE l.session_id = a.session_id AND l.attempt_no = a.attempt_no
    ) events ON true
    WHERE a.session_id = ANY($1::uuid[])
    ORDER BY a.session_id, a.attempt_no
  `, [sessionIds]);
  const bySession = new Map();
  for (const { session_id, ...row } of rows) {
    if (!bySession.has(session_id)) bySession.set(session_id, []);
    bySession.get(session_id).push(formatAttempt(row));
  }
  return bySession;
}

// Các phiên học đã kết thúc kèm từng câu trả lời; lọc theo người học nếu có userId.
async function loadSessions(userId = null, limit = null) {
  const rows = await db.query(`
    SELECT t.session_id AS id, t.user_id, t.kind, t.milestone_id, t.step_no,
           t.started_at, t.finished_at, t.finish_kind,
           t.answer_count::integer, t.correct_count::integer, t.accuracy_percent,
           t.total_lookups::integer, t.average_seconds, t.duration_seconds,
           t.scored_question_count::integer, t.scored_correct_count::integer, t.scored_accuracy_percent,
           s.id AS subject_id, s.name AS subject_name, c.title AS chapter_title, m.title AS milestone_title,
           u.display_name, u.username, u.xp
    FROM v_study_session_stats t
    JOIN users u ON u.id = t.user_id
    LEFT JOIN milestones m ON m.id = t.milestone_id
    LEFT JOIN chapters c ON c.id = m.chapter_id
    JOIN subjects s ON s.id = coalesce(t.subject_id, c.subject_id)
    WHERE t.finished_at IS NOT NULL AND (t.kind <> 'EXTREME' OR t.answer_count > 0)
      AND ($1::uuid IS NULL OR t.user_id = $1)
    ORDER BY t.finished_at DESC, t.session_id DESC LIMIT $2
  `, [userId, limit]);
  const bySession = await loadAttempts(rows.map(row => row.id));
  return rows.map(({ xp, ...session }) => {
    const attempts = bySession.get(session.id) ?? [];
    const duration = numeric(session.duration_seconds);
    const extreme = session.kind === 'EXTREME' ? replayExtreme(attempts, session.scored_question_count) : null;
    return {
      ...session,
      rank_title: deriveRankTitle(xp),
      accuracy_percent: numeric(session.accuracy_percent),
      scored_accuracy_percent: numeric(session.scored_accuracy_percent),
      average_seconds: numeric(session.average_seconds),
      duration_seconds: duration,
      formatted_duration: formatDuration(duration),
      attempts,
      extreme_stats: extreme ? { score: extreme.score, best_combo: extreme.best_combo, round: extreme.round } : null
    };
  });
}

// Tiến độ từng mốc của người học.
async function getActivityLogs(userId = null) {
  return db.query(`
    SELECT u.id AS user_id, u.username, u.display_name, s.id AS subject_id, s.name AS subject_name,
           c.title AS chapter_title, m.id AS milestone_id, m.title AS milestone_title, p.status,
           p.current_step, p.completed_steps, p.total_steps, p.completed_at, p.xp_earned,
           p.coins_earned::integer
    FROM v_milestone_progress p
    JOIN users u ON u.id = p.user_id
    JOIN milestones m ON m.id = p.milestone_id
    JOIN chapters c ON c.id = m.chapter_id
    JOIN subjects s ON s.id = c.subject_id
    WHERE p.status <> 'LOCKED' AND ($1::uuid IS NULL OR u.id = $1)
    ORDER BY p.completed_at DESC NULLS LAST, c.sort_order, m.sort_order, m.id, u.id
  `, [userId]);
}

// Hoạt động học gần đây của toàn hệ thống.
async function getLearningActivityFeed() {
  const [totals, recent_activities, activity_logs] = await Promise.all([
    db.queryOne(`
      SELECT count(*)::integer AS total_sessions, count(DISTINCT user_id)::integer AS total_learners_active,
             round(avg(accuracy_percent)) AS avg_accuracy, sum(duration_seconds) AS total_study_time_seconds,
             coalesce(sum(total_lookups), 0)::integer AS total_lookups
      FROM v_study_session_stats WHERE finished_at IS NOT NULL AND (kind <> 'EXTREME' OR answer_count > 0)
    `),
    loadSessions(null, 10),
    getActivityLogs()
  ]);
  return {
    summary: {
      ...totals,
      avg_accuracy: numeric(totals.avg_accuracy),
      total_study_time_seconds: numeric(totals.total_study_time_seconds),
      formatted_total_time: formatDuration(totals.total_study_time_seconds)
    },
    recent_activities,
    activity_logs
  };
}

// Danh sách học viên kèm số phiên, tỉ lệ đúng, thời gian học.
async function getLearnersTelemetryList() {
  const users = await db.query(`
    WITH learning AS (
      SELECT user_id, count(*)::integer AS total_sessions, round(avg(accuracy_percent)) AS avg_accuracy,
             sum(duration_seconds) AS total_study_time_seconds, sum(total_lookups)::integer AS total_lookups,
             max(finished_at) AS last_finished_at
      FROM v_study_session_stats WHERE finished_at IS NOT NULL AND (kind <> 'EXTREME' OR answer_count > 0)
      GROUP BY user_id
    ), progress AS (
      SELECT user_id, count(*)::integer AS completed_milestones
      FROM milestone_progress WHERE completed_at IS NOT NULL GROUP BY user_id
    )
    SELECT ` + qualifiedUserColumns + `, coalesce(l.total_sessions, 0) AS total_sessions, l.avg_accuracy,
           l.total_study_time_seconds, coalesce(l.total_lookups, 0) AS total_lookups,
           coalesce(p.completed_milestones, 0) AS completed_milestones,
           coalesce(l.last_finished_at, u.last_active_date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', u.created_at)
             AS last_activity_at
    FROM users u
    LEFT JOIN learning l ON l.user_id = u.id
    LEFT JOIN progress p ON p.user_id = u.id
    WHERE u.role <> 'SYSTEM'
    ORDER BY last_activity_at DESC, u.created_at DESC, u.id
  `);
  return users.map(user => ({
    ...formatUser(user),
    avg_accuracy: numeric(user.avg_accuracy),
    total_study_time_seconds: numeric(user.total_study_time_seconds),
    formatted_duration: formatDuration(user.total_study_time_seconds)
  }));
}

// Tìm câu học viên hay sai nhất, sắp theo tỉ lệ sai. Không tính lượt chơi Cực Hạn.
function collectWeaknesses(sessions, weights) {
  const weightByQuestion = new Map(weights.map(row => [row.question_id, numeric(row.review_weight)]));
  const byQuestion = new Map();
  for (const session of sessions) {
    if (session.kind === 'EXTREME') continue;
    for (const attempt of session.attempts) {
      const { question_id, stem, correct_answer_text, explanation } = attempt;
      if (!byQuestion.has(question_id)) {
        byQuestion.set(question_id, {
          question_id, stem, correct_answer_text, explanation, wrong_count: 0, answer_count: 0,
          timed_count: 0, total_seconds: 0, total_lookups: 0, last_lookup_at: null
        });
      }
      const stats = byQuestion.get(question_id);
      stats.answer_count++;
      if (!attempt.is_correct) stats.wrong_count++;
      if (attempt.seconds != null) {
        stats.timed_count++;
        stats.total_seconds += attempt.seconds;
      }
      stats.total_lookups += attempt.lookup_count;
      for (const { opened_at } of attempt.lookups) {
        if (!stats.last_lookup_at || Date.parse(opened_at) > Date.parse(stats.last_lookup_at)) {
          stats.last_lookup_at = opened_at;
        }
      }
    }
  }
  return [...byQuestion.values()].map(({ timed_count, total_seconds, ...item }) => ({
    ...item,
    correct_count: item.answer_count - item.wrong_count,
    wrong_percent: Math.round(100 * item.wrong_count / item.answer_count),
    average_seconds: timed_count ? Math.round(total_seconds * 10 / timed_count) / 10 : null,
    weight: weightByQuestion.get(item.question_id) ?? null
  })).sort((a, b) => b.wrong_percent - a.wrong_percent || (b.weight ?? 0) - (a.weight ?? 0));
}

// Trang chi tiết một học viên: chỉ số chung, các phiên học, điểm yếu, tiến độ.
async function getLearnerDeepTelemetry(userId) {
  const user = await db.queryOne('SELECT ' + userColumns + ' FROM users WHERE id = $1', [userId]);
  if (!user) throw new Error('Không tìm thấy học viên.');
  const [sessions, checkpoints_progress, weights] = await Promise.all([
    loadSessions(userId),
    getActivityLogs(userId),
    db.query('SELECT q.id AS question_id, st.review_weight FROM user_question_stats st'
      + ' JOIN questions q ON q.lineage_id = st.lineage_id WHERE st.user_id = $1', [userId])
  ]);

  let total_questions = 0;
  let total_correct = 0;
  let total_time_seconds = null;
  let totalAnswerSeconds = 0;
  let timedAnswers = 0;
  let total_lookups = 0;
  for (const session of sessions) {
    if (session.duration_seconds != null) total_time_seconds = (total_time_seconds ?? 0) + session.duration_seconds;
    for (const attempt of session.attempts) {
      total_questions++;
      if (attempt.is_correct) total_correct++;
      total_lookups += attempt.lookup_count;
      if (attempt.seconds != null) {
        timedAnswers++;
        totalAnswerSeconds += attempt.seconds;
      }
    }
  }

  return {
    user: formatUser(user),
    kpi: {
      total_sessions: sessions.length,
      total_questions,
      total_correct,
      total_wrong: total_questions - total_correct,
      accuracy_percentage: total_questions ? Math.round(100 * total_correct / total_questions) : null,
      total_time_seconds,
      formatted_total_time: formatDuration(total_time_seconds),
      avg_time_per_question: timedAnswers ? Math.round(totalAnswerSeconds * 10 / timedAnswers) / 10 : null,
      total_lookups,
      completed_checkpoints: checkpoints_progress.filter(p => p.status === 'COMPLETED').length
    },
    sessions,
    weaknesses: collectWeaknesses(sessions, weights),
    checkpoints_progress
  };
}

// Lịch sử giao dịch Xu của mọi người.
async function getAllTransactions() {
  const rows = await db.query(`
    SELECT h.id, h.user_id, u.username, u.display_name, h.kind, h.delta, h.balance_after,
           h.note || COALESCE(' (bởi ' || actor.display_name || ')', '') AS note,
           h.occurred_at, h.match_id, h.milestone_id, h.season_no
    FROM v_coin_history h JOIN users u ON u.id = h.user_id
    JOIN coin_ledger l ON l.id = h.id LEFT JOIN users actor ON actor.id = l.actor_id
    ORDER BY h.occurred_at DESC, h.id DESC
  `);
  return rows.map(row => ({ ...row, balance_after: Number(row.balance_after) }));
}

// ---- Số liệu quản trị viên cần theo dõi ----
const LOCAL_TZ = 'Asia/Ho_Chi_Minh';

// Phần truy vấn dùng chung: mỗi phiên học có ít nhất một câu trả lời, không tính tài khoản bot.
const SESSION_ACTIVITY_CTE = `
  session_activity AS (
    SELECT s.id, s.user_id, s.kind, s.milestone_id, s.subject_id, s.finished_at,
           -- Sessions from the first versions have no start or answer times, only the finish time.
           COALESCE(s.started_at, min(a.answered_at), s.finished_at) AS started_at,
           COALESCE(max(a.answered_at), s.finished_at) AS last_answer_at,
           count(*)::integer AS answer_count,
           count(*) FILTER (WHERE a.is_correct)::integer AS correct_count
    FROM study_sessions AS s
    JOIN session_answers AS a ON a.session_id = s.id
    JOIN users AS u ON u.id = s.user_id AND u.role <> 'SYSTEM'
    GROUP BY s.id
  )`;

// Số liệu trang Tổng quan: người mới, hoạt động 7 ngày và 14 ngày, câu hay sai nhất, học viên lâu không vào học.
// Tám truy vấn chạy song song cho nhanh. minAttempts: câu phải được trả lời ít nhất bấy nhiêu lần mới tính là hay sai.
async function getDashboardInsights({ minAttempts = 3 } = {}) {
  const min = Number.isInteger(minAttempts) && minAttempts >= 1 && minAttempts <= 1000 ? minAttempts : 3;
  const [people, activity, daily, newUsers, recentSessions, hardQuestions, subjects, inactive] = await Promise.all([
    db.queryOne(`
      WITH today AS (SELECT (now() AT TIME ZONE $1)::date AS d)
      SELECT count(*) FILTER (WHERE role <> 'SYSTEM')::integer AS total_users,
             count(*) FILTER (WHERE role = 'LEARNER')::integer AS learner_count,
             count(*) FILTER (WHERE role <> 'SYSTEM' AND created_at >= now() - interval '7 days')::integer AS new_7d,
             count(*) FILTER (WHERE role <> 'SYSTEM' AND created_at >= now() - interval '14 days'
                                AND created_at < now() - interval '7 days')::integer AS new_prev_7d,
             count(*) FILTER (WHERE role <> 'SYSTEM' AND (created_at AT TIME ZONE $1)::date = (SELECT d FROM today))::integer AS new_today,
             count(*) FILTER (WHERE role <> 'SYSTEM' AND google_sub IS NOT NULL)::integer AS google_users,
             count(*) FILTER (WHERE role <> 'SYSTEM' AND disabled_at IS NOT NULL)::integer AS disabled_users,
             max(created_at) FILTER (WHERE role <> 'SYSTEM') AS last_signup_at
      FROM users
    `, [LOCAL_TZ]),
    db.queryOne(`
      WITH ${SESSION_ACTIVITY_CTE},
      today AS (SELECT (now() AT TIME ZONE $1)::date AS d),
      human_matches AS (
        SELECT DISTINCT m.id, m.started_at, p.user_id
        FROM matches AS m
        JOIN match_players AS p ON p.match_id = m.id
        JOIN users AS u ON u.id = p.user_id AND u.role <> 'SYSTEM'
      ),
      active AS (
        SELECT user_id, last_answer_at AS at FROM session_activity
        UNION ALL SELECT user_id, started_at FROM human_matches
      )
      SELECT (SELECT count(*) FROM session_activity)::integer AS total_sessions,
             (SELECT count(*) FROM session_activity
               WHERE (started_at AT TIME ZONE $1)::date = (SELECT d FROM today))::integer AS sessions_today,
             (SELECT count(*) FROM session_activity WHERE started_at >= now() - interval '7 days')::integer AS sessions_7d,
             (SELECT count(*) FROM session_activity WHERE started_at >= now() - interval '14 days'
                AND started_at < now() - interval '7 days')::integer AS sessions_prev_7d,
             (SELECT max(last_answer_at) FROM session_activity) AS last_session_at,
             (SELECT count(DISTINCT user_id) FROM active
               WHERE (at AT TIME ZONE $1)::date = (SELECT d FROM today))::integer AS active_today,
             (SELECT count(DISTINCT user_id) FROM active WHERE at >= now() - interval '7 days')::integer AS active_7d,
             (SELECT coalesce(sum(answer_count), 0) FROM session_activity
               WHERE started_at >= now() - interval '7 days')::integer AS answers_7d,
             (SELECT round(100.0 * sum(correct_count) / nullif(sum(answer_count), 0)) FROM session_activity
               WHERE started_at >= now() - interval '7 days') AS accuracy_7d,
             (SELECT count(DISTINCT id) FROM human_matches)::integer AS total_matches,
             (SELECT count(DISTINCT id) FROM human_matches
               WHERE (started_at AT TIME ZONE $1)::date = (SELECT d FROM today))::integer AS matches_today,
             (SELECT count(DISTINCT id) FROM human_matches WHERE started_at >= now() - interval '7 days')::integer AS matches_7d,
             (SELECT extract(epoch FROM (max(started_at) - min(started_at))) / nullif(count(*) - 1, 0)
                FROM session_activity WHERE started_at >= now() - interval '7 days') AS avg_gap_seconds_7d
    `, [LOCAL_TZ]),
    db.query(`
      WITH ${SESSION_ACTIVITY_CTE},
      days AS (
        SELECT generate_series((now() AT TIME ZONE $1)::date - 13, (now() AT TIME ZONE $1)::date, interval '1 day')::date AS d
      )
      SELECT to_char(days.d, 'YYYY-MM-DD') AS day,
             (SELECT count(*) FROM session_activity WHERE (started_at AT TIME ZONE $1)::date = days.d)::integer AS sessions,
             (SELECT count(DISTINCT user_id) FROM session_activity WHERE (started_at AT TIME ZONE $1)::date = days.d)::integer AS learners,
             (SELECT count(*) FROM users WHERE role <> 'SYSTEM' AND (created_at AT TIME ZONE $1)::date = days.d)::integer AS new_users,
             (SELECT count(DISTINCT m.id) FROM matches AS m JOIN match_players AS p ON p.match_id = m.id
                JOIN users AS u ON u.id = p.user_id AND u.role <> 'SYSTEM'
               WHERE (m.started_at AT TIME ZONE $1)::date = days.d)::integer AS matches
      FROM days ORDER BY days.d
    `, [LOCAL_TZ]),
    db.query(`
      WITH ${SESSION_ACTIVITY_CTE}
      SELECT u.id, u.display_name, u.username, u.role, u.created_at, u.xp, u.streak_days,
             (u.google_sub IS NOT NULL) AS via_google, (u.disabled_at IS NOT NULL) AS disabled,
             (SELECT count(*) FROM session_activity AS s WHERE s.user_id = u.id)::integer AS session_count,
             (SELECT count(*) FROM match_players AS p WHERE p.user_id = u.id)::integer AS match_count,
             greatest((SELECT max(last_answer_at) FROM session_activity AS s WHERE s.user_id = u.id),
                      (SELECT max(m.started_at) FROM matches AS m JOIN match_players AS p ON p.match_id = m.id
                        WHERE p.user_id = u.id)) AS last_activity_at
      FROM users AS u
      WHERE u.role <> 'SYSTEM' AND u.created_at >= now() - interval '7 days'
      ORDER BY u.created_at DESC
      LIMIT 30
    `),
    db.query(`
      WITH ${SESSION_ACTIVITY_CTE}
      SELECT s.id, s.kind, s.answer_count, s.correct_count, s.started_at, s.last_answer_at,
             (s.finished_at IS NOT NULL) AS finished,
             u.id AS user_id, u.display_name,
             m.title AS milestone_title,
             coalesce(sub.name, sub2.name) AS subject_name
      FROM session_activity AS s
      JOIN users AS u ON u.id = s.user_id
      LEFT JOIN milestones AS m ON m.id = s.milestone_id
      LEFT JOIN chapters AS c ON c.id = m.chapter_id
      LEFT JOIN subjects AS sub ON sub.id = c.subject_id
      LEFT JOIN subjects AS sub2 ON sub2.id = s.subject_id
      ORDER BY s.last_answer_at DESC NULLS LAST
      LIMIT 12
    `),
    db.query(`
      WITH study AS (
        SELECT q.lineage_id, s.user_id, a.is_correct,
               CASE WHEN a.is_correct THEN NULL ELSE a.selected_option_position END AS wrong_option
        FROM session_answers AS a
        JOIN study_session_questions AS sq ON sq.session_id = a.session_id AND sq.position = a.question_position
        JOIN study_sessions AS s ON s.id = a.session_id
        JOIN users AS u ON u.id = s.user_id AND u.role <> 'SYSTEM'
        JOIN questions AS q ON q.id = sq.question_id
      ), arena AS (
        SELECT q.lineage_id, p.user_id, ma.is_correct, NULL::smallint AS wrong_option
        FROM match_answers AS ma
        JOIN match_players AS p ON p.match_id = ma.match_id AND p.slot = ma.slot
        JOIN users AS u ON u.id = p.user_id AND u.role <> 'SYSTEM'
        JOIN match_rounds AS r ON r.match_id = ma.match_id AND r.round_no = ma.round_no
        JOIN questions AS q ON q.id = r.question_id
      ), answers AS (
        SELECT * FROM study UNION ALL SELECT * FROM arena
      ), per_lineage AS (
        SELECT lineage_id, count(*)::integer AS attempts,
               count(*) FILTER (WHERE NOT is_correct)::integer AS wrong,
               count(DISTINCT user_id)::integer AS learners,
               mode() WITHIN GROUP (ORDER BY wrong_option) FILTER (WHERE wrong_option IS NOT NULL) AS common_wrong_option
        FROM answers GROUP BY lineage_id
        HAVING count(*) >= $1 AND count(*) FILTER (WHERE NOT is_correct) > 0
      ), current_question AS (
        SELECT DISTINCT ON (lineage_id) id, lineage_id, stem, type, status, milestone_id
        FROM questions
        WHERE lineage_id IN (SELECT lineage_id FROM per_lineage)
        ORDER BY lineage_id, (status = 'ACTIVE') DESC, created_at DESC
      )
      SELECT q.id, q.stem, q.type, q.status, pl.attempts, pl.wrong, pl.learners,
             round(100.0 * pl.wrong / pl.attempts) AS wrong_percent,
             wo.text AS common_wrong_text, co.text AS correct_text,
             m.id AS milestone_id, m.title AS milestone_title, sub.name AS subject_name
      FROM per_lineage AS pl
      JOIN current_question AS q ON q.lineage_id = pl.lineage_id
      JOIN milestones AS m ON m.id = q.milestone_id
      JOIN chapters AS c ON c.id = m.chapter_id
      JOIN subjects AS sub ON sub.id = c.subject_id
      LEFT JOIN question_options AS wo ON wo.question_id = q.id AND wo.position = pl.common_wrong_option
      LEFT JOIN question_options AS co ON co.question_id = q.id AND co.is_correct
      ORDER BY (1.0 * pl.wrong / pl.attempts) DESC, pl.wrong DESC, pl.learners DESC
      LIMIT 10
    `, [min]),
    db.query(`
      WITH ${SESSION_ACTIVITY_CTE}
      SELECT sub.id, sub.name,
             count(*)::integer AS sessions,
             count(DISTINCT s.user_id)::integer AS learners,
             round(100.0 * sum(s.correct_count) / nullif(sum(s.answer_count), 0)) AS accuracy
      FROM session_activity AS s
      LEFT JOIN milestones AS m ON m.id = s.milestone_id
      LEFT JOIN chapters AS c ON c.id = m.chapter_id
      JOIN subjects AS sub ON sub.id = coalesce(c.subject_id, s.subject_id)
      WHERE s.started_at >= now() - interval '7 days'
      GROUP BY sub.id, sub.name
      ORDER BY sessions DESC, sub.name
    `),
    db.query(`
      WITH ${SESSION_ACTIVITY_CTE},
      last_seen AS (
        SELECT u.id, u.display_name, u.created_at, u.xp,
               greatest((SELECT max(last_answer_at) FROM session_activity AS s WHERE s.user_id = u.id),
                        (SELECT max(m.started_at) FROM matches AS m JOIN match_players AS p ON p.match_id = m.id
                          WHERE p.user_id = u.id)) AS last_activity_at
        FROM users AS u
        WHERE u.role = 'LEARNER' AND u.disabled_at IS NULL
      )
      SELECT * FROM last_seen
      WHERE coalesce(last_activity_at, created_at) < now() - interval '7 days'
      ORDER BY last_activity_at DESC NULLS LAST, created_at DESC
      LIMIT 10
    `)
  ]);

  return {
    generated_at: new Date().toISOString(),
    time_zone: LOCAL_TZ,
    min_attempts: min,
    people,
    activity: {
      ...activity,
      accuracy_7d: numeric(activity.accuracy_7d),
      avg_gap_seconds_7d: numeric(activity.avg_gap_seconds_7d)
    },
    daily,
    new_users: newUsers,
    recent_sessions: recentSessions,
    hard_questions: hardQuestions.map(q => ({ ...q, wrong_percent: numeric(q.wrong_percent) })),
    subjects_7d: subjects.map(s => ({ ...s, accuracy: numeric(s.accuracy) })),
    inactive_learners: inactive
  };
}

module.exports = {
  ...content,
  getSystemStats,
  getDashboardInsights,
  listUsers,
  updateUserRole,
  setUserDisabled,
  adjustUserCoins,
  getActivityLogs,
  getLearningActivityFeed,
  getLearnersTelemetryList,
  getLearnerDeepTelemetry,
  getAllTransactions
};
