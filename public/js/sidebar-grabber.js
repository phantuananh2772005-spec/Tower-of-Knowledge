/* Sidebar grabber: a claw that holds the sidebar's right edge.
   Click it to have the claw grip and pull the sidebar shut; click again and it
   reaches out and drags the sidebar back. Purely decorative on top of the
   existing toggleSidebar(); collapse logic, state and the topbar button are unchanged.
   Themes are plain SVG markup keyed by name, so a seasonal claw is one new entry. */
(function () {
  'use strict';

  const GRIP_MS = 110;            // tighten the grip before the sidebar moves
  const FOLLOW_MS = 700;          // how long to track the sidebar edge after a toggle
  const EDGE_X = 12;              // x of the sidebar edge inside the paw viewBox (of 36)

  // Flat, line-drawn paw (one fill, thin outline) held BEHIND the sidebar: the curled-up
  // paw shows past the right edge (x=12 in the viewBox) and its finger bumps hook over it.
  const hand = (extra = '') => `
    <svg viewBox="0 0 36 40" width="36" height="40" aria-hidden="true" focusable="false">
      <defs><clipPath id="sg-behind"><rect x="12" y="0" width="30" height="40"/></clipPath></defs>
      <g clip-path="url(#sg-behind)"><path d="M10 6.5 C22 4.5 31.5 10 31.5 20 C31.5 30 22 35.5 10 33.5Z" class="sg-paw"/></g>
      <g class="sg-fingers">
        <path d="M15.5 7.5 C9.5 7 7.8 15 11.6 16 C7.2 16.6 7.2 23.4 11.6 24 C7.8 25 9.5 33 15.5 32.5 H17 V7.5Z" class="sg-fill"/>
        <path d="M15.5 7.5 C9.5 7 7.8 15 11.6 16 C7.2 16.6 7.2 23.4 11.6 24 C7.8 25 9.5 33 15.5 32.5" class="sg-line"/>
        <path d="M11.6 16 q2.4 .3 3.4 1.6 M11.6 24 q2.4 -.3 3.4 -1.6" class="sg-crease"/>
      </g>
      ${extra}
    </svg>`;

  const THEMES = {
    sparky: hand(),
    // Halloween: same pose, bone palette plus knuckle marks.
    bone: hand()
  };
  // Scenic theme (set by scenic-skin.js on <html>) -> claw theme. Missing keys fall back to sparky.
  const SEASON_TO_CLAW = { autumn: 'bone' };

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let sidebar, grabber, followUntil = 0, frame = 0;

  function themeName() {
    const scenic = document.documentElement.dataset.scenicTheme;
    const name = SEASON_TO_CLAW[scenic] || 'sparky';
    return THEMES[name] ? name : 'sparky';
  }

  function applyTheme() {
    const name = themeName();
    if (grabber.dataset.theme === name) return;
    grabber.dataset.theme = name;
    grabber.innerHTML = THEMES[name];
  }

  function place() {
    const rect = sidebar.getBoundingClientRect();
    const visible = getComputedStyle(sidebar).display !== 'none';
    grabber.hidden = !visible;
    if (!visible) return;
    grabber.style.transform = `translate3d(${Math.round(rect.right - EDGE_X)}px,0,0)`;
  }

  function follow() {
    place();
    frame = performance.now() < followUntil ? requestAnimationFrame(follow) : 0;
  }
  function startFollow() {
    followUntil = performance.now() + FOLLOW_MS;
    if (!frame) frame = requestAnimationFrame(follow);
  }

  function syncState() {
    const collapsed = sidebar.classList.contains('collapsed');
    grabber.classList.toggle('is-collapsed', collapsed);
    grabber.setAttribute('aria-expanded', String(!collapsed));
    grabber.setAttribute('aria-label', collapsed ? 'Mở menu' : 'Ẩn menu');
    grabber.title = collapsed ? 'Mở menu' : 'Ẩn menu';
    startFollow();
  }

  /* Story: "Sparky holds the menu notebook for you".
     Idle    - paw hooked on the edge, fingers drum now and then.
     Close   - tighten the grip (Sparky is about to pull), then pull the notebook in
               to put it away; the paw stays hooked on the screen edge, still holding it.
     Open    - tighten the grip, then push the notebook out to hand it over; once it
               arrives the paw lets go (handed over) and draws back until only the
               fingertips rest on the edge again.                                       */
  const SLIDE_MS = 400;           // sidebar width transition (app-motion.css)
  const LETGO_AT = 330;           // let go just before the push lands
  const LETGO_MS = 170;
  const SETTLE_MS = 200;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const states = ['is-gripping', 'is-pulling', 'is-pushing', 'is-letgo', 'is-settling'];
  const setState = (...add) => { grabber.classList.remove(...states); grabber.classList.add(...add); };

  async function onClick() {
    if (grabber.classList.contains('is-busy')) return;
    const opening = sidebar.classList.contains('collapsed');
    if (reduceMotion.matches) { window.toggleSidebar(); return; }
    grabber.classList.add('is-busy');
    setState('is-gripping');
    await wait(GRIP_MS);
    window.toggleSidebar();
    if (!opening) {
      setState('is-gripping', 'is-pulling');
      await wait(SLIDE_MS);
      setState('is-settling');
    } else {
      setState('is-gripping', 'is-pushing');
      await wait(LETGO_AT);
      setState('is-letgo');
      await wait(LETGO_MS);
      setState('is-settling');
    }
    await wait(SETTLE_MS);
    setState();
    grabber.classList.remove('is-busy');
  }

  function init() {
    sidebar = document.getElementById('app-sidebar');
    if (!sidebar || typeof window.toggleSidebar !== 'function') return;
    grabber = document.createElement('button');
    grabber.type = 'button';
    grabber.id = 'sidebar-grabber';
    grabber.setAttribute('aria-controls', 'app-sidebar');
    grabber.addEventListener('click', onClick);
    document.body.appendChild(grabber);
    applyTheme();
    syncState();
    place();
    new MutationObserver(syncState).observe(sidebar, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-scenic-theme'] });
    window.addEventListener('resize', place);
    new ResizeObserver(place).observe(sidebar);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
