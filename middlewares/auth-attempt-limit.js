// Giới hạn số lần thử đăng nhập và đăng ký để chống dò mật khẩu và tạo tài khoản hàng loạt.
// Bộ đếm nằm trong bộ nhớ máy chủ, tính theo từng khoảng 10 phút.

const { clientIp } = require('./client-ip');

const buckets = new Map();
const WINDOW_MS = 10 * 60 * 1000;
// Chặn trên số khóa được nhớ, để kẻ xấu gửi hàng loạt tên giả cũng không làm đầy bộ nhớ.
const MAX_KEYS = 10000;
let sweepAt = 0;

// Vượt giới hạn thì trả mã 429 kèm thời gian phải chờ; chưa vượt thì tăng bộ đếm rồi cho đi tiếp.
function authAttemptLimit(req, res, next) {
  const now = Date.now();
  // Mỗi phút dọn các bộ đếm đã hết hạn một lần.
  if (now >= sweepAt) {
    sweepAt = now + 60000;
    for (const [key, bucket] of buckets) if (bucket.until <= now) buckets.delete(key);
  }

  const identity = typeof req.body?.username === 'string'
    ? req.body.username.trim().toLowerCase().slice(0, 254) : '';
  const registration = req.path === '/register';
  // Cả lớp thường dùng chung một địa chỉ mạng của trường, nên giới hạn theo địa chỉ phải rộng (đăng ký 60, đăng nhập 120);
  // giới hạn theo từng tài khoản thì chặt: 10 lần.
  const limits = [[(registration ? 'register:' : 'login:') + clientIp(req), registration ? 60 : 120]];
  if (!registration && identity) limits.push(['account:' + identity, 10]);

  for (const [key, limit] of limits) {
    const bucket = buckets.get(key);
    if ((bucket?.until > now && bucket.count >= limit) || (!bucket && buckets.size >= MAX_KEYS)) {
      res.setHeader('Retry-After', String(Math.ceil(((bucket?.until || now + WINDOW_MS) - now) / 1000)));
      return res.apiError('Bạn đã thử nhiều lần. Hãy đợi một lúc rồi thử lại.', 'AUTH_RATE_LIMIT', 429);
    }
  }
  for (const [key] of limits) {
    const bucket = buckets.get(key);
    if (bucket?.until > now) bucket.count++;
    else buckets.set(key, { count: 1, until: now + WINDOW_MS });
  }
  next();
}

module.exports = { authAttemptLimit };
