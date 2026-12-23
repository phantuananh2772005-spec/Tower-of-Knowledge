const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { after, test } = require('node:test');
const vm = require('node:vm');
const jwt = require('jsonwebtoken');
const db = require('../database/db');
const mail = require('../services/recovery-mail.service');
const { createRecoveryService } = require('../services/password-recovery.service');
const { hashPassword, verifyPassword } = require('../services/password-policy');

after(() => db.close());

const scriptUrl = 'https://script.google.com/macros/s/AKfy_test-1/exec';
const mailKeys = ['RECOVERY_MAIL_SCRIPT_URL', 'RECOVERY_MAIL_SCRIPT_SECRET', 'RESEND_API_KEY', 'RECOVERY_MAIL_FROM'];

async function withMail(values, fetchStub, work) {
  const saved = Object.fromEntries(mailKeys.map(key => [key, process.env[key]]));
  const original = { fetch: global.fetch, error: console.error };
  const logs = [];
  for (const key of mailKeys) delete process.env[key];
  Object.assign(process.env, values);
  global.fetch = fetchStub;
  console.error = line => logs.push(String(line));
  try {
    await work(logs);
  } finally {
    Object.assign(global, { fetch: original.fetch });
    console.error = original.error;
    for (const key of mailKeys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}

// Runs the real Apps Script file with Google's services replaced.
function loadScript({ secret = 'shared-secret', quota = 5, sendFails = false } = {}) {
  const sent = [];
  const logs = [];
  const properties = new Map(secret ? [['SECRET', secret]] : []);
  const context = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => properties.get(key) ?? null, setProperty: (key, value) => properties.set(key, value)
    }) },
    Utilities: { getUuid: () => randomUUID() },
    MailApp: {
      getRemainingDailyQuota: () => quota,
      sendEmail: message => { if (sendFails) throw new Error('mail down'); sent.push(message); }
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: text => ({ text, setMimeType() { return this; } })
    },
    console: { log: line => logs.push(line), error() {} }
  });
  vm.runInContext(readFileSync(path.join(__dirname, '../docs/recovery-mail-apps-script.gs'), 'utf8'), context);
  return { context, sent, logs, properties, post: contents => context.doPost({ postData: { contents } }).text };
}

const discardFixtures = new Error('rollback recovery fixtures');

// The app role cannot delete users, so the whole case runs in one transaction that is rolled back.
async function useRolledBackDatabase(work) {
  let savepoint = 0;
  await assert.rejects(db.transaction(async tx => {
    await work({ ...tx, async transaction(operation) {
      const name = 'recovery_test_' + (++savepoint);
      await tx.execute('SAVEPOINT ' + name);
      try {
        return await operation(tx);
      } catch (error) {
        await tx.execute('ROLLBACK TO SAVEPOINT ' + name);
        throw error;
      }
    } });
    throw discardFixtures;
  }), error => {
    if (error !== discardFixtures) throw error;
    return true;
  });
}

test('mail is configured only with a deployed Apps Script URL and its secret, or with Resend', async () => {
  const cases = [
    [{}, false],
    [{ RECOVERY_MAIL_SCRIPT_URL: scriptUrl }, false],
    [{ RECOVERY_MAIL_SCRIPT_URL: scriptUrl, RECOVERY_MAIL_SCRIPT_SECRET: 's' }, true],
    [{ RECOVERY_MAIL_SCRIPT_URL: ' ' + scriptUrl + '\n', RECOVERY_MAIL_SCRIPT_SECRET: 's' }, true],
    [{ RECOVERY_MAIL_SCRIPT_URL: scriptUrl.replace('/exec', '/dev'), RECOVERY_MAIL_SCRIPT_SECRET: 's' }, false],
    [{ RECOVERY_MAIL_SCRIPT_URL: 'https://example.com/exec', RECOVERY_MAIL_SCRIPT_SECRET: 's' }, false],
    [{ RESEND_API_KEY: 'k', RECOVERY_MAIL_FROM: 'a@example.test' }, true]
  ];
  for (const [values, expected] of cases) {
    await withMail(values, null, async () => assert.equal(mail.configured(), expected, JSON.stringify(values)));
  }
});

test('the site and the Apps Script file agree on the request and the answer', async () => {
  const script = loadScript();
  const settings = { RECOVERY_MAIL_SCRIPT_URL: scriptUrl, RECOVERY_MAIL_SCRIPT_SECRET: 'shared-secret' };
  const relay = async (url, options) => {
    assert.equal(url, scriptUrl);
    return new Response(script.post(options.body), { status: 200 });
  };
  await withMail(settings, relay, async () => {
    await mail.sendCode('learner@example.test', '042917');
    assert.equal(script.sent.length, 1);
    assert.equal(script.sent[0].to, 'learner@example.test');
    assert.equal(script.sent[0].name, 'Tháp Tri Thức');
    assert.ok(script.sent[0].body.includes('042917') && script.sent[0].htmlBody.includes('042917'));
  });
  await withMail({ ...settings, RECOVERY_MAIL_SCRIPT_SECRET: 'wrong' }, relay, async logs => {
    await assert.rejects(mail.sendCode('learner@example.test', '042917'), /MAIL_DELIVERY_FAILED/);
    assert.deepEqual(logs, ['[recovery-mail] Apps Script: FORBIDDEN']);
  });
  assert.equal(script.sent.length, 1);
});

