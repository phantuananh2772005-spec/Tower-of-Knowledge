// Tài khoản và đăng nhập: đăng ký, đăng nhập, phát JWT, cài đặt, đổi thông tin và đổi mật khẩu.

const jwt = require('jsonwebtoken');
const db = require('../database/db');
const { formatPet, getPetEnergy } = require('./pet.service');
const { validatePassword, hashPassword, verifyPassword } = require('./password-policy');
const { evaluateStreak, toVietnamDateString } = require('../core/rules/streak.rules');
const { deriveRankTitle, deriveUserLevel, levelProgress } = require('../core/rules/economy.rules');
const { mutateCoinsInTransaction } = require('./wallet.service');

// Các nhóm âm thanh người dùng bật tắt được.
const allowedAudioChannels = new Set(['quiz', 'reward', 'battle', 'outcome', 'bgm']);

// Tạo JWT (hạn 7 ngày). Bên trong chỉ có mã người dùng, tên, vai trò và session_version, không có mật khẩu.
// session_version để hủy được JWT cũ khi đổi mật khẩu hoặc khóa tài khoản.
function generateToken(user, { auth_method } = {}) {
  return jwt.sign({
    username: user.username,
    role: user.role,
    session_version: user.session_version,
    ...(auth_method ? { auth_method } : {})
  }, process.env.JWT_SECRET, {
    subject: user.id,
    algorithm: 'HS256',
    expiresIn: '7d'
  });
}

// Tài khoản bị khóa hoặc tài khoản bot (SYSTEM) không được đăng nhập.
function assertInteractiveUser(user) {
  if (!user || user.disabled_at || user.role === 'SYSTEM') {
    throw new Error('Tài khoản không khả dụng.');
  }
}

// Gom thông tin tài khoản gửi cho giao diện: cài đặt, thú cưng, phụ kiện, điểm hạng mùa này, chuỗi thắng.
// Mật khẩu băm không bao giờ được trả về, chỉ có has_password cho biết đã đặt mật khẩu hay chưa.
async function formatUserResponse(user, connection = db) {
  const details = await connection.queryOne(`
    WITH current_season AS (
      SELECT season_no FROM v_season_calendar
      WHERE CURRENT_TIMESTAMP >= starts_at AND CURRENT_TIMESTAMP < ends_at
    )
    SELECT s.theme, s.sound_enabled, s.sound_config, s.tutorial_progress,
      to_jsonb(p) AS equipped_pet,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'description', a.description,
                 'status', a.status, 'pet_id', a.pet_id, 'slot', a.slot, 'icon', a.icon) ORDER BY a.slot)
        FROM user_pet_accessories AS upa JOIN accessories AS a ON a.id = upa.accessory_id
        WHERE upa.user_id = u.id AND upa.pet_id = u.equipped_pet_id
      ), '[]'::jsonb) AS equipped_accessories,
      COALESCE((
        SELECT jsonb_object_agg(r.subject_id, r.points)
        FROM rank_scores AS r JOIN current_season AS season USING (season_no)
        WHERE r.user_id = u.id
      ), '{}'::jsonb) AS rank_scores,
      COALESCE((
        SELECT jsonb_agg(mp.result ORDER BY m.finished_at, m.id)
        FROM match_players AS mp JOIN matches AS m ON m.id = mp.match_id
        JOIN current_season AS season ON season.season_no = m.season_no
        JOIN coin_ledger AS c ON c.match_id = m.id AND c.user_id = mp.user_id AND c.kind = 'MATCH_REWARD'
        WHERE mp.user_id = u.id AND m.mode = 'RANKED' AND m.status = 'FINISHED' AND mp.result IS NOT NULL
      ), '[]'::jsonb) AS ranked_results
    FROM users AS u LEFT JOIN user_settings AS s ON s.user_id = u.id
    LEFT JOIN pets AS p ON p.id = u.equipped_pet_id
    WHERE u.id = $1
  `, [user.id]);

  // Chuỗi thắng đấu hạng không lưu riêng mà đếm từ kết quả các trận trong mùa.
  let winStreak = 0;
  let bestWinStreak = 0;
  for (const result of details.ranked_results) {
    winStreak = result === 'WIN' ? winStreak + 1 : 0;
    bestWinStreak = Math.max(bestWinStreak, winStreak);
  }

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    display_name: user.display_name,
    role: user.role,
    created_at: user.created_at,
    xp: user.xp,
    coin_balance: user.coin_balance,
    streak_days: user.streak_days,
    last_active_date: user.last_active_date,
    equipped_pet_id: user.equipped_pet_id,
    google_linked: Boolean(user.google_sub),
    google_verified_email: user.google_verified_email,
    has_password: user.password_hash !== null,
    level: deriveUserLevel(user.xp),
    level_progress: levelProgress(user.xp),
    rank_title: deriveRankTitle(user.xp),
    rank_scores: details.rank_scores,
    rank_win_streak: winStreak,
    rank_best_win_streak: bestWinStreak,
    equipped_pet: formatPet(details?.equipped_pet),
    pet_energy: await getPetEnergy(user.id, connection),
    equipped_accessories: details?.equipped_accessories ?? [],
    // Trang cũ chỉ đọc một phụ kiện: ưu tiên món đội đầu.
    equipped_accessory: (details?.equipped_accessories ?? []).find(item => item.slot === 'HEAD')
      ?? details?.equipped_accessories?.[0] ?? null,
    theme: details?.theme ?? 'LIGHT',
    sound_enabled: details?.sound_enabled ?? true,
    sound_config: details?.sound_config ?? null,
    tutorial_progress: details?.tutorial_progress ?? null
  };
}

