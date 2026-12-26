// Đấu trường 1v1 thời gian thực (Socket.IO).
// Tệp này lo phần kết nối: hàng chờ ghép trận, phòng giao hữu, phát kết quả từng lượt cho hai màn hình, bot và mất mạng.
// Luật tính điểm, chấm câu trả lời và lưu kết quả nằm ở services/arena.service.js, để trình duyệt không tự quyết được kết quả.
// Luồng đấu hạng: join_queue -> ghép được người (hoặc sau 15 giây thì gặp bot) -> match_found
// -> hai bên gửi câu trả lời -> turn_resolved sau mỗi lượt -> match_ended.

const { randomUUID } = require('node:crypto');
const db = require('../database/db');
const { verifySessionToken } = require('../middlewares/auth.middleware');
const { assertCurrentSession } = require('../services/session-validity.service');
const arenaService = require('../services/arena.service');
const registerReactions = require('./match-reactions');
const { publicMessage } = require('../core/public-message');
const ArenaBot = require('../public/js/arena-bot');

// Trạng thái đang chạy (hàng chờ, phòng, trận) của mỗi máy chủ Socket.IO; chỉ nằm trong bộ nhớ, xem initArenaSocket.
const arenaStates = new WeakMap();
const botUsernames = ['bot_tapsu', 'bot_luky', 'bot_caothu'];
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Chờ 15 giây không có người thì ghép với bot, để người chơi không phải đợi mãi.
const queueTimeout = 15_000;
// Rớt mạng thì được 15 giây để vào lại trước khi bị xử thua.
const disconnectGraceMs = 15_000;
const introSeconds = 2.2;
const allowedTurnFields = new Set(['match_id', 'round_no', 'selected_option_position', 'submitted_text', 'response', 'answer_ms']);
// Đòn mạnh nhất là 12 + 3 = 15; bản xem trước báo lớn hơn số này thì bỏ qua.
const maxPreviewDamage = 15;

const matchRoom = id => 'room_' + id;
const casualRoom = code => 'casual_' + code;
const isUuid = value => typeof value === 'string' && uuidPattern.test(value);
const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);

// Quyết định một lượt của bot chạy ở máy chủ: trả lời đúng hay sai và nghĩ bao lâu.
// Bot tự điều chỉnh theo thế trận để trận đấu luôn gay cấn, không quá dễ cũng không quá khó.
function calculateBotTurnParams({ questionContent, myHp, botHp, userCombo }) {
  const qLen = (questionContent || '').length;
  // Thời gian đọc đề: đề dài thì đọc lâu hơn, trong khoảng 1,2 đến 2,8 giây.
  const baseReadingTimeSec = Math.min(2.8, Math.max(1.2, 0.8 + qLen * 0.022));

  const hpDiff = myHp - botHp; // Dương: người chơi dẫn; âm: bot dẫn
  let willAnswerCorrectly = true;
  let thinkDurationSec = 2.0;
  let isAggressive = false;

  // Tình huống 1: người chơi dẫn từ 20 máu hoặc đang đúng liên tiếp. Bot dồn ép: trả lời nhanh, đúng 85%.
  if (hpDiff >= 20 || userCombo >= 2) {
    isAggressive = true;
    willAnswerCorrectly = Math.random() < 0.85;
    thinkDurationSec = 0.8 + Math.random() * 1.4; // 0,8 đến 2,2 giây
  }
  // Tình huống 2: người chơi sắp thua. Bot chậm lại và chỉ đúng 52% để còn cơ hội lật kèo.
  else if (myHp <= 35 || hpDiff <= -25) {
    willAnswerCorrectly = Math.random() < 0.52;
    thinkDurationSec = 3.2 + Math.random() * 2.8; // 3,2 đến 6 giây
  }
  // Tình huống 3: hai bên cân sức. Bot đúng 72%, nhịp vừa phải như một bạn học bình thường.
  else {
    willAnswerCorrectly = Math.random() < 0.72;
    thinkDurationSec = 1.8 + Math.random() * 2.2;
  }

  // Tổng thời gian luôn từ 2 đến 8,8 giây để bot không trả lời tức thì mà cũng không để hết giờ.
  const totalDelaySec = Math.min(8.8, Math.max(2.0, baseReadingTimeSec + thinkDurationSec));
  const delayMs = Math.round(totalDelaySec * 1000);

  return {
    delayMs,
    totalDelaySec,
    willAnswerCorrectly,
    isAggressive
  };
}

