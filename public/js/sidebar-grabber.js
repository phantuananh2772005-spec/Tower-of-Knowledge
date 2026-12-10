/* Sidebar grabber: a claw that holds the sidebar's right edge.
   Click it to have the claw grip and pull the sidebar shut; click again and it
   reaches out and drags the sidebar back. Purely decorative on top of the
   existing toggleSidebar(); collapse logic, state and the topbar button are unchanged.
   Themes are plain SVG markup keyed by name, so a seasonal claw is one new entry. */
(function () {
  'use strict';

  const GRIP_MS = 130;            // grip / reach before the sidebar moves
  const FOLLOW_MS = 700;          // how long to track the sidebar edge after a toggle
  const EDGE_X = 12;              // x of the sidebar edge inside the paw viewBox (of 36)

  // Chibi paw held BEHIND the sidebar: the round back of the paw shows to the right of
  // the edge (x=12 in the viewBox), and three short fingertips hook over it onto the sidebar.
  const tip = (cy, dx) => `
        <g class="sg-finger">
          <ellipse cx="${8 + dx}" cy="${cy + 4.5}" rx="4.5" ry="1.6" class="sg-cast"/>
          <path d="M16 ${cy - 4} H${10 + dx} a4 4 0 0 0 0 8 H16Z" class="sg-tip"/>
        </g>`;
  const hand = (extra = '') => `
    <svg viewBox="0 0 36 40" width="36" height="40" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="sg-behind"><rect x="12" y="0" width="30" height="40"/></clipPath>
        <radialGradient id="sg-paw" cx=".35" cy=".4" r=".75">
          <stop offset="0" style="stop-color:var(--sg-tip)"/>
          <stop offset="1" style="stop-color:var(--sg-shade)"/>
        </radialGradient>
      </defs>
      <ellipse cx="21.5" cy="20" rx="10.5" ry="12.5" clip-path="url(#sg-behind)" class="sg-paw"/>
      <path d="M12 7.5 V32.5" class="sg-edge"/>
      <g class="sg-fingers">
        ${tip(12, 0)}
        ${tip(20, -1)}
        ${tip(28, 0)}
      </g>
      <path d="M15.5 16 q1.6 0 2 1.6 M15.5 24 q1.6 0 2 1.6" class="sg-crease"/>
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