// Tên đăng nhập và email không phân biệt hoa thường, bỏ khoảng trắng hai đầu.
function normalizeIdentifier(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function validateDisplayName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 100) throw new Error('Tên hiển thị cần có từ 1 đến 100 ký tự.');
  return name;
}

// Tạo tài khoản mới (dùng chung cho đăng ký thường và đăng nhập Google lần đầu):
// ghi người dùng, cài đặt mặc định và tặng thú cưng Sparky, tất cả trong một transaction.
async function createAccount(tx, { username, email, display_name, password_hash = null,
  google_sub = null, google_verified_email = null, theme = null }) {
  const user = await tx.queryOne(
    'INSERT INTO users (username, email, display_name, password_hash, google_sub, google_verified_email)'
      + ' VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
    [username, email, display_name, password_hash, google_sub, google_verified_email]
  );
  // Giữ nền sáng/tối đang xem lúc đăng ký; web mặc định là nền sáng.
  await tx.execute('INSERT INTO user_settings (user_id, theme) VALUES ($1, $2)', [user.id, theme === 'DARK' ? 'DARK' : 'LIGHT']);
  await tx.execute("INSERT INTO user_pets (user_id, pet_id) VALUES ($1, 'pet_sparky')", [user.id]);
  return tx.queryOne("UPDATE users SET equipped_pet_id = 'pet_sparky' WHERE id = $1 RETURNING *", [user.id]);
}

// Đăng ký bằng tên đăng nhập và mật khẩu. Mật khẩu được kiểm độ mạnh rồi băm trước khi lưu.
async function register({ username, email, password, display_name, theme }) {
  let accountName = normalizeIdentifier(username);
  let accountEmail = normalizeIdentifier(email);
  if (accountName.includes('@')) {
    accountEmail ||= accountName;
    accountName = accountName.split('@', 1)[0];
  }
  if (!accountName || accountName.length > 100) {
    throw new Error('Vui lòng nhập tên đăng nhập hợp lệ.');
  }
  accountEmail ||= accountName + '@hocvien.tok.vn';
  if (accountEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(accountEmail)) {
    throw new Error('Vui lòng nhập email hợp lệ.');
  }
  const displayName = validateDisplayName(display_name || username);
  validatePassword(password, [accountName, accountEmail]);
  const passwordHash = await hashPassword(password);

  try {
    const user = await db.transaction(tx => createAccount(tx, {
      username: accountName, email: accountEmail, display_name: displayName, password_hash: passwordHash, theme
    }));
    return { token: generateToken(user, { auth_method: 'PASSWORD' }), user: await formatUserResponse(user) };
  } catch (error) {
    // 23505 là lỗi trùng khóa duy nhất của PostgreSQL. Để cơ sở dữ liệu tự chặn trùng thì hai người đăng ký cùng tên
    // cùng lúc vẫn chỉ một người thành công.
    if (error.code === '23505' && ['users_username_key', 'users_email_key'].includes(error.constraint)) {
      throw new Error('Tên đăng nhập hoặc email đã được sử dụng.');
    }
    throw error;
  }
}

// Đăng nhập bằng tên đăng nhập hoặc email.
async function login({ username, password }) {
  const identifier = normalizeIdentifier(username);
  if (!identifier || typeof password !== 'string' || !password) {
    throw new Error('Vui lòng nhập tên đăng nhập hoặc email và mật khẩu.');
  }
  const user = await db.queryOne(
    'SELECT * FROM users WHERE username = $1 OR email = $1 ORDER BY xp DESC, created_at, id LIMIT 1',
    [identifier]
  );
  // Sai tên hay sai mật khẩu đều báo cùng một câu, để người lạ không dò được tên nào có thật.
  if (!user || user.disabled_at || user.role === 'SYSTEM' || !await verifyPassword(password, user.password_hash)) {
    throw new Error('Tài khoản hoặc mật khẩu không chính xác.');
  }
  return issueSession(user, { auth_method: 'PASSWORD' });
}

