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
  //            edge with the paw open (.sg-palm, palm up, toes toward the fish), reaches behind
  //            the fish and grabs it (.sg-catch) exactly the way it holds the sidebar: the same
  //            drawing, the fish where the edge was, its tail under the curled fingers.
  const GRIP_BACK = 'M10 6.5 C22 4.5 31.5 10 31.5 20 C31.5 30 22 35.5 10 33.5Z';
  const GRIP_FINGERS = `
          <path d="M15.5 7.5 C9.5 7 7.8 15 11.6 16 C7.2 16.6 7.2 23.4 11.6 24 C7.8 25 9.5 33 15.5 32.5 H17 V7.5Z" class="sg-fill"/>
          <path d="M15.5 7.5 C9.5 7 7.8 15 11.6 16 C7.2 16.6 7.2 23.4 11.6 24 C7.8 25 9.5 33 15.5 32.5" class="sg-line"/>
          <path d="M11.6 16 q2.4 .3 3.4 1.6 M11.6 24 q2.4 -.3 3.4 -1.6" class="sg-crease"/>`;
  const FISH_PATHS = `
      <path d="M23 9 L29 3.5 V14.5Z" class="sf-body"/>
      <path d="M2 9 C5 2.5 15 1.5 23 9 C15 16.5 5 15.5 2 9Z" class="sf-body"/>
      <path d="M15 4.6 q-1.6 4.4 0 8.8" class="sf-line"/>
      <circle cx="7.2" cy="7.8" r="1.2" class="sf-eye"/>`;
  const FISH_DX = 44, FISH_DY = 11;   // where the fish pops up, from the edge / top of the paw
  const CATCH_DX = 52;                // the grip drawing shifted so its fingers sit on the fish
  const hand = (extra = '') => `
    <svg viewBox="-40 0 140 40" width="140" height="40" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="sg-past-edge"><rect x="0" y="-10" width="120" height="60"/></clipPath>
        <clipPath id="sg-behind"><rect x="12" y="0" width="30" height="40"/></clipPath>
      </defs>
      <g class="sg-grip" transform="translate(-12 0)">
        <g clip-path="url(#sg-behind)"><path d="${GRIP_BACK}" class="sg-paw sg-back"/></g>
        <g class="sg-fingers">${GRIP_FINGERS}</g>
      </g>
      <g class="sg-arm" clip-path="url(#sg-past-edge)">
        <g class="sg-hand">
          <!-- Open: round paw on a forearm about as wide as the paw, palm up, toes toward the fish. -->
          <g class="sg-palm">
            <path d="M-46 12 C-20 12 0 10.5 10 9.5 C14 9 18 6.6 26 6.8 C29 6.9 31 7.2 32.5 7.5 C38.5 7 40.2 15 36.4 16 C40.8 16.6 40.8 23.4 36.4 24 C40.2 25 38.5 33 32.5 32.5 C31 32.8 29 33.1 26 33.2 C18 33.4 14 31 10 30.5 C0 29.5 -20 28 -46 28Z" class="sg-paw"/>
            <path d="M0 3 C-4 0 -5 -3 -3 -4.5 C-1.5 -5.5 0 -4.5 0 -3 C0 -4.5 1.5 -5.5 3 -4.5 C5 -3 4 0 0 3Z" transform="translate(26 20) rotate(90) scale(1.2)" class="sg-pad"/>
            <ellipse cx="34.6" cy="12" rx="1.8" ry="1.5" class="sg-pad"/>
            <ellipse cx="36" cy="20" rx="1.8" ry="1.5" class="sg-pad"/>
            <ellipse cx="34.6" cy="28" rx="1.8" ry="1.5" class="sg-pad"/>
          </g>
          <!-- Caught: forearm behind, then the resting paw's back, the fish, the curled fingers on top. -->
          <g class="sg-catch">
            <path d="M-46 12 C10 12 40 9.5 66 8.5 V31.5 C40 30.5 10 28 -46 28Z" class="sg-fill"/>
            <path d="M-46 12 C10 12 40 9.5 66 8.5 M-46 28 C10 28 40 30.5 66 31.5" class="sg-line"/>
            <g transform="translate(${CATCH_DX} 0)"><path d="${GRIP_BACK}" class="sg-paw"/></g>
            <g transform="translate(${FISH_DX} ${FISH_DY})"><g class="sf-wiggle">${FISH_PATHS}</g></g>
            <g transform="translate(${CATCH_DX} 0)"><g class="sg-fingers-c">${GRIP_FINGERS}</g></g>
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
     Open   - a fish pops up just right of the paw and flops about. Sparky notices, lets go
              (forearm out, palm up, toes toward the fish), reaches behind the fish and grabs
              it the same way it holds the notebook, then pulls it in. The notebook springs out
              over arm and fish; after a moment the paw takes hold of the new edge again. */
  const SLIDE_MS = 400;           // sidebar width transition (app-motion.css)
  const FISH_POP_MS = 320;        // fish appears beside the paw
  const FISH_FLOP_MS = 560;       // ...and flops about
  const NOTICE_MS = 280;          // knuckles twitch: Sparky has seen the fish
  const PALM_MS = 260;            // paw opens, palm up
  const REACH_OUT_MS = 420;       // arm stretches out behind the fish (.is-stretch in the CSS)
  const CLOSE_MS = 320;           // fingers curl over it
  const FISH = `<svg viewBox="0 0 30 18" width="30" height="18" aria-hidden="true" focusable="false">${FISH_PATHS}</svg>`;
  const WAIT_UNDER_MS = 1300;     // arm rests under the notebook before coming out again
  const REACH_MS = 380;           // travel under the notebook to the new edge
  const SETTLE_MS = 260;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const states = ['is-gripping', 'is-pulling', 'is-noticing', 'is-palm', 'is-stretch', 'is-catch', 'is-under', 'is-reaching', 'is-settling'];
  const setState = (...add) => { grabber.classList.remove(...states); grabber.classList.add(...add); };
  let run = 0;                    // bumps when a sequence is cancelled

  async function onClick() {
    if (grabber.classList.contains('is-busy')) return;
    const opening = sidebar.classList.contains('collapsed');
    if (reduceMotion.matches) { window.toggleSidebar(); return; }
    const id = ++run;
    const live = () => id === run;
    grabber.classList.remove('is-knocking', 'is-idle-arm', 'is-idle-stretch', 'is-spread', 'is-spread-tilt', 'is-regrip');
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
      fish.remove();              // the paw's own drawing of the fish takes over (.sg-catch)
      setState('is-catch');       // fingers curl over the fish, like over the notebook's edge
      await wait(CLOSE_MS);
      if (!live()) return;
      setState('is-catch', 'is-under');   // pulls it in; the notebook springs out over both
      window.toggleSidebar();
      await wait(SLIDE_MS + WAIT_UNDER_MS);
      if (!live()) return;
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

  function showFish() {
    const fish = document.createElement('div');
    fish.id = 'sidebar-fish';
    fish.setAttribute('aria-hidden', 'true');
    fish.innerHTML = FISH;
    document.body.appendChild(fish);
    // Same spot as the fish inside .sg-catch, so the hand-over is seamless.
    const x = Math.round(sidebar.getBoundingClientRect().right) + FISH_DX;
    const y = Math.round(grabber.getBoundingClientRect().top) + FISH_DY;
    const f = (dx = 0, dy = 0, rot = 0, sc = 1) => ({ transform: `translate(${x + dx}px, ${y + dy}px) rotate(${rot}deg) scale(${sc})` });
    fish.animate([f(0, 6, -20, 0), f(0, -4, 8, 1.15), f()],
      { duration: FISH_POP_MS, easing: 'cubic-bezier(.3, 1.3, .5, 1)', fill: 'forwards' });
    fish.animate([f(), f(1, -5, -18), f(), f(-1, -4, 16), f(), f(0, -2, -8), f()],
      { duration: FISH_FLOP_MS, delay: FISH_POP_MS, easing: 'ease-in-out', fill: 'forwards' });
    return fish;
  }

  function finish() {
    document.getElementById('sidebar-fish')?.remove();
    holding = false;
    setState();
    grabber.classList.remove('is-busy');
    place();
  }

  /* Waiting: every so often Sparky does something while it holds on. Either it knocks twice
     on the notebook's edge ("knock knock"), or it lets go and stretches: the forearm comes
     out from under the edge, the palm spreads wide, holds, then it takes hold again.
     Skipped while a story runs, while hovered, when the tab is hidden, or with reduced motion. */
  const KNOCK_MS = 760;           // two knocks (sg-knock in the CSS)
  const STRETCH_CHANCE = 0.4;     // share of idle beats that are a stretch rather than a knock
  const IDLE_GAP = [6000, 11000]; // random wait between idle beats
  function scheduleIdle() {
    const [lo, hi] = IDLE_GAP;
    setTimeout(idleBeat, lo + Math.random() * (hi - lo));
  }
  function idleBeat() {
    const idle = !grabber.hidden && !grabber.classList.contains('is-busy') && !grabber.matches(':hover');
    if (idle && !reduceMotion.matches && !document.hidden) {
      if (Math.random() < STRETCH_CHANCE) stretchBeat();
      else {
        grabber.classList.add('is-knocking');
        setTimeout(() => grabber.classList.remove('is-knocking'), KNOCK_MS);
      }
    }
    scheduleIdle();
  }
  // Step classes rather than one keyframe animation: Chrome does not paint a keyframe-animated
  // group inside the arm's clip path, while transitions render fine.
  async function stretchBeat() {
    const steps = [
      ['is-idle-arm', 30],                                   // grip lets go, arm ready under the edge
      ['is-idle-stretch', 380],                              // arm slides out, palm up
      ['is-spread', 300],                                    // toes spread wide
      ['is-spread-tilt', 380],                               // ...and a little stretch to one side
      ['-is-spread-tilt', 320],
      ['-is-spread', 240],                                   // relaxes
      ['-is-idle-stretch', 320],                             // back under the edge
      ['-is-idle-arm', 0],
      ['is-regrip', SETTLE_MS],                              // fingers hook over the edge again
      ['-is-regrip', 0]
    ];
    for (const [step, ms] of steps) {
      if (grabber.classList.contains('is-busy')) return;    // a click took over (it clears the classes)
      if (step[0] === '-') grabber.classList.remove(step.slice(1));
      else grabber.classList.add(step);
      if (ms) await wait(ms);
    }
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
    scheduleIdle();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
