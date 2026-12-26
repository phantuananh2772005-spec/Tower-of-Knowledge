// Âm thanh phần thưởng, đấu trường và nhạc nền: nối các công tắc trong Cài đặt với lúc cần phát.
// playAdvancedSound, audioSettings và các biến tài khoản là biến chung khai báo trong index.html.
(function () {
  'use strict';
  const isOn = key => typeof audioSettings !== 'undefined' && Boolean(audioSettings?.[key]);

  // Phát tiếng xu khi số Xu tăng, kèn khi lên cấp. So với lần trước của đúng tài khoản đó.
  let last = null;
  function wallet() {
    const userId = currentUserAccount?.userId;
    if (!userId) { last = null; return; }
    const now = { userId, coins: Number(userCoins) || 0, level: Number(currentUserAccount.level) || 0 };
    const before = last;
    last = now;
    if (!before || before.userId !== userId || !isOn('reward')) return;
    if (now.coins > before.coins) playAdvancedSound('sfx-coin');
    if (before.level && now.level > before.level) setTimeout(() => playAdvancedSound('sfx-levelup'), 300);
  }

  // Đòn đánh trong trận: từ 3 câu đúng liên tiếp là đòn chí mạng, đòn của đối thủ là chưởng lửa.
  function hit(isMine, combo) {
    if (!isOn('battle')) return;
    playAdvancedSound(!isMine ? 'sfx-fireball' : combo >= 3 ? 'sfx-crit' : 'sfx-slash');
  }

  // Nhịp tim một lần khi máu mình xuống từ 25% trở xuống.
  let wasLow = false;
  function health(hp, max) {
    const low = hp > 0 && hp <= max * 0.25;
    if (low && !wasLow && isOn('battle')) playAdvancedSound('sfx-heartbeat');
    wasLow = low;
  }

  function searching(seconds) {
    if (seconds % 2 === 0 && isOn('battle')) playAdvancedSound('sfx-radar');
  }

  // Nhạc nền: lặp chuỗi hợp âm 3,6 giây. Nghỉ khi đang đấu, khi ẩn thẻ hoặc khi tắt công tắc.
  const LOOP_SECONDS = 3.6;
  let output = null;
  let nextAt = 0;

  function stopMusic() {
    if (!output) return;
    output.disconnect();
    output = null;
  }

  function tickMusic() {
    const signedIn = Boolean(currentUserAccount?.userId) && Boolean(localStorage.getItem('tok_token'));
    const quietView = ['battle', 'extreme'].includes(currentAppView);
    // Trình duyệt chỉ cho phát tiếng sau khi người dùng đã bấm vào trang.
    if (!isOn('bgm') || !signedIn || quietView || document.hidden || navigator.userActivation?.hasBeenActive === false) {
      stopMusic();
      return;
    }
    const ctx = getAudioContext();
    if (ctx.state !== 'running') return;
    if (!output) {
      output = ctx.createGain();
      output.connect(ctx.destination);
      nextAt = ctx.currentTime + 0.05;
    }
    if (nextAt - ctx.currentTime < 1.5) {
      nextAt = Math.max(nextAt, ctx.currentTime + 0.05);
      playLofiChords(output, nextAt);
      nextAt += LOOP_SECONDS;
    }
  }

  setInterval(tickMusic, 500);
  document.addEventListener('visibilitychange', tickMusic);

  window.GameSounds = { wallet, hit, health, searching, tickMusic, musicOn: () => output !== null };
})();
