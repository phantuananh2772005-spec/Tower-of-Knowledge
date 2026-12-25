// Every season boss the server can spawn has a drawing, so the page never falls back to an emoji.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

function loadPage() {
  const window = { matchMedia: () => ({ matches: false }) };
  const context = vm.createContext({ window, document: { addEventListener() {}, getElementById: () => null }, console, setTimeout, clearTimeout, setInterval, clearInterval });
  vm.runInContext(read('public/js/boss-battle.js'), context);
  vm.runInContext(read('public/js/season-boss.js'), context);
  return window.SeasonBoss;
}

test('Mỗi Boss mùa trên máy chủ đều có hình vẽ đủ dáng', () => {
  const names = [...read('services/world-boss.service.js').match(/const BOSSES = \[([\s\S]*?)\];/)[1].matchAll(/name: '([^']+)'/g)].map(match => match[1]);
  const drawn = loadPage();
  assert.equal(names.length, 6);
  assert.deepEqual(names.filter(name => !drawn.list.some(boss => boss.name === name)), []);
  for (const boss of drawn.list) {
    for (const pose of ['idle', 'flash', 'hurt', 'dazed', 'defeat']) assert.match(drawn.art(boss, pose, 0, true), /<rect /, boss.name + ' ' + pose);
    for (const rows of Object.values(boss.frames).flat()) {
      const unknown = [...new Set(rows.join(''))].filter(letter => letter !== '.' && !boss.palette[letter]);
      assert.deepEqual(unknown, [], boss.name + ': màu chưa khai báo');
    }
  }
});

test('Tên Boss lạ thì dùng biểu tượng thay thế', () => {
  assert.equal(loadPage().picture('Boss chưa vẽ', '👾'), '<span>👾</span>');
});

test('Vẻ mặt Boss đổi theo phần máu còn lại', () => {
  const drawn = loadPage();
  const boss = drawn.list[0];
  const look = hp => drawn.picture(boss.name, '👾', hp, 100);
  assert.equal(look(100), drawn.art(boss, 'idle'));
  assert.equal(look(60), drawn.art(boss, 'attack'));
  assert.equal(look(30), drawn.art(boss, 'attack'));
  assert.equal(look(29), drawn.art(boss, 'dazed'));
  assert.equal(drawn.picture(boss.name, '👾'), drawn.art(boss, 'idle'));
});
