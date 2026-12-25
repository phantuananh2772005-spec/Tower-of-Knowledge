// Công tắc "Phần thưởng", "Đấu trường 1v1" và "Nhạc nền" trong Cài đặt phải có tiếng thật.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '../public/js/game-sounds.js'), 'utf8');

function openPage(settings) {
  const played = [];
  const chords = [];
  const audio = { state: 'running', currentTime: 0, destination: {}, createGain: () => ({ connect() {}, disconnect() {} }) };
  const page = {
    window: {}, played, chords, audio,
    audioSettings: { reward: true, battle: true, bgm: false, ...settings },
    currentUserAccount: { userId: 'a', level: 1 }, userCoins: 30, currentAppView: 'hub',
    playAdvancedSound: id => played.push(id),
    playLofiChords: (output, startAt) => chords.push(startAt),
    getAudioContext: () => audio,
    localStorage: { getItem: () => 'token' },
    navigator: { userActivation: { hasBeenActive: true } },
    document: { hidden: false, addEventListener() {} },
    setInterval() {}, setTimeout: run => run()
  };
  vm.runInNewContext(code, page);
  return Object.assign(page, page.window.GameSounds);
}

test('tiếng xu chỉ khi Xu tăng, kèn khi lên cấp, không kêu lúc mới tải hoặc đổi tài khoản', () => {
  const page = openPage();
  page.wallet();
  assert.deepEqual(page.played, []);
  page.userCoins = 45; page.wallet();
  page.userCoins = 15; page.wallet();
  assert.deepEqual(page.played, ['sfx-coin']);
  page.currentUserAccount.level = 2; page.wallet();
  assert.deepEqual(page.played, ['sfx-coin', 'sfx-levelup']);
  page.currentUserAccount = { userId: 'b', level: 9 }; page.userCoins = 900; page.wallet();
  assert.equal(page.played.length, 2);
});

test('tắt công tắc thì im lặng', () => {
  const page = openPage({ reward: false, battle: false });
  page.wallet(); page.userCoins = 99; page.wallet();
  page.hit(true, 5); page.health(10, 100); page.searching(2); page.tickMusic();
  assert.deepEqual(page.played, []);
  assert.equal(page.musicOn(), false);
});

test('đấu trường: chém, chí mạng khi có chuỗi, chưởng lửa của đối thủ, nhịp tim một lần', () => {
  const page = openPage();
  page.hit(true, 1); page.hit(true, 3); page.hit(false);
  page.health(20, 100); page.health(10, 100);
  assert.deepEqual(page.played, ['sfx-slash', 'sfx-crit', 'sfx-fireball', 'sfx-heartbeat']);
});

test('nhạc nền lặp đều, nghỉ khi vào trận và khi ẩn thẻ', () => {
  const page = openPage({ bgm: true });
  for (; page.audio.currentTime < 11; page.audio.currentTime += 0.5) page.tickMusic();
  assert.equal(page.chords.length, 4);
  assert.ok(page.chords.slice(1).every((at, i) => Math.abs(at - page.chords[i] - 3.6) < 1e-9));
  page.currentAppView = 'battle'; page.tickMusic();
  assert.equal(page.musicOn(), false);
  page.currentAppView = 'hub'; page.tickMusic();
  assert.equal(page.musicOn(), true);
  page.document.hidden = true; page.tickMusic();
  assert.equal(page.musicOn(), false);
});
