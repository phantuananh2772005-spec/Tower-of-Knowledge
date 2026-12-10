/* Sidebar grabber: a claw that holds the sidebar's right edge.
   Click it to have the claw grip and pull the sidebar shut; click again and it
   reaches out and drags the sidebar back. Purely decorative on top of the
   existing toggleSidebar(); collapse logic, state and the topbar button are unchanged.
   Themes are plain SVG markup keyed by name, so a seasonal claw is one new entry. */
(function () {
  'use strict';

  const GRIP_MS = 130;            // grip / reach before the sidebar moves
  const FOLLOW_MS = 700;          // how long to track the sidebar edge after a toggle
  const EDGE_X = 16;              // x of the sidebar edge inside the hand viewBox (of 56)

  // Hand sits BEHIND the sidebar: only the fingers show, curling round the right edge
  // (x=16 in the viewBox) so their tips and claws rest on the sidebar surface.
  const finger = (cy, dx, rot) => {
    const y = d => cy + d;
    return `
        <g class="sg-finger" transform="translate(${dx} 0) rotate(${rot} 18 ${cy})">
          <ellipse cx="7" cy="${y(13)}" rx="10" ry="3.2" class="sg-cast"/>
          <path d="M2 ${y(0)} C2 ${y(-8)} 6 ${y(-11)} 10 ${y(-11.5)} C14 ${y(-12)} 16 ${y(-13.5)} 20 ${y(-13)} C27 ${y(-12)} 36 ${y(-10)} 44 ${y(-6.5)} C48 ${y(-4)} 48 ${y(5)} 44 ${y(7.5)} C36 ${y(11)} 27 ${y(12.5)} 20 ${y(12.5)} C16 ${y(12.5)} 13 ${y(11.5)} 9 ${y(11)} C5 ${y(10.5)} 2 ${y(7)} 2 ${y(0)}Z" class="sg-skin"/>
          <path d="M17 ${y(-8)} q-2.6 4 0 8 M31 ${y(-7)} q-2 3.5 0 7" class="sg-crease"/>
          <ellipse cx="10" cy="${y(-6.5)}" rx="4.5" ry="1.8" class="sg-shine"/>
          <path d="M5 ${y(-5)} C-1.5 ${y(-3)} -2.5 ${y(4)} 0 ${y(9.5)} C1.2 ${y(4.5)} 3.2 ${y(1.5)} 7.5 ${y(-0.5)}Z" class="sg-claw"/>
        </g>`;
  };
  const hand = (extra = '') => `
    <svg viewBox="0 0 56 88" width="56" height="88" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="sg-recede" x1="0" x2="1">
          <stop offset="0" style="stop-color:var(--sg-tip)"/>
          <stop offset=".45" style="stop-color:var(--sg-skin)"/>
          <stop offset="1" style="stop-color:var(--sg-shade)"/>
        </linearGradient>
      </defs>
      <g class="sg-fingers">
        ${finger(18, 3, -5)}
        ${finger(43, 0, 2)}
        ${finger(67, 4, 8)}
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
