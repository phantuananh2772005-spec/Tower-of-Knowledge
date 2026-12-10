/* Sidebar grabber: Sparky's paw holds the sidebar's right edge.
   Click it to have the paw grip and pull the sidebar shut; click again and it lets go,
   the sidebar slides out, and the paw reaches back to the new edge a moment later. Purely decorative on top of the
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
      <g class="sg-open">
        <ellipse cx="26" cy="20" rx="8.5" ry="10.5" class="sg-paw"/>
        <circle cx="17.5" cy="11.5" r="3.6" class="sg-paw"/>
        <circle cx="16" cy="20" r="3.8" class="sg-paw"/>
        <circle cx="17.5" cy="28.5" r="3.6" class="sg-paw"/>
        <ellipse cx="17.3" cy="11.6" rx="1.6" ry="1.4" class="sg-pad"/>
        <ellipse cx="15.8" cy="20" rx="1.7" ry="1.5" class="sg-pad"/>
        <ellipse cx="17.3" cy="28.4" rx="1.6" ry="1.4" class="sg-pad"/>
        <path d="M24 16.5 c2.5-2 5.5-.5 5.5 2.5 c0 3-3 5-5.5 6 c-1.6-1.4-3.2-3.4-3.2-5.6 c0-2 1.4-3.6 3.2-2.9Z" class="sg-pad"/>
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
  let sidebar, grabber, followUntil = 0, frame = 0, holding = false;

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
    if (holding) return;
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
    // Sidebar closed another way (topbar button) while the paw waits underneath: cancel the story.
    if (collapsed && holding) { run++; finish(); }
    startFollow();
  }

  /* Story: "Sparky holds the menu notebook for you".
     Idle   - paw hooked on the edge, fingers drum now and then.
     Close  - tighten the grip (about to pull), then pull the notebook in to put it away;
              the paw stays hooked on the screen edge, still holding it.
     Open   - a fish pops up beside the paw and flops about; Sparky notices, lets go (palm
              spread), reaches over and snatches it. The notebook springs out over the paw,
              which stays there underneath with its fish. After a moment the fish is gone
              and the paw reaches up to the new edge and holds on. */
  const SLIDE_MS = 400;           // sidebar width transition (app-motion.css)
  const FISH_POP_MS = 320;        // fish appears beside the paw
  const FISH_FLOP_MS = 520;       // ...and flops about
  const NOTICE_MS = 220;          // Sparky's fingers twitch: it has seen the fish
  const PALM_MS = 200;            // lets go, palm spread
  const SNATCH_MS = 260;          // reaches over and grabs the fish
  const FISH = `<svg viewBox="0 0 30 18" width="30" height="18" aria-hidden="true" focusable="false">
      <path d="M23 9 L29 3.5 V14.5Z" class="sf-body"/>
      <path d="M2 9 C5 2.5 15 1.5 23 9 C15 16.5 5 15.5 2 9Z" class="sf-body"/>
      <path d="M15 4.6 q-1.6 4.4 0 8.8" class="sf-line"/>
      <circle cx="7.2" cy="7.8" r="1.2" class="sf-eye"/>
    </svg>`;
  const WAIT_UNDER_MS = 1300;     // paw rests under the notebook before reaching back
  const REACH_MS = 380;           // travel under the notebook to the new edge
  const SETTLE_MS = 220;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const states = ['is-gripping', 'is-pulling', 'is-noticing', 'is-palm', 'is-snatching', 'is-under', 'is-reaching', 'is-settling'];
  const setState = (...add) => { grabber.classList.remove(...states); grabber.classList.add(...add); };
  let run = 0;                    // bumps when a sequence is cancelled

  async function onClick() {
    if (grabber.classList.contains('is-busy')) return;
    const opening = sidebar.classList.contains('collapsed');
    if (reduceMotion.matches) { window.toggleSidebar(); return; }
    const id = ++run;
    const live = () => id === run;
    grabber.classList.add('is-busy');
    if (!opening) {
      setState('is-gripping');
      await wait(GRIP_MS);
      if (!live()) return;
      window.toggleSidebar();
      setState('is-gripping', 'is-pulling');
      await wait(SLIDE_MS);
      if (!live()) return;
      setState('is-settling');
    } else {
      // A fish pops up beside the paw and flops about. Sparky notices, lets go of the
      // notebook, reaches over and snatches it; only then does the notebook spring open.
      holding = true;             // the paw moves on its own now, not with the edge
      const fish = showFish();
      await wait(FISH_POP_MS + FISH_FLOP_MS);
      if (!live()) return;
      setState('is-noticing');
      await wait(NOTICE_MS);
      if (!live()) return;
      setState('is-palm');
      await wait(PALM_MS);
      if (!live()) return;
      setState('is-palm', 'is-snatching');
      grabber.style.transform = `translate3d(${+fish.dataset.x - 14}px,0,0)`;
      catchFish(fish);
      await wait(SNATCH_MS);
      if (!live()) return;
      setState('is-palm', 'is-under');
      window.toggleSidebar();
      await wait(SLIDE_MS + WAIT_UNDER_MS);
      if (!live()) return;
      fish.remove();              // eaten while hidden under the notebook
      setState('is-under', 'is-reaching');
      holding = false;
      place();                    // CSS transition carries the paw to the new edge
      await wait(REACH_MS);
      if (!live()) return;
      setState('is-settling');
    }
    await wait(SETTLE_MS);
    if (!live()) return;
    finish();
  }
  function showFish() {
    const r = grabber.getBoundingClientRect();
    const fish = document.createElement('div');
    fish.id = 'sidebar-fish';
    fish.setAttribute('aria-hidden', 'true');
    fish.innerHTML = FISH;
    document.body.appendChild(fish);
    const x = Math.max(4, r.left) + 34, y = r.top + 14;
    fish.dataset.x = x; fish.dataset.y = y;
    const at = (dx, dy, rot, sc = 1) => ({ transform: `translate(${x + dx}px, ${y + dy}px) rotate(${rot}deg) scale(${sc})` });
    fish.animate([at(0, 6, -20, 0), at(0, -4, 8, 1.15), at(0, 0, 0, 1)],
      { duration: FISH_POP_MS, easing: 'cubic-bezier(.3, 1.3, .5, 1)', fill: 'forwards' });
    fish.animate([at(0, 0, 0), at(1, -5, -18), at(0, 0, 0), at(-1, -4, 16), at(0, 0, 0), at(0, -2, -8), at(0, 0, 0)],
      { duration: FISH_FLOP_MS, delay: FISH_POP_MS, easing: 'ease-in-out', fill: 'forwards' });
    return fish;
  }
  function catchFish(fish) {
    const x = +fish.dataset.x, y = +fish.dataset.y;
    fish.classList.add('is-caught');
    fish.getAnimations().forEach(a => a.cancel());
    fish.animate([
      { transform: `translate(${x}px, ${y}px) rotate(0deg)` },
      { transform: `translate(${x - 8}px, ${y - 2}px) rotate(-10deg) scale(.88)` }
    ], { duration: SNATCH_MS, easing: 'ease-out', fill: 'forwards' });
  }

  function finish() {
    document.getElementById('sidebar-fish')?.remove();
    holding = false;
    setState();
    grabber.classList.remove('is-busy');
    place();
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