test('status 200 without ok:true counts as a failed delivery and logs no private value', async () => {
  const settings = { RECOVERY_MAIL_SCRIPT_URL: scriptUrl, RECOVERY_MAIL_SCRIPT_SECRET: 'shared-secret' };
  const answers = [
    [async () => new Response('<html>Sign in</html>', { status: 200 }), 'non-JSON answer, HTTP 200'],
    [async () => new Response('{"ok":false,"error":"QUOTA"}'), 'QUOTA'],
    [async () => new Response('null'), 'HTTP 200'],
    [async () => new Response('{"ok":false,"error":"learner@example.test"}'), 'HTTP 200'],
    [async () => { throw new TypeError('fetch failed'); }, 'TypeError']
  ];
  for (const [answer, reason] of answers) {
    await withMail(settings, answer, async logs => {
      await assert.rejects(mail.sendCode('learner@example.test', '042917'), /MAIL_DELIVERY_FAILED/);
      assert.deepEqual(logs, ['[recovery-mail] Apps Script: ' + reason]);
    });
  }
});

test('Apps Script refuses bad requests, a spent quota and a missing secret; setup creates the secret once', () => {
  const body = values => JSON.stringify({ secret: 'shared-secret', email: 'a@example.test', code: '123456', ...values });
  const script = loadScript();
  for (const bad of [{ email: 'a@example.test,b@example.test' }, { email: undefined }, { code: '12345' }, { code: '<b>123' }]) {
    assert.equal(JSON.parse(script.post(body(bad))).error, 'BAD_REQUEST');
  }
  assert.equal(JSON.parse(script.post('not json')).error, 'SEND_FAILED');
  assert.equal(script.sent.length, 0);
  assert.equal(JSON.parse(loadScript({ quota: 0 }).post(body())).error, 'QUOTA');
  assert.equal(JSON.parse(loadScript({ sendFails: true }).post(body())).error, 'SEND_FAILED');

  const fresh = loadScript({ secret: null });
  assert.equal(JSON.parse(fresh.post(body({ secret: undefined }))).error, 'FORBIDDEN');
  assert.equal(JSON.parse(fresh.post(body({ secret: null }))).error, 'FORBIDDEN');
  fresh.context.caiDat();
  const created = fresh.properties.get('SECRET');
  assert.match(created, /^[0-9a-f]{64}$/);
  assert.ok(fresh.logs.at(-1).endsWith(created));
  fresh.context.caiDat();
  assert.equal(fresh.properties.get('SECRET'), created);
});

test('a found account can be reset with an emailed code without the page knowing the address', () => useRolledBackDatabase(async database => {
  const username = 'v1_code_' + randomUUID().slice(0, 8);
  const email = username + '@example.test';
  let clock = Date.now();
  let configured = false;
  let fail = false;
  const delivered = [];
  const recovery = createRecoveryService({ database, now: () => clock, transport: {
    configured: () => configured,
    sendCode: async (target, code) => {
      if (fail) throw new Error('MAIL_DELIVERY_FAILED');
      delivered.push({ target, code });
    }
  } });
  const { id } = await database.queryOne(
    `INSERT INTO users (username, email, display_name, password_hash, google_sub, google_verified_email)
     VALUES ($1, $2, $1, $3, $4, $2) RETURNING id`,
    [username, email, await hashPassword('old lantern hill'), 'sub_' + username]);
  const first = await recovery.lookup({ username });
  assert.equal(first.emailCode, false);
  assert.ok(!JSON.stringify(first).includes(email));
  await assert.rejects(recovery.request({ lookup_token: first.lookupToken }), /chưa được cấu hình/);

  configured = true;
  const found = await recovery.lookup({ username });
  assert.equal(found.emailCode, true);
  for (const forged of ['forged', null, '', 5, jwt.sign({ purpose: 'other' }, 'x')]) {
    await assert.rejects(recovery.request({ lookup_token: forged }), /Phiên tìm tài khoản/);
    await assert.rejects(recovery.reset({ lookup_token: forged, code: '123456', password: 'quiet river stone' }), /Phiên tìm tài khoản/);
  }

  fail = true;
  await assert.rejects(recovery.request({ lookup_token: found.lookupToken }), /MAIL_DELIVERY_FAILED/);
  assert.equal(await database.queryOne('SELECT 1 AS x FROM password_resets WHERE user_id = $1', [id]), null);
  fail = false;
  const sent = await recovery.request({ lookup_token: found.lookupToken });
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].target, email);
  assert.ok(!JSON.stringify(sent).includes(email) && !JSON.stringify(sent).includes(delivered[0].code));
  clock += 20000;
  await assert.rejects(recovery.request({ lookup_token: sent.lookupToken }), /đợi 40 giây/);
  assert.equal(delivered.length, 1);

  const reset = (code, password = 'quiet river stone') => recovery.reset({ lookup_token: sent.lookupToken, code, password });
  const wrong = delivered[0].code === '000000' ? '999999' : '000000';
  for (let attempt = 0; attempt < 5; attempt++) await assert.rejects(reset(wrong), /Mã không đúng/);
  await assert.rejects(reset(delivered[0].code), /Mã không đúng/);

  clock += 41000;
  await recovery.request({ lookup_token: sent.lookupToken });
  await assert.rejects(reset(delivered[0].code === delivered[1].code ? wrong : delivered[0].code), /Mã không đúng/);
  await assert.rejects(reset(delivered[1].code, 'short'), /8 đến 128/);
  await reset(delivered[1].code);
  const user = await database.queryOne('SELECT password_hash FROM users WHERE id = $1', [id]);
  assert.ok(await verifyPassword('quiet river stone', user.password_hash));
  await assert.rejects(reset(delivered[1].code, 'another long phrase'), /Mã không đúng/);
  clock += 120000;
  await assert.rejects(recovery.request({ lookup_token: sent.lookupToken }), /tìm lại tài khoản/);
  assert.equal(delivered.length, 2);
}));
