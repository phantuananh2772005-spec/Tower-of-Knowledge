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

  // ---- Chờ mạng quá 1,5 giây: báo web vẫn đang chạy, để người dùng không bấm lại hay tưởng web lỗi ----
  // Có hai cách báo, tùy yêu cầu gửi đi:
  // - 'cover': người dùng vừa bấm và phải đợi mới đi tiếp được, hiện màn chờ kết nối giữa trang.
  // - 'bar':   đang trong trận, đang trả lời hoặc trang vừa mở, chỉ hiện dải nhỏ phía trên để không che nội dung.
  // - null:    việc chạy ngầm hoặc đã có màn chờ riêng.
  const SLOW_AFTER_MS = 1500;
  const VERY_SLOW_AFTER_MS = 6000;
  const MIN_VISIBLE_MS = 500;
  const CHAIN_GAP_MS = 200;
  const PAGE_OPENING_MS = 3000;

  function waitKind(path, method, { afterClick = false, opening = false, keepalive = false } = {}) {
    // Leo tháp chấm ngay trên máy rồi gửi ngầm; lúc nộp bài đã có cảnh Boss và màn chờ riêng.
    if (keepalive || /\/sessions\/[^/]+\/|\/seen$/.test(path)) return null;
    const isRead = method === 'GET';
    if (/^\/api\/arena\/[^/]*\d[^/]*(\/|$)|\/(check-answer|answer|flip|energy)$|\/auth\/settings$/.test(path)) return isRead ? null : 'bar';
    if (afterClick) return 'cover';
    return isRead && !opening ? null : 'bar';
  }

  const waits = new Set();
  let lastClick = -Infinity;
  let coverChain = { start: 0, end: -Infinity, continues: false };
  let ticker = null;
  let slowBar = null;
  let slowCover = null;
  let coverShownAt = 0;
  let coverDismissed = false;
  for (const type of ['click', 'submit', 'change']) {
    addEventListener(type, () => { lastClick = performance.now(); }, true);
  }

  function startWait(input, init) {
    const path = new URL(typeof input === 'string' ? input : input.url ?? String(input), location.href).pathname;
    const method = String(init?.method || input?.method || 'GET').toUpperCase();
    const now = performance.now();
    const inCoverChain = [...waits].some(wait => wait.kind === 'cover') || now - coverChain.end < CHAIN_GAP_MS;
    const kind = waitKind(path, method, {
      // Một lần bấm có thể mở vài yêu cầu nối nhau; tính chung thành một lần chờ.
      afterClick: now - lastClick < 500 || (inCoverChain && coverChain.continues),
      opening: now < PAGE_OPENING_MS,
      keepalive: Boolean(init?.keepalive)
    });
    if (!kind) return () => {};
    if (kind === 'cover') {
      if (!inCoverChain) {
        coverChain.start = now;
        coverDismissed = false;
      }
      // Sau khi lưu xong, các lượt tải lại số liệu chạy ngầm nên không giữ màn chờ. Đăng nhập thì phải tải tiếp.
      coverChain.continues = method === 'GET' || path.startsWith('/api/auth/');
    }
    const wait = { kind, start: now };
    waits.add(wait);
    ticker ??= setInterval(updateSlowNotice, 100);
    return () => {
      waits.delete(wait);
      if (kind === 'cover') coverChain.end = performance.now();
    };
  }

  function updateSlowNotice() {
    const now = performance.now();
    const waitingForCover = [...waits].some(wait => wait.kind === 'cover') || (slowCover && now - coverChain.end < CHAIN_GAP_MS);
    const hasOwnScreen = Boolean(document.querySelector('#lesson-wait:not([hidden]), .connection-cover'));
    const waited = now - coverChain.start;
    const needCover = waitingForCover && waited >= SLOW_AFTER_MS && !coverDismissed && !hasOwnScreen;
    if (needCover) showSlowCover(waited >= VERY_SLOW_AFTER_MS);
    else if (slowCover && (coverDismissed || hasOwnScreen || now - coverShownAt >= MIN_VISIBLE_MS)) {
      slowCover.remove();
      slowCover = null;
    }
    const needBar = !bar && !slowCover && !hasOwnScreen
      && [...waits].some(wait => now - wait.start >= SLOW_AFTER_MS && (wait.kind === 'bar' || coverDismissed));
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
    if (!waits.size && !slowCover && !slowBar) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  function showSlowCover(verySlow) {
    if (!slowCover) {
      slowCover = document.createElement('div');
      slowCover.className = 'connection-wait';
      slowCover.tabIndex = -1;
      slowCover.innerHTML = '<div><div class="connection-wait-link" aria-hidden="true"><span>💻</span><i></i><i></i><i></i><i></i><span>🏰</span></div>'
        + '<div role="status"><h2>Đang kết nối…</h2><p></p></div>'
        + '<button type="button" hidden>Ẩn và đợi tiếp</button></div>';
      slowCover.querySelector('button').onclick = () => {
        coverDismissed = true;
        updateSlowNotice();
      };
      // Hộp thoại đang mở nằm trên mọi lớp khác, nên màn chờ phải nằm trong hộp thoại đó mới bấm được.
      ([...document.querySelectorAll('dialog:modal')].at(-1) ?? document.body).append(slowCover);
      if (slowCover.showPopover) {
        slowCover.popover = 'manual';
        slowCover.showPopover();
      }
      coverShownAt = performance.now();
    }
    const text = !navigator.onLine ? 'Máy của bạn đang mất mạng. Hãy kiểm tra Wi‑Fi hoặc 4G.'
      : verySlow ? 'Mạng đang rất chậm. Web vẫn đang đợi, bạn không cần bấm lại.'
        : 'Mạng hơi chậm, bạn đợi một chút nhé.';
    const note = slowCover.querySelector('p');
    if (note.textContent !== text) note.textContent = text;
    slowCover.querySelector('button').hidden = !verySlow;
  }
  // Màn chờ đang hiện thì phím Enter hoặc phím cách không được bấm lại nút phía sau.
  addEventListener('keydown', event => {
    if (slowCover && (event.key === 'Enter' || event.key === ' ') && !slowCover.contains(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  window.fetch = async (input, init) => {
    if (!isApi(input)) return rawFetch(input, init);
    let response;
    const stopWaiting = startWait(input, init);
    try {
      response = await rawFetch(input, init);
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

  window.ConnectionNotice = { waitForServer, waitKind };
})();