// Mở phiên sau khi đã xác minh (mật khẩu hoặc Google): cập nhật chuỗi ngày học, thưởng Xu rồi phát JWT.
async function issueSession(user, options = {}) {
  const result = await db.transaction(async tx => {
    const current = await tx.queryOne('SELECT * FROM users WHERE id = $1 FOR UPDATE', [user.id]);
    assertInteractiveUser(current);
    // Thông tin tài khoản vừa bị đổi trong lúc đang đăng nhập thì bắt đăng nhập lại.
    if (current.session_version !== user.session_version || current.password_hash !== user.password_hash
        || current.google_sub !== user.google_sub || current.google_verified_email !== user.google_verified_email) {
      throw new Error('Thông tin đăng nhập đã thay đổi. Vui lòng đăng nhập lại.');
    }

    const { now } = await tx.queryOne('SELECT clock_timestamp() AS now');
    // Chuỗi ngày: ngày kế tiếp thì tăng 1, nghỉ quá một ngày thì về 1. Thưởng 5 Xu nhân số ngày của chuỗi.
    const streak = evaluateStreak(current.last_active_date, toVietnamDateString(now), current.streak_days);
    if (streak.shouldUpdateDate) {
      await tx.execute('UPDATE users SET streak_days = $1, last_active_date = $2 WHERE id = $3',
        [streak.newStreak, streak.todayStr, current.id]);
      current.streak_days = streak.newStreak;
      current.last_active_date = streak.todayStr;
      if (streak.streakIncremented) {
        const reward = await mutateCoinsInTransaction(tx, current.id, 5 * streak.newStreak, 'STREAK_REWARD', {
          note: 'Thưởng chuỗi học ' + streak.newStreak + ' ngày liên tiếp',
          occurred_at: now
        });
        current.coin_balance = reward.coin_balance;
      }
    }
    return { user: current, streak };
  });

  return {
    token: generateToken(result.user, options),
    user: await formatUserResponse(result.user),
    streak_info: result.streak
  };
}

// Thông tin người đang đăng nhập (API /auth/me), gọi mỗi khi mở trang.
async function getCurrentUser(userId) {
  const user = await db.queryOne('SELECT * FROM users WHERE id = $1', [userId]);
  assertInteractiveUser(user);
  return formatUserResponse(user);
}

// Chỉ nhận các nhóm âm thanh đã khai báo, giá trị bật hoặc tắt.
function validateSoundConfig(config) {
  if (config === null) return null;
  if (typeof config !== 'object' || Array.isArray(config) ||
      Object.entries(config).some(([key, value]) => !allowedAudioChannels.has(key) || typeof value !== 'boolean')) {
    throw new Error('Cài đặt âm thanh không hợp lệ.');
  }
  return config;
}

// Tiến độ xem hướng dẫn, giới hạn 64 KB để không ai lưu dữ liệu tùy ý vào đây.
function validateTutorialProgress(progress) {
  if (progress === null) return null;
  if (!progress || typeof progress.step !== 'string' || !progress.step.trim() || progress.step.length > 100
      || !['desktop', 'mobile'].includes(progress.layout)) {
    throw new Error('Tiến độ hướng dẫn không hợp lệ.');
  }
  const context = progress.context ?? null;
  if (context !== null && (typeof context !== 'object' || Array.isArray(context)
      || Buffer.byteLength(JSON.stringify(context), 'utf8') > 65536)) {
    throw new Error('Tiến độ hướng dẫn quá lớn hoặc không hợp lệ.');
  }
  return { version: 2, step: progress.step, layout: progress.layout, completed: Boolean(progress.completed), context };
}

