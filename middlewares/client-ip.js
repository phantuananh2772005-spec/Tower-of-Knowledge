const { isIP } = require('node:net');

// Lấy địa chỉ IP thật của người truy cập (dùng để đếm số lần đăng nhập).
// Bản thật đứng sau Cloudflare nên req.ip là địa chỉ của Cloudflare, mọi người sẽ chung một bộ đếm. Cloudflare tự ghi địa chỉ
// thật vào CF-Connecting-IP và ghi đè giá trị khách gửi. Không dùng X-Forwarded-For vì khách có thể tự thêm giá trị giả vào đó.
function clientIp(req) {
  const visitor = process.env.NODE_ENV === 'production' ? req.get('cf-connecting-ip') : null;
  return visitor && isIP(visitor) ? visitor : req.ip;
}

module.exports = { clientIp };
