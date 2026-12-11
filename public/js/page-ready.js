// Page load order: real content first, theme decorations/effects last.
// Skeletons are only a fallback: account fields are hidden (never shown with placeholder values)
// while their data is on its way, and only if that takes longer than SKELETON_AFTER ms do they turn
// into shimmering skeleton bars (html.tt-skel-on). Fast loads (local, good network) go straight to the
// real content without ever showing a skeleton.
// - done('account'): the signed-in user's name, level, Xu and streak are drawn.
// - done('pets'):    the companion pet is drawn.
// - done('data'):    everything the first page needs is drawn (courses, quests, leaderboard...).
// - then(fn):        runs fn once content is in, images/fonts have loaded and the browser is idle,
//   so decorations never compete with the page's own loading. Later loads (page switches,
//   scrolling, "see more") do not go through this gate and never restart the effects.
(() => {
  'use strict';
  // Counted from when the page's HTML is in (DOMContentLoaded), so parsing time does not count as waiting.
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
  function finish() {
    if (ready) return;
    ready = true;
    root.classList.add('tt-ready');
    waiting.splice(0).forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
    dispatchEvent(new Event('tt:page-ready'));
  }
  function check() {
    if (ready || settling || !data || !loaded) return;
    settling = true;
    Promise.race([document.fonts?.ready || Promise.resolve(), new Promise(r => setTimeout(r, 1500))])
      .then(() => requestAnimationFrame(() => requestAnimationFrame(() => idle(finish))));
  }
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
  // Never leave the page without content or decorations if something upstream fails.
  setTimeout(showContent, 10000);
  setTimeout(() => { loaded = true; check(); }, 12000);
  window.PageReady = {
    get isReady() { return ready; },
    get hasContent() { return data; },
    done(part) { if (part === 'data') showContent(); else if (WAIT[part]) clear(part); },
    then(fn) { if (ready) fn(); else waiting.push(fn); },
  };
})();
