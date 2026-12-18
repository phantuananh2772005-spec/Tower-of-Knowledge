// Pet đồng hành khi leo tháp: mỗi pet có đủ câu cho mọi tình huống, và không pet nào dùng chung câu.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/js/tower-buddy-lines.js'), 'utf8'), ctx);
const LINES = ctx.window.TowerBuddyLines;
const KINDS = ['start', 'correct', 'fast', 'streak3', 'streak5', 'comeback', 'wrong', 'wrongAgain', 'retry', 'half', 'last', 'idle', 'tap'];
const PETS = ['sparky', 'kitsune', 'pyra', 'kim_quy', 'golem', 'neko', 'bambo', 'byte', 'astra', 'kylin', 'inky', 'spike', 'aurum', 'nguyet'];

test('mọi pet đều có bộ câu cho mọi tình huống', () => {
  assert.deepStrictEqual(Object.keys(LINES).sort(), [...PETS].sort());
  for (const pet of PETS) {
    assert.ok(LINES[pet].goi, pet + ' thiếu cách gọi người học');
    for (const kind of KINDS) assert.ok(LINES[pet][kind]?.length >= 2, `${pet}.${kind} cần ít nhất 2 câu`);
  }
});

test('không có câu nào bị dùng chung giữa các pet hay lặp trong một pet', () => {
  const seen = new Map();
  for (const pet of PETS) for (const kind of KINDS) for (const line of LINES[pet][kind]) {
    const key = line.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
    assert.ok(!seen.has(key), `"${line}" trùng với ${seen.get(key)}`);
    seen.set(key, pet + '.' + kind);
  }
});

test('nhận ra pet theo tên ảnh, kể cả khi web thật lưu .gif', () => {
  const els = {};
  const fake = tag => ({ tag, classList: { add() {}, remove() {} }, dataset: {}, setAttribute() {}, addEventListener() {}, querySelector: () => fake('x'), querySelectorAll: () => [], appendChild() {}, offsetWidth: 0 });
  const doc = { getElementById: id => (els[id] ??= fake(id)), createElement: fake, hidden: false };
  const w = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/js/tower-buddy.js'), 'utf8'), { window: w, document: doc, setTimeout, clearTimeout });
  const s = w.TowerBuddy.speciesOf;
  assert.strictEqual(s({ image: '/assets/pets/maneki_neko/03_spritesheet/maneki_neko_idle.gif' }), 'neko');
  assert.strictEqual(s({ image: '/assets/pets/stone_golem/03_spritesheet/stone_golem_idle.webp' }), 'golem');
  assert.strictEqual(s({ image: '/assets/kitsune_idle.gif' }), 'kitsune');
  assert.strictEqual(s({ id: 'dragon' }), 'sparky');
  assert.strictEqual(s({ image: '/assets/pets/admin_nguyet/03_spritesheet/admin_nguyet_idle.webp' }), 'nguyet');
});
