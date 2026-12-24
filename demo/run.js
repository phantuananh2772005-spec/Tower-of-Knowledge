// Self-running demo: node run.js [--fast] [--video file.mp4] [--headless]
// Starts its own database and the real server, lets sample learners study through the API, then plays
// the web page with a visible cursor. See README.md for what is simulated.
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const args = process.argv.slice(2);
const flag = name => args.includes(name);
const option = name => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const APP_PORT = 3180;
const FRAME_PORT = 3181;
const APP = `http://127.0.0.1:${APP_PORT}`;
const ENV_FILE = path.join(__dirname, '.data', 'demo.env');
const SIZE = { width: 1280, height: 812 };
const cleanups = [];

function findChrome() {
  const env = process.env;
  const files = [
    env.CHROME_PATH,
    ...[env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).flatMap(root => [
      path.join(root, 'Google/Chrome/Application/chrome.exe'), path.join(root, 'Microsoft/Edge/Application/msedge.exe')
    ]),
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ];
  const found = files.find(file => file && fs.existsSync(file));
  if (!found) throw new Error('Không tìm thấy Chrome hoặc Edge. Đặt CHROME_PATH trỏ tới tệp chạy của trình duyệt.');
  return found;
}

async function startServer() {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'), env: { ...process.env, NODE_ENV: 'development', TTT_ENV_FILE: ENV_FILE }, stdio: ['ignore', 'ignore', 'inherit']
  });
  cleanups.push(() => child.kill());
  for (let tries = 0; tries < 60; tries++) {
    if (child.exitCode !== null) throw new Error('Máy chủ demo không khởi động được.');
    if (await fetch(APP + '/health').then(response => response.ok, () => false)) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('Máy chủ demo không trả lời.');
}

async function startFrame() {
  const page = fs.readFileSync(path.join(__dirname, 'frame.html'));
  const server = http.createServer((req, res) => res.setHeader('Content-Type', 'text/html; charset=utf-8').end(page));
  await new Promise(resolve => server.listen(FRAME_PORT, '127.0.0.1', resolve));
  cleanups.push(() => { server.closeAllConnections(); server.close(); });
}

// Records the page as it is painted; frame times come from the browser, so playback runs in real time.
async function startRecording(page, file) {
  const dir = path.join(__dirname, '.data', 'frames');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const client = await page.createCDPSession();
  const frames = [];
  client.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const name = String(frames.length).padStart(6, '0') + '.jpg';
    fs.writeFileSync(path.join(dir, name), Buffer.from(data, 'base64'));
    frames.push({ name, at: metadata.timestamp });
    client.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 85, everyNthFrame: 2 });
  return async () => {
    await client.send('Page.stopScreencast');
    const list = frames.map((frame, index) => `file '${frame.name}'\nduration ${Math.max(0.001, (frames[index + 1]?.at ?? frame.at + 1) - frame.at).toFixed(4)}`);
    fs.writeFileSync(path.join(dir, 'list.txt'), list.join('\n') + `\nfile '${frames.at(-1).name}'\n`);
    await new Promise((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-i', path.join(dir, 'list.txt'), '-vf', 'fps=25,format=yuv420p',
        '-c:v', 'libx264', '-crf', '24', '-preset', 'fast', '-movflags', '+faststart', file], { stdio: 'inherit' });
      ffmpeg.on('error', reject);
      ffmpeg.on('exit', code => (code ? reject(new Error('ffmpeg lỗi ' + code)) : resolve()));
    });
    console.log('Đã lưu video: ' + file);
  };
}

async function main() {
  fs.mkdirSync(path.dirname(ENV_FILE), { recursive: true });
  console.log('Đang dựng cơ sở dữ liệu demo...');
  const database = await require('./database').startDatabase();
  cleanups.push(() => database.stop());
  fs.writeFileSync(ENV_FILE, `DATABASE_URL=${database.appUrl}\nPORT=${APP_PORT}\nJWT_SECRET=${randomBytes(24).toString('hex')}\n`);

  // From here on this process reads the demo's own settings, so the project's services can be used.
  process.env.TTT_ENV_FILE = ENV_FILE;
  const db = require('../database/db');
  cleanups.push(() => db.close());
  const { seedCourseContent } = require('../scripts/seed-pg-v1-content');
  await db.transaction(tx => seedCourseContent(tx));
  await startServer();
  await startFrame();

  const scenario = require('./scenario');
  console.log('Học viên mẫu đang học qua API...');
  const cast = await scenario.prepare({ app: APP, admin: database.admin });

  const headless = flag('--headless');
  const browser = await puppeteer.launch({
    executablePath: findChrome(), headless, defaultViewport: headless ? SIZE : null,
    args: ['--no-first-run', '--lang=vi', `--window-size=${SIZE.width + 16},${SIZE.height + 90}`, ...(process.getuid?.() === 0 ? ['--no-sandbox'] : [])]
  });
  cleanups.push(() => browser.close());
  const [page] = await browser.pages();
  await page.goto(`http://127.0.0.1:${FRAME_PORT}/`);
  const frame = await (await page.$('#app')).contentFrame();
  page.on('dialog', dialog => dialog.accept()); // the page asks before spending coins
  const problems = [];
  page.on('pageerror', error => problems.push(error.message));
  if (process.env.DEMO_SHOTS) fs.mkdirSync(process.env.DEMO_SHOTS, { recursive: true });

  const stopRecording = option('--video') ? await startRecording(page, path.resolve(option('--video'))) : null;
  await scenario.play({ page, frame, app: APP, admin: database.admin, cast, speed: flag('--fast') ? 2 : 1 });
  await stopRecording?.();
  if (problems.length) console.log('Lỗi JavaScript trên trang:\n' + [...new Set(problems)].join('\n'));
  console.log('Demo đã chạy xong.');
  if (!headless) {
    console.log('Bạn có thể bấm thử tiếp trên trang. Đóng trình duyệt để kết thúc.');
    await new Promise(resolve => browser.on('disconnected', resolve));
  }
}

async function cleanup() {
  while (cleanups.length) await Promise.resolve(cleanups.pop()()).catch(() => {});
}
process.on('SIGINT', () => cleanup().then(() => process.exit(130)));
main().catch(error => {
  console.error('Demo dừng: ' + error.message);
  if (process.env.DEMO_DEBUG) console.error(error);
  process.exitCode = 1;
}).finally(cleanup);
