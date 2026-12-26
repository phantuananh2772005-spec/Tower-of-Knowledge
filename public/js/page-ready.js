// Thứ tự tải trang: nội dung thật trước, trang trí và hiệu ứng sau.
// Khung chờ xám chỉ là dự phòng: dữ liệu về nhanh thì hiện thẳng nội dung, quá SKELETON_AFTER mới hiện khung chờ.
// - done('account'): đã vẽ tên, cấp, Xu, chuỗi ngày của người dùng.
// - done('pets'):    đã vẽ thú cưng đồng hành.
// - done('data'):    đã vẽ xong mọi thứ trang đầu cần (môn, nhiệm vụ, bảng xếp hạng).
// - then(fn):        chạy fn khi nội dung đã có và trình duyệt rảnh, để trang trí không làm chậm trang.
(() => {
  'use strict';
  // Tính từ lúc HTML đã đọc xong, nên thời gian đọc trang không bị tính là chờ.
  const SKELETON_AFTER = 800;
  const root = document.documentElement;
  const WAIT = { account: 'tt-wait-account', pets: 'tt-wait-pets', data: 'tt-booting' };
  root.classList.add(...Object.values(WAIT));
  const waiting = [];
  let data = false, loaded = document.readyState === 'complete', ready = false, settling = false;
  const stillWaiting = () => Object.values(WAIT).some(c => root.classList.contains(c));
  const armSkeleton = () => setTimeout(() => { if (stillWaiting()) root.classList.add('tt-skel-on'); }, SKELETON_AFTER);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', armSkeleton, { once: true }); else armSkeleton();
  const idle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 900 }) : setTimeout(fn, 200));
  // Mọi phần đã xong: chạy các việc trang trí đang đợi.
  function finish() {
    if (ready) return;
    ready = true;
    root.classList.add('tt-ready');
    waiting.splice(0).forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
    dispatchEvent(new Event('tt:page-ready'));
  }
  // Xem đã đủ các phần chưa.
  function check() {
    if (ready || settling || !data || !loaded) return;
    settling = true;
    Promise.race([document.fonts?.ready || Promise.resolve(), new Promise(r => setTimeout(r, 1500))])
      .then(() => requestAnimationFrame(() => requestAnimationFrame(() => idle(finish))));
  }
  // Một phần đã có nội dung, bỏ trạng thái chờ.
  function clear(part) {
    root.classList.remove(WAIT[part]);
    if (!stillWaiting()) root.classList.remove('tt-skel-on');
  }
  function showContent() {
    if (data) return;
    data = true;
    Object.keys(WAIT).forEach(clear);
    dispatchEvent(new Event('tt:content'));
    check();
  }
  if (!loaded) addEventListener('load', () => { loaded = true; check(); }, { once: true });
  // Phòng khi có lỗi ở nơi khác, sau một lúc vẫn hiện nội dung.
  setTimeout(showContent, 10000);
  setTimeout(() => { loaded = true; check(); }, 12000);
  window.PageReady = {
    get isReady() { return ready; },
    get hasContent() { return data; },
    done(part) { if (part === 'data') showContent(); else if (WAIT[part]) clear(part); },
    then(fn) { if (ready) fn(); else waiting.push(fn); },
  };
})();
