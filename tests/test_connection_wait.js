const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const window = { fetch() {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/js/connection-notice.js'), 'utf8'), {
  window, addEventListener() {}, navigator: { onLine: true }, performance, URL, Headers, localStorage: { getItem: () => null },
  document: { documentElement: { classList: { contains: () => false } } }
});
const { waitKind } = window.ConnectionNotice;
const click = { afterClick: true };

test('A tap that has to wait for the server shows the connecting screen', () => {
  for (const [method, url] of [['POST', '/api/auth/login'], ['POST', '/api/items/purchase'], ['GET', '/api/checkpoints/8422c6a0'],
    ['POST', '/api/arena/create-match'], ['GET', '/api/arena/leaderboard']]) {
    assert.equal(waitKind(url, method, click), 'cover', url);
  }
});

test('Answers and matches keep the question visible and only show the bar', () => {
  for (const url of ['/api/arena/8422c6a0-ed40/turn', '/api/arena/8422c6a0-ed40/practice-result', '/api/extreme/check-answer', '/api/daily/answer', '/api/memory/flip']) {
    assert.equal(waitKind(url, 'POST', click), 'bar', url);
  }
});

test('Background work stays silent, a page that is still opening shows the bar', () => {
  assert.equal(waitKind('/api/courses', 'GET'), null);
  assert.equal(waitKind('/api/checkpoints/1/sessions/2/answer', 'POST', click), null);
  assert.equal(waitKind('/api/checkpoints/1/sessions/2/finish', 'POST', click), null);
  assert.equal(waitKind('/api/pets/care', 'POST', { ...click, keepalive: true }), null);
  assert.equal(waitKind('/api/auth/me', 'GET', { opening: true }), 'bar');
});
