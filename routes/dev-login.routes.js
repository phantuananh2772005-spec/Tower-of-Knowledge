// Local development only: one-click sign-in for the test account kept in .dev-account.local.
// server.js mounts this only when that file exists. The file is excluded from git, so the
// route never exists on a deployed server, and it answers loopback requests only.
const fs = require('node:fs');
const router = require('express').Router();
const auth = require('../services/auth.service');

const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function readAccount(file) {
  const values = Object.fromEntries(fs.readFileSync(file, 'utf8').split(/\r?\n/)
    .map(line => line.match(/^(username|password)=(.*)$/)).filter(Boolean).map(m => [m[1], m[2].trim()]));
  if (!values.username || !values.password) throw new Error('.dev-account.local thiếu username hoặc password.');
  return values;
}

module.exports = file => {
  router.use((req, res, next) => loopback.has(req.socket.remoteAddress)
    ? next() : res.apiError('Chỉ dùng trên máy local.', 'DEV_ONLY', 403));
  router.get('/quick-login', (req, res) => {
    try { return res.apiSuccess({ username: readAccount(file).username }); }
    catch (error) { return res.apiError(error.message, 'DEV_ACCOUNT_MISSING', 404); }
  });
  router.post('/quick-login', async (req, res) => {
    try { return res.apiSuccess(await auth.login(readAccount(file))); }
    catch (error) { return res.apiError(error.message, 'DEV_LOGIN_FAILED', 400); }
  });
  return router;
};
