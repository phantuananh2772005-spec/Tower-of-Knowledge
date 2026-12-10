/* Sidebar grabber: a claw that holds the sidebar's right edge.
   Click it to have the claw grip and pull the sidebar shut; click again and it
   reaches out and drags the sidebar back. Purely decorative on top of the
   existing toggleSidebar(); collapse logic, state and the topbar button are unchanged.
   Themes are plain SVG markup keyed by name, so a seasonal claw is one new entry. */
(function () {
  'use strict';

  const GRIP_MS = 130;            // grip / reach before the sidebar moves
  const FOLLOW_MS = 700;          // how long to track the sidebar edge after a toggle
  const EDGE_X = 18;              // x of the sidebar edge inside the claw viewBox (of 72)

  const claw = (extra = '') => `
    <svg viewBox="0 0 72 52" width="72" height="52" aria-hidden="true" focusable="false">
      <g class="sg-arm">
        <rect x="20" y="13" width="58" height="26" rx="13" class="sg-skin"/>
        <path d="M36 13 l4 -6 l4 6 M48 13 l4 -6 l4 6" class="sg-spike"/>
        <path d="M42 22 q4 3 8 0 M54 26 q4 3 8 0" class="sg-scale"/>
      </g>
      <ellipse cx="25" cy="26" rx="12" ry="14" class="sg-skin"/>
      <g class="sg-fingers">
        <g class="sg-finger"><rect x="6" y="12.5" width="21" height="8" rx="4" class="sg-skin"/><path d="M7 13.6 L1.6 16.5 L7 19.4Z" class="sg-claw"/></g>
        <g class="sg-finger"><rect x="4" y="22" width="23" height="8" rx="4" class="sg-skin"/><path d="M5 23.1 L-0.4 26 L5 28.9Z" class="sg-claw"/></g>
        <g class="sg-finger"><rect x="6" y="31.5" width="21" height="8" rx="4" class="sg-skin"/><path d="M7 32.6 L1.6 35.5 L7 38.4Z" class="sg-claw"/></g>
      </g>
      <ellipse cx="29" cy="27" rx="4.5" ry="6" class="sg-pad"/>
      ${extra}
    </svg>`;

  const THEMES = {
    sparky: claw(),
    // Halloween: same pose, bone palette plus knuckle marks.
    bone: claw('<path d="M14 16.5h2M12 26h2M14 35.5h2" class="sg-scale"/>')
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

  function onClick() {
    if (grabber.classList.contains('is-busy')) return;
    const collapsed = sidebar.classList.contains('collapsed');
    if (reduceMotion.matches) { window.toggleSidebar(); return; }
    // Grip (closing) or reach (opening) first, then the sidebar moves and the claw rides its edge.
    grabber.classList.add('is-busy', collapsed ? 'is-reaching' : 'is-gripping');
    setTimeout(() => {
      window.toggleSidebar();
      setTimeout(() => {
        grabber.classList.remove('is-reaching', 'is-gripping');
        grabber.classList.add('is-releasing');
        setTimeout(() => grabber.classList.remove('is-releasing', 'is-busy'), 220);
      }, 400);
    }, GRIP_MS);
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