// Báo cho cả hai bên trận đã kết thúc rồi dọn phòng. Nhiều nơi có thể gọi (hết câu, đầu hàng, mất mạng),
// nên nhớ các trận đã báo trong state.finished để chỉ báo một lần.
function finishBroadcast(io, match) {
  if (!io || !match || match.status === 'ACTIVE') return;
  const state = arenaStates.get(io);
  if (state) {
    stopBotJob(state, match.id);
    for (const [socketId, matchId] of state.matchBySocket) {
      if (matchId === match.id) state.matchBySocket.delete(socketId);
    }
    if (state.finished.has(match.id)) return;
    state.finished.add(match.id);
    if (state.finished.size > 512) state.finished.delete(state.finished.values().next().value);
  }
  const channel = matchRoom(match.id);
  io.to(channel).emit('match_ended', { match });
  io.in(channel).socketsLeave(channel);
  if (match.mode === 'RANKED' && match.status === 'FINISHED') {
    io.emit('leaderboard_updated', { match_id: match.id });
  }
}

// Phát kết quả một lượt đã được máy chủ chấm và lưu cho cả hai màn hình.
// replayed nghĩa là lượt này đã phát trước đó (trình duyệt gửi lại do mạng chậm) nên không phát nữa.
function broadcastTurn(io, result) {
  if (!io || !result || result.replayed) return;
  io.to(matchRoom(result.match_id)).emit('turn_resolved', {
    match: result.match_state,
    user_id: result.user_id,
    round_no: result.round_no,
    is_correct: result.is_correct,
    damage: result.damage,
    is_critical: result.is_critical
  });
  arenaStates.get(io)?.botJobs.get(result.match_id)?.wake?.();
  if (result.match_ended) finishBroadcast(io, result.match_state);
}

// Đưa người chơi ra khỏi hàng chờ và hủy hẹn giờ ghép bot. Có socketId thì chỉ xóa đúng lượt chờ của kết nối đó.
function removeQueuedPlayer(state, userId, socketId = null) {
  const entry = state.queue.get(userId);
  if (!entry || (socketId && socketId !== entry.socket.id)) return false;
  clearTimeout(entry.timer);
  state.queue.delete(userId);
  return true;
}

// Đóng phòng giao hữu, báo lý do cho người còn lại.
function removeCasualRoom(io, state, room, message) {
  if (state.rooms.get(room.roomCode) !== room) return;
  const channel = casualRoom(room.roomCode);
  if (message) io.to(channel).emit('casual_room_closed', { message });
  io.in(channel).socketsLeave(channel);
  state.rooms.delete(room.roomCode);
}

// Gửi trạng thái phòng mới nhất cho chủ phòng và khách, bỏ socketId vì đó là thông tin nội bộ.
function announceCasualRoom(io, room) {
  const member = player => {
    if (!player) return null;
    const { socketId, ...display } = player;
    return display;
  };
  io.to(casualRoom(room.roomCode)).emit('casual_room_updated', {
    roomCode: room.roomCode,
    host: member(room.host),
    guest: member(room.guest),
    subject_id: room.subject_id,
    round_count: room.round_count,
    status: room.guest ? 'READY' : 'WAITING'
  });
}

// Mã phòng có dạng TOK-XXXX.
function roomCodeOf(value) {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!/^TOK-[A-Z0-9]{4,12}$/.test(code)) throw new Error('Vui lòng nhập mã phòng hợp lệ.');
  return code;
}

function textOrDefault(value, fallback, length = 100) {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, length) || fallback;
}

