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

  // ---- Thao tác chờ quá lâu: báo web vẫn đang xử lý, để người dùng không bấm lại hay tưởng web treo ----
  const SLOW_AFTER_MS = 2500;
  let slowActions = 0;
  let slowBar = null;
  function watchSlowAction(input, init) {
    const path = new URL(typeof input === 'string' ? input : input.url ?? String(input), location.href).pathname;
    const method = String(init?.method || input?.method || 'GET').toUpperCase();
    // Khi leo tháp, câu trả lời được chấm ngay trên máy rồi gửi ngầm, người dùng không phải chờ.
    if (method === 'GET' || init?.keepalive || /\/sessions\/[^/]+\/(?!finish$)/.test(path)) return () => {};
    let shown = false;
    const timer = setTimeout(() => {
      shown = true;
      slowActions++;
      if (slowBar || bar) return;
      slowBar = document.createElement('div');
      slowBar.className = 'connection-bar connection-bar-slow';
      slowBar.setAttribute('role', 'status');
      slowBar.textContent = 'Máy chủ đang phản hồi chậm, bạn đợi thêm một chút nhé…';
      document.body.append(slowBar);
    }, SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      if (!shown || --slowActions) return;
      slowBar?.remove();
      slowBar = null;
    };
  }

  window.fetch = async (input, init) => {
    if (!isApi(input)) return rawFetch(input, init);
    let response;
    const stopWaiting = watchSlowAction(input, init);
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

  window.ConnectionNotice = { waitForServer };
})();