// Lưu cài đặt. Trường nào không gửi thì giữ giá trị cũ, nên giao diện chỉ cần gửi phần vừa đổi.
async function updateSettings(userId, { theme, sound_enabled, display_name, sound_config, tutorial_progress }) {
  if (theme !== undefined && !['LIGHT', 'DARK'].includes(theme)) {
    throw new Error('Chế độ giao diện không hợp lệ.');
  }
  if (sound_enabled !== undefined && typeof sound_enabled !== 'boolean') {
    throw new Error('Trạng thái âm thanh không hợp lệ.');
  }
  const settings = {
    theme,
    sound_enabled,
    sound_config: sound_config === undefined ? undefined : validateSoundConfig(sound_config),
    tutorial_progress: tutorial_progress === undefined ? undefined : validateTutorialProgress(tutorial_progress)
  };
  const displayName = display_name === undefined ? undefined : validateDisplayName(display_name);

  return db.transaction(async tx => {
    const user = await tx.queryOne('SELECT * FROM users WHERE id = $1 FOR UPDATE', [userId]);
    assertInteractiveUser(user);
    const current = await tx.queryOne(
      'SELECT theme, sound_enabled, sound_config, tutorial_progress FROM user_settings WHERE user_id = $1',
      [userId]
    );
    const next = {
      theme: current?.theme ?? 'LIGHT',
      sound_enabled: current?.sound_enabled ?? true,
      sound_config: current?.sound_config ?? null,
      tutorial_progress: current?.tutorial_progress ?? null
    };
    for (const [key, value] of Object.entries(settings)) {
      if (value !== undefined) next[key] = value;
    }
    await tx.execute(
      'INSERT INTO user_settings (user_id, theme, sound_enabled, sound_config, tutorial_progress)'
        + ' VALUES ($1, $2, $3, $4, $5) ON CONFLICT (user_id) DO UPDATE'
        + ' SET theme = EXCLUDED.theme, sound_enabled = EXCLUDED.sound_enabled,'
        + ' sound_config = EXCLUDED.sound_config, tutorial_progress = EXCLUDED.tutorial_progress',
      [userId, next.theme, next.sound_enabled, next.sound_config, next.tutorial_progress]
    );
    if (displayName !== undefined) {
      await tx.execute('UPDATE users SET display_name = $1 WHERE id = $2', [displayName, userId]);
      user.display_name = displayName;
    }
    return formatUserResponse(user, tx);
  });
}

// Đổi tên hiển thị hoặc tên đăng nhập. Trả JWT mới vì tên nằm trong JWT.
async function updateAccount(userId, { display_name, username }) {
  const name = display_name === undefined ? undefined : validateDisplayName(display_name);
  const accountName = username === undefined ? undefined : normalizeIdentifier(username);
  if (accountName !== undefined && !/^[a-z0-9_.-]{3,50}$/.test(accountName)) {
    throw new Error('Tên đăng nhập gồm 3–50 chữ thường, số, dấu chấm, gạch dưới hoặc gạch ngang.');
  }
  try {
    const user = await db.transaction(async tx => {
      const current = await tx.queryOne('SELECT * FROM users WHERE id = $1 FOR UPDATE', [userId]);
      assertInteractiveUser(current);
      return tx.queryOne('UPDATE users SET display_name = $1, username = $2 WHERE id = $3 RETURNING *',
        [name ?? current.display_name, accountName ?? current.username, userId]);
    });
    return { user: await formatUserResponse(user), token: generateToken(user) };
  } catch (error) {
    if (error.code === '23505' && error.constraint === 'users_username_key') {
      throw new Error('Tên đăng nhập đã được sử dụng.');
    }
    throw error;
  }
}

// Đổi mật khẩu: phải nhập đúng mật khẩu hiện tại. Tài khoản Google chưa có mật khẩu thì phải vừa đăng nhập Google
// trong 10 phút gần đây mới được đặt.
async function changePassword(userId, { current_password, new_password }, sessionIssuedAt, authMethod) {
  const updated = await db.transaction(async tx => {
    const user = await tx.queryOne('SELECT * FROM users WHERE id = $1 FOR UPDATE', [userId]);
    assertInteractiveUser(user);
    if (user.password_hash) {
      if (!await verifyPassword(current_password, user.password_hash)) {
        throw new Error('Mật khẩu hiện tại không chính xác.');
      }
    } else {
      const elapsed = Date.now() / 1000 - sessionIssuedAt;
      if (!user.google_sub || authMethod !== 'GOOGLE' || !Number.isFinite(elapsed) || elapsed < 0 || elapsed > 600) {
        throw new Error('Hãy đăng nhập lại bằng Google trước khi tạo mật khẩu.');
      }
    }
    validatePassword(new_password, [user.username, user.email, user.google_verified_email]);
    if (user.password_hash && await verifyPassword(new_password, user.password_hash)) {
      throw new Error('Hãy chọn mật khẩu khác mật khẩu hiện tại.');
    }
    const passwordHash = await hashPassword(new_password);
    // Tăng session_version để mọi thiết bị đang đăng nhập bằng mật khẩu cũ bị đăng xuất; người đổi nhận JWT mới.
    const changedUser = await tx.queryOne(
      'UPDATE users SET password_hash = $1, session_version = session_version + 1 WHERE id = $2 RETURNING *',
      [passwordHash, userId]
    );
    await tx.execute('DELETE FROM password_resets WHERE user_id = $1', [userId]);
    return changedUser;
  });
  return { updated: true, token: generateToken(updated, { auth_method: 'PASSWORD' }) };
}

module.exports = {
  changePassword,
  createAccount,
  formatUserResponse,
  generateToken,
  getCurrentUser,
  issueSession,
  login,
  register,
  updateAccount,
  updateSettings
};