// Thông tin hiển thị của một người trong phòng. Phần do trình duyệt gửi lên đều được cắt ngắn và kiểm tra;
// hình chỉ được là tệp trong /assets của trang, không nhận đường dẫn lạ.
function roomPlayer(socket, info, host) {
  const { name, petIcon, image, petName, tier } = isRecord(info) ? info : {};
  const permittedImage = typeof image === 'string' && !image.includes('..')
    && /^\/assets\/[a-z0-9_./-]+\.(?:gif|png|webp|avif)$/i.test(image);
  return {
    userId: socket.user.id,
    socketId: socket.id,
    name: textOrDefault(name, socket.user.username || (host ? 'Chủ phòng' : 'Bạn giao hữu')),
    petIcon: textOrDefault(petIcon, host ? '🦉' : '🦊', 16),
    image: permittedImage ? image : null,
    petName: textOrDefault(petName, 'Linh thú'),
    tier: textOrDefault(tier, '🌱 Khởi nguyên I', 80)
  };
}

async function verifySubject(subjectId) {
  if (!isUuid(subjectId)) throw new Error('Vui lòng chọn môn học hợp lệ.');
  const subject = await db.queryOne("SELECT id FROM subjects WHERE id = $1 AND status = 'ACTIVE'", [subjectId]);
  if (!subject) throw new Error('Môn học không còn khả dụng.');
  return subject.id;
}

// Chọn ngẫu nhiên một trong ba tài khoản bot (vai trò SYSTEM, không đăng nhập được).
async function pickPracticeBot() {
  const bot = await db.queryOne(
    "SELECT id FROM users WHERE role = 'SYSTEM' AND disabled_at IS NULL AND username = ANY($1::text[])"
      + ' ORDER BY random() LIMIT 1',
    [botUsernames]
  );
  if (!bot) throw new Error('Hiện chưa có bot luyện tập khả dụng.');
  return bot.id;
}

function stopBotJob(state, matchId) {
  const job = state.botJobs.get(matchId);
  if (!job) return;
  clearTimeout(job.timer);
  state.botJobs.delete(matchId);
}

// Đếm số câu đúng liên tiếp gần nhất của một người, dùng để bot biết khi nào cần dồn ép.
function trailingCorrectTurns(match, userId) {
  const results = match.turns.filter(turn => turn.user_id === userId).sort((a, b) => b.round_no - a.round_no);
  const firstWrong = results.findIndex(turn => !turn.is_correct);
  return firstWrong < 0 ? results.length : firstWrong;
}

