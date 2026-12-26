// Kiểm tra độ mạnh và băm mật khẩu. Cơ sở dữ liệu chỉ lưu chuỗi băm, không ai đọc lại được mật khẩu gốc.

const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const bcrypt = require('bcryptjs');

const derive = promisify(scrypt);
// Thông số scrypt: tốn bộ nhớ và thời gian có chủ đích, để máy của kẻ tấn công thử được rất ít mật khẩu mỗi giây.
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
// Các mật khẩu phổ biến, luôn bị từ chối.
const common = new Set([
  '123456789012345', '1234567890123456', '0123456789012345',
  'passwordpassword', 'password123456789', 'qwertyuiopasdfgh',
  'qwerty1234567890', 'iloveyouiloveyou', 'letmeinletmein123',
  'matkhau123456789', 'towerofknowledge', 'thaptrithuc12345',
  'password', 'qwerty', 'iloveyou', 'letmein', 'matkhau', 'thaptrithuc'
]);

// Từ 8 đến 128 ký tự; không phổ biến, không trùng tên đăng nhập hay email, không phải một đoạn ngắn lặp lại.
function validatePassword(value, identifiers = []) {
  if (typeof value !== 'string') throw new Error('Vui lòng nhập mật khẩu.');
  const length = [...value].length;
  if (length < 8 || length > 128) throw new Error('Mật khẩu cần từ 8 đến 128 ký tự.');
  const normalized = value.normalize('NFKC').trim().toLowerCase();
  // Bỏ số và ký hiệu ở cuối để "matkhau123!" vẫn bị nhận ra là "matkhau".
  const stem = normalized.replace(/[\d\p{P}\p{S}\s]+$/gu, '');
  const matchesAccount = identifiers.some(id => {
    if (typeof id !== 'string') return false;
    const account = id.normalize('NFKC').trim().toLowerCase();
    return normalized === account || [account, account.split('@')[0]].some(part => part.length >= 5 && part === stem);
  });
  if (common.has(normalized) || common.has(stem) || matchesAccount
    || /^(.{1,4})\1+$/su.test(normalized) || !stem) {
    throw new Error('Mật khẩu này dễ đoán. Hãy chọn một cụm từ dài khác.');
  }
}

// Mỗi mật khẩu có muối (salt) ngẫu nhiên riêng, nên hai người đặt giống nhau vẫn ra hai chuỗi băm khác nhau.
async function hashPassword(value) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(value, salt, 32, options);
  return 'scrypt-v1$' + salt + '$' + key.toString('hex');
}

// Băm mật khẩu vừa nhập với đúng muối đã lưu rồi so sánh. Tài khoản cũ còn băm bằng bcrypt vẫn đăng nhập được.
async function verifyPassword(value, stored) {
  if (typeof value !== 'string' || typeof stored !== 'string' || Buffer.byteLength(value) > 4096) return false;
  if (/^\$2[aby]\$/.test(stored)) return bcrypt.compare(value, stored);
  const match = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(stored);
  if (!match) return false;
  const actual = await derive(value, match[1], 32, options);
  return timingSafeEqual(actual, Buffer.from(match[2], 'hex'));
}

module.exports = { validatePassword, hashPassword, verifyPassword };
