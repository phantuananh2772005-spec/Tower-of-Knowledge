// Báo cho người dùng khi mất mạng, máy chủ chưa sẵn sàng hoặc phiên đăng nhập đã hết hạn.
// Tải trước mọi mã gọi /api: các chỗ khác chỉ cần hiện error.message là ra câu tiếng Việt.
(() => {
  const OFFLINE = 'Mất kết nối. Hãy kiểm tra mạng rồi thử lại.';
  const SERVER_BUSY = 'Máy chủ chưa sẵn sàng. Hãy đợi một lát rồi thử lại.';
  const rawFetch = window.fetch.bind(window);
  let expiredToken = null;

  const isApi = input => {
    const url = new URL(typeof input === 'string' ? input : input.url ?? String(input), location.href);
    return url.origin === location.origin && url.pathname.startsWith('/api/');
  };
  const sentToken = init => {
    const header = new Headers(init?.headers).get('authorization') || '';
    return /^Bearer (\S+)$/i.exec(header)?.[1] ?? null;
  };

  // ---- Màn chờ kết nối ----
  // Hiện: 1 giây sau khi bấm (hoặc mở trang) mà dữ liệu vẫn chưa về đủ. Dưới 1 giây thì không hiện để khỏi chớp.
  // Tắt:  khi nội dung mới đã hiện trên màn hình, không phải lúc dữ liệu vừa về máy (xem contentIsShown).
  // Mỗi yêu cầu gửi đi thuộc một loại:
  // - 'cover': người dùng vừa bấm và phải đợi mới đi tiếp được, hiện màn chờ giữa trang.
  // - 'bar':   đang trong trận hoặc đang trả lời, chỉ hiện dải nhỏ phía trên để không che câu hỏi.
  // - null:    việc chạy ngầm.
  const SHOW_AFTER_MS = 1000;
  const VERY_SLOW_AFTER_MS = 6000;
  const MIN_VISIBLE_MS = 500;
  const CHAIN_GAP_MS = 200;
  const PAGE_OPENING_MS = 3000;
  const STILL_MS = 150;            // trang không vẽ thêm gì trong chừng này thì coi là vẽ xong
  const MAX_DRAWING_MS = 1000;     // trang có hoạt ảnh thì không bao giờ đứng yên, nên chỉ đợi đến mức này
  const MAX_IMAGES_MS = 4000;      // ảnh tải mãi không về thì vẫn cho dùng trang

  function waitKind(path, method, { afterClick = false, opening = false, keepalive = false } = {}) {
    // Leo tháp chấm ngay trên máy rồi gửi ngầm; lúc nộp bài trang tự gọi waitFor sau cảnh Boss.
    if (keepalive || /\/sessions\/[^/]+\/|\/seen$/.test(path)) return null;
    const isRead = method === 'GET';
    if (/^\/api\/arena\/[^/]*\d[^/]*(\/|$)|\/(check-answer|answer|flip|energy)$|\/auth\/settings$/.test(path)) return isRead ? null : 'bar';
    if (afterClick) return 'cover';
    return isRead && !opening ? null : 'bar';
  }

  const waits = new Set();
  const pageStart = performance.now();
  let lastClick = -Infinity;
  let coverChain = { start: 0, end: -Infinity, continues: false, closed: false };
  let ticker = null;
  let slowBar = null;
  let slowCover = null;
  let coverShownAt = 0;
  let coverDismissed = false;
  let lastDrawnAt = 0;
  for (const type of ['click', 'submit', 'change']) {
    addEventListener(type, () => { lastClick = performance.now(); }, true);
  }
  const watchDrawing = window.MutationObserver && new MutationObserver(records => {
    if (!slowCover) return;
    if (records.some(record => !slowCover.contains(record.target))) lastDrawnAt = performance.now();
    placeCover();
  });

  const coverWaits = () => [...waits].filter(wait => wait.kind === 'cover');
  // Trang đang mở cho người đã đăng nhập mà nội dung chính chưa vẽ (page-ready.js).
  const pageIsOpening = () => document.documentElement.classList.contains('tt-booting') && Boolean(localStorage.getItem('tok_token'));

  function addWait(kind, start, title) {
    const wait = { kind, start, title, explicit: Boolean(title) };
    waits.add(wait);
    ticker ??= setInterval(updateWaitNotice, 100);
    return () => {
      if (waits.delete(wait) && kind === 'cover') coverChain.end = performance.now();
    };
  }

  function startWait(input, init) {
    const path = new URL(typeof input === 'string' ? input : input.url ?? String(input), location.href).pathname;
    const method = String(init?.method || input?.method || 'GET').toUpperCase();
    const now = performance.now();
    if (coverWaits().some(wait => wait.explicit)) return () => {};   // trang tự báo lúc nào xong (waitFor)
    const inCoverChain = coverWaits().length > 0 || (!coverChain.closed && now - coverChain.end < CHAIN_GAP_MS);
    const kind = waitKind(path, method, {
      // Một lần bấm có thể mở vài yêu cầu nối nhau; tính chung thành một lần chờ.
      afterClick: now - lastClick < 500 || (inCoverChain && (coverChain.continues || Boolean(slowCover))),
      opening: now - pageStart < PAGE_OPENING_MS,
      keepalive: Boolean(init?.keepalive)
    });
    if (!kind) return () => {};
    if (kind === 'cover') {
      if (!inCoverChain) startChain(now);
      // Lưu xong thì trang tải lại số liệu; việc đó chỉ giữ màn chờ đang hiện chứ không tự mở màn chờ mới.
      coverChain.continues = method === 'GET' || path.startsWith('/api/auth/');
    }
    return addWait(kind, now);
  }

  function startChain(start) {
    coverChain.start = start;
    coverChain.closed = false;
    coverDismissed = false;
  }

  // Trang biết rõ lúc nào nội dung chính vẽ xong (mở bài, chấm bài) thì giao cả việc đó cho màn chờ.
  // Các yêu cầu phụ gửi trong hay ngay sau việc đó, như máu Boss mùa, không giữ màn chờ lại.
  // `since` là lúc người dùng bắt đầu đợi.
  async function waitFor(work, title, since = performance.now()) {
    if (!coverWaits().length) startChain(since);
    const stop = addWait('cover', since, title);
    try {
      return await work();
    } finally {
      stop();
      coverChain.closed = true;
    }
  }

  // Nội dung đã hiện khi: dữ liệu về đủ và không còn yêu cầu nối tiếp, trang thôi vẽ thêm, ảnh trong khung nhìn đã tải.
  function contentIsShown(now) {
    if (coverWaits().length || pageIsOpening()) return false;
    const sinceData = now - coverChain.end;
    if (!coverChain.closed) {   // waitFor chỉ xong khi trang đã vẽ, nên không phải đoán
      if (sinceData < CHAIN_GAP_MS) return false;
      if (sinceData < MAX_DRAWING_MS && now - lastDrawnAt < STILL_MS) return false;
    }
    return sinceData >= MAX_IMAGES_MS || ![...document.images].some(image => {
      if (image.complete) return false;
      const box = image.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth;
    });
  }

  function updateWaitNotice() {
    const now = performance.now();
    const opening = pageIsOpening();
    if (opening) coverChain.end = now;
    const waiting = coverWaits();
    const waited = now - (opening && !waiting.length ? pageStart : coverChain.start);
    const reconnecting = Boolean(document.querySelector('.connection-cover'));
    if (slowCover && (coverDismissed || reconnecting)) removeCover();
    else if (slowCover) {
      drawCover(waited, waiting);
      if (now - coverShownAt >= MIN_VISIBLE_MS && contentIsShown(now)) {
        // Đợi trình duyệt vẽ xong khung hình rồi mới gỡ.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (slowCover && contentIsShown(performance.now())) removeCover();
        }));
      }
    } else if ((waiting.length || opening) && waited >= SHOW_AFTER_MS && !coverDismissed && !reconnecting && document.body) {
      openCover();
      drawCover(waited, waiting);
    }
    const needBar = !bar && !slowCover && !reconnecting
      && [...waits].some(wait => now - wait.start >= SHOW_AFTER_MS && (wait.kind === 'bar' || coverDismissed));
    if (needBar && !slowBar) {
      slowBar = document.createElement('div');
      slowBar.className = 'connection-bar connection-bar-slow';
      slowBar.setAttribute('role', 'status');
      slowBar.textContent = 'Đang kết nối, bạn đợi một chút nhé…';
      document.body.append(slowBar);
    } else if (!needBar && slowBar) {
      slowBar.remove();
      slowBar = null;
    }
    if (!waits.size && !slowCover && !slowBar && !opening) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  function openCover() {
    slowCover = document.createElement('div');
    slowCover.className = 'connection-wait';
    slowCover.innerHTML = '<div><div class="connection-wait-link" aria-hidden="true"><span>💻</span><i></i><i></i><i></i><i></i><span>🏰</span></div>'
      + '<div role="status"><h2></h2><p></p></div>'
      + '<button type="button" hidden>Ẩn và đợi tiếp</button></div>';
    slowCover.querySelector('button').onclick = () => {
      coverDismissed = true;
      updateWaitNotice();
    };
    if (slowCover.showPopover) slowCover.popover = 'manual';
    placeCover();
    coverShownAt = performance.now();
    watchDrawing?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'open', 'src'] });
  }

  // Hộp thoại đang mở nằm trên mọi lớp khác, nên màn chờ phải nằm trong hộp thoại đó mới bấm được.
  // Hộp thoại đóng thì chuyển màn chờ ra ngoài.
  function placeCover() {
    const host = [...document.querySelectorAll('dialog:modal')].at(-1) ?? document.body;
    if (slowCover.parentNode === host) return;
    host.append(slowCover);
    slowCover.showPopover?.();
  }

  function removeCover() {
    watchDrawing?.disconnect();
    slowCover.remove();
    slowCover = null;
  }

  function drawCover(waited, waiting) {
    const verySlow = waited >= VERY_SLOW_AFTER_MS;
    const setText = (selector, text) => {
      const node = slowCover.querySelector(selector);
      if (node.textContent !== text) node.textContent = text;
    };
    if (waiting.length || !slowCover.querySelector('h2').textContent) {
      setText('h2', waiting.find(wait => wait.title)?.title ?? 'Đang kết nối…');
    }
    setText('p', !navigator.onLine ? 'Máy của bạn đang mất mạng. Hãy kiểm tra Wi‑Fi hoặc 4G.'
      : verySlow ? 'Mạng đang rất chậm. Web vẫn đang đợi, bạn không cần bấm lại.'
        : 'Mạng hơi chậm, bạn đợi một chút nhé.');
    slowCover.querySelector('button').hidden = !verySlow;
  }

  // Màn chờ đang hiện thì phím Enter hoặc phím cách không được bấm lại nút phía sau.
  addEventListener('keydown', event => {
    if (slowCover && (event.key === 'Enter' || event.key === ' ') && !slowCover.contains(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  if (pageIsOpening()) ticker = setInterval(updateWaitNotice, 100);

  window.fetch = async (input, init) => {
    if (!isApi(input)) return rawFetch(input, init);
    let response;
    const stopWaiting = startWait(input, init);
    try {
      response = await rawFetch(input, init);
      await response.clone().arrayBuffer();   // chỉ tính là xong khi dữ liệu đã về đủ
    } catch (error) {
      if (error.name === 'AbortError' || error.name === 'TimeoutError') throw error;
      throw Object.assign(new Error(OFFLINE), { isNetworkError: true });
    } finally {
      stopWaiting();
    }
    // Lúc máy chủ đang khởi động, bên trung gian trả về một trang HTML thay cho JSON.
    if (response.status >= 500 && !/json/.test(response.headers.get('content-type') || '')) {
      throw Object.assign(new Error(SERVER_BUSY), { isNetworkError: true });
    }
    const token = response.status === 401 ? sentToken(init) : null;
    if (token && token !== expiredToken) {
      const body = await response.clone().json().catch(() => null);
      if (body?.error?.code === 'INVALID_TOKEN' && token !== expiredToken) {
        expiredToken = token;
        dispatchEvent(new CustomEvent('tok:session-expired', { detail: { token } }));
      }
    }
    return response;
  };

  // ---- Dải báo mất mạng ----
  let bar = null;
  function showBar() {
    if (bar) return;
    bar = document.createElement('div');
    bar.className = 'connection-bar';
    bar.setAttribute('role', 'status');
    bar.textContent = 'Đang mất mạng. Web sẽ tiếp tục khi có mạng trở lại.';
    document.body.append(bar);
  }
  addEventListener('offline', showBar);
  addEventListener('online', () => {
    if (!bar) return;
    bar.remove();
    bar = null;
    window.showToast?.('Đã có mạng trở lại.');
  });
  if (!navigator.onLine) addEventListener('DOMContentLoaded', showBar);

  // ---- Mở trang khi máy chủ chưa trả lời: giữ phiên đăng nhập, chờ rồi tự tải lại ----
  function waitForServer() {
    if (document.querySelector('.connection-cover')) return;
    const cover = document.createElement('div');
    cover.className = 'connection-cover';
    cover.setAttribute('role', 'alertdialog');
    cover.setAttribute('aria-label', 'Chưa kết nối được máy chủ');
    cover.innerHTML = '<div><h2>Chưa kết nối được máy chủ</h2>'
      + '<p>Bạn vẫn đang đăng nhập. Web sẽ tự thử lại sau vài giây.</p>'
      + '<button type="button">Thử lại ngay</button></div>';
    cover.querySelector('button').onclick = () => location.reload();
    document.body.append(cover);
    cover.querySelector('button').focus();
    const timer = setInterval(async () => {
      const ready = await rawFetch('/health', { cache: 'no-store' }).then(reply => reply.ok).catch(() => false);
      if (ready) { clearInterval(timer); location.reload(); }
    }, 5000);
  }

  window.ConnectionNotice = { waitForServer, waitKind, waitFor };
})();