// Cho bot chơi ở phía máy chủ. Chỉ dùng khi trận không có vé local_bot;
// trang hiện tại thường đấu bot ngay trên trình duyệt (xem ArenaBot và settleLocalPractice).
function startBotJob(io, state, match) {
  if (match.mode !== 'PRACTICE' || match.status !== 'ACTIVE' || state.botJobs.has(match.id)) return;
  const bot = match.players.find(player => player.role === 'SYSTEM');
  const human = match.players.find(player => player.role !== 'SYSTEM');
  if (!bot || !human) return;

  const job = {};
  state.botJobs.set(match.id, job);
  const isCurrent = () => state.botJobs.get(match.id) === job;

  // Hẹn giờ cho việc kế tiếp của bot. Nếu trận đã đổi hoặc đã kết thúc thì bỏ qua (isCurrent).
  function schedule(run, delay) {
    if (!isCurrent()) return;
    clearTimeout(job.timer);
    job.wake = null;
    job.timer = setTimeout(async () => {
      try {
        await run();
      } catch (error) {
        if (!isCurrent()) return;
        stopBotJob(state, match.id);
        io.to(matchRoom(match.id)).emit('error_msg', 'Bot chưa thể xử lý lượt này: ' + publicMessage(error));
      }
    }, delay);
    job.timer.unref?.();
  }

  // Bot đã trả lời và đang đợi: khi người chơi trả lời, broadcastTurn gọi wake để bot đi tiếp ngay.
  // Lần kiểm 5 giây chỉ để phòng câu bị đóng theo cách khác, nên không phải đọc cả trận liên tục.
  function waitForPlayer() {
    schedule(tick, 5_000);
    if (isCurrent()) job.wake = () => schedule(tick, 400);
  }

  // Một nhịp của bot: đọc trạng thái trận, tính cách trả lời, báo "đang suy nghĩ", rồi gửi câu trả lời sau thời gian nghĩ.
  async function tick() {
    const current = await arenaService.getMatchState(match.id);
    if (!isCurrent()) return;
    if (current.status !== 'ACTIVE') {
      stopBotJob(state, match.id);
      return;
    }
    const round = current.rounds.find(question => question.round_no === current.current_round_no);
    if (!round || current.turns.some(turn => turn.round_no === round.round_no && turn.user_id === bot.user_id)) {
      waitForPlayer();
      return;
    }
    const params = calculateBotTurnParams({
      questionContent: round.stem,
      myHp: current.players.find(player => player.user_id === human.user_id)?.hp ?? human.hp,
      botHp: current.players.find(player => player.user_id === bot.user_id)?.hp ?? bot.hp,
      userCombo: trailingCorrectTurns(current, human.user_id)
    });
    io.to(matchRoom(match.id)).emit('bot_thinking', {
      round_no: round.round_no,
      is_aggressive: params.isAggressive,
      estimated_delay_seconds: params.totalDelaySec
    });
    schedule(async () => {
      const result = await arenaService.submitBotTurn(match.id, bot.user_id, round.round_no, params.willAnswerCorrectly);
      broadcastTurn(io, result);
      if (result.match_state.current_round_no > round.round_no) schedule(tick, 400);
      else waitForPlayer();
    }, params.delayMs);
  }

  // Đợi màn giới thiệu hai đối thủ (khoảng 2,5 giây) chạy xong mới bắt đầu.
  const introRemaining = Math.max(0, new Date(match.started_at).getTime() + 2_500 - Date.now());
  schedule(tick, Number.isFinite(introRemaining) ? introRemaining : 2_500);
}

// Đưa kết nối vào phòng của trận. Nếu người này vừa rớt mạng và đang bị đếm giờ thì hủy đếm, báo đối thủ là đã quay lại.
async function joinMatchRoom(state, socket, match) {
  const previous = state.matchBySocket.get(socket.id);
  if (match.status !== 'ACTIVE') {
    if (previous === match.id) {
      await socket.leave(matchRoom(match.id));
      state.matchBySocket.delete(socket.id);
    }
    return;
  }
  if (previous && previous !== match.id) throw new Error('Bạn đang có một trận đấu.');
  await socket.join(matchRoom(match.id));
  if (socket.connected) state.matchBySocket.set(socket.id, match.id);
  const leaveKey = socket.user.id + ':' + match.id;
  const pendingLeave = state.leaveTimers.get(leaveKey);
  if (pendingLeave) {
    clearTimeout(pendingLeave);
    state.leaveTimers.delete(leaveKey);
    socket.to(matchRoom(match.id)).emit('opponent_connection', { user_id: socket.user.id, connected: true });
  }
}

// Người chơi còn kết nối nào khác trong trận không (ví dụ mở hai thẻ trình duyệt).
function stillInMatch(io, state, userId, matchId) {
  return [...state.matchBySocket].some(([socketId, id]) =>
    id === matchId && io.sockets.sockets.get(socketId)?.user.id === userId);
}

// Đang được ghép hoặc đang trong một trận thì không cho vào trận thứ hai.
function busyInMatch(io, state, userId) {
  if (state.pairing.has(userId)) return true;
  return [...state.matchBySocket.keys()].some(socketId => io.sockets.sockets.get(socketId)?.user.id === userId);
}

// Nội dung sự kiện match_found gửi cho từng người chơi.
function matchNotice(match, userId, isCasual) {
  return {
    match,
    user_id: userId,
    opponent_is_bot: match.players.some(player => player.user_id !== userId && player.role === 'SYSTEM'),
    starts_in_seconds: introSeconds,
    is_casual: isCasual
  };
}

