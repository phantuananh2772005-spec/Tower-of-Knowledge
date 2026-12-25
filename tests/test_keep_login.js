// Ô "Ghi nhớ đăng nhập": bỏ tích thì phiên mất khi đóng trình duyệt, có tích thì còn.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..', 'public');
const code = fs.readFileSync(path.join(root, 'js/keep-login.js'), 'utf8');

function openPage(store, cookies) {
  const document = {
    get cookie() { return [...cookies].join('; '); },
    set cookie(value) { cookies.add(value.split(';')[0]); }
  };
  const localStorage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: key => store.delete(key)
  };
  const window = {};
  vm.runInNewContext(code, { window, document, localStorage });
  return window;
}

test('bỏ tích: mở thẻ mới vẫn đăng nhập, đóng trình duyệt thì mất phiên', () => {
  const store = new Map();
  const cookies = new Set();
  openPage(store, cookies).keepLogin(false);
  store.set('tok_token', 'x').set('tok_admin_token', 'y');
  openPage(store, cookies);
  assert.equal(store.get('tok_token'), 'x');
  openPage(store, new Set());
  assert.equal(store.size, 0);
});

test('có tích: đóng trình duyệt vẫn đăng nhập, kể cả khi lần trước bỏ tích', () => {
  const store = new Map();
  const cookies = new Set();
  openPage(store, cookies).keepLogin(false);
  openPage(store, cookies).keepLogin(true);
  store.set('tok_token', 'x');
  openPage(store, new Set());
  assert.equal(store.get('tok_token'), 'x');
});

test('mọi trang đọc phiên đều chạy keep-login.js trước đoạn mã đầu tiên', () => {
  for (const file of ['index.html', 'landing.html', 'admin/index.html']) {
    const first = fs.readFileSync(path.join(root, file), 'utf8').match(/<script[^>]*>/)[0];
    assert.match(first, /src="\/js\/keep-login\.js"/, file);
  }
});
