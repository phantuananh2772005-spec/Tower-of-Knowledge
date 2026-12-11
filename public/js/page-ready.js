// Page load order: skeleton first, then the page's real content, and theme decorations/effects last.
// - While html.tt-booting is set, account-specific text shows as skeleton bars (css/page-ready.css).
// - PageReady.done('data') is called once the first account data has been drawn; the skeleton goes away.
// - PageReady.then(fn) runs fn once content is in, images/fonts have loaded and the browser is idle,
//   so decorations never compete with the page's own loading. Content loaded later (scrolling,
//   "see more", switching pages) does not go through this gate and never restarts the effects.
(() => {
  'use strict';
  const root = document.documentElement;
  root.classList.add('tt-booting');
  const waiting = [];
  let data = false, loaded = document.readyState === 'complete', ready = false, settling = false;
  const idle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 900 }) : setTimeout(fn, 200));
  function finish() {
    if (ready) return;
    ready = true;
    root.classList.remove('tt-booting');
    root.classList.add('tt-ready');
    waiting.splice(0).forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
    dispatchEvent(new Event('tt:page-ready'));
  }
  function check() {
    if (ready || settling || !data || !loaded) return;
    settling = true;
    // Let the content paint first, then wait for fonts and an idle moment.
    Promise.race([document.fonts?.ready || Promise.resolve(), new Promise(r => setTimeout(r, 1500))])
      .then(() => requestAnimationFrame(() => requestAnimationFrame(() => idle(finish))));
  }
  function showContent() {
    if (data) return;
    data = true;
    root.classList.remove('tt-booting');
    dispatchEvent(new Event('tt:content'));
    check();
  }
  if (!loaded) addEventListener('load', () => { loaded = true; check(); }, { once: true });
  // Never leave the page without decorations if something upstream fails.
  setTimeout(showContent, 10000);
  setTimeout(() => { loaded = true; check(); }, 12000);
  window.PageReady = {
    get isReady() { return ready; },
    get hasContent() { return data; },
    done(part) { if (part === 'data') showContent(); },
    then(fn) { if (ready) fn(); else waiting.push(fn); },
  };
})();