// Tạo trận cho hai người và đưa cả hai vào phòng.
// state.pairing đánh dấu "đang ghép" để trong lúc đợi cơ sở dữ liệu không ai bị ghép vào hai trận.
async function pairMatch(io, state, player1, player2, subjectId, mode, isCasual = false, roundCount = undefined, options = {}) {
  const humans = [player1, player2].filter(player => player.socket);
  if (humans.some(player => !player.socket.connected || busyInMatch(io, state, player.userId))) {
    throw new Error('Một người chơi không còn sẵn sàng ghép trận.');
  }
  humans.forEach(player => state.pairing.add(player.userId));
  try {
    const match = await arenaService.createMatch(player1.userId, player2.userId, subjectId, mode, roundCount, options);
    // Trận với bot chơi ngay trên trình duyệt của người chơi (match.local_bot) nên không cần phòng.
    for (const player of humans) {
      if (player.socket.connected && !match.local_bot) await joinMatchRoom(state, player.socket, match);
    }
    // Có người rớt mạng đúng lúc vừa ghép xong: kết thúc trận luôn, không để người kia chờ.
    const departed = humans.find(player => !player.socket.connected);
    if (departed) {
      const result = await arenaService.surrenderMatch(match.id, departed.userId);
      for (const player of humans) {
        if (player.socket.connected) player.socket.emit('error_msg', 'Đối thủ đã ngắt kết nối trước khi vào trận.');
      }
      finishBroadcast(io, result);
      return;
    }
    for (const player of humans) player.socket.emit('match_found', matchNotice(match, player.userId, isCasual));
    if (!match.local_bot) startBotJob(io, state, match);
  } finally {
    humans.forEach(player => state.pairing.delete(player.userId));
  }
}

