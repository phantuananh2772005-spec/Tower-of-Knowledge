// Xác thực và phân quyền cho các API.
// Trình duyệt gửi JWT trong header Authorization; máy chủ kiểm chữ ký rồi đối chiếu lại với cơ sở dữ liệu,
// nên khóa tài khoản, đổi mật khẩu hay đổi vai trò có hiệu lực ngay chứ không đợi JWT hết hạn.

const jwt = require('jsonwebtoken');
const { assertCurrentSession } = require('../services/session-validity.service');

// Lấy JWT ra khỏi header "Authorization: Bearer <jwt>".
function bearerToken(req) {
  const header = req.headers.authorization;
  return typeof header === 'string' ? /^Bearer (\S+)$/i.exec(header)?.[1] : undefined;
}

// Bước 1: kiểm chữ ký và hạn của JWT. Bước 2: assertCurrentSession so với tài khoản đang lưu trong cơ sở dữ liệu.
// Chỉ chấp nhận thuật toán HS256 để không ai đưa vào một JWT "không ký".
async function verifySessionToken(token) {
  const claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  return assertCurrentSession(claims);
}

function authError(res, status, code, message) {
  return res.status(status).json({
    success: false,
    error: { code, message },
    timestamp: new Date().toISOString()
  });
}

// Bắt buộc đăng nhập: không có JWT hợp lệ thì trả 401 và dừng, hợp lệ thì gắn người dùng vào req.user.
async function authenticate(req, res, next) {
  const token = bearerToken(req);
  if (!token) {
    return authError(res, 401, 'UNAUTHORIZED', 'Yêu cầu đăng nhập để truy cập tài nguyên này.');
  }

  try {
    req.user = await verifySessionToken(token);
  } catch {
    return authError(res, 401, 'INVALID_TOKEN', 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.');
  }
  return next();
}

// Đăng nhập hay không đều vào được (ví dụ xem kho môn học); có đăng nhập thì biết thêm đó là ai.
async function optionalAuthenticate(req, res, next) {
  const token = bearerToken(req);
  if (token) {
    try {
      req.user = await verifySessionToken(token);
    } catch {
      // JWT hỏng thì coi như khách, trang công khai vẫn mở được.
    }
  }
  return next();
}

// Chỉ cho quản trị viên: đăng nhập trước, sau đó vai trò phải là ADMIN, nếu không trả 403.
function requireAdmin(req, res, next) {
  return authenticate(req, res, () => {
    if (req.user.role === 'ADMIN') return next();
    return authError(res, 403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác quản trị này.');
  });
}

module.exports = { authenticate, optionalAuthenticate, requireAdmin, verifySessionToken };
