// Trang học không dùng hộp thoại mặc định của trình duyệt: hỏi lại bằng askConfirm (public/js/confirm-dialog.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('learner and admin pages never open a native confirm or prompt', () => {
  const root = path.join(__dirname, '../public');
  const files = ['index.html', 'admin/index.html', ...fs.readdirSync(path.join(root, 'js')).filter(name => name.endsWith('.js')).map(name => `js/${name}`)];
  const found = files.flatMap(file => fs.readFileSync(path.join(root, file), 'utf8').split('\n')
    .map((line, index) => ({ line: line.replace(/\/\/.*$/, ''), at: `${file}:${index + 1}` }))
    .filter(({ line }) => /(?:^|[^\w.$])(?:window\.)?(?:confirm|prompt)\(/.test(line))
    .map(({ at }) => at));
  assert.deepEqual(found, []);
});
