/* Sidebar grabber: Sparky's paw holds the sidebar's right edge from behind.
   Click it and the paw grips and pulls the sidebar shut; click again and a fish tempts it to
   let go: its forearm reaches out from under the edge, palm open, and grabs the fish while
   the sidebar slides out, then the paw takes hold of the new edge. Purely decorative on top
   of the existing toggleSidebar(); collapse logic, state and the topbar button are unchanged. */
(function () {
  'use strict';

  const GRIP_MS = 110;            // tighten the grip before the sidebar moves
  const FOLLOW_MS = 700;          // how long to track the sidebar edge after a toggle
  const EDGE_X = 40;              // x of the sidebar edge inside the button (viewBox starts at -40)

  // Two drawings share one SVG; x=0 is the sidebar's right edge.
  //  .sg-grip  the resting paw (flat, line-drawn): it sits BEHIND the sidebar, only the
  //            curled finger bumps hook over the edge (x<0) and the paw shows to its right.
  //  .sg-arm   only when Sparky lets go for the fish: the forearm slides out from under the
  //            edge, paw open (.sg-palm, palm up, toes pointing at the fish) or closed (.sg-fist).
  const hand = (extra = '') => `
    <svg viewBox="-40 0 110 40" width="110" height="40" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="sg-past-edge"><rect x="0" y="-10" width="80" height="60"/></clipPath>
      </defs>
      <g class="sg-grip" transform="translate(-12 0)">
        <g clip-path="url(#sg-behind)"><path d="M10 6.5 C22 4.5 31.5 10 31.5 20 C31.5 30 22 35.5 10 33.5Z" class="sg-paw sg-back"/></g>
        <clipPath id="sg-behind"><rect x="12" y="0" width="30" height="40"/></clipPath>
        <g class="sg-fingers">
          <path d="M15.5 7.5 C9.5 7 7.8 15 11.6 16 C7.2 16.6 7.2 23.4 11.6 24 C7.8 25 9.5 33 15.5 32.5 H17 V7.5Z" class="sg-fill"/>
          <path d="M15.5 7.5 C9.5 7 7.8 15 11.6 16 C7.2 16.6 7.2 23.4 11.6 24 C7.8 25 9.5 33 15.5 32.5" class="sg-line"/>
          <path d="M11.6 16 q2.4 .3 3.4 1.6 M11.6 24 q2.4 -.3 3.4 -1.6" class="sg-crease"/>
        </g>
      </g>
      <g class="sg-arm" clip-path="url(#sg-past-edge)">
        <g class="sg-hand">
          <!-- Closed: the resting paw's own drawing mirrored, curled finger bumps facing the fish. -->
          <g class="sg-fist">
            <path d="M-46 15 H12 C16 9.5 24 7 32.5 7.5 C38.5 7 40.2 15 36.4 16 C40.8 16.6 40.8 23.4 36.4 24 C40.2 25 38.5 33 32.5 32.5 C24 33 16 30.5 12 25 H-46Z" class="sg-paw"/>
            <path d="M36.4 16 q-2.4 .3 -3.4 1.6 M36.4 24 q-2.4 -.3 -3.4 -1.6" class="sg-crease"/>
          </g>
          <!-- Open: same round paw, palm up, three toes spread toward the fish. -->
          <g class="sg-palm">
            <path d="M-46 15 H12 C16 9.5 23 7 30 7.3 C34 5.5 40.5 7.5 39.6 12.6 C39.2 14 38.3 14.9 37.2 15.3 C42.8 15.6 42.8 24.4 37.2 24.7 C38.3 25.1 39.2 26 39.6 27.4 C40.5 32.5 34 34.5 30 32.7 C23 33 16 30.5 12 25 H-46Z" class="sg-paw"/>
            <path d="M37.2 15.3 q-1.8 .5 -2.7 1.5 M37.2 24.7 q-1.8 -.5 -2.7 -1.5" class="sg-crease"/>
            <path d="M0 3 C-4 0 -5 -3 -3 -4.5 C-1.5 -5.5 0 -4.5 0 -3 C0 -4.5 1.5 -5.5 3 -4.5 C5 -3 4 0 0 3Z" transform="translate(27 20) rotate(90) scale(1.15)" class="sg-pad"/>
            <ellipse cx="35.6" cy="11" rx="1.7" ry="1.5" class="sg-pad"/>
            <ellipse cx="38.6" cy="20" rx="1.7" ry="1.5" class="sg-pad"/>
            <ellipse cx="35.6" cy="29" rx="1.7" ry="1.5" class="sg-pad"/>
          </g>
        </g>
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

  /* Story: "Sparky holds the menu notebook for you". Sparky sits behind the notebook.
     Idle   - finger bumps hooked over the edge, drumming now and then.
     Close  - tighten the grip, then pull the notebook in.
     Open   - a fish pops up just right of the paw and flops about. Sparky notices, opens
              its paw (palm up, toes toward the fish), reaches out, closes on the fish and
              pulls it in. The notebook springs out over arm and fish; after a moment the
              fish is gone and the paw takes hold of the new edge again. */
  const SLIDE_MS = 400;           // sidebar width transition (app-motion.css)
  const FISH_POP_MS = 320;        // fish appears beside the paw
  const FISH_FLOP_MS = 560;       // ...and flops about
  const NOTICE_MS = 280;          // knuckles twitch: Sparky has seen the fish
  const PALM_MS = 260;            // paw opens, palm up
  const REACH_OUT_MS = 320;       // arm stretches toward the fish
  const CLOSE_MS = 240;           // paw closes on it
  const REACH_PX = 8;             // arm offset when stretched out (see .is-stretch in the CSS)
  const FISH = `<svg viewBox="0 0 30 18" width="30" height="18" aria-hidden="true" focusable="false">
      <path d="M23 9 L29 3.5 V14.5Z" class="sf-body"/>
      <path d="M2 9 C5 2.5 15 1.5 23 9 C15 16.5 5 15.5 2 9Z" class="sf-body"/>
      <path d="M15 4.6 q-1.6 4.4 0 8.8" class="sf-line"/>
      <circle cx="7.2" cy="7.8" r="1.2" class="sf-eye"/>
    </svg>`;
  const WAIT_UNDER_MS = 1300;     // arm rests under the notebook before coming out again
  const REACH_MS = 380;           // travel under the notebook to the new edge
  const SETTLE_MS = 260;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const states = ['is-gripping', 'is-pulling', 'is-noticing', 'is-palm', 'is-stretch', 'is-under', 'is-reaching', 'is-settling'];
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
      setState('is-palm', 'is-stretch');
      await wait(REACH_OUT_MS);
      if (!live()) return;
      setState('is-stretch');     // paw closes on the fish
      moveFish(fish, 'caught', CLOSE_MS);
      await wait(CLOSE_MS);
      if (!live()) return;
      setState('is-under');       // pulls it in; the notebook springs out over both
      moveFish(fish, 'home', REACH_OUT_MS);
      window.toggleSidebar();
      await wait(SLIDE_MS + WAIT_UNDER_MS);
      if (!live()) return;
      fish.remove();              // eaten while hidden under the notebook
      setState('is-under', 'is-reaching');
      holding = false;
      place();                    // CSS transition carries the arm to the new edge
      await wait(REACH_MS);
      if (!live()) return;
      setState('is-settling');
    }
    await wait(SETTLE_MS);
    if (!live()) return;
    finish();
  }

  // Fish positions, relative to the sidebar edge (E) and the top of the paw (T).
  const FISH_AT = {
    pop:    { dx: 44, dy: 11, rot: 0 },
    caught: { dx: 30 + REACH_PX, dy: 11, rot: -10 },   // head inside the closed paw, tail out
    home:   { dx: 0, dy: 11, rot: -10 }      // pulled in under the notebook
  };
  function fishOrigin(fish) { return { E: +fish.dataset.e, T: +fish.dataset.t }; }
  function fishFrame(fish, name, extra = {}) {
    const { E, T } = fishOrigin(fish);
    const p = FISH_AT[name];
    const dx = extra.dx || 0, dy = extra.dy || 0, rot = p.rot + (extra.rot || 0), sc = extra.sc ?? 1;
    return { transform: `translate(${E + p.dx + dx}px, ${T + p.dy + dy}px) rotate(${rot}deg) scale(${sc})` };
  }
  function showFish() {
    const fish = document.createElement('div');
    fish.id = 'sidebar-fish';
    fish.setAttribute('aria-hidden', 'true');
    fish.innerHTML = FISH;
    fish.dataset.e = Math.round(sidebar.getBoundingClientRect().right);
    fish.dataset.t = Math.round(grabber.getBoundingClientRect().top);
    document.body.appendChild(fish);
    const f = extra => fishFrame(fish, 'pop', extra);
    fish.animate([f({ dy: 6, rot: -20, sc: 0 }), f({ dy: -4, rot: 8, sc: 1.15 }), f()],
      { duration: FISH_POP_MS, easing: 'cubic-bezier(.3, 1.3, .5, 1)', fill: 'forwards' });
    fish.animate([f(), f({ dx: 1, dy: -5, rot: -18 }), f(), f({ dx: -1, dy: -4, rot: 16 }), f(), f({ dy: -2, rot: -8 }), f()],
      { duration: FISH_FLOP_MS, delay: FISH_POP_MS, easing: 'ease-in-out', fill: 'forwards' });
    return fish;
  }
  function moveFish(fish, to, duration) {
    const from = getComputedStyle(fish).transform;
    fish.getAnimations().forEach(a => a.cancel());
    fish.classList.add('is-caught');
    fish.animate([{ transform: from }, fishFrame(fish, to)], { duration, easing: 'cubic-bezier(.3, 0, .2, 1)', fill: 'forwards' });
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
