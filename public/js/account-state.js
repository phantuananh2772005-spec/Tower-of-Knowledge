// Đồng bộ phần tài khoản trên giao diện: lưu cài đặt lên máy chủ, áp dụng cài đặt đã lưu, hiện cấp độ và EXP.

let preferenceTimer;
let pendingPreferences = {};
let preferenceUserId = null;
let preferenceQueue = Promise.resolve();
let preferenceSaving = false;

// Gom các thay đổi cài đặt trong 250 ms rồi gửi một lần, thay vì mỗi lần bấm là một yêu cầu.
function queuePreferenceSave(changes) {
  const userId = currentUserAccount?.userId;
  if (!userId) return;
  if (preferenceUserId !== userId) pendingPreferences = {};
  preferenceUserId = userId;
  Object.assign(pendingPreferences, changes);
  clearTimeout(preferenceTimer);
  preferenceTimer = setTimeout(flushPreferences, 250);
}
// Gửi các thay đổi đang chờ. Kiểm lại tài khoản và phiên trước khi gửi, để không ghi nhầm vào tài khoản khác vừa đăng nhập.
function flushPreferences() {
  clearTimeout(preferenceTimer);
  if (preferenceSaving) return preferenceQueue;
  const changes = pendingPreferences;
  const token = localStorage.getItem('tok_token');
  const userId = preferenceUserId;
  pendingPreferences = {};
  if (!token || !Object.keys(changes).length) return preferenceQueue;
  preferenceSaving = true;
  preferenceQueue = (async () => {
    try {
      if (userId !== currentUserAccount?.userId || token !== localStorage.getItem('tok_token')) return;
      const response = await fetch('/api/auth/settings', {
        method:'PUT', headers:{'Content-Type':'application/json',Authorization:'Bearer '+token}, body:JSON.stringify(changes)
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.error?.message || 'Không lưu được cài đặt.');
    } catch (error) { showToast('Chưa lưu được cài đặt. Kiểm tra kết nối và thử lại.', 'error'); }
    finally {
      preferenceSaving = false;
      if (Object.keys(pendingPreferences).length) return flushPreferences();
    }
  })();
  return preferenceQueue;
}
// Áp dụng âm thanh và chế độ sáng/tối lấy từ máy chủ khi đăng nhập.
function applySavedPreferences(user) {
  window.applyingSavedPreferences = true;
  try {
    const saved = user.sound_config;
    const defaults = {quiz:true,reward:true,battle:true,outcome:true,bgm:false};
    audioSettings = saved ? {...defaults,...saved} : Object.fromEntries(Object.entries(defaults).map(([key,value]) => [key, user.sound_enabled ? value : false]));
    localStorage.setItem('app-theme',user.theme === 'LIGHT' ? 'light' : 'dark');
    document.documentElement.classList.toggle('dark',user.theme !== 'LIGHT');
    syncAudioSummary();
  } finally { window.applyingSavedPreferences = false; }
}
// Vẽ cấp độ và thanh EXP; mốc cấp lấy từ level-rules.js, dùng chung với máy chủ.
function renderLevelProgress() {
  const info = LevelRules.progress(currentUserAccount?.exp);
  currentUserAccount.level = info.level;
  currentUserAccount.levelProgress = info;
  const label = document.getElementById('hub-level-label');
  if (label) label.textContent = `Cấp ${info.level} · ${info.label}`;
  const exp = document.getElementById('hub-exp-label');
  if (exp) exp.textContent = `${info.totalExp.toLocaleString('vi-VN')} EXP`;
  const bar = document.getElementById('hub-exp-bar');
  if (bar) bar.style.width = info.percent + '%';
  const next = document.getElementById('hub-next-level');
  if (next) next.textContent = info.nextExp ? `Còn ${info.remaining.toLocaleString('vi-VN')} EXP lên Cấp ${info.nextLevel} · Mốc ${info.nextExp.toLocaleString('vi-VN')} EXP` : 'Bạn đã đạt cấp cao nhất. Tiếp tục tích lũy EXP!';
  const sidebar = document.getElementById('sidebar-user-rank');
  if (sidebar) sidebar.textContent = `Cấp ${info.level} · ${info.icon} ${info.label}`;
}
window.addEventListener('resize', () => {
  if (typeof currentUserAccount === 'undefined') return;
  const admin = document.getElementById('btn-topbar-admin-portal');
  if (admin) admin.style.display = currentUserAccount?.role === 'ADMIN' && innerWidth >= 768 ? 'flex' : 'none';
});
// Phần tử đóng vai nút bấm được bằng phím Enter và phím cách, cho người không dùng chuột.
document.addEventListener('keydown', event => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('[role="button"][tabindex="0"]')) {
    event.preventDefault(); event.target.click();
  }
});