// Khởi động đấu trường, gọi một lần từ server.js.
// Các bảng trong state: queue (hàng chờ), rooms (phòng giao hữu), pairing (đang ghép), matchBySocket (kết nối nào ở trận nào),
// finished (trận đã báo kết thúc), botJobs (bot đang chạy), leaveTimers (người đang được chờ vào lại).
function initArenaSocket(io) {
  const state = {
    queue: new Map(),
    rooms: new Map(),
    pairing: new Set(),
    matchBySocket: new Map(),
    finished: new Set(),
    botJobs: new Map(),
    leaveTimers: new Map()
  };
  const reactionCooldowns = new Map();
  arenaStates.set(io, state);

  // Kiểm tra JWT khi mở kết nối, giống như các API thường.
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (token) {
      try {
        socket.user = await verifySessionToken(token);
        return next();
      } catch {
        // Chưa đăng nhập vẫn kết nối được, nhưng không tham gia trận đấu được (xem hàm handle).
      }
    }
    socket.user = { id: randomUUID(), username: 'Khách', isGuest: true };
    next();
  });

  io.on('connection', socket => {
    const userId = socket.user.id;
    // Kiểm lại phiên trước mỗi sự kiện: tài khoản bị khóa hoặc vừa đổi mật khẩu thì ngắt kết nối ngay.
    socket.use(async ([event], next) => {
      // turn_preview cần nhanh nên không đợi cơ sở dữ liệu; nó chỉ chạy với kết nối đã ở trong trận.
      if (socket.user.isGuest || event === 'turn_preview') return next();
      try {
        socket.user = await assertCurrentSession(socket.user);
        next();
      } catch {
        socket.disconnect(true);
      }
    });
    registerReactions(io, socket, db, reactionCooldowns);

    // Khung chung cho mọi sự kiện: bắt đăng nhập, kiểm dữ liệu gửi lên, chạy action, có lỗi thì báo về đúng người gửi.
    function handle(event, action, errorEvent = 'error_msg') {
      socket.on(event, async (value, reply) => {
        const acknowledge = typeof value === 'function' ? value : reply;
        try {
          if (socket.user.isGuest) throw new Error('Vui lòng đăng nhập để vào đấu trường.');
          const payload = typeof value === 'function' || value === undefined ? {} : value;
          if (!isRecord(payload)) throw new Error('Dữ liệu yêu cầu không hợp lệ.');
          const data = await action(payload);
          if (typeof acknowledge === 'function') acknowledge({ ok: true, data });
        } catch (error) {
          const message = publicMessage(error);
          socket.emit(errorEvent, message);
          if (typeof acknowledge === 'function') acknowledge({ ok: false, reason: 'arena_failed', message });
        }
      });
    }

    // Tìm trận đấu hạng.
    handle('join_queue', async ({ subject_id, round_count, bot_variant }) => {
      const subjectId = await verifySubject(subject_id);
      // Khi hết giờ chờ và gặp bot, kiểu bot luôn được chọn ngẫu nhiên và màn hình không nói là kiểu nào.
      const botVariant = typeof bot_variant === 'string' ? ArenaBot.RANDOM : null;
      const roundCount = arenaService.normalizeRoundCount('RANKED', round_count);
      if (!socket.connected || busyInMatch(io, state, userId)) throw new Error('Bạn đang có một trận đấu.');
      removeQueuedPlayer(state, userId);

      // Chỉ ghép hai người chọn cùng môn và cùng số câu.
      const opponent = [...state.queue.values()].find(entry => entry.subjectId === subjectId
        && entry.roundCount === roundCount && entry.socket.connected);
      const player = { userId, socket };
      if (opponent) {
        removeQueuedPlayer(state, opponent.userId);
        try {
          await pairMatch(io, state, player, opponent, subjectId, 'RANKED', false, roundCount);
        } catch (error) {
          opponent.socket.emit('error_msg', publicMessage(error));
          throw error;
        }
        return;
      }

      // Chưa có ai: vào hàng chờ và hẹn 15 giây sau ghép với bot.
      const entry = { ...player, subjectId, roundCount };
      entry.timer = setTimeout(async () => {
        if (state.queue.get(userId) !== entry) return;
        try {
          const botId = await pickPracticeBot();
          if (state.queue.get(userId) !== entry || !socket.connected) return;
          removeQueuedPlayer(state, userId, socket.id);
          await pairMatch(io, state, player, { userId: botId }, subjectId, 'PRACTICE', false, roundCount, { botVariant });
        } catch (error) {
          if (state.queue.get(userId) === entry) removeQueuedPlayer(state, userId, socket.id);
          if (!state.queue.has(userId) && socket.connected && !busyInMatch(io, state, userId)) {
            socket.emit('error_msg', publicMessage(error));
          }
        }
      }, queueTimeout);
      entry.timer.unref?.();
      state.queue.set(userId, entry);
      socket.emit('queue_waiting', { position: state.queue.size, timeout_ms: queueTimeout });
    });

    // Người chơi bấm hủy tìm trận.
    handle('leave_queue', () => {
      if (removeQueuedPlayer(state, userId, socket.id)) socket.emit('queue_cancelled');
    });

    // Vào lại trận đang đấu sau khi tải lại trang hoặc có mạng trở lại.
    handle('join_match_room', async ({ match_id }) => {
      if (!isUuid(match_id)) throw new Error('Mã trận đấu không hợp lệ.');
      const match = await arenaService.getMatchState(match_id, userId);
      await joinMatchRoom(state, socket, match);
      startBotJob(io, state, match);
      return { match };
    });

    // Đầu hàng: đối thủ thắng.
    handle('surrender', async ({ match_id }) => {
      if (!isUuid(match_id)) throw new Error('Mã trận đấu không hợp lệ.');
      const match = await arenaService.surrenderMatch(match_id, userId);
      finishBroadcast(io, match);
    });

    // Chuyển ngay câu trả lời của người chơi sang màn hình đối thủ, trước khi máy chủ chấm và lưu, để trận đấu không bị trễ.
    // Chỉ để hiển thị: điểm thật vẫn lấy từ turn_resolved, và sự kiện đó sẽ sửa lại màn hình nếu có khác.
    socket.on('turn_preview', payload => {
      if (!isRecord(payload)) return;
      const { match_id, round_no, is_correct, damage } = payload;
      if (!isUuid(match_id) || state.matchBySocket.get(socket.id) !== match_id) return;
      if (!Number.isInteger(round_no) || round_no < 1 || round_no > 30 || typeof is_correct !== 'boolean') return;
      if (!Number.isInteger(damage) || damage < 0 || damage > maxPreviewDamage || (!is_correct && damage)) return;
      socket.to(matchRoom(match_id)).emit('turn_preview', { match_id, user_id: userId, round_no, is_correct, damage });
    });

    // Nộp câu trả lời qua socket: máy chủ chấm, lưu, rồi phát kết quả cho cả hai.
    handle('submit_answer', async payload => {
      if (!isUuid(payload.match_id) || Object.keys(payload).some(field => !allowedTurnFields.has(field))) {
        throw new Error('Dữ liệu lượt trả lời không hợp lệ.');
      }
      const result = await arenaService.submitTurnAnswer({ ...payload, match_id: payload.match_id.toLowerCase(), user_id: userId });
      broadcastTurn(io, result);
      return result;
    });

    // Dùng kỹ năng thú cưng.
    handle('use_pet_skill', async ({ match_id, round_no }) => {
      if (!isUuid(match_id)) throw new Error('Mã trận đấu không hợp lệ.');
      const used = await arenaService.usePetSkill(match_id.toLowerCase(), userId, round_no);
      // Đối thủ chỉ biết là có dùng kỹ năng, không biết kỹ năng đã gợi ý gì.
      if (!used.replayed) {
        socket.to(matchRoom(used.match_id)).emit('pet_skill_used', {
          match_id: used.match_id, user_id: used.user_id, round_no: used.round_no, name: used.name, pet_name: used.pet_name
        });
      }
      return used;
    });

    // Tạo phòng giao hữu, hoặc chủ phòng đổi môn và số câu.
    handle('casual_create_or_update_room', async ({ roomCode, playerInfo, subject_id, round_count }) => {
      const code = roomCodeOf(roomCode);
      const subjectId = await verifySubject(subject_id);
      const roundCount = arenaService.normalizeRoundCount('CASUAL', round_count);
      if (!socket.connected) return;
      const existing = state.rooms.get(code);
      if (existing && existing.host.userId !== userId) throw new Error('Mã phòng này đang được sử dụng.');
      if (existing?.starting) throw new Error('Phòng đang bắt đầu trận đấu.');
      // Mỗi chủ phòng chỉ có một phòng: đổi mã mới thì đóng phòng cũ, để khách không ngồi đợi trong đó.
      for (const old of [...state.rooms.values()]) {
        if (old.roomCode !== code && old.host.userId === userId && !old.starting) {
          await socket.leave(casualRoom(old.roomCode));
          removeCasualRoom(io, state, old, 'Chủ phòng đã đổi mã phòng. Hãy nhập mã mới.');
        }
      }

      const room = {
        roomCode: code,
        host: roomPlayer(socket, playerInfo, true),
        guest: existing?.guest ?? null,
        subject_id: subjectId,
        round_count: roundCount,
        starting: false
      };
      state.rooms.set(code, room);
      if (existing && existing.host.socketId !== socket.id) {
        await io.sockets.sockets.get(existing.host.socketId)?.leave(casualRoom(code));
      }
      await socket.join(casualRoom(code));
      announceCasualRoom(io, room);
    }, 'casual_error');

    // Vào phòng bằng mã bạn bè gửi (hoặc quét mã QR).
    handle('casual_join_room', async ({ roomCode, playerInfo }) => {
      const code = roomCodeOf(roomCode);
      const room = state.rooms.get(code);
      if (!room) throw new Error('Không tìm thấy phòng ' + code + '.');
      if (room.starting) throw new Error('Phòng đang bắt đầu trận đấu.');
      if (room.host.userId === userId) throw new Error('Bạn đang là chủ phòng này.');
      if (room.guest && room.guest.userId !== userId) throw new Error('Phòng đã đủ hai người chơi.');
      if (room.guest && room.guest.socketId !== socket.id) {
        await io.sockets.sockets.get(room.guest.socketId)?.leave(casualRoom(code));
      }
      room.guest = roomPlayer(socket, playerInfo, false);
      await socket.join(casualRoom(code));
      announceCasualRoom(io, room);
    }, 'casual_error');

    // Chủ phòng rời thì đóng phòng; khách rời thì phòng quay lại trạng thái chờ.
    handle('casual_leave_room', async ({ roomCode }) => {
      const code = roomCodeOf(roomCode);
      const room = state.rooms.get(code);
      if (!room) return;
      if (room.host.socketId === socket.id) {
        removeCasualRoom(io, state, room, 'Chủ phòng đã rời khỏi sảnh giao hữu.');
      } else if (room.guest?.socketId === socket.id) {
        room.guest = null;
        await socket.leave(casualRoom(code));
        announceCasualRoom(io, room);
      }
    }, 'casual_error');

    // Chỉ chủ phòng được bấm bắt đầu. room.starting chặn việc bấm hai lần tạo ra hai trận.
    handle('casual_start_match', async ({ roomCode }) => {
      const code = roomCodeOf(roomCode);
      const room = state.rooms.get(code);
      if (!room) throw new Error('Phòng không tồn tại hoặc đã kết thúc.');
      if (room.host.socketId !== socket.id) throw new Error('Chỉ chủ phòng mới có thể bắt đầu trận đấu.');
      if (room.starting) throw new Error('Phòng đang bắt đầu trận đấu.');
      const guestSocket = io.sockets.sockets.get(room.guest?.socketId);
      if (!guestSocket) throw new Error('Chưa có bạn bè vào đội để bắt đầu trận đấu.');
      room.starting = true;
      removeQueuedPlayer(state, userId);
      removeQueuedPlayer(state, guestSocket.user.id);
      try {
        await pairMatch(io, state, { userId, socket }, { userId: guestSocket.user.id, socket: guestSocket },
          room.subject_id, 'CASUAL', true, room.round_count);
        // Giữ phòng sau trận để hai người bấm Đấu tiếp với nhau.
      } finally {
        room.starting = false;
      }
    }, 'casual_error');

    // Mất kết nối: rời hàng chờ, xử lý phòng giao hữu, và nếu đang trong trận thì bắt đầu đếm 15 giây.
    socket.on('disconnect', async () => {
      removeQueuedPlayer(state, userId, socket.id);
      for (const room of state.rooms.values()) {
        if (room.host.socketId === socket.id) {
          removeCasualRoom(io, state, room, 'Chủ phòng đã mất kết nối.');
        } else if (room.guest?.socketId === socket.id) {
          room.guest = null;
          announceCasualRoom(io, room);
        }
      }
      const activeMatch = state.matchBySocket.get(socket.id);
      state.matchBySocket.delete(socket.id);
      if (!activeMatch || stillInMatch(io, state, userId, activeMatch)) return;
      const leaveKey = userId + ':' + activeMatch;
      if (state.leaveTimers.has(leaveKey)) return;
      // Không xử thua ngay, vì mạng chập chờn thường tự nối lại sau vài giây. Báo đối thủ biết là đang chờ.
      io.to(matchRoom(activeMatch)).emit('opponent_connection', {
        user_id: userId, connected: false, grace_seconds: disconnectGraceMs / 1000
      });
      // Hết 15 giây vẫn không quay lại thì tính là đầu hàng.
      const timer = setTimeout(async () => {
        if (state.leaveTimers.get(leaveKey) !== timer) return;
        state.leaveTimers.delete(leaveKey);
        if (stillInMatch(io, state, userId, activeMatch)) return;
        try {
          const match = await arenaService.getMatchState(activeMatch, userId);
          if (match.status === 'ACTIVE') finishBroadcast(io, await arenaService.surrenderMatch(activeMatch, userId));
        } catch (error) {
          console.warn('[ARENA] Không thể xử lý ngắt kết nối:', error.message);
        }
      }, disconnectGraceMs);
      timer.unref?.();
      state.leaveTimers.set(leaveKey, timer);
    });
  });
}

module.exports = {
  initArenaSocket,
  calculateBotTurnParams,
  broadcastTurn,
  broadcastMatchEnded: finishBroadcast
};
