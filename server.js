/**
 * Tower of Knowledge - Main Server
 * Express 4 + Socket.IO + local PostgreSQL V1
 */

const { port, host } = require('./config/local-env');
const db = require('./database/db');
const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');

const { responseFormatter } = require('./middlewares/response.middleware');
const { initArenaSocket } = require('./sockets/arena.socket');

// Import routes
const authRoutes = require('./routes/auth.routes');
const courseRoutes = require('./routes/course.routes');
const petRoutes = require('./routes/pet.routes');
const arenaRoutes = require('./routes/arena.routes');
const economyRoutes = require('./routes/economy.routes');
const adminRoutes = require('./routes/admin.routes');
const extremeRoutes = require('./routes/extreme.routes');
const petStudioRoutes = require('./routes/petStudioRoutes');

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});
app.set('io', io);
app.disable('x-powered-by');

// Basic browser protections: no content-type guessing, no embedding in other sites, HTTPS only when live.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  next();
});
initArenaSocket(io);

// Core Middlewares
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(responseFormatter);

// Serve static assets & frontend applications
app.use('/design/map-assets/optimized', express.static(path.join(__dirname, 'public/design/map-assets/optimized'), { maxAge: '7d' }));
app.get('/admin.html', (req, res) => {
  res.redirect('/admin/');
});

// Images are WebP now. Old .gif/.png/.jpg links (pet rows in an older database, cached pages)
// get the WebP file with the same name when the old file is gone.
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
// Pages the team uses while building the site (sprite studio, pet gallery, map demo): not for visitors.
if (process.env.NODE_ENV === 'production') {
  app.use((req, res, next) => {
    let page;
    try { page = decodeURIComponent(req.path).toLowerCase(); } catch { return next(); }
    if (!/^\/+(?:pet-studio|pet-gallery|demo_learning_map)\.html$/.test(page)) return next();
    res.status(404).sendFile(path.join(publicDir, '404.html'));
  });
}
app.use(express.static(path.join(__dirname, 'public')));

// Health check endpoint
app.get('/health', (req, res) => {
  res.apiSuccess({
    status: 'HEALTHY',
    version: '1.2.0-contextual-learning',
    database: 'PostgreSQL'
  });
});

// API Routes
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
app.use('/api/pet-studio', petStudioRoutes);
app.use('/api/items', require('./routes/inventory.routes'));
app.use('/api/collection', require('./routes/collection.routes'));
app.use('/api/themes', require('./routes/theme.routes'));
// Local only: one-click sign-in for the test account (the file is not in git, so this never deploys).
const devAccountFile = path.join(__dirname, '.dev-account.local');
if (require('fs').existsSync(devAccountFile)) {
  app.use('/api/dev', require('./routes/dev-login.routes')(devAccountFile));
}

// Fallback 404 handler
app.use('/api/*', (req, res) => {
  res.apiError('Endpoint API không tồn tại.', 'NOT_FOUND', 404);
});

app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

// Global Error Handler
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

async function start() {
  await db.verifyRuntime();
  // Open the pooled connections now, so the first visitors do not wait for them.
  if (process.env.NODE_ENV === 'production') await Promise.all([1, 2, 3].map(() => db.query('SELECT 1')));
  app.set('ruleConstants', await db.loadRuleConstants());
  server.listen(port, host, () => {
    console.log('Tower of Knowledge listening on port ' + port);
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
