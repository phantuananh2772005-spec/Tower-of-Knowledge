// Điểm khởi động của Tháp Tri Thức: tạo máy chủ web, gắn các API trong routes/, mở kết nối thời gian thực cho đấu trường.
// Luồng một yêu cầu: routes/ nhận và kiểm dữ liệu -> services/ xử lý nghiệp vụ -> database/db.js truy vấn PostgreSQL.

const { port, host } = require('./config/local-env');
const db = require('./database/db');
const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');

const { responseFormatter } = require('./middlewares/response.middleware');
const { initArenaSocket } = require('./sockets/arena.socket');

// Mỗi nhóm chức năng một tệp trong routes/.
const authRoutes = require('./routes/auth.routes');
const courseRoutes = require('./routes/course.routes');
const petRoutes = require('./routes/pet.routes');
const arenaRoutes = require('./routes/arena.routes');
const economyRoutes = require('./routes/economy.routes');
const adminRoutes = require('./routes/admin.routes');
const extremeRoutes = require('./routes/extreme.routes');

const app = express();
const server = http.createServer(app);

// Socket.IO dùng chung cổng với trang web, phục vụ ghép trận và trận đấu trực tiếp.
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});
app.set('io', io);
app.disable('x-powered-by');

// Tiêu đề bảo mật cơ bản: không đoán kiểu tệp, không cho trang khác nhúng, bản chạy thật thì buộc dùng HTTPS.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  next();
});
initArenaSocket(io);

// Xử lý chung cho mọi yêu cầu: đọc JSON (tối đa 2 MB) và thêm res.apiSuccess, res.apiError.
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(responseFormatter);

// Địa chỉ cũ của trang quản trị.
app.get('/admin.html', (req, res) => {
  res.redirect('/admin/');
});

// Ảnh đã đổi hết sang WebP. Đường dẫn .png, .gif cũ còn trong cơ sở dữ liệu thì trả về tệp WebP cùng tên.
const publicDir = path.join(__dirname, 'public');
app.get(/\.(?:gif|png|jpe?g|avif)$/i, (req, res, next) => {
  const fs = require('fs');
  let wanted;
  try { wanted = path.join(publicDir, decodeURIComponent(req.path)); } catch { return next(); }
  if (!wanted.startsWith(publicDir + path.sep) || fs.existsSync(wanted)) return next();
  const webp = wanted.replace(/\.[a-z]+$/i, '.webp');
  if (!fs.existsSync(webp)) return next();
  res.sendFile(webp, { maxAge: '7d' });
});
// Giao diện web: các tệp trong thư mục public/.
app.use(express.static(path.join(__dirname, 'public')));

// Kiểm tra máy chủ còn hoạt động.
app.get('/health', (req, res) => {
  res.apiSuccess({
    status: 'HEALTHY',
    version: '1.2.0-contextual-learning',
    database: 'PostgreSQL'
  });
});

// Gắn các nhóm API.
app.use('/api/auth', authRoutes);
app.use('/api', courseRoutes);
app.use('/api', require('./routes/profile.routes'));
app.use('/api', petRoutes);
app.use('/api/arena', arenaRoutes);
app.use('/api/economy', economyRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/extreme', extremeRoutes);
app.use('/api/daily', require('./routes/daily-challenge.routes'));
app.use('/api/memory', require('./routes/memory-cards.routes'));
app.use('/api/boss', require('./routes/world-boss.routes'));
app.use('/api/weekly-rank', require('./routes/weekly-rank.routes'));
app.use('/api/items', require('./routes/inventory.routes'));
app.use('/api/collection', require('./routes/collection.routes'));
app.use('/api/themes', require('./routes/theme.routes'));

// API không tồn tại.
app.use('/api/*', (req, res) => {
  res.apiError('Endpoint API không tồn tại.', 'NOT_FOUND', 404);
});

// Trang không tồn tại.
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

// Bắt mọi lỗi còn lại. Chi tiết lỗi chỉ ghi ở máy chủ, người dùng chỉ thấy thông báo chung.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error('[GLOBAL ERROR]', err);
  res.status(status).json({
    success: false,
    error: {
      code: status === 500 ? 'INTERNAL_SERVER_ERROR' : status === 413 ? 'PAYLOAD_TOO_LARGE' : 'BAD_REQUEST',
      message: status === 500 ? 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.'
        : status === 413 ? 'Dữ liệu gửi lên quá lớn.' : 'Yêu cầu không hợp lệ.'
    },
    timestamp: new Date().toISOString()
  });
});

// Khởi động: kiểm cơ sở dữ liệu đúng phiên bản và quyền rồi mới mở cổng.
async function start() {
  await db.verifyRuntime();
  // Mở sẵn vài kết nối để những người vào đầu tiên không phải chờ.
  if (process.env.NODE_ENV === 'production') await Promise.all([1, 2, 3].map(() => db.query('SELECT 1')));
  app.set('ruleConstants', await db.loadRuleConstants());
  server.listen(port, host, () => {
    console.log('Tower of Knowledge listening on port ' + port);
    // Hủy các trận bị bỏ dở từ lần chạy trước.
    require('./services/arena.service').closeAbandonedMatches()
      .catch(error => console.error('[ARENA] Could not close abandoned matches:', error.message));
  });
}

start().catch(async error => {
  console.error('[STARTUP] PostgreSQL V1 initialization failed:', error.message);
  await db.close();
  process.exitCode = 1;
});

module.exports = { app, server };
