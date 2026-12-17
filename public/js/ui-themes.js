// Bộ giao diện: whole-app themes bought in the Shop with Xu (server: /api/themes).
// - Loaded in <head>: applies the last worn theme before first paint (cached in localStorage),
//   then syncs with the server once signed in, and again whenever the account changes.
// - A theme = palette + component restyle (css/ui-themes.css) + a light decoration layer (#ut-fx)
//   built here: things that grow once (vines, branches, icicles), gentle loops (lanterns, seaweed,
//   falling snow/petals, rising bubbles) and rare "actors" (a bat, a snowman, fish, a shooting star).
// - Motion: prefers-reduced-motion or the "Hiệu ứng động" switch off = everything drawn still,
//   no actors. Actors pause while the tab is hidden, a dialog is open or during a lesson/battle.
(() => {
  'use strict';
  const root = document.documentElement;
  const CACHE = 'tok-ui-theme', FX = 'tok-ui-theme-fx';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const QUIET_VIEWS = ['play', 'battle', 'extreme'];
  const store = {
    get: key => { try { return localStorage.getItem(key); } catch { return null; } },
    set: (key, value) => { try { value == null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch {} }
  };

  // Mini-preview colours (light palette) for the shop, library and settings swatches.
  const LOOKS = {
    sakura: { page: '#fff6f8', side: '#ffeef3', top: '#ffe4ec', card: '#fffbfc', border: '#f4d3dd', fg: '#4a2b36', accent: '#e0628a', accent2: '#f7a8c1' },
    winter: { page: '#eaf3fb', side: '#ffffff', top: '#e2f0fb', card: '#fbfdff', border: '#cfe1f0', fg: '#17324a', accent: '#3b8fd9', accent2: '#7cc4f2' },
    ocean: { page: '#dcf0f3', side: '#e6f7f5', top: '#d6f0f1', card: '#f9fffe', border: '#c1e6e3', fg: '#0f3a44', accent: '#0fa3a3', accent2: '#4cc9be' },
    halloween: { page: '#1c1429', side: '#241a36', top: '#2a1d40', card: '#2a2040', border: '#3e2d58', fg: '#f6e9ff', accent: '#ff8c2b', accent2: '#a173e6' },
    tet: { page: '#fff1e2', side: '#fff9f1', top: '#c8161d', card: '#fffbf5', border: '#f0cfb2', fg: '#4a1212', accent: '#d62828', accent2: '#f2b705' },
    galaxy: { page: '#0f0d2a', side: '#16133a', top: '#1c1848', card: '#1b1842', border: '#2e2a68', fg: '#ece9ff', accent: '#8b74ff', accent2: '#3fd6ff' }
  };
  const keyOf = id => (typeof id === 'string' ? id.replace(/^theme_/, '') : null);
  const valid = key => !!key && Object.prototype.hasOwnProperty.call(LOOKS, key);

  // ---------------------------------------------------------------- tiny helpers
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const rand = (a, b) => a + (b - a) * Math.random();
  const svgNS = 'http://www.w3.org/2000/svg';
  function html(tag, cls, markup) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (markup) node.innerHTML = markup;
    return node;
  }
  function svg(w, h, inner, cls = '', vb = `0 0 ${w} ${h}`) {
    return `<svg xmlns="${svgNS}" class="${cls}" width="${w}" height="${h}" viewBox="${vb}" aria-hidden="true">${inner}</svg>`;
  }
  const f1 = n => Math.round(n * 10) / 10;

  // ---------------------------------------------------------------- art pieces
  const ART = {
    pumpkin(jack) {
      return `<path d="M12 5C11 2.5 12 1 14 .3" stroke="#4d6b2a" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        <g stroke="#8a3d0c" stroke-width=".8"><ellipse cx="7.2" cy="13.5" rx="6" ry="7.8" fill="#e46f16"/><ellipse cx="16.8" cy="13.5" rx="6" ry="7.8" fill="#e46f16"/>
        <ellipse cx="12" cy="13.5" rx="6.4" ry="8.4" fill="#f78b2c"/></g>
        ${jack ? '<g class="ut-pumpkin-face ut-flicker"><path d="M7.5 11l2.4-2.6 1 3.2z"/><path d="M16.5 11l-2.4-2.6-1 3.2z"/><path d="M6.8 15.2l2 1.8 1.6-1.3 1.6 1.4 1.6-1.4 1.6 1.3 2-1.8-1.3 3.6H8.1z"/></g>' : ''}`;
    },
    leaf: 'M0 0C-6-2-11-9-7-14c2 1 3 1 4-1 1 2 2 2 3 0 1 2 2 2 3 1 1 2 2 2 4 1 4 5-1 12-7 13z',
    bat: `<g class="ut-wing-l"><path d="M27 20C20 10 8 8 1 14c5 1 7 5 6 9 4-3 8-2 10 2 3-4 7-3 10 0z"/></g>
      <g class="ut-wing-r"><path d="M37 20c7-10 19-12 26-6-5 1-7 5-6 9-4-3-8-2-10 2-3-4-7-3-10 0z"/></g>
      <path d="M28 15l-1-6 3 4zm8 0 1-6-3 4z"/><ellipse cx="32" cy="22" rx="6" ry="8"/>
      <circle cx="29.8" cy="19.5" r="1.1" fill="#ffcf5a"/><circle cx="34.2" cy="19.5" r="1.1" fill="#ffcf5a"/>`,
    ghost: `<path d="M23 2C11 2 5 11 5 23v27l6-5 6 5 6-5 6 5 6-5 6 5V23C41 11 35 2 23 2z" fill="#fbf8ff" stroke="#5b4a78" stroke-width="1.6"/>
      <ellipse cx="17" cy="22" rx="2.6" ry="3.6" fill="#2b2140"/><ellipse cx="29" cy="22" rx="2.6" ry="3.6" fill="#2b2140"/>
      <ellipse cx="23" cy="31" rx="3" ry="2.4" fill="#2b2140"/><circle cx="13" cy="28" r="2.4" fill="#ffb6c8" opacity=".7"/><circle cx="33" cy="28" r="2.4" fill="#ffb6c8" opacity=".7"/>`,
    lantern(id) {
      return `<line x1="20" y1="0" x2="20" y2="14" stroke="#7a4b12" stroke-width="1.2"/>
        <rect x="13" y="13" width="14" height="5" rx="1.5" fill="#f2b705" stroke="#a46d00" stroke-width=".8"/>
        <ellipse cx="20" cy="33" rx="17" ry="16" fill="url(#ut-lg-${id})" stroke="#8f0c12" stroke-width="1"/>
        <path d="M20 17c-6 5-6 27 0 32M20 17c6 5 6 27 0 32M20 17c-13 6-13 26 0 32M20 17c13 6 13 26 0 32" stroke="#f2b705" stroke-width=".9" fill="none" opacity=".8"/>
        <rect x="13" y="47" width="14" height="5" rx="1.5" fill="#f2b705" stroke="#a46d00" stroke-width=".8"/>
        <g stroke="#e03131" stroke-width="1.4" stroke-linecap="round"><line x1="17" y1="53" x2="16" y2="66"/><line x1="20" y1="53" x2="20" y2="68"/><line x1="23" y1="53" x2="24" y2="66"/></g>
        <defs><radialGradient id="ut-lg-${id}" cx=".4" cy=".35"><stop offset="0" stop-color="#ff6b4a"/><stop offset=".7" stop-color="#e11d27"/><stop offset="1" stop-color="#b3141b"/></radialGradient></defs>`;
    },
    flower(fill, center, r = 6, notched = false) {
      const petals = [0, 72, 144, 216, 288].map(a => notched
        ? `<path transform="rotate(${a})" d="M0 0C-${r * .55}-${r * .4}-${r * .6}-${r * 1.1}-${r * .25}-${r * 1.25}L0-${r}L${r * .25}-${r * 1.25}C${r * .6}-${r * 1.1} ${r * .55}-${r * .4} 0 0z"/>`
        : `<ellipse transform="rotate(${a})" cx="0" cy="-${r * .62}" rx="${r * .5}" ry="${r * .62}"/>`).join('');
      return `<g fill="${fill}" stroke="${notched ? '#e48aa6' : '#e0a100'}" stroke-width=".5">${petals}</g><circle r="${r * .28}" fill="${center}"/>`;
    },
    snowflake: '<g stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M7 0v14M0 7h14M2 2l10 10M12 2 2 12"/></g>',
    fish(c1, c2) {
      return `<path d="M20 8l7-6.5c.8 3-.2 5-1 6.5.8 1.5 1.8 3.5 1 6.5z" fill="${c2}"/><path d="M9 2.8c2-2.6 6-2.6 8 0z" fill="${c2}"/><path d="M10 13c1.6 2 3.6 2.4 5 1.6z" fill="${c2}"/>
        <path d="M2 8C6 2 15 1 21 8c-6 7-15 6-19 0z" fill="${c1}"/><path d="M2 8c4 2.6 12 4 19 0-6 5.6-15 5.4-19 0z" fill="#fff" opacity=".3"/>
        <path d="M8.5 3.4c1.2 3 1.2 6.4 0 9.4M12.8 2.9c1.2 3.4 1.2 7 0 10.4" stroke="#ffffff99" stroke-width="1.1" fill="none"/><path d="M10.6 8.8c1.6 1.6 3.2 1.8 4.6 1.2" stroke="${c2}" stroke-width=".9" fill="none"/>
        <circle cx="6.3" cy="6.8" r="1.7" fill="#fff"/><circle cx="6.1" cy="6.9" r="1.05" fill="#0b2530"/><circle cx="5.8" cy="6.5" r=".35" fill="#fff"/><path d="M2.4 8.8q1.2.6 2.2 0" stroke="#0b2530" stroke-width=".5" fill="none"/>`;
    }
  };

  // Mini art for shop / library swatches (80x80).
  const MINI_ART = {
    sakura: svg(80, 80, `<g transform="translate(-8 10) scale(.92)"><path d="M80 6C60 14 46 26 30 48" stroke="#6b3a2a" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M56 22c-2-6 0-10 4-14" stroke="#6b3a2a" stroke-width="2" fill="none"/>
      ${[[30, 48], [44, 32], [60, 8], [58, 22], [70, 12]].map(([x, y], i) => `<g transform="translate(${x} ${y}) scale(${i % 2 ? 1.1 : 1.4})">${ART.flower('#ffc4d6', '#e0628a', 6, true)}</g>`).join('')}</g>`),
    winter: svg(80, 80, `<circle cx="40" cy="58" r="18" fill="#fff" stroke="#9cc3e2" stroke-width="1.5"/><circle cx="40" cy="31" r="12" fill="#fff" stroke="#9cc3e2" stroke-width="1.5"/>
      <path d="M28 22h24l-3-12H31z" fill="#2f4b6b"/><rect x="26" y="21" width="28" height="4" rx="2" fill="#d6336c"/>
      <circle cx="36" cy="30" r="1.6" fill="#17324a"/><circle cx="44" cy="30" r="1.6" fill="#17324a"/><path d="M40 33l9 2-9 1z" fill="#f08c00"/>
      <path d="M30 40c6 4 14 4 20 0l2 4c-8 5-16 5-24 0z" fill="#3b8fd9"/>`),
    ocean: svg(80, 80, `<g transform="translate(8 26) scale(1.6)">${ART.fish('#ff8a3d', '#ff6b1a')}</g><g transform="translate(40 50) scale(1.1)">${ART.fish('#ffd43b', '#fab005')}</g>
      <g fill="none" stroke="#6fd8cc" stroke-width="1.5"><circle cx="58" cy="20" r="5"/><circle cx="66" cy="8" r="3"/><circle cx="50" cy="10" r="2"/></g>`),
    halloween: svg(80, 80, `<g transform="translate(16 30) scale(2)">${ART.pumpkin(true)}</g>
      <g transform="translate(36 2) scale(.65)" fill="#b59be0">${ART.bat}</g>`),
    tet: svg(80, 80, `<g transform="translate(6 0) scale(.95)">${ART.lantern('m1')}</g><g transform="translate(44 6) scale(.75)">${ART.lantern('m2')}</g>
      ${[[58, 66], [70, 56], [46, 74]].map(([x, y]) => `<g transform="translate(${x} ${y})">${ART.flower('#ffd43b', '#e07b00', 6)}</g>`).join('')}`),
    galaxy: svg(80, 80, `<circle cx="42" cy="42" r="17" fill="#8b74ff"/><path d="M27 36c8 3 22 4 31 0" stroke="#b9a9ff" stroke-width="3" fill="none" opacity=".6"/>
      <ellipse cx="42" cy="44" rx="30" ry="8" fill="none" stroke="#3fd6ff" stroke-width="2.5" transform="rotate(-16 42 44)"/>
      <g fill="#fff">${[[10, 12], [70, 10], [64, 70], [14, 64], [30, 8], [74, 40]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4"/>`).join('')}</g>`)
  };

  // ---------------------------------------------------------------- decoration engine
  const fx = { layer: null, back: null, key: null, timers: [], observers: [], grown: false, layoutFns: [] };

  const fxEnabled = () => store.get(FX) !== 'off';
  const still = () => reduced.matches || !fxEnabled();
  const narrow = () => innerWidth < 768;
  function quiet() {
    return document.hidden || root.classList.contains('ut-quiet')
      || !!document.querySelector('dialog[open], #modal-settings:not(.hidden), #modal-auth:not(.hidden), #pet-onboarding-overlay:not(.hidden)');
  }
  function rects() {
    const side = document.getElementById('app-sidebar')?.getBoundingClientRect();
    const top = document.getElementById('app-topbar')?.getBoundingClientRect();
    const sideOk = side && side.width > 0 && !narrow();
    return {
      W: innerWidth, H: innerHeight,
      mainLeft: sideOk ? side.right : 0,
      side: sideOk ? side : null,
      topBottom: top && top.height ? top.bottom : 56,
      topLeft: top && top.width ? top.left : 0
    };
  }

  function clearFx() {
    fx.timers.forEach(clearTimeout); fx.timers = [];
    fx.observers.forEach(o => o.disconnect()); fx.observers = [];
    fx.layoutFns = [];
    fx.layer?.remove(); fx.layer = null;
    fx.back?.remove(); fx.back = null;
  }

  // Repeat an actor every min..max ms while allowed.
  function every(min, max, fn, first) {
    if (still()) return;
    const tick = () => {
      if (!fx.layer) return;
      if (!quiet()) { try { fn(); } catch {} }
      fx.timers.push(setTimeout(tick, rand(min, max)));
    };
    fx.timers.push(setTimeout(tick, first ?? rand(min, max) * .4));
  }

  // A part of the scene that depends on the sidebar/topbar position: rebuilt on resize.
  function placed(build, behind = false) {
    const box = html('div', 'ut-part');
    (behind ? fx.back : fx.layer).appendChild(box);
    const run = () => {
      box.innerHTML = '';
      build(box, rects());
      // Rebuilt after a resize: carry on the story from where it was instead of starting over.
      const t = performance.now() - fx.t0;
      if (fx.t0 && t > 50) box.getAnimations?.({ subtree: true }).forEach(a => { try { a.currentTime = t; } catch {} });
    };
    fx.layoutFns.push(run);
    run();
  }

  // Vine along a line: a = distance along it, c = offset across it.
  function vine({ len, map, dur = 9, delay = 0, leafEvery = 54, sides = [1, -1], pumpkins = [], jack = -1, amp = 5, color = '#4f7a2a' }) {
    seed = 11 + Math.round(len);
    const ph = rnd() * 6;
    const across = a => amp * Math.sin(a / 37 + ph) + amp * .45 * Math.sin(a / 13 + ph * 2);
    const pt = a => map(a, across(a));
    let d = '';
    for (let a = 0; a <= len; a += 7) { const [x, y] = pt(a); d += (a ? 'L' : 'M') + f1(x) + ' ' + f1(y); }
    const at = a => delay + dur * (a / len) * .97;
    let parts = `<path class="ut-grow-path" pathLength="1" style="--dur:${dur}s;--d:${delay}s" d="${d}" stroke="${color}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    let side = 0;
    for (let a = 26; a < len - 10; a += leafEvery * (0.8 + rnd() * .4)) {
      const s = sides[side++ % sides.length];
      const [x, y] = pt(a), [nx, ny] = map(0, s), [ox, oy] = map(0, 0);
      const rot = Math.atan2(ny - oy, nx - ox) * 180 / Math.PI + 90 + (rnd() * 50 - 25);
      const sc = .9 + rnd() * .5;
      parts += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)}) scale(${f1(sc)})"><path class="ut-pop" style="--d:${f1(at(a))}s;--o:50% 100%" d="${ART.leaf}" fill="#6a9a3a" stroke="#3f6420" stroke-width=".8"/></g>`;
      if (rnd() > .45) {
        const [tx, ty] = pt(a + 14);
        parts += `<g transform="translate(${f1(tx)} ${f1(ty)}) rotate(${f1(rot + 180)})"><path class="ut-grow-path" pathLength="1" style="--dur:1.2s;--d:${f1(at(a + 14))}s" d="M0 0c5-2 9 1 8 5-1 3-5 3-5 0 0-2 2-2 2-1" stroke="${color}" stroke-width="1.2" fill="none"/></g>`;
      }
    }
    pumpkins.forEach((f, i) => {
      const a = len * f, [x, y] = pt(a);
      const big = i === jack ? 1.35 : 1;
      parts += `<g transform="translate(${f1(x - 12 * big)} ${f1(y + 2)}) scale(${big})"><g class="ut-pop" style="--d:${f1(at(a) + .3)}s;--o:50% 0">${ART.pumpkin(i === jack)}</g></g>`;
    });
    return parts;
  }

  // A branch from a corner with blossoms that open after the wood reaches them.
  function branch({ flip = false, flowers, fill, center, notched, wood = '#5a3a22', dur = 4.5 }) {
    const paths = ['M260 220C222 192 200 160 152 140 112 124 82 108 42 70', 'M192 168c-6-24 4-46 20-66', 'M124 132c-12-18-10-36-22-56', 'M84 110c-20-4-38 4-62 2', 'M152 140c10-14 26-20 44-20'];
    let parts = `<g ${flip ? 'transform="translate(260 0) scale(-1 1)"' : ''}>`;
    paths.forEach((d, i) => {
      parts += `<path class="ut-grow-path" pathLength="1" style="--dur:${i ? dur * .5 : dur}s;--d:${i ? dur * (.25 + i * .12) : 0}s" d="${d}" stroke="${wood}" stroke-width="${i ? 3 : 6}" fill="none" stroke-linecap="round"/>`;
    });
    flowers.forEach(([x, y, s], i) => {
      parts += `<g transform="translate(${x} ${y}) scale(${s})"><g class="ut-pop" style="--d:${f1(dur * .55 + i * .28)}s">${s < .6 ? `<circle r="4" fill="${fill}" stroke="${center}" stroke-width="1"/>` : ART.flower(fill, center, 7, notched)}</g></g>`;
    });
    return parts + '</g>';
  }

  // Mai tree (Tết): a thick trunk that tapers, side branches, twigs, then buds, then flowers.
  // Grows inside a band (top..bottom) so it stays in the header. Returns markup, flower points and
  // the time (s) when every flower is open, after which petals may fall.
  function maiTree({ x0, y0, len, top, bottom, clearX = -1, clearY = 0, scale = 1, seedN = 31,
    wood = '#3b2b22', wood1 = '#4a372c', hi = '#7a604e', bud = null, bloom = null, sprig = null,
    gap = 0, most = 110, kids: KIDS = [7, 3, 2], spread = 1 }) {
    seed = seedN;
    const SPEED = 150 * scale;
    const segs = [], spots = [], tipIdx = [];
    function grow(x, y, ang, L, w, depth, t0) {
      const n = Math.max(3, Math.round(L / (11 * scale))), step = L / n;
      let a = ang, px = x, py = y, t = t0;
      const pts = [[x, y, t0, a, w]];
      for (let i = 1; i <= n; i++) {
        a += (rnd() - .5) * (depth ? .5 : .22);
        if (py + Math.sin(a) * step < top + 6) a += .35;
        if (py + Math.sin(a) * step > bottom - 4) a -= .35;
        // Keep wood out of the page title: below clearY until past clearX, and never back over it.
        if (px < clearX && py + Math.sin(a) * step < clearY) a = Math.max(a, .05);
        if (depth && px < clearX + 20 && Math.cos(a) < .2) a = a < 0 ? -1.2 : 1.2;
        const nx = px + Math.cos(a) * step, nyy = Math.max(top, Math.min(bottom, py + Math.sin(a) * step));
        if (nyy === bottom || nyy === top) a *= .3;
        const ww = Math.max(.7, w * (1 - (depth ? .6 : .5) * i / n));
        segs.push([px, py, nx, nyy, (pts[i - 1][4] + ww) / 2, t, step / SPEED, depth]);
        t += step / SPEED; px = nx; py = nyy;
        pts.push([px, py, t, a, ww]);
      }
      if (depth < 3) {
        // Branches leave the trunk only past the title; up-branches win over down ones (the header is above).
        const okFrom = pts.findIndex(p => p[0] > clearX + 10);
        const first = Math.max(1, okFrom < 0 ? n : okFrom);
        const kids = KIDS[depth];
        for (let k = 0; k < kids; k++) {
          const f = depth === 0 ? (k + .3 + rnd() * .5) / kids : .25 + rnd() * .65;
          const p = pts[Math.min(n - 1, first + Math.round(f * (n - 1 - first)))];
          if (!p) continue;
          const side = depth === 0 ? (k % 3 === 2 ? 1 : -1) : (k % 2 ? 1 : -1);
          const kl = L * (depth === 0 ? .34 : .52) * (.7 + rnd() * .5);
          grow(p[0], p[1], p[3] + side * (.55 + rnd() * .5) * spread, kl, p[4] * .6, depth + 1, p[2]);
        }
      }
      // Mai flowers sit in little clusters along the twigs and at their tips.
      if (depth >= 1) for (let i = 2; i < n; i++) if (rnd() < (depth >= 2 ? .55 : .3)) spots.push([pts[i][0] + (rnd() - .5) * 6, pts[i][1] + (rnd() - .5) * 6]);
      if (depth >= 1) { tipIdx.push(spots.length); spots.push([pts[n][0], pts[n][1]]); }
    }
    grow(x0, y0, -.03, len, 10 * scale, 0, 0);
    const growEnd = Math.max(...segs.map(sg => sg[5] + sg[6]));
    // Thin the blossoms out: keep only spots at least `gap` px apart (twig tips first, then the
    // rest in a shuffled order) so flowers spread along the whole branch instead of clumping.
    // This runs after the wood is grown, so the branches stay exactly the same.
    let kept = spots;
    if (gap > 0) {
      const tips = new Set(tipIdx);
      const idx = spots.map((_, i) => [i, tips.has(i) ? -1 : rnd()]).sort((p, q) => p[1] - q[1]).map(p => p[0]);
      kept = [];
      for (const i of idx) {
        const [x, y] = spots[i];
        if (kept.every(([kx, ky]) => Math.hypot(kx - x, ky - y) >= gap)) kept.push(spots[i]);
      }
      if (kept.length > most) { const st = kept.length / most; kept = Array.from({ length: most }, (_, k) => kept[Math.floor(k * st)]); }
      // Each spot becomes a little cluster of 1, 2 or 3 blossoms (mixed), using nearby spots on the
      // same twig when there are some, so the tree looks full but not crowded.
      const near = gap * .55, tight = 9 * scale;
      kept = kept.flatMap(([x, y]) => {
        const r = rnd(), size = r < .3 ? 1 : r < .72 ? 2 : 3;
        const out = [[x, y]];
        const mates = spots.filter(([sx, sy]) => { const d = Math.hypot(sx - x, sy - y); return d >= tight && d <= near; });
        while (out.length < size) {
          const m = mates.splice(Math.floor(rnd() * mates.length), 1)[0];
          if (m && out.every(([ox, oy]) => Math.hypot(ox - m[0], oy - m[1]) >= tight)) { out.push(m); continue; }
          if (m) continue;
          const a = rnd() * Math.PI * 2, d = tight * (1 + rnd() * .3);
          out.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
        }
        return out;
      });
    }
    const every_ = gap > 0 ? 1 : Math.max(1, Math.ceil(kept.length / most));
    // Buds and flowers open in a wave from the trunk base outwards.
    const order = kept.filter((_, i) => i % every_ === 0).map(p => [p, Math.hypot(p[0] - x0, p[1] - y0)]).sort((a, b) => a[1] - b[1]);
    const far = order.length ? order[order.length - 1][1] : 1;
    let markup = '<g stroke-linecap="round" fill="none">';
    for (const [x1, y1, x2, y2, w, d, dur, depth] of segs) {
      markup += `<path class="ut-seg" pathLength="1" style="--d:${f1(d)}s;--dur:${Math.max(.02, dur).toFixed(3)}s" d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" stroke="${depth ? wood1 : wood}" stroke-width="${f1(w)}"/>`;
      if (depth === 0 && w > 4) markup += `<path class="ut-seg" pathLength="1" style="--d:${f1(d)}s;--dur:${Math.max(.02, dur).toFixed(3)}s" d="M${f1(x1)} ${f1(y1 - w * .22)}L${f1(x2)} ${f1(y2 - w * .22)}" stroke="${hi}" stroke-width="${f1(w * .22)}" opacity=".7"/>`;
    }
    // Extra little twiglets off the side branches so the wood looks fuller. They use their own
    // random numbers, so the tree's shape and its blossoms stay exactly as before.
    let s2 = seedN * 7 + 3;
    const r2 = () => ((s2 = (s2 * 48271) % 2147483647) - 1) / 2147483646;
    for (const [x1, y1, x2, y2, w, d, dur, depth] of segs) {
      if (!depth || r2() > .38) continue;
      const a0 = Math.atan2(y2 - y1, x2 - x1) + (r2() < .5 ? -1 : 1) * (.6 + r2() * .5);
      const L2 = (7 + r2() * 9) * scale;
      const tx = x2 + Math.cos(a0) * L2, ty = Math.max(top, Math.min(bottom, y2 + Math.sin(a0) * L2));
      if (tx < clearX && ty < clearY) continue;
      markup += `<path class="ut-seg" pathLength="1" style="--d:${f1(d + dur)}s;--dur:.35s" d="M${f1(x2)} ${f1(y2)}L${f1(tx)} ${f1(ty)}" stroke="${wood1}" stroke-width="${f1(Math.max(.6, w * .55))}"/>`;
    }
    markup += '</g>';
    const budsStart = growEnd + .3, bloomStart = budsStart + 1.8;
    const flowers = [];
    let lastBloom = bloomStart;
    order.forEach(([[x, y], dist], i) => {
      const tb = budsStart + 1.2 * dist / far;
      const rot = Math.round(rnd() * 360);
      const opens = i % 4 !== 3;            // a few stay as buds
      const tf = bloomStart + 3.2 * dist / far + rnd() * .4;
      const sz = (.75 + rnd() * .45) * scale;
      markup += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot}) scale(${f1(sz)})">`
        + `<g class="ut-bud${opens ? ' ut-opens' : ''}" style="--d:${f1(tb)}s;--o2:${opens ? f1(tf) : 999}s">${bud ? bud() : MAI_BUD()}</g>`;
      if (i % 5 === 4) markup += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${(rot + 140) % 360}) scale(${f1(sz)})"><g class="ut-bud" style="--d:${f1(tb + .2)}s;--o2:999s">${sprig ? sprig() : SPRIG('#8fcf3c', '#c0eb75')}</g></g>`;
      if (opens) {
        markup += `<g class="ut-bloom" style="--d:${f1(tf)}s">${bloom ? bloom() : MAI_FLOWER()}</g>`;
        flowers.push([x, y]);
        lastBloom = Math.max(lastBloom, tf + .9);
      }
      markup += '</g>';
    });
    return { markup, flowers, fallAt: lastBloom + .8 };
  }

  // Phones: one clean, hand-shaped branch that sweeps in from the right edge along the top of the
  // header (a few short twigs, clusters of 1-3 blossoms), instead of the full desktop tree which
  // turns into a tangle when squeezed into a 390px header. x from W (right edge) to endX (left end).
  function phoneBranch({ W, G, endX, seedN = 11, wood = '#4a2a20', wood1 = '#5e3527', bud = null, bloom = null, sprig = null, scale = .72, lush = false }) {
    seed = seedN;
    const top = 6, len = W + 6 - endX;
    // Main limb: enters low-ish at the right edge, rises and thins toward the tip.
    const P = [[W + 6, G * .62], [W - len * .3, G * .46], [W - len * .62, G * .16], [endX, top + 6]];
    const at = t => { const u = 1 - t; return [0, 1].map(k => u * u * u * P[0][k] + 3 * u * u * t * P[1][k] + 3 * u * t * t * P[2][k] + t * t * t * P[3][k]); };
    const DUR = 2.4;
    const limb = `M${f1(P[0][0])} ${f1(P[0][1])}C${P.slice(1).map(p => `${f1(p[0])} ${f1(p[1])}`).join(' ')}`;
    let markup = `<g stroke-linecap="round" fill="none"><path class="ut-grow-path" pathLength="1" style="--dur:${DUR}s;--d:0s" d="${limb}" stroke="${wood}" stroke-width="4.2"/>`;
    // A thinner second stroke on top so the limb tapers toward its tip.
    markup += `<path class="ut-grow-path" pathLength="1" style="--dur:${DUR}s;--d:0s" d="${limb}" stroke="${wood1}" stroke-width="2" opacity=".55"/>`;
    const spots = [];
    // Short twigs, alternating up and down, each ending in a cluster.
    // lush (mai): more twigs, some forking once, so the branch looks full.
    const twigs = lush
      ? [[.1, 1, .7], [.18, -1, 1], [.28, 1, .9], [.36, -1, 1.1], [.46, 1, .85], [.54, -1, 1], [.63, 1, .8], [.72, -1, .9], [.8, 1, .7], [.9, -1, .65]]
      : [[.2, -1, .9], [.38, 1, .8], [.55, -1, 1], [.72, 1, .75], [.86, -1, .7]];
    twigs.forEach(([t, side, k], ti) => {
      const [x, y] = at(t), [x2, y2] = at(Math.min(1, t + .02));
      const ang = Math.atan2(y2 - y, x2 - x) + side * (.75 + rnd() * .3);
      let L = (16 + rnd() * 8) * k;
      let ex = x + Math.cos(ang) * L, ey = y + Math.sin(ang) * L;
      ey = Math.max(top, Math.min(G - 6, ey));
      const mx = (x + ex) / 2 + side * 3, my = (y + ey) / 2 - 2;
      markup += `<path class="ut-grow-path" pathLength="1" style="--dur:.7s;--d:${f1(DUR * t)}s" d="M${f1(x)} ${f1(y)}Q${f1(mx)} ${f1(my)} ${f1(ex)} ${f1(ey)}" stroke="${wood1}" stroke-width="1.6"/>`;
      spots.push([ex, ey, DUR * t + .5]);
      if (lush) {
        // Lush wood only (not more flowers): every twig forks once, and the fork splits again
        // into two little twiglets. Blossoms stay on every other twig tip, like the plain branch.
        if (ti % 2) spots.pop();
        const fa = ang - side * .7, fl = L * .55, fx2 = Math.max(endX, mx + Math.cos(fa) * fl), fy2 = Math.max(top, Math.min(G - 6, my + Math.sin(fa) * fl));
        markup += `<path class="ut-grow-path" pathLength="1" style="--dur:.5s;--d:${f1(DUR * t + .3)}s" d="M${f1(mx)} ${f1(my)}L${f1(fx2)} ${f1(fy2)}" stroke="${wood1}" stroke-width="1.1"/>`;
        [-.5, .45].forEach(da => {
          const ga = fa + da, gl = fl * (.45 + rnd() * .2), gx = Math.max(endX, fx2 + Math.cos(ga) * gl), gy = Math.max(top, Math.min(G - 5, fy2 + Math.sin(ga) * gl));
          markup += `<path class="ut-grow-path" pathLength="1" style="--dur:.4s;--d:${f1(DUR * t + .6)}s" d="M${f1(fx2)} ${f1(fy2)}L${f1(gx)} ${f1(gy)}" stroke="${wood1}" stroke-width=".7"/>`;
        });
        // and a short twiglet on the far end of the twig itself
        const ha = ang + side * .5, hl = L * .35, hx = ex + Math.cos(ha) * hl, hy = Math.max(top, Math.min(G - 5, ey + Math.sin(ha) * hl));
        markup += `<path class="ut-grow-path" pathLength="1" style="--dur:.4s;--d:${f1(DUR * t + .7)}s" d="M${f1(ex)} ${f1(ey)}L${f1(hx)} ${f1(hy)}" stroke="${wood1}" stroke-width=".7"/>`;
      }
    });
    // Blossoms sitting straight on the limb too, and one at its tip.
    [.12, .3, .47, .64, .8].forEach(t => { const [x, y] = at(t); spots.push([x, y - 2, DUR * t]); });
    spots.push([...at(1), DUR]);
    markup += '</g>';
    const flowers = [];
    let last = 0;
    const budsAt = DUR + .2;
    spots.forEach(([x, y, t0], i) => {
      const r = rnd(), size = r < .3 ? 1 : r < .72 ? 2 : 3;
      for (let k = 0; k < size; k++) {
        const a = rnd() * Math.PI * 2, d = k ? 7 + rnd() * 2 : 0;
        const fx_ = x + Math.cos(a) * d, fy = Math.max(top, Math.min(G - 4, y + Math.sin(a) * d));
        const sz = (.8 + rnd() * .35) * scale * (k ? .85 : 1);
        const tb = budsAt + t0 * .4 + k * .15, opens = (i + k) % 5 !== 4, tf = tb + 1.4 + rnd() * .5;
        markup += `<g transform="translate(${f1(fx_)} ${f1(fy)}) rotate(${Math.round(rnd() * 360)}) scale(${f1(sz)})">`
          + `<g class="ut-bud${opens ? ' ut-opens' : ''}" style="--d:${f1(tb)}s;--o2:${opens ? f1(tf) : 999}s">${bud ? bud() : MAI_BUD()}</g>`;
        if (opens) { markup += `<g class="ut-bloom" style="--d:${f1(tf)}s">${bloom ? bloom() : MAI_FLOWER()}</g>`; flowers.push([fx_, fy]); last = Math.max(last, tf + .9); }
        markup += '</g>';
      }
      if (i % 3 === 1) markup += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${Math.round(rnd() * 360)}) scale(${f1(scale)})"><g class="ut-bud" style="--d:${f1(budsAt + .3)}s;--o2:999s">${sprig ? sprig() : SPRIG('#8fcf3c', '#c0eb75')}</g></g>`;
    });
    return { markup, flowers, fallAt: last + .8 };
  }

  // Phones: the same kind of tree as on computers (long limbs with many fine twigs), but sized for
  // a narrow header: it grows from the right edge (drawn mirrored) toward the page title, with
  // fewer, flatter side branches so it stays a branch instead of a tangle. endX = left end.
  // Anything past the title is cut off with a soft fade, so the title always stays readable.
  let phoneN = 0;
  function phoneTree({ W, G, endX, seedN, ...opts }) {
    const room = W - endX;
    const t = maiTree({ x0: -10, y0: G * .42, len: room * .86, top: 3, bottom: G - 5, scale: .62, seedN,
      kids: [5, 3, 2], spread: .7, ...MAI_BLOOM.phone, ...opts });
    const id = 'ut-ph' + (++phoneN);
    t.markup = `<defs><linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="${f1(room - 18)}" x2="${f1(room)}" y1="0" y2="0"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`
      + `<mask id="${id}" maskUnits="userSpaceOnUse" x="-20" y="-20" width="${f1(room + 20)}" height="${f1(G + 60)}"><rect x="-20" y="-20" width="${f1(room + 20)}" height="${f1(G + 60)}" fill="url(#${id}g)"/></mask></defs>`
      + `<g mask="url(#${id})">${t.markup}</g>`;
    t.flowers = t.flowers.filter(([x]) => x < room - 14);
    return t;
  }

  // Particles that fall (snow, petals) or rise (bubbles).
  function particles(layer, count, make, { rise = false, min = 10, max = 18, fresh = false } = {}) {
    if (still()) return;
    const n = narrow() ? Math.ceil(count / 2) : count;
    for (let i = 0; i < n; i++) {
      const p = html('div', 'ut-fall' + (rise ? ' ut-rise' : ''));
      p.style.cssText = `--x:${f1(rand(-2, 100))}%;--fd:${f1(rand(min, max))}s;--d:${f1(fresh ? rand(0, max * .7) : -rand(0, max))}s;--dx:${f1(rand(-80, 80))}px;--r:${f1(rand(-300, 300))}deg;--dd:${f1(rand(2.4, 4.5))}s`;
      p.appendChild(html('span', '', make(i)));
      layer.appendChild(p);
    }
  }

  // Fly an element along waypoints [x, y, scaleX, rotate?] then remove it.
  function fly(markup, cls, points, duration, easing = 'ease-in-out', behind = false) {
    const el = html('div', 'ut-actor ut-abs ' + cls, markup);
    (behind ? fx.back : fx.layer).appendChild(el);
    const frames = points.map(([x, y, s = 1, r = 0], i) => ({
      transform: `translate(${f1(x)}px, ${f1(y)}px) scaleX(${s}) rotate(${r}deg)`, offset: i / (points.length - 1)
    }));
    el.animate(frames, { duration, easing, fill: 'both' }).onfinish = () => el.remove();
    return el;
  }

  // Catmull-Rom through the points, sampled so that motion along it is smooth and steady.
  function spline(pts, per = 8) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      for (let k = 0; k < per; k++) {
        const t = k / per, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(j => .5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    out.push(pts[pts.length - 1].slice(0, 2));
    return out;
  }
  // Move an element along a smooth path (constant speed); turn = face the direction of travel.
  function glide(el, pts, ms, { easing = 'ease-in-out', turn = false, dx = 0, dy = 0 } = {}) {
    const p = spline(pts), dist = [0];
    for (let i = 1; i < p.length; i++) dist.push(dist[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const total = dist[dist.length - 1] || 1;
    const frames = p.map(([x, y], i) => {
      let rot = '';
      if (turn) {
        const q = p[Math.min(i + 1, p.length - 1)], o = p[Math.max(i - 1, 0)];
        rot = ` rotate(${f1(Math.atan2(q[1] - o[1], q[0] - o[0]) * 180 / Math.PI)}deg)`;
      }
      return { transform: `translate(${f1(x - dx)}px, ${f1(y - dy)}px)${rot}`, offset: Math.min(1, dist[i] / total) };
    });
    return el.animate(frames, { duration: ms, easing, fill: 'forwards' });
  }
  // Header geometry for the header stories: G = bottom edge of the header,
  // L..R = the free stretch between the page title and the buttons on the right.
  function hdr(r) {
    let textR = 0;
    for (const id of ['topbar-title', 'topbar-breadcrumb']) {
      const n = document.getElementById(id);
      if (!n || !n.textContent.trim()) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const b = rg.getBoundingClientRect();
      if (b.width) textR = Math.max(textR, b.right);
    }
    const right = document.getElementById('topbar-right')?.getBoundingClientRect();
    const L = Math.max(r.mainLeft + (narrow() ? 120 : 190), textR + 24);
    const R = right && right.width > 4 ? right.left - 16 : r.W - 16;
    return { L, R: Math.max(R, L + 120), G: r.topBottom };
  }
  // Everything in a header story is clipped to the header bar's own left and right edges
  // (nothing spills into the menu column); low = how far below the header's bottom edge it may reach.
  let stageN = 0;
  // The buttons on the right of the header stay on top: their shapes are cut out of the
  // decoration, so branches and blossoms look like they pass behind them.
  function buttonHoles() {
    let holes = '';
    document.querySelectorAll('#topbar-right > *').forEach(el => {
      const b = el.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) return;
      const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, pad = 2;
      holes += `<rect x="${f1(b.left - pad)}" y="${f1(b.top - pad)}" width="${f1(b.width + pad * 2)}" height="${f1(b.height + pad * 2)}" rx="${f1(Math.min(rad + pad, (b.height + pad * 2) / 2))}" fill="#000"/>`;
    });
    return holes;
  }
  const stage = (r, inner, extra = 40, low = extra) => {
    const id = 'ut-stage-clip' + (++stageN), x = r.topLeft || r.mainLeft;
    const holes = buttonHoles(), H = r.topBottom + 80 + low;
    const mask = holes ? `<mask id="${id}m" maskUnits="userSpaceOnUse" x="${f1(x)}" y="-80" width="${f1(r.W - x)}" height="${f1(H)}"><rect x="${f1(x)}" y="-80" width="${f1(r.W - x)}" height="${f1(H)}" fill="#fff"/>${holes}</mask>` : '';
    return html('div', 'ut-abs', svg(r.W, r.topBottom + extra, `<defs><clipPath id="${id}"><rect x="${f1(x)}" y="-80" width="${f1(r.W - x)}" height="${f1(H)}"/></clipPath>${mask}</defs><g clip-path="url(#${id})"${holes ? ` mask="url(#${id}m)"` : ''}>${inner}</g>`));
  };
  // A one-shot entrance (see .ut-in in the CSS): k = keyframes, d = delay (s), dur = length (s).
  const anim = (k, d, dur, more = '') => `class="ut-in" style="--k:${k};--d:${f1(d)}s;--dur:${dur}s;${more}"`;
  const BAT_DEFS = '<defs><radialGradient id="ut-bat-b" cx=".45" cy=".35" r=".7"><stop offset="0" stop-color="#55457a"/><stop offset="1" stop-color="#241a38"/></radialGradient></defs>';
  const BAT_WING = `<path d="M28.5 18.5C25 13 18 9.5 9 9.8 5 10 2 12 .8 15.2c2.6-.8 5 .2 6 2.8 2-1.6 4.8-1.4 6.4.8 1.8-1.4 4.6-1.2 6.2.8 1.8-1 4.6-.6 9.1-1.1z" fill="#3b2d55" stroke="#1d1530" stroke-width=".6"/>
    <path d="M28 18.6 9 10M27.6 19 6.8 18M27.8 19.4 13.2 18.8M27.8 19.6l-8.4 0" stroke="#1d1530" stroke-width=".6" fill="none" opacity=".9"/><path d="M27 17 10.4 11" stroke="#6b5a93" stroke-width=".5" opacity=".7"/>`;
  const BAT_HEAD = (y) => `<path d="M27.6 ${y - 2}l-1-6.5 3.8 4zM36.4 ${y - 2}l1-6.5-3.8 4z" fill="#2b2140"/><path d="M27.9 ${y - 3}l-.5-3.4 1.9 2.2zM36.1 ${y - 3}l.5-3.4-1.9 2.2z" fill="#c77d9a"/>
    <circle cx="32" cy="${y}" r="4.6" fill="#2b2140"/>
    <g class="ut-blink" style="transform-origin:32px ${y - .2}px"><circle cx="30.2" cy="${y - .2}" r="1.35" fill="#ffd166"/><circle cx="33.8" cy="${y - .2}" r="1.35" fill="#ffd166"/><circle cx="30.4" cy="${y - .1}" r=".55" fill="#1a1022"/><circle cx="34" cy="${y - .1}" r=".55" fill="#1a1022"/></g>
    <path d="M31 ${y + 2.2}l.4 1.1.4-1.1zM32.2 ${y + 2.2}l.4 1.1.4-1.1z" fill="#fff"/>`;
  // Bats and gulls: wings hinge at the shoulders and beat up and down; the body does not tilt.
  const BAT_K = 46 / 64;
  const BAT_FLY = `<g class="ut-wl">${BAT_WING}</g><g class="ut-wr"><g transform="translate(64 0) scale(-1 1)">${BAT_WING}</g></g>
    <g class="ut-bbody"><ellipse cx="32" cy="22.5" rx="5.6" ry="7.6" fill="url(#ut-bat-b)"/><ellipse cx="32" cy="24" rx="3" ry="4.6" fill="#5a4a80" opacity=".7"/>${BAT_HEAD(16.4)}</g>`;
  const BAT_PERCH = `<path d="M26.4 20.5C21.5 23 21 30.5 25 35.2l4-1.6C26.8 30 26.4 25.4 26.4 20.5zM37.6 20.5C42.5 23 43 30.5 39 35.2l-4-1.6C37.2 30 37.6 25.4 37.6 20.5z" fill="#3b2d55" stroke="#1d1530" stroke-width=".6"/>
    <path d="M24.4 25.6l2.4 1M24.2 29.6l2.8.4M39.6 25.6l-2.4 1M39.8 29.6l-2.8.4" stroke="#1d1530" stroke-width=".6"/>
    <ellipse cx="32" cy="26.6" rx="6" ry="8.2" fill="url(#ut-bat-b)"/><ellipse cx="32" cy="28.2" rx="3.3" ry="5" fill="#5a4a80" opacity=".7"/>
    <path d="M29.2 33.4h2.2l.6 2.1h-3.4zM32.6 33.4h2.2l.6 2.1h-3.4z" fill="#2b2140"/>
    <g class="ut-ears">${BAT_HEAD(19.6)}</g>`;
  const GULL_WING = `<path d="M29 20C25 13 15 9 4 12c3 1 4 2 4 3 4-1 9 0 14 5z" fill="#fff" stroke="#868e96" stroke-width="1"/><path d="M4 12c3 1 4 2 4 3-.8-2.2-1.2-3.4-.8-4.6z" fill="#343a40"/><path d="M27 18C23 14 17 12 11 12.4" stroke="#ced4da" stroke-width=".8" fill="none"/>`;
  const GULL = `<g class="ut-wl">${GULL_WING}</g><g class="ut-wr"><g transform="translate(64 0) scale(-1 1)">${GULL_WING}</g></g>
    <g class="ut-bbody"><ellipse cx="32" cy="21.5" rx="4.2" ry="5.6" fill="#fff" stroke="#868e96" stroke-width=".9"/><circle cx="32" cy="16.6" r="3.2" fill="#fff" stroke="#868e96" stroke-width=".9"/>
    <path d="M30.8 17.8l1.2 2.8 1.2-2.8z" fill="#fab005"/><circle cx="32.4" cy="19.6" r=".4" fill="#e03131"/><circle cx="30.9" cy="16.1" r=".55" fill="#212529"/><circle cx="33.1" cy="16.1" r=".55" fill="#212529"/>
    <path d="M30.6 26.8l-1 2M33.4 26.8l1 2" stroke="#fab005" stroke-width=".8"/></g>`;
  // A robin, side view, facing left; feet at (15, 22).
  const ROBIN = `<path d="M21 13.5l8-2.6-1.4 5.6z" fill="#5c4637"/><ellipse cx="16" cy="14.2" rx="8" ry="6" fill="#7a6152"/>
    <path d="M8.6 11.6c-.4 5.4 4 8.6 9.4 7.6-5.4-1.2-7.2-4.2-6-8.4z" fill="#f76707"/><path d="M11 15c2 2.4 4.6 3.2 7 3" stroke="#ffa94d" stroke-width=".8" fill="none"/>
    <circle cx="10" cy="9" r="4.4" fill="#7a6152"/><path d="M7.4 9.2c.2 2.4 2 3.8 4.2 3.6-2.2-1-2.9-2.5-2.5-4.2z" fill="#f76707"/>
    <path d="M6 8.4 2.6 9.6l3.4.9z" fill="#f59f00"/><circle cx="8.8" cy="8.2" r="1" fill="#111"/><circle cx="8.5" cy="7.9" r=".35" fill="#fff"/>
    <g class="ut-rwing"><path d="M13.4 12c3.2-2.4 8.6-2.2 10.6 1-3.2 3.2-7.6 3.2-10.6 1z" fill="#5c4637"/><path d="M16 12.6c2 .2 4 .8 6 .8M15.6 13.8c2 .4 4 .6 6 .2" stroke="#8d7262" stroke-width=".5" fill="none"/></g>
    <path d="M14 19.6v2.6l-1 .6M17 19.6v2.6l-1 .6" stroke="#6b4a2b" stroke-width=".8" fill="none"/>`;
  // How sparse the blossoms are, separately for computers and phones (gap = min px between flowers,
  // most = max number of clusters, each 1-3 flowers). Tune these two lines to make the trees fuller or emptier.
  const MAI_BLOOM = { desk: { gap: 40, most: 34 }, phone: { gap: 26, most: 11 } };
  const SAKURA_BLOOM = { desk: { gap: 38, most: 36 }, phone: { gap: 22, most: 9 } };
  // Mai blossom: notched petals shading from deep gold at the heart to pale yellow, with stamens.
  const MAI_DEFS = '<defs><radialGradient id="ut-mai-p" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="10.6"><stop offset="0" stop-color="#f08c00"/><stop offset=".32" stop-color="#fcc419"/><stop offset=".78" stop-color="#ffe066"/><stop offset="1" stop-color="#fff3bf"/></radialGradient>'
    + '<radialGradient id="ut-sk-p" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="9.4"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#ffe3ec"/><stop offset="1" stop-color="#ff9fc0"/></radialGradient></defs>';
  const stamens = (n, len, line, tip) => {
    let g = `<g stroke="${line}" stroke-width=".45">`, t = `<g fill="${tip}">`;
    for (let i = 0; i < n; i++) { const a = i * 360 / n + 12, rad = a * Math.PI / 180; g += `<path transform="rotate(${f1(a)})" d="M0 0V-${len}"/>`; t += `<circle cx="${f1(Math.sin(rad) * (len + .3))}" cy="${f1(-Math.cos(rad) * (len + .3))}" r=".6"/>`; }
    return g + '</g>' + t + '</g>';
  };
  const MAI_FLOWER = () => [0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a})" d="M0 0C-4.2-1.4-5.8-8.2-1.8-10.4Q0-9.2 1.8-10.4C5.8-8.2 4.2-1.4 0 0z" fill="url(#ut-mai-p)" stroke="#e09c00" stroke-width=".5"/>`).join('')
    + stamens(9, 4.8, '#d9480f', '#a61e4d') + '<circle r="1.7" fill="#f08c00"/>';
  const MAI_BUD = () => '<path d="M0 1.2C-3 .4-3.2-4.2 0-7 3.2-4.2 3 .4 0 1.2z" fill="#ffd43b" stroke="#d99a00" stroke-width=".5"/><path d="M0 1.4C-2.8 1-3.4-2.4-2.2-3.6-1.2-2 1.2-2 2.2-3.6 3.4-2.4 2.8 1 0 1.4z" fill="#8a9a3a" stroke="#5c6b1f" stroke-width=".5"/>';
  const SPRIG = (a = '#94d82d', b = '#a9e34b') => `<path d="M0 0C-1-3-5-5.4-7.4-4.2-6.4-1 -3 .2 0 0z" fill="${a}" stroke="#5c940d" stroke-width=".4"/><path d="M0 0C1-3 5-5.4 7.4-4.2 6.4-1 3 .2 0 0z" fill="${b}" stroke="#5c940d" stroke-width=".4"/><path d="M0 0l-5-3.4M0 0l5-3.4" stroke="#5c940d" stroke-width=".35"/>`;
  const SAKURA_FLOWER = () => [0, 72, 144, 216, 288].map(a => `<g transform="rotate(${a})"><path d="M0 0C-3.8-1.2-5.6-6.6-2.7-9.4L0-8 2.7-9.4C5.6-6.6 3.8-1.2 0 0z" fill="url(#ut-sk-p)" stroke="#f3a3bd" stroke-width=".45"/><path d="M0-1.2V-4.6" stroke="#e64980" stroke-width=".5" opacity=".55"/></g>`).join('')
    + stamens(10, 3.6, '#f783ac', '#f59f00') + '<circle r="1.2" fill="#f06595"/>';
  const SAKURA_BUD = () => '<path d="M0 1C-2.6.4-3-3.4 0-6.4 3-3.4 2.6.4 0 1z" fill="#f783ac" stroke="#d6336c" stroke-width=".5"/><path d="M0 1.2C-2.4 1-3-1.8-2-3-1-1.6 1-1.6 2-3 3-1.8 2.4 1 0 1.2z" fill="#8c3a4a"/>';
  const PK_LEAF = '<path d="M0 0C-2-2-7-3-9-7-7-7-6-8-7-11-4-10-3-12-2-15 0-13 1-13 2-15 3-12 4-10 7-11 6-8 7-7 9-7 7-3 2-2 0 0z" fill="#5f9234" stroke="#3f6420" stroke-width=".7"/>'
    + '<path d="M0 0C-2-2-7-3-9-7-7-7-6-8-7-11-4-10-3-12-2-15 0-13 0-6 0 0z" fill="#86b84e" opacity=".55"/><path d="M0-1V-13M0-5l-6-3M0-5l6-3M0-9l-4-3M0-9l4-3" stroke="#3f6420" stroke-width=".55" fill="none"/>';

  const SCENES = {
    halloween(layer) {
      // Story: dirt mound -> sprout -> vine -> a green pumpkin swells and ripens -> the vine withers ->
      // a face is carved -> a candle lights it from inside -> candles appear -> a bat lands on top.
      const T = { mound: .2, sprout: 1, vine: 2.2, fruit: 5.4, wither: 9.6, carve: 11.2, light: 12.8, candles: 13.6, bat: 16.2 };
      const hw = { perch: null, h: null, px: 0 };
      placed((box, r) => {
        const h = hdr(r), G = h.G, n = narrow(), s = Math.min(n ? .9 : 1.05, (G - 14) / 46);
        const px = h.L + (h.R - h.L) * (n ? .55 : .5), base = G - 1;
        seed = 7;
        const span = Math.max(40, Math.min(n ? 110 : 230, (h.R - h.L) / 2 - 10));
        let vines = '', leaves = '';
        [-1, 1].forEach(dir => {
          let d = `M${f1(px)} ${f1(base - 4)}`;
          const pts = [];
          for (let a = 8; a <= span; a += 8) {
            const x = px + dir * a, y = base - 5 - 3.2 * Math.sin(a / 19 + dir) - 1.5 * Math.sin(a / 7);
            d += `L${f1(x)} ${f1(y)}`; pts.push([x, y, a]);
          }
          vines += `<path class="ut-grow-path" pathLength="1" style="--dur:3.4s;--d:${T.vine}s" d="${d}" stroke="#4f7a2a" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
          pts.forEach(([x, y, a], i) => {
            if (i % 3 !== 1) return;
            const t = T.vine + 3.4 * a / span, up = -1;
            const rot = up < 0 ? (dir > 0 ? 20 : -20) : 180 + (dir > 0 ? -25 : 25);
            leaves += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot}) scale(${f1((.55 + rnd() * .3) * s)})"><g class="ut-leaf-drop" style="--w:${f1(T.wither + rnd() * 1.2)}s"><g class="ut-pop" style="--d:${f1(t)}s;--o:50% 100%">${PK_LEAF}</g></g></g>`;
            if (i % 6 === 4) leaves += `<g transform="translate(${f1(x)} ${f1(y)}) scale(${dir} 1)"><path class="ut-grow-path" pathLength="1" style="--dur:1s;--d:${f1(t + .2)}s" d="M0 0c5-6 11-4 10 1-1 4-6 3-5 0" stroke="#4f7a2a" stroke-width="1.1" fill="none"/></g>`;
          });
        });
        const mound = `<g class="ut-pop" style="--d:${T.mound}s;--o:50% 100%"><path d="M${f1(px - 30 * s)} ${f1(base)}C${f1(px - 22 * s)} ${f1(base - 11 * s)} ${f1(px + 22 * s)} ${f1(base - 11 * s)} ${f1(px + 30 * s)} ${f1(base)}z" fill="#5b3a1e" stroke="#3a240f" stroke-width="1"/>
          ${[[-14, -3], [-4, -6], [9, -4], [18, -2]].map(([dx, dy]) => `<circle cx="${f1(px + dx * s)}" cy="${f1(base + dy * s)}" r="1.3" fill="#8a5a2e"/>`).join('')}</g>`;
        const sprout = `<path class="ut-grow-path" pathLength="1" style="--dur:.9s;--d:${T.sprout}s" d="M${f1(px)} ${f1(base - 6)}c-1-5 2-9 0-15" stroke="#5c8f2f" stroke-width="2" fill="none" stroke-linecap="round"/>
          <g transform="translate(${f1(px)} ${f1(base - 21)})"><path class="ut-pop" style="--d:${T.sprout + .8}s;--o:100% 100%" d="M0 0C-3-5-9-6-11-2-8 1-3 1 0 0z" fill="#7cb342" stroke="#4a7a22" stroke-width=".6"/><path class="ut-pop" style="--d:${T.sprout + 1}s;--o:0 100%" d="M0 0C3-5 9-6 11-2 8 1 3 1 0 0z" fill="#7cb342" stroke="#4a7a22" stroke-width=".6"/></g>`;
        const k = 1.9 * s, top = base - 21.5 * k;
        // Five lobes, each shaded round, with rib lines and a soft highlight.
        const body = (g, st, rib) => `<g stroke="${st}" stroke-width=".7" fill="url(#${g})"><ellipse cx="5.4" cy="13.8" rx="4.6" ry="7.2"/><ellipse cx="18.6" cy="13.8" rx="4.6" ry="7.2"/><ellipse cx="8.6" cy="13.6" rx="5.2" ry="8"/><ellipse cx="15.4" cy="13.6" rx="5.2" ry="8"/><ellipse cx="12" cy="13.5" rx="5.4" ry="8.5"/></g>
          <path d="M9.4 6.4C8 10 8 17 9.4 21.3M14.6 6.4C16 10 16 17 14.6 21.3M4.6 8C3.6 11 3.6 17 4.6 20M19.4 8c1 3 1 9 0 12" stroke="${rib}" stroke-width=".55" fill="none" opacity=".55"/><ellipse cx="8.4" cy="9.8" rx="1.5" ry="2.8" fill="#fff" opacity=".22" transform="rotate(-18 8.4 9.8)"/>`;
        const eyeL = 'M7.5 11l2.4-2.6 1 3.2z', eyeR = 'M16.5 11l-2.4-2.6-1 3.2z', mouth = 'M6.8 15.2l2 1.8 1.6-1.3 1.6 1.4 1.6-1.4 1.6 1.3 2-1.8-1.3 3.6H8.1z';
        const pumpkin = `<g transform="translate(${f1(px - 12 * k)} ${f1(top)}) scale(${f1(k)})">
            <circle class="ut-glow-lit" style="--d:${T.light}s" cx="12" cy="14" r="16" fill="url(#ut-pk-glow)"/>
            <g ${anim('ut-k-swell', T.fruit, 3.6, '--o:50% 100%;--e:cubic-bezier(.3,.7,.4,1)')}>
              ${body('ut-pk-g', '#3f6420', '#2f5418')}
              <g ${anim('ut-k-fade', T.fruit + 1.6, 2.2)}>${body('ut-pk-o', '#8a3d0c', '#a8480c')}</g>
              <path d="M10.8 5.8C10.6 3.4 11.4 1.4 13.4.2l1.2 1C13 2.4 12.8 4 13.4 5.8z" fill="#6b7f2e" stroke="#3d531b" stroke-width=".5"/><path d="M13.8 1.2c2-.6 3.6.4 3.4 2-.2 1.2-1.6 1.4-1.8.4" stroke="#5d7a2c" stroke-width=".55" fill="none"/>
              <path d="M11 4.6C8.6 3 6.2 3.8 5.4 5.6 7.6 6.4 9.8 6 11 4.6z" fill="#6a9a3a" stroke="#3f6420" stroke-width=".4"/><path d="M10.6 4.8 6.6 5.4" stroke="#3f6420" stroke-width=".3"/>
              <g fill="#3a1606"><path class="ut-pop" style="--d:${T.carve}s" d="${eyeL}"/><path class="ut-pop" style="--d:${T.carve + .45}s" d="${eyeR}"/><path class="ut-pop" style="--d:${T.carve + .9}s" d="${mouth}"/></g>
              <g class="ut-glow-lit ut-pumpkin-face" style="--d:${T.light}s"><path d="${eyeL}"/><path d="${eyeR}"/><path d="${mouth}"/></g>
            </g></g>`;
        const candle = (cx, hg, d) => `<g transform="translate(${f1(cx)} ${f1(base - 2)})"><g class="ut-pop" style="--d:${f1(d)}s;--o:50% 100%"><rect x="-3.2" y="${f1(-hg)}" width="6.4" height="${f1(hg)}" rx="1.2" fill="#f4ecd8" stroke="#b9a782" stroke-width=".7"/><path d="M-3.2 ${f1(-hg + 1.5)}c1 3 2 3 2 0 0 4 2 4 2 1" fill="none" stroke="#d8ccb0" stroke-width=".8"/><line x1="0" y1="${f1(-hg)}" x2="0" y2="${f1(-hg - 2.5)}" stroke="#333" stroke-width=".8"/></g>
          <g transform="translate(0 ${f1(-hg - 2.5)})"><circle class="ut-glow-lit" style="--d:${f1(d + .6)}s" r="8" cy="-4" fill="url(#ut-pk-glow)"/><g class="ut-pop" style="--d:${f1(d + .6)}s;--o:50% 100%"><g class="ut-flame"><path d="M0 0C-3-2-2.6-6 0-10 2.6-6 3-2 0 0z" fill="#ffb02e"/><path d="M0-1C-1.4-2-1.2-4 0-6 1.2-4 1.4-2 0-1z" fill="#fff3b0"/></g></g></g></g>`;
        const candles = candle(px - 32 * s, 16 * s, T.candles) + candle(px - 43 * s, 10 * s, T.candles + .5) + candle(px + 32 * s, 13 * s, T.candles + 1);
        hw.perch = [px + 5 * s, top + 5.4 * k]; hw.h = h; hw.px = px;
        const perched = still() ? `<g transform="translate(${f1(hw.perch[0] - 32 * BAT_K)} ${f1(hw.perch[1] - 35.5 * BAT_K)}) scale(${BAT_K})" class="ut-bat">${BAT_PERCH}</g>` : '';
        box.appendChild(stage(r, `${BAT_DEFS}<defs><radialGradient id="ut-pk-o" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#ffc070"/><stop offset=".55" stop-color="#f7852a"/><stop offset="1" stop-color="#c4520c"/></radialGradient>
          <radialGradient id="ut-pk-g" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#c8e08c"/><stop offset=".55" stop-color="#8bbd4f"/><stop offset="1" stop-color="#4f7a2a"/></radialGradient>
          <radialGradient id="ut-pk-glow"><stop offset="0" stop-color="#ffb347" stop-opacity=".6"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs>
          <g class="ut-wither" style="--w:${T.wither}s">${vines}${leaves}</g>${mound}<g class="ut-fade-out" style="--d:${T.fruit + 1.2}s;--dur:1.2s">${sprout}</g>${pumpkin}${candles}${perched}`));
      });
      // Behind the content: the corner web with its spider.
      placed((box, r) => {
        const web = html('div', 'ut-abs ut-web', svg(130, 130, `<g stroke="var(--ut-web)" stroke-width=".9" fill="none">
          ${[0, 18, 36, 54, 72, 90].map(a => { const t = (180 + a) * Math.PI / 180; return `<path d="M130 0L${f1(130 + 130 * Math.cos(t))} ${f1(-130 * Math.sin(t))}"/>`; }).join('')}
          ${[28, 52, 78, 104].map(rr => `<path d="${[0, 18, 36, 54, 72, 90].map((a, i) => { const t = (180 + a) * Math.PI / 180; return (i ? 'Q' + f1(130 + rr * .78 * Math.cos(t - .16)) + ' ' + f1(-rr * .78 * Math.sin(t - .16)) + ' ' : 'M') + f1(130 + rr * Math.cos(t)) + ' ' + f1(-rr * Math.sin(t)); }).join(' ')}"/>`).join('')}
          </g><g transform="translate(92 34)"><line class="ut-spider-thread" x1="0" y1="0" x2="0" y2="96" stroke="var(--ut-web)" stroke-width=".8" style="--dropn:96"/>
          <g class="ut-spider-drop" style="--drop:96px"><g fill="#2b2140"><ellipse cx="0" cy="3" rx="4.5" ry="5.5"/><circle cx="0" cy="-3" r="3"/></g>
          <g stroke="#2b2140" stroke-width="1.1" fill="none" stroke-linecap="round"><path d="M-3 1l-6-4-2-4M-3 3l-7 0-2 3M-3 5l-6 4-1 4M3 1l6-4 2-4M3 3l7 0 2 3M3 5l6 4 1 4"/></g>
          <circle cx="-1.2" cy="-3.4" r=".8" fill="#fff"/><circle cx="1.2" cy="-3.4" r=".8" fill="#fff"/></g></g>`, '', '0 0 130 130'));
        web.style.transform = `translate(${f1(r.W - 130)}px, ${f1(r.topBottom)}px)`;
        if (!narrow()) box.appendChild(web);
      }, true);
      if (still()) return;
      // The bat waits until the jack-o'-lantern is finished, then lands on it and stays.
      // Now and then it takes off, circles the header with clear wing beats, and comes back.
      const bat = html('div', 'ut-actor ut-abs ut-batbox', svg(64 * BAT_K, 40 * BAT_K, `${BAT_DEFS}<g class="ut-batfly">${BAT_FLY}</g><g class="ut-batperch">${BAT_PERCH}</g>`, 'ut-bat ut-bat2', '0 0 64 40'));
      const feet = ([x, y]) => [x - 32 * BAT_K, y - 35.5 * BAT_K];
      const sit = () => {
        if (!hw.perch) return;
        bat.dataset.mode = 'perch';
        const [x, y] = feet(hw.perch);
        bat.style.transform = `translate(${f1(x)}px, ${f1(y)}px)`;
      };
      fx.layoutFns.push(() => { if (bat.dataset.mode === 'perch') sit(); });
      const flight = (pts, ms) => {
        bat.dataset.mode = 'fly';
        const a = glide(bat, pts.map(feet), ms);
        a.onfinish = () => { a.cancel(); sit(); };
      };
      fx.timers.push(setTimeout(() => {
        if (!fx.layer || !hw.perch) return;
        fx.layer.appendChild(bat);
        const { W } = rects(), [qx, qy] = hw.perch, G = hw.h.G;
        flight([[W + 50, 14], [Math.min(W - 60, qx + 260), 10], [qx + 110, G - 30], [qx + 40, 8], [qx - 50, 16], [qx - 10, qy - 18], [qx, qy]], 5200);
        every(15000, 26000, () => {
          if (bat.dataset.mode !== 'perch') return;
          const [x, y] = hw.perch, h = hw.h, dir = Math.random() < .5 ? -1 : 1;
          const clampX = v => Math.max(h.L - 30, Math.min(h.R + 10, v));
          flight([[x, y], [x + dir * 10, y - 22], [clampX(x + dir * 120), 8], [clampX(x + dir * 260), h.G * .5], [clampX(x + dir * 170), 6],
            [clampX(x + dir * 40), 20], [clampX(x - dir * 60), 10], [x - dir * 14, y - 16], [x, y]], 7600);
        }, 14000);
      }, T.bat * 1000));
    },

    tet(layer) {
      const mai = { flowers: [], fallAt: 0 };
      placed((box, r) => {
        // Two lanterns hanging over the header's lower edge.
        [[.74, 1.15, 3.2], [.82, .95, 2.7]].forEach(([p, s, sd], i) => {
          if (narrow()) return;   // on phones the mai tree fills the header
          const x = r.mainLeft + (r.W - r.mainLeft) * p;
          const l = html('div', 'ut-abs ut-lantern-glow', `<div class="ut-lantern" style="--sd:${sd}s;--a:${3 + i}deg">${svg(40 * s, 70 * s, ART.lantern('l' + i), '', '0 0 40 70')}</div>`);
          l.style.transform = `translate(${f1(x)}px, ${f1(r.topBottom - 52 * s)}px)`;
          box.appendChild(l);
        });
        // A string of firecrackers in the narrow gap at the right edge of the page.
        if (!narrow()) {
          let crackers = '<line x1="12" y1="0" x2="12" y2="128" stroke="#a46d00" stroke-width="1.2"/>';
          for (let i = 0; i < 8; i++) {
            const y = 14 + i * 14, s = i % 2 ? 1 : -1;
            crackers += `<g transform="translate(12 ${y}) rotate(${s * 28})"><rect x="-2.5" y="-11" width="5" height="12" rx="1" fill="#d62828" stroke="#8f0c12" stroke-width=".6"/><rect x="-2.5" y="-11" width="5" height="2" fill="#f2b705"/></g>`;
          }
          crackers += '<g transform="translate(12 132)"><path d="M-6 0h12l-6 9z" fill="#f2b705"/><circle r="4" fill="#d62828" stroke="#f2b705"/></g>';
          const f = html('div', 'ut-abs', `<div class="ut-lantern" style="--sd:4s;--a:2deg">${svg(24, 144, crackers)}</div>`);
          f.style.transform = `translate(${f1(r.W - 30)}px, ${f1(r.topBottom - 4)}px)`;
          box.appendChild(f);
        }
        // The mai tree grows along the header: trunk -> side branches -> twigs -> buds -> flowers.
        const title = document.getElementById('topbar-title');
        let tr = null;
        if (title) { const rg = document.createRange(); rg.selectNodeContents(title); tr = rg.getBoundingClientRect(); }
        // Room for the longest page title, so switching pages never puts a title under the branches.
        const clearX = Math.max(r.mainLeft + (narrow() ? 120 : 190), tr && tr.width ? tr.right + 24 : 0);
        // On phones the logo and title fill the left, so the tree starts just after the title.
        const tree = narrow() ? phoneTree({ W: r.W, G: r.topBottom, endX: clearX - 16, seedN: 23 }) : maiTree({ x0: narrow() ? clearX - 16 : r.mainLeft - 12, y0: r.topBottom - 5, len: Math.min(760, (r.W - r.mainLeft) * (narrow() ? .9 : .56)),
          top: 4, bottom: r.topBottom - 4, clearX, clearY: r.topBottom - 14, scale: narrow() ? .7 : 1,
          // Blossom spacing per screen: phones get fewer, smaller-spaced flowers on a short branch.
          ...(narrow() ? MAI_BLOOM.phone : MAI_BLOOM.desk) });
        const holder = stage(r, MAI_DEFS + (narrow() ? `<g transform="translate(${r.W} 0) scale(-1 1)">${tree.markup}</g>` : tree.markup), 50);
        box.appendChild(holder);
        mai.flowers = narrow() ? tree.flowers.map(([x, y]) => [r.W - x, y]) : tree.flowers;
        mai.fallAt = tree.fallAt;
      });
      // Petals only start falling once the flowers are open, and they fall from the flowers.
      if (!still()) fx.timers.push(setTimeout(() => every(700, 1500, () => {
        const f = mai.flowers[Math.floor(Math.random() * mai.flowers.length)];
        if (!f) return;
        const dx = rand(-30, 90), drop = rand(160, 420);
        const el = fly(svg(10, 10, `<path transform="translate(5 5) rotate(${Math.round(rand(0, 360))})" d="M0 0C-3-1.5-3.6-5.6 0-6.4 3.6-5.6 3-1.5 0 0z" fill="#ffd23f" stroke="#e9a400" stroke-width=".4"/>`), 'ut-petal',
          [[f[0] - 5, f[1] - 5, 1, 0], [f[0] + dx * .3, f[1] + drop * .3, 1, 120], [f[0] + dx * .7 - 10, f[1] + drop * .65, 1, 230], [f[0] + dx, f[1] + drop, 1, 330]], rand(4200, 6500), 'ease-in');
        el.animate([{ opacity: 1 }, { opacity: 1, offset: .7 }, { opacity: 0 }], { duration: 4200, fill: 'forwards' });
      }, 0), mai.fallAt * 1000));
      // Now and then a lì xì envelope drifts up from the bottom.
      every(26000, 40000, () => {
        const { W, H } = rects(), x = rand(W * .35, W * .8);
        fly(svg(26, 34, '<rect x="1" y="1" width="24" height="32" rx="3" fill="#d62828" stroke="#8f0c12"/><path d="M1 9l12 8 12-8" fill="none" stroke="#f2b705" stroke-width="1.2"/><circle cx="13" cy="21" r="5" fill="#f2b705"/><text x="13" y="24" font-size="7" text-anchor="middle" fill="#b3141b" font-weight="700">福</text>'),
          'ut-lixi', [[x, H + 10, 1, -8], [x + 30, H * .6, 1, 8], [x - 10, H * .3, 1, -6], [x + 20, -60, 1, 10]], 9000, 'linear', true);
      }, 7000);
    },

    winter(layer) {
      // Story: a snow cloud drifts in -> snow falls from it and settles along the header -> icicles grow ->
      // a snowball rolls in, two more drop on top -> face, nose, arms, scarf, hat -> the snowman waves now and then.
      layer.style.color = 'var(--ut-flake)';
      const T = { cloud: 0, snow: 2.2, drift: 3, ice: 6, roll: 9, mid: 10.6, head: 11.4, face: 12.1, nose: 12.8, arms: 13.2, scarf: 13.8, hat: 14.4, done: 15.4 };
      const wn = { cloud: null };
      placed((box, r) => {
        const h = hdr(r), G = h.G, n = narrow(), s = Math.min(1, (G - 6) / 63), W = r.W, E = G;
        const sx = h.L + (h.R - h.L) * (n ? .66 : .56), base = G - 1;
        const cx = Math.max(h.L + 50, sx - 130 * s), cy = 8;
        wn.cloud = [cx, cy + 16 * s, 26 * s]; wn.base = E;
        // Snow settling along the bottom of the header, deeper around the snowman.
        const near = x => { const t = Math.max(0, 1 - Math.abs(x - sx) / (60 * s)); return t * t * (3 - 2 * t); };
        let d = '', back = '';
        for (let x = r.mainLeft; x <= W + 8; x += 6) {
          d += `${d ? 'L' : 'M'}${x} ${f1(E - 3 - 2.4 * Math.sin(x / 23) - 1.2 * Math.sin(x / 9) - 5 * near(x))}`;
          back = `L${x} ${f1(E + 2)}` + back;
        }
        d += back + 'z';
        const drift = `<g ${anim('ut-k-scaley', T.drift, 5, '--o:50% 100%;--e:ease-out')}><path d="${d}" fill="#fff" stroke="#cfe6f7" stroke-width="1"/></g>`;
        // Icicles hanging under the header, after the snow.
        seed = 23;
        let ice = '';
        for (let x = r.mainLeft + 14; x < W - 10; x += 18 + rnd() * 16) {
          const hh = 5 + rnd() * 11, w = 5 + rnd() * 5, dd = f1(T.ice + rnd() * 2.4);
          if (Math.abs(x - sx) < 34 * s) continue;
          ice += `<path class="ut-icicle" style="--d:${dd}s" d="M${f1(x - w / 2)} ${E}Q${f1(x)} ${E + 2} ${f1(x + w / 2)} ${E}L${f1(x + .6)} ${f1(E + hh)}Q${f1(x)} ${f1(E + hh + 1.5)} ${f1(x - .6)} ${f1(E + hh)}z" fill="url(#ut-ice)" stroke="#a9d4f2" stroke-width=".6"/>`;
          if (hh > 13 && rnd() > .5) ice += `<circle class="ut-drip" style="--d:${f1(T.ice + 3 + rnd() * 5)}s" cx="${f1(x)}" cy="${f1(E + hh + 3)}" r="1.6" fill="#9fd3f5"/>`;
        }
        // The cloud.
        const cloud = `<g ${anim('ut-k-slide', T.cloud, 2.4, `--rx:${f1(W - cx + 60)}px;--e:cubic-bezier(.2,.7,.3,1)`)}><g class="ut-drift-slow">
          <path transform="translate(${f1(cx)} ${cy}) scale(${s})" d="M-34 16C-42 16-42 4-32 4-31-4-20-6-15-1-12-9 4-10 8-2 13-7 26-5 26 4 36 3 38 16 30 16z" fill="url(#ut-cloud)" stroke="#cfe6f7" stroke-width="1.2"/>
          <path transform="translate(${f1(cx)} ${cy}) scale(${s})" d="M-22 2C-20-3-15-4-12-1M6-4c3-2 8-1 10 3" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></g></g>`;
        // The snowman, built piece by piece.
        const r1 = 13 * s, r2 = 9.6 * s, r3 = 7 * s;
        const y1 = base - 3 - r1, y2 = y1 - (r1 + r2) * .8, y3 = y2 - (r2 + r3) * .82;
        const ball = (cy2, rr) => `<circle cx="${f1(sx)}" cy="${f1(cy2)}" r="${f1(rr)}" fill="url(#ut-snowball)" stroke="#7fb1d8" stroke-width="1.3"/>
          <circle cx="${f1(sx - rr * .45)}" cy="${f1(cy2 + rr * .3)}" r="${f1(rr * .14)}" fill="#dcebf7"/><circle cx="${f1(sx + rr * .35)}" cy="${f1(cy2 - rr * .4)}" r="${f1(rr * .1)}" fill="#dcebf7"/><circle cx="${f1(sx + rr * .5)}" cy="${f1(cy2 + rr * .45)}" r="${f1(rr * .08)}" fill="#dcebf7"/>`;
        const dot = (x, y, rr, dl, c = '#17324a') => `<circle class="ut-pop" style="--d:${f1(dl)}s" cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="${c}"/>`;
        const man = `<g ${anim('ut-k-roll', T.roll, 1.6, `--rx:${f1(-Math.min(160, sx - h.L + 20))}px;--e:cubic-bezier(.2,.6,.3,1)`)}>${ball(y1, r1)}</g>
          <g ${anim('ut-k-drop', T.mid, .8, '--dy:-46px;--e:ease-in')}>${ball(y2, r2)}</g>
          <path class="ut-grow-path" pathLength="1" style="--dur:.6s;--d:${T.arms}s" d="M${f1(sx - r2 + 1)} ${f1(y2)}l${f1(-11 * s)} ${f1(-5 * s)}m${f1(4 * s)} ${f1(2 * s)}l${f1(-2 * s)} ${f1(-5 * s)}" stroke="#7a4b12" stroke-width="1.6" stroke-linecap="round" fill="none"/>
          <g class="ut-sm-arm" style="transform-origin:${f1(sx + r2 - 1)}px ${f1(y2)}px"><path class="ut-grow-path" pathLength="1" style="--dur:.6s;--d:${T.arms + .3}s" d="M${f1(sx + r2 - 1)} ${f1(y2)}l${f1(11 * s)} ${f1(-7 * s)}m${f1(-4 * s)} ${f1(2.6 * s)}l${f1(1 * s)} ${f1(-5 * s)}" stroke="#7a4b12" stroke-width="1.6" stroke-linecap="round" fill="none"/></g>
          ${dot(sx, y2 - r2 * .3, 1.2 * s, T.face + .5)}${dot(sx, y2 + r2 * .25, 1.2 * s, T.face + .6)}${dot(sx, y1 - r1 * .35, 1.3 * s, T.face + .7)}
          <g ${anim('ut-k-drop', T.head, .7, '--dy:-38px;--e:ease-in')}>${ball(y3, r3)}</g>
          <g class="ut-blink" style="transform-origin:${f1(sx)}px ${f1(y3 - r3 * .2)}px">${dot(sx - r3 * .35, y3 - r3 * .2, 1 * s, T.face)}${dot(sx + r3 * .35, y3 - r3 * .2, 1 * s, T.face + .15)}</g>
          <g class="ut-pop" style="--d:${T.nose}s;--o:0 50%"><path d="M${f1(sx)} ${f1(y3 + r3 * .1)}l${f1(8 * s)} ${f1(1.6 * s)}l${f1(-8 * s)} ${f1(1.6 * s)}z" fill="#f08c00"/><path d="M${f1(sx + 2.4 * s)} ${f1(y3 + r3 * .1 + .4)}v${f1(2.2 * s)}M${f1(sx + 4.6 * s)} ${f1(y3 + r3 * .1 + .9)}v${f1(1.3 * s)}" stroke="#c2570c" stroke-width=".5"/></g>
          <g fill="#ff8fab" opacity=".6">${dot(sx - r3 * .62, y3 + r3 * .3, 1.2 * s, T.nose + .2, '#ff8fab')}${dot(sx + r3 * .7, y3 + r3 * .3, 1.2 * s, T.nose + .2, '#ff8fab')}</g>
          ${[-.42, -.2, .05, .3].map((dx, i) => dot(sx + dx * r3 + r3 * .05, y3 + r3 * (.52 + Math.abs(dx + .07) * -.25), .55 * s, T.nose + .3 + i * .08)).join('')}
          <g class="ut-pop" style="--d:${T.scarf}s"><path d="M${f1(sx - r3)} ${f1(y3 + r3 - 1)}q${f1(r3)} ${f1(3 * s)} ${f1(r3 * 2)} 0v${f1(3 * s)}q${f1(-r3)} ${f1(3 * s)} ${f1(-r3 * 2)} 0z" fill="#d6336c"/><path d="M${f1(sx - r3 * .5)} ${f1(y3 + r3 - .3)}l.4 ${f1(3.4 * s)}M${f1(sx + r3 * .05)} ${f1(y3 + r3 + .6)}l.2 ${f1(3.2 * s)}M${f1(sx + r3 * .6)} ${f1(y3 + r3 - .3)}l-.2 ${f1(3.4 * s)}" stroke="#fff" stroke-width="${f1(1.1 * s)}" opacity=".85"/>
            <path d="M${f1(sx + r3 * .4)} ${f1(y3 + r3 + 1)}l${f1(2 * s)} ${f1(8 * s)}h${f1(3.4 * s)}l${f1(-2 * s)} ${f1(-8 * s)}z" fill="#c2255c"/><path d="M${f1(sx + r3 * .4 + 1.2 * s)} ${f1(y3 + r3 + 4 * s)}h${f1(3 * s)}" stroke="#fff" stroke-width="${f1(1 * s)}" opacity=".85"/>
            <path d="M${f1(sx + r3 * .4 + 2 * s)} ${f1(y3 + r3 + 9 * s)}v${f1(1.6 * s)}M${f1(sx + r3 * .4 + 3.2 * s)} ${f1(y3 + r3 + 9 * s)}v${f1(1.6 * s)}M${f1(sx + r3 * .4 + 4.4 * s)} ${f1(y3 + r3 + 9 * s)}v${f1(1.6 * s)}" stroke="#c2255c" stroke-width=".7"/></g>
          <g ${anim('ut-k-drop', T.hat, .7, '--dy:-30px;--e:ease-in')}><path d="M${f1(sx - r3 - 2 * s)} ${f1(y3 - r3 + 2)}h${f1(2 * r3 + 4 * s)}" stroke="#2f4b6b" stroke-width="${f1(2.4 * s)}" stroke-linecap="round"/><path d="M${f1(sx - r3 * .7)} ${f1(y3 - r3 + 2)}l${f1(1 * s)} ${f1(-9 * s)}h${f1(r3 * 1.4 - 2 * s)}l${f1(1 * s)} ${f1(9 * s)}z" fill="#2f4b6b"/><rect x="${f1(sx - r3 * .7 + .5)}" y="${f1(y3 - r3 - 1)}" width="${f1(r3 * 1.4 - 1)}" height="${f1(2 * s)}" fill="#d6336c"/>
            <path d="M${f1(sx - r3 * .45)} ${f1(y3 - r3 - 1.6)}l${f1(.6 * s)} ${f1(-5.6 * s)}" stroke="#fff" stroke-width="${f1(1 * s)}" opacity=".25" stroke-linecap="round"/>
            <g transform="translate(${f1(sx + r3 * .45)} ${f1(y3 - r3)}) scale(${f1(s)})"><path d="M0 0C-2-2.6-5.4-2.4-6.4-.6-4.6-.4-3.6.6-3.4 2-2 .6-1 .4 0 0zM0 0c2-2.6 5.4-2.4 6.4-.6-1.8.2-2.8 1.2-3 2.6C2 .6 1 .4 0 0z" fill="#2b8a3e" stroke="#1b5e20" stroke-width=".35"/><circle cx="-.8" cy="-.6" r="1.1" fill="#e03131"/><circle cx=".9" cy="-.8" r="1.1" fill="#e03131"/><circle cx="0" cy=".7" r="1.1" fill="#c92a2a"/></g></g>`;
        wn.perch = [sx + r2 - 1 + 8.6 * s, y2 - 5.6 * s];   // the tip of the snowman's raised twig arm
        box.appendChild(stage(r, `<defs><radialGradient id="ut-snowball" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".65" stop-color="#f3f8fc"/><stop offset="1" stop-color="#c9def0"/></radialGradient>
          <linearGradient id="ut-cloud" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dbeaf7"/></linearGradient><linearGradient id="ut-ice" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#bfe3fb" stop-opacity=".8"/></linearGradient></defs>${ice}${drift}${cloud}${man}`, 60));
      });
      // Behind the menu card: snow resting on its top, arriving with the rest of the snow.
      placed((box, r) => {
        if (r.side) {
          const w = r.side.width;
          const cap = html('div', 'ut-abs ut-snowcap', svg(w, 20, `<path class="ut-pop" style="--d:${T.drift + 1}s;--o:50% 100%" d="M2 18C4 8 14 6 22 9 30 2 46 3 52 9 62 4 78 5 84 10 96 3 112 6 116 11 128 4 146 5 152 10 166 4 182 6 188 11 200 5 218 6 224 12 236 6 ${w - 4} 8 ${w - 2} 18z" fill="#fff" stroke="#cfe6f7" stroke-width="1"/>`, '', `0 0 ${w} 20`));
          cap.style.transform = `translate(${f1(r.side.left)}px, ${f1(r.side.top - 12)}px)`;
          box.appendChild(cap);
        }
      }, true);
      if (still()) return;
      // Snow falls from the cloud first; the rest of the page only gets snow once it has settled.
      const flake = () => {
        if (!wn.cloud) return;
        const [cx, cy, half] = wn.cloud, x = cx + rand(-half, half), sz = rand(2.5, 4.5);
        const el = fly(`<i style="display:block;width:${f1(sz)}px;height:${f1(sz)}px;border-radius:50%;background:currentColor;box-shadow:0 0 3px #fff"></i>`, 'ut-flake',
          [[x, cy], [x + rand(-8, 8), (cy + wn.base) / 2], [x + rand(-10, 10), wn.base - 6]], rand(1300, 2000), 'linear');
        el.animate([{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .85 }, { opacity: 0 }], { duration: 1300, fill: 'forwards' });
      };
      const t0 = Date.now();
      fx.timers.push(setTimeout(() => every(90, 180, () => { if (Date.now() - t0 < T.done * 1000 || Math.random() < .2) flake(); }, 0), T.snow * 1000));
      fx.timers.push(setTimeout(() => waves(), T.done * 1000));
      fx.timers.push(setTimeout(() => particles(layer, 22, i => i % 3 ? `<i style="display:block;width:${4 + (i % 4)}px;height:${4 + (i % 4)}px;border-radius:50%;background:currentColor;opacity:.85;box-shadow:0 0 4px #ffffffaa"></i>` : svg(12, 12, ART.snowflake, '', '0 0 14 14'), { min: 11, max: 20, fresh: true }), T.drift * 1000));
      // Once built, the snowman waves now and then.
      // A robin flies in now and then, lands on the snowman's hat, hops a little, and flies on.
      const RK = .9;
      const robin = () => {
        if (!wn.perch || !fx.layer) return;
        const { W } = rects(), [x, y] = wn.perch;
        const el = html('div', 'ut-actor ut-abs ut-robin', svg(30 * RK, 24 * RK, ROBIN, '', '0 0 30 24'));
        fx.layer.appendChild(el);
        const feet = ([px, py]) => [px - 15 * RK, py - 22 * RK];
        el.dataset.mode = 'fly'; wn.robin = true;
        const a = glide(el, [[W + 30, 6], [x + 160, 18], [x + 60, 4], [x + 14, y - 12], [x, y]].map(feet), 4200);
        a.onfinish = () => {
          a.cancel(); el.dataset.mode = 'perch';
          const [fxp, fyp] = feet([x, y]); el.style.transform = `translate(${f1(fxp)}px, ${f1(fyp)}px)`;
          fx.timers.push(setTimeout(() => {
            if (!el.isConnected) return;
            el.dataset.mode = 'fly';
            glide(el, [[x, y], [x - 20, y - 16], [x - 120, 8], [x - 260, 14], [-60, 4]].map(feet), 4200).onfinish = () => el.remove();
            fx.timers.push(setTimeout(() => { wn.robin = false; }, 800));
          }, rand(5000, 8000)));
        };
      };
      const waves = () => { fx.timers.push(setTimeout(robin, 2500)); every(22000, 34000, robin); every(9000, 15000, () => {
        const arm = fx.layer?.querySelector('.ut-sm-arm');
        if (!arm || wn.robin) return;   // not while the robin sits on it
        arm.classList.remove('ut-waving'); void arm.getBoundingClientRect(); arm.classList.add('ut-waving');
      }, 1500); };
    },

    sakura(layer) {
      // Story: a cherry branch grows in from the right end of the header -> buds -> blossoms ->
      // a glass wind chime is hung -> petals drift down; now and then a breeze sweeps petals across and rings the chime.
      const sk = { flowers: [], fallAt: 0, h: null };
      placed((box, r) => {
        const h = hdr(r), G = h.G, n = narrow(), W = r.W;
        sk.h = h;
        const len = Math.min(740, (W - h.L) * (n ? .72 : .6));
        const tree = n ? phoneTree({ W, G, endX: h.L - 16, seedN: 47, wood: '#4a2a20', wood1: '#5e3527', hi: '#5e3527', bud: SAKURA_BUD, bloom: SAKURA_FLOWER, sprig: () => SPRIG('#a9e34b', '#c0eb75'), ...SAKURA_BLOOM.phone }) : maiTree({ x0: -12, y0: G - 5, len, top: 4, bottom: G - 4, clearX: W - h.R, clearY: G - 14, scale: n ? .7 : .95, seedN: 47,
          wood: '#4a2a20', wood1: '#5e3527', hi: '#5e3527',
          bud: SAKURA_BUD, bloom: SAKURA_FLOWER, sprig: () => SPRIG('#a9e34b', '#c0eb75'),
          ...(n ? SAKURA_BLOOM.phone : SAKURA_BLOOM.desk) });
        sk.flowers = tree.flowers.map(([x, y]) => [W - x, y]); sk.fallAt = tree.fallAt;
        let chime = '';
        const cands = sk.flowers.filter(([x]) => x > h.L + (h.R - h.L) * .3 && x < h.L + (h.R - h.L) * .75).sort((a, b) => a[1] - b[1]);
        if (cands[0] && !n) {
          const [ax, ay] = cands[0], by = Math.max(ay + 6, ay + (G - 50 - ay) / 1.5);
          chime = `<g ${anim('ut-k-drop', tree.fallAt - .6, 1, '--dy:-16px;--e:ease-out')}><g class="ut-furin" style="transform-origin:${f1(ax)}px ${f1(ay)}px"><g transform="translate(${f1(ax)} ${f1(ay)}) scale(1.5) translate(${f1(-ax)} ${f1(-ay)})">
            <line x1="${f1(ax)}" y1="${f1(ay)}" x2="${f1(ax)}" y2="${f1(by)}" stroke="#8a6d5a" stroke-width=".8"/>
            <path d="M${f1(ax - 7)} ${f1(by + 11)}C${f1(ax - 7)} ${f1(by + 2)} ${f1(ax - 4)} ${f1(by)} ${f1(ax)} ${f1(by)} ${f1(ax + 4)} ${f1(by)} ${f1(ax + 7)} ${f1(by + 2)} ${f1(ax + 7)} ${f1(by + 11)}z" fill="#e7f5ff" fill-opacity=".9" stroke="#74c0fc" stroke-width=".8"/>
            <path d="M${f1(ax - 6.6)} ${f1(by + 7)}h13.2" stroke="#ff8787" stroke-width="1.2"/><circle cx="${f1(ax - 2)}" cy="${f1(by + 4)}" r="1.2" fill="#ff922b"/>
            <line x1="${f1(ax)}" y1="${f1(by + 11)}" x2="${f1(ax)}" y2="${f1(by + 16)}" stroke="#8a6d5a" stroke-width=".6"/>
            <rect class="ut-tanzaku" style="transform-origin:${f1(ax)}px ${f1(by + 16)}px" x="${f1(ax - 2.6)}" y="${f1(by + 16)}" width="5.2" height="13" rx=".6" fill="#ffc9de" stroke="#e599b8" stroke-width=".5"/></g></g></g>`;
        }
        box.appendChild(stage(r, `${MAI_DEFS}<g transform="translate(${W} 0) scale(-1 1)">${tree.markup}</g>${chime}`, 50));
      });
      if (still()) return;
      const petal = (i = 0) => svg(12, 12, `<path transform="translate(6 6) rotate(${Math.round(rand(0, 360))})" d="M0-5C3.4-3.4 4.2 1.6 0 5-4.2 1.6-3.4-3.4 0-5z" fill="${i % 3 ? '#ffd6e3' : '#ffb3c9'}" stroke="#f29bb6" stroke-width=".5"/>`);
      fx.timers.push(setTimeout(() => {
        // Single petals let go of the blossoms.
        every(900, 1800, () => {
          const f = sk.flowers[Math.floor(Math.random() * sk.flowers.length)];
          if (!f) return;
          const dx = rand(-90, 30), drop = rand(160, 380);
          const el = fly(petal(), 'ut-petal', [[f[0] - 6, f[1] - 6, 1, 0], [f[0] + dx * .3, f[1] + drop * .3, 1, 120], [f[0] + dx * .7 + 10, f[1] + drop * .65, 1, 230], [f[0] + dx, f[1] + drop, 1, 330]], rand(4500, 7000), 'ease-in');
          el.animate([{ opacity: 1 }, { opacity: 1, offset: .7 }, { opacity: 0 }], { duration: 4500, fill: 'forwards' });
        }, 0);
        particles(layer, 10, i => petal(i), { min: 13, max: 22, fresh: true });
        // A breeze: petals sweep across the header from the right and the chime rings.
        every(10000, 16000, () => {
          const { W } = rects(), G = sk.h.G;
          for (let k = 0; k < 11; k++) {
            const y = rand(6, G + 20), lag = rand(0, 900);
            fx.timers.push(setTimeout(() => fly(petal(k), 'ut-petal', [[W + 10, y, 1, 0], [W * .7, y - rand(10, 24), 1, 200], [W * .45, y + rand(0, 30), 1, 420], [W * .2, y + rand(20, 70), 1, 640], [-30, y + rand(50, 120), 1, 860]], rand(2600, 3600), 'linear'), lag));
          }
          const c = fx.layer?.querySelector('.ut-furin');
          if (c) { c.classList.remove('ut-ring'); void c.getBoundingClientRect(); c.classList.add('ut-ring'); }
        }, 2000);
      }, sk.fallAt * 1000));
    },

    ocean(layer, back) {
      // Story: waves rise along the header -> sunlight glints -> a sailboat drifts in and rocks ->
      // a whale surfaces and blows a spout -> fish leap now and then, a gull flies over, the whale spouts again.
      back.appendChild(html('div', 'ut-caustics'));
      const T = { sea: 0, glint: 1.4, boat: 2.4, whale: 8.2, spout: 10 };
      const oc = { h: null };
      placed((box, r) => {
        const h = hdr(r), G = h.G, n = narrow(), W = r.W, s = n ? .9 : 1.3, x0 = r.mainLeft;
        oc.h = h;
        const wave = (y, amp, lam, fill, op, crest, cls) => {
          let d = `M${f1(x0 - lam)} ${f1(y)}`;
          for (let x = x0 - lam; x < W + lam; x += lam) d += `q${f1(lam / 4)} ${f1(-amp)} ${f1(lam / 2)} 0t${f1(lam / 2)} 0`;
          const top = d;
          d += `V${G + 1}H${f1(x0 - lam)}z`;
          return `<g class="${cls}" style="--wl:${f1(lam)}px"><path d="${d}" fill="${fill}" fill-opacity="${op}"/>${crest ? `<path d="${top}" fill="none" stroke="${crest}" stroke-width="1.4" stroke-linecap="round"/>` : ''}</g>`;
        };
        const bx = h.L + (h.R - h.L) * .28, wx = h.L + (h.R - h.L) * (n ? .78 : .68);
        // The boat drifts down from the sky, swaying, and settles on the water with a small splash.
        const splash = [0, .35].map(dl => `<ellipse class="ut-ripple" style="--d:${f1(T.boat + 4.4 + dl)}s" cx="${f1(bx)}" cy="${f1(G - 5)}" rx="${f1(26 * s)}" ry="${f1(4 * s)}" fill="none" stroke="#fff" stroke-width="1.4"/>`).join('');
        const boat = `<g ${anim('ut-k-float', T.boat, 4.6, `--dy:${f1(-(G + 50))}px;--e:cubic-bezier(.25,.6,.35,1)`)}><g class="ut-boat-bob" style="transform-origin:${f1(bx)}px ${f1(G - 6)}px">
          <g transform="translate(${f1(bx)} ${f1(G - 6)}) scale(${s})">
          <path d="M0-6V-40" stroke="#5a3a22" stroke-width="1.8"/><g class="ut-flag"><path d="M0-40c3 1.2 5-.6 8 .6v4c-3-1.2-5 .4-8-.6z" fill="#e8590c"/></g>
          <path d="M1.5-37.5C11-31 15-19 15-9H1.5z" fill="url(#ut-sail)" stroke="#adb5bd" stroke-width=".7"/><path d="M1.5-26H12.4M1.5-17.5H14.2" stroke="#ff8787" stroke-width="1.8"/>
          <path d="M-1.5-35C-8-27-11.5-17-11.5-9h10z" fill="url(#ut-sail)" stroke="#adb5bd" stroke-width=".7"/><path d="M-1.5-35V-9" stroke="#dee2e6" stroke-width=".6"/>
          <path d="M-19-6h38l-6.5 9.5h-25z" fill="#a0461f" stroke="#6b2a10" stroke-width="1"/><path d="M-17.6-3h35.2M-16 0h32" stroke="#7a3214" stroke-width=".6" opacity=".7"/>
          <path d="M-19-6h38" stroke="#fff3e0" stroke-width="1.6"/><circle cx="-9" cy="-2.6" r="1.2" fill="#ffe8cc" stroke="#6b2a10" stroke-width=".4"/><circle cx="-3.6" cy="-2.6" r="1.2" fill="#ffe8cc" stroke="#6b2a10" stroke-width=".4"/><circle cx="1.8" cy="-2.6" r="1.2" fill="#ffe8cc" stroke="#6b2a10" stroke-width=".4"/></g></g></g>`;
        const whale = `<g clip-path="url(#ut-sea-clip)"><g ${anim('ut-k-rise', T.whale, 1.8, '--dy:30px;--e:cubic-bezier(.3,.7,.4,1)')}><g transform="translate(${f1(wx)} ${f1(G - 2)}) scale(${s})">
          <path d="M-30 4C-30-14-12-20 4-18 18-16 24-8 28-2l8-12c3-1 6 1 5 4l-6 10 6 6c1 3-2 5-5 3l-8-6C24 10 10 10-30 4z" fill="url(#ut-whale)" stroke="#1f477f" stroke-width="1"/>
          <path d="M-29 3C-18 8.4-2 8.4 12 3 6 7.6-12 9.4-29 3z" fill="#d5e7f8"/><path d="M-24 5.2c8 2 18 2 28-.4M-20 6.6c7 1.4 14 1.2 20-.6" stroke="#9bbbe0" stroke-width=".6" fill="none"/>
          <path d="M-20-14c6-3 16-3 22 0" stroke="#ffffff66" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="-14" cy="-9" r="1" fill="#ffffff55"/><circle cx="-8" cy="-12" r=".8" fill="#ffffff55"/>
          <path d="M-9 3.6c2 6 7 9 11 8-3-2-5-5-6-8z" fill="#2d5ea8" stroke="#1f477f" stroke-width=".8"/>
          <circle cx="-18" cy="-5" r="2.1" fill="#fff"/><circle cx="-17.6" cy="-5" r="1.35" fill="#0b1e33"/><circle cx="-17.1" cy="-5.6" r=".5" fill="#fff"/>
          <path d="M-27.4-.6q4.4 3.2 9.4 1" stroke="#1f477f" stroke-width=".9" fill="none" stroke-linecap="round"/><ellipse cx="-21.4" cy="1.4" rx="2.1" ry="1.2" fill="#ff8fab" opacity=".55"/>
          <g class="ut-spout" transform="translate(-10 -18)"><path d="M0 0C-1-6-1-12 0-16 1-12 1-6 0 0z" fill="#d0ebff"/><path d="M0-15c-4-3-9-2-12 2M0-15c4-3 9-2 12 2M0-14c-2-4-6-6-9-5M0-14c2-4 6-6 9-5" stroke="#a5d8ff" stroke-width="1.6" fill="none" stroke-linecap="round"/>
          <circle cx="-12" cy="-11" r="1.3" fill="#a5d8ff"/><circle cx="12" cy="-11" r="1.3" fill="#a5d8ff"/></g></g></g></g>`;
        let glints = '';
        seed = 13;
        for (let i = 0; i < (n ? 5 : 10); i++) {
          const x = h.L + rnd() * (h.R - h.L), y = G - 10 - rnd() * 3;
          glints += `<g transform="translate(${f1(x)} ${f1(y)})"><g class="ut-pop" style="--d:${f1(T.glint + i * .15)}s"><path class="ut-twinkle" style="--td:${f1(1.6 + rnd() * 2)}s;--d:${f1(-rnd() * 3)}s" d="M0-3L.6-.6 3 0 .6.6 0 3-.6.6-3 0-.6-.6z" fill="#fff"/></g></g>`;
        }
        box.appendChild(stage(r, `<defs><linearGradient id="ut-whale" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5b92d9"/><stop offset="1" stop-color="#2b5aa3"/></linearGradient>
          <linearGradient id="ut-sail" x1="0" x2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e3e8ee"/></linearGradient><clipPath id="ut-sea-clip"><rect x="0" y="-60" width="${W}" height="${f1(G + 60)}"/></clipPath></defs>
          <g ${anim('ut-k-rise', T.sea, 1.6, '--dy:14px')}>${wave(G - 10, 3, 64, '#3bc9db', .45, '', 'ut-wave ut-wave-slow')}</g>
          ${whale}${boat}
          <g ${anim('ut-k-rise', T.sea + .2, 1.6, '--dy:12px')}>${wave(G - 5, 2.6, 46, '#99e9f2', .75, '#ffffff', 'ut-wave')}</g>${glints}${splash}`, 30, 1));
      });
      // Behind the content: seaweed and rising bubbles.
      placed((box, r) => {
        const weed = (x0, flip) => {
          let g = '';
          [[10, 120, '#2f9e6e', 5.2], [26, 160, '#21825a', 4.4], [42, 100, '#38b27c', 6], [56, 136, '#2a8f63', 4.8]].forEach(([x, hh, c, sd]) => {
            g += `<path class="ut-weed" style="--sd:${sd}s" d="M${x} 170C${x - 10} ${170 - hh * .3} ${x + 12} ${170 - hh * .55} ${x} ${170 - hh * .8} ${x - 6} ${170 - hh * .9} ${x + 2} ${170 - hh} ${x + 4} ${170 - hh}C${x + 8} ${170 - hh * .8} ${x + 18} ${170 - hh * .55} ${x + 6} ${170 - hh * .3}L${x + 7} 170z" fill="${c}" opacity=".85"/>`;
          });
          g += '<path d="M0 170c10-10 22-12 34-6 10-8 24-8 36 2v4z" fill="#d9c79a"/><circle cx="20" cy="160" r="5" fill="#ff8fab" opacity=".8"/>';
          const w = html('div', 'ut-abs', svg(72, 170, g));
          w.style.transform = `translate(${f1(x0)}px, ${f1(r.H - 170)}px)${flip ? ' scaleX(-1)' : ''}`;
          box.appendChild(w);
        };
        weed(r.mainLeft + 4, false);
        if (!narrow()) weed(r.W - 76, true);
      }, true);
      particles(back, 14, i => `<i style="display:block;width:${6 + (i % 5) * 3}px;height:${6 + (i % 5) * 3}px;border-radius:50%;border:1.5px solid #ffffffcc;background:radial-gradient(circle at 30% 30%,#ffffffcc 0 18%,#9ff0ea33 40%,transparent 70%)"></i>`, { rise: true, min: 9, max: 17 });
      if (still()) return;
      const spout = () => { const sp = fx.layer?.querySelector('.ut-spout'); if (sp) { sp.classList.remove('go'); void sp.getBoundingClientRect(); sp.classList.add('go'); } };
      fx.timers.push(setTimeout(() => {
        spout();
        every(13000, 21000, spout);
        // A fish leaps out of the waves in an arc.
        every(6000, 11000, () => {
          const h = oc.h, G = h.G, dir = Math.random() < .5 ? 1 : -1, x = rand(h.L + 40, h.R - 120), c = [['#ff8a3d', '#ff6b1a'], ['#ffd43b', '#fab005']][Math.floor(Math.random() * 2)];
          const el = html('div', 'ut-actor ut-abs ut-fish', `<div style="transform:${dir > 0 ? 'scaleX(-1)' : 'scale(-1,-1)'}">${svg(24, 14, ART.fish(...c), '', '0 0 28 16')}</div>`);
          fx.layer.appendChild(el);
          glide(el, [[x, G - 2], [x + dir * 30, G - 26], [x + dir * 60, G - 30], [x + dir * 90, G - 2]], 1500, { easing: 'linear', turn: true, dx: 12, dy: 7 }).onfinish = () => el.remove();
        }, 2000);
        // A gull flies across, beating its wings.
        every(17000, 28000, () => {
          const { W } = rects(), h = oc.h, dir = Math.random() < .5 ? 1 : -1, y = rand(6, 16);
          const el = html('div', 'ut-actor ut-abs', svg(34, 21, GULL, 'ut-gull ut-bat2', '0 0 64 40'));
          fx.layer.appendChild(el);
          const a = dir > 0 ? h.L - 60 : W + 20, b = dir > 0 ? W + 20 : h.L - 60;
          glide(el, [[a, y + 6], [(a * 2 + b) / 3, y], [(a + b * 2) / 3, y + 8], [b, y + 2]], 9000, { easing: 'linear' }).onfinish = () => el.remove();
        }, 6000);
      }, T.spout * 1000));
    },

    galaxy(layer, back) {
      // Story: stars come out one by one across the header -> a constellation is drawn ->
      // a ringed planet rises from the header's edge with its moon -> a rocket flies in and loops the planet; shooting stars.
      const T = { stars: 0, lines: 3, planet: 6.6, rocket: 10.6 };
      const gx = { h: null, planet: null };
      placed((box, r) => {
        seed = 5;
        let stars = '';
        for (let i = 0; i < (narrow() ? 40 : 80); i++) {
          const x = rnd() * r.W, y = rnd() * r.H, s = rnd() < .15 ? 1.8 : .5 + rnd() * .9;
          stars += i % 5 === 0
            ? `<path class="ut-twinkle" style="--td:${f1(2 + rnd() * 3)}s;--d:${f1(-rnd() * 4)}s" transform="translate(${f1(x)} ${f1(y)})" d="M0-5L1 -1 5 0 1 1 0 5-1 1-5 0-1-1z" fill="var(--ut-star)"/>`
            : `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(s)}" fill="var(--ut-star)" opacity="${f1(.3 + rnd() * .6)}"/>`;
        }
        box.appendChild(html('div', 'ut-abs', svg(r.W, r.H, stars)));
      }, true);
      placed((box, r) => {
        const h = hdr(r), G = h.G, n = narrow(), W = r.W, s = n ? .85 : 1.1;
        gx.h = h;
        seed = 9;
        let g = '';
        const count = n ? 12 : 26;
        for (let i = 0; i < count; i++) {
          const x = h.L - 10 + rnd() * (h.R - h.L + 20), y = 6 + rnd() * (G - 16), sz = .6 + rnd() * .7;
          g += `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(sz)})"><g class="ut-pop" style="--d:${f1(T.stars + 2.6 * i / count)}s"><path class="ut-twinkle" style="--td:${f1(2 + rnd() * 3)}s;--d:${f1(-rnd() * 4)}s" d="M0-4L.8-.8 4 0 .8.8 0 4-.8.8-4 0-.8-.8z" fill="var(--ut-hstar)"/></g></g>`;
        }
        // A constellation (the Big Dipper), stars first, then the lines between them.
        const cw = (n ? 110 : 160) * s, cx0 = h.L + (h.R - h.L) * (n ? .1 : .22), ch = G - 22;
        const P = [[0, .25], [.2, .12], [.37, .28], [.53, .42], [.6, .88], [.88, .95], [.93, .5]].map(([a, b]) => [cx0 + a * cw, 9 + b * ch]);
        const order = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]];
        order.forEach(([a, b], i) => { g += `<path class="ut-grow-path" pathLength="1" style="--dur:.45s;--d:${f1(T.lines + .5 + i * .42)}s" d="M${f1(P[a][0])} ${f1(P[a][1])}L${f1(P[b][0])} ${f1(P[b][1])}" stroke="var(--ut-hstar)" stroke-width="1" opacity=".7" fill="none"/>`; });
        P.forEach(([x, y], i) => { g += `<g transform="translate(${f1(x)} ${f1(y)})"><g class="ut-pop" style="--d:${f1(T.lines + i * .07)}s"><circle r="5" fill="var(--ut-hstar)" opacity=".18"/><circle r="2.2" fill="var(--ut-hstar)"/></g></g>`; });
        // The planet rises from the bottom edge of the header.
        const px = h.L + (h.R - h.L) * (n ? .8 : .72), pr = Math.min(21 * s, (G - 14) / 2), py = G - pr - 3;
        gx.planet = [px, py, pr];
        const ring = half => `<path d="M${f1(px - pr * 1.8)} ${f1(py)}A${f1(pr * 1.8)} ${f1(pr * .42)} 0 0 ${half} ${f1(px + pr * 1.8)} ${f1(py)}" stroke="url(#ut-ring)" stroke-width="${f1(2.8 * s)}" fill="none" opacity=".9" transform="rotate(-14 ${f1(px)} ${f1(py)})"/>`;
        const planet = `<g clip-path="url(#ut-gx-clip)"><g ${anim('ut-k-rise', T.planet, 2.6, `--dy:${f1(pr * 2 + 10)}px;--e:cubic-bezier(.25,.7,.35,1)`)}>
          ${ring(0)}<circle cx="${f1(px)}" cy="${f1(py)}" r="${f1(pr)}" fill="url(#ut-pl2)"/>
          <g clip-path="url(#ut-pl-in)"><path d="M${f1(px - pr)} ${f1(py - pr * .55)}h${f1(pr * 2)}v${f1(pr * .22)}h${f1(-pr * 2)}zM${f1(px - pr)} ${f1(py + pr * .05)}h${f1(pr * 2)}v${f1(pr * .3)}h${f1(-pr * 2)}z" fill="#b197fc" opacity=".35"/>
          <ellipse cx="${f1(px + pr * .3)}" cy="${f1(py + pr * .45)}" rx="${f1(pr * .2)}" ry="${f1(pr * .11)}" fill="#3b2a9e" opacity=".35"/><circle cx="${f1(px - pr * .42)}" cy="${f1(py - pr * .1)}" r="${f1(pr * .09)}" fill="#3b2a9e" opacity=".3"/>
          <circle cx="${f1(px + pr * .45)}" cy="${f1(py + pr * .45)}" r="${f1(pr * 1.05)}" fill="url(#ut-pl-shade)"/></g><path d="M${f1(px - pr * .9)} ${f1(py - pr * .3)}c${f1(pr * .6)} ${f1(pr * .2)} ${f1(pr * 1.2)} ${f1(pr * .2)} ${f1(pr * 1.8)} 0M${f1(px - pr * .95)} ${f1(py + pr * .25)}c${f1(pr * .6)} ${f1(pr * .2)} ${f1(pr * 1.3)} ${f1(pr * .2)} ${f1(pr * 1.9)} -${f1(pr * .05)}" stroke="#ffffff44" stroke-width="${f1(2.4 * s)}" fill="none"/>${ring(1)}
          <g transform="translate(${f1(px)} ${f1(py)})"><g class="ut-orbit-x" style="--ox:${f1(pr * 2.3)}px"><g class="ut-orbit-y" style="--oy:${f1(pr * .7)}px"><circle r="${f1(3.4 * s)}" fill="#ffd8a8"/><circle cx="-1" cy="-1" r="${f1(1 * s)}" fill="#f0b77a"/></g></g></g></g></g>`;
        box.appendChild(stage(r, `<defs><radialGradient id="ut-pl2" cx=".35" cy=".3"><stop offset="0" stop-color="#c9bcff"/><stop offset=".6" stop-color="#8b74ff"/><stop offset="1" stop-color="#4b33c9"/></radialGradient>
          <radialGradient id="ut-pl-shade" cx=".5" cy=".5" r=".5"><stop offset=".55" stop-color="#1b0f5a" stop-opacity="0"/><stop offset="1" stop-color="#1b0f5a" stop-opacity=".5"/></radialGradient>
          <linearGradient id="ut-ring" x1="0" x2="1"><stop offset="0" stop-color="#3fd6ff"/><stop offset=".5" stop-color="#d0bfff"/><stop offset="1" stop-color="#3fd6ff"/></linearGradient>
          <clipPath id="ut-pl-in"><circle cx="${f1(px)}" cy="${f1(py)}" r="${f1(pr)}"/></clipPath><clipPath id="ut-gx-clip"><rect x="0" y="-60" width="${W}" height="${f1(G + 61)}"/></clipPath></defs>${g}${planet}`, 30));
      });
      if (still()) return;
      const rocket = () => {
        const { W } = rects(), h = gx.h, [px, py, pr] = gx.planet, G = h.G;
        const el = html('div', 'ut-actor ut-abs', svg(36, 17, '<defs><linearGradient id="ut-rk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c5cbe8"/></linearGradient><linearGradient id="ut-fl" x1="1" x2="0"><stop offset="0" stop-color="#fff3bf"/><stop offset=".5" stop-color="#ffa94d"/><stop offset="1" stop-color="#ff6b6b" stop-opacity="0"/></linearGradient></defs>'
          + '<g class="ut-thrust"><path d="M10 11 0 6.4 3 11 0 15.6z" fill="url(#ut-fl)"/></g><path d="M15 5.6 9 1l3 7zM15 16.4 9 21l3-7z" fill="#e64980" stroke="#a61e4d" stroke-width=".6"/>'
          + '<path d="M10 11C15 3.5 30 2.5 43 11 30 19.5 15 18.5 10 11z" fill="url(#ut-rk)" stroke="#5f3dc4" stroke-width="1.1"/><path d="M36 6.6C39 8 41 9.4 43 11 41 12.6 39 14 36 15.4c1-3 1-5.8 0-8.8z" fill="#e64980"/>'
          + '<circle cx="27" cy="11" r="3.6" fill="#4dabf7" stroke="#5f3dc4" stroke-width="1"/><circle cx="26" cy="10" r="1.1" fill="#fff" opacity=".8"/><path d="M13 9.4v3.2M16 8.8v4.4" stroke="#5f3dc4" stroke-width=".7"/>', 'ut-rocket', '0 0 46 22'));
        fx.layer.appendChild(el);
        const R = pr * 2.1;
        glide(el, [[h.L - 40, G - 12], [(h.L + px) / 2, 10], [px - R, py - 4], [px, py - R * .55], [px + R, py], [px, py + R * .35], [px - R * .9, py - 2], [px - R * .2, py - R * .7], [px + R * 1.4, 8], [W + 50, 4]], 9000, { easing: 'linear', turn: true, dx: 17, dy: 8 }).onfinish = () => el.remove();
      };
      fx.timers.push(setTimeout(() => { rocket(); every(20000, 32000, rocket); }, T.rocket * 1000));
      // Shooting stars, kept inside the header.
      every(6000, 11000, () => {
        const h = gx.h; if (!h) return;
        const x = rand(h.L + 80, h.R), y = rand(2, 12);
        const el = fly('<i style="display:block;width:70px;height:2px;border-radius:2px;background:linear-gradient(90deg,transparent,var(--ut-hstar))"></i>', 'ut-shoot', [[x, y, 1, -20], [x - 110, y + 40, 1, -20]], 900, 'ease-in');
        el.animate([{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 0 }], { duration: 900, fill: 'forwards' });
      }, 4000);
    }

  };

  function mountFx(key) {
    clearFx();
    fx.key = key;
    // Decorations start only after the page's own content is in (js/page-ready.js).
    if (key && window.PageReady && !PageReady.isReady) {
      if (!fx.waiting) { fx.waiting = true; PageReady.then(() => { fx.waiting = false; if (!fx.layer && root.dataset.uiTheme) mountFx(root.dataset.uiTheme); }); }
      return;
    }
    fx.t0 = performance.now();
    if (!key || !document.body || store.get(FX) === 'none') return;
    const layer = html('div', still() ? 'ut-still' : (fx.grown ? 'ut-grown' : ''));
    layer.id = 'ut-fx'; layer.setAttribute('aria-hidden', 'true');
    const back = html('div', layer.className);
    back.id = 'ut-bg'; back.setAttribute('aria-hidden', 'true');
    document.body.prepend(back);
    document.body.appendChild(layer);
    fx.layer = layer; fx.back = back;
    SCENES[key]?.(layer, back);
    setTimeout(() => { if (fx.layer === layer) { fx.grown = true; } }, 24000);
    let pending = 0;
    const relayout = () => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        if (fx.layer !== layer) return;
        if (fx.grown) { layer.classList.add('ut-grown'); back.classList.add('ut-grown'); }
        fx.layoutFns.forEach(fn => fn());
      });
    };
    const ro = new ResizeObserver(relayout);
    ['app-sidebar', 'app-topbar'].forEach(id => { const n = document.getElementById(id); if (n) ro.observe(n); });
    fx.observers.push(ro);
    addEventListener('resize', relayout);
    fx.observers.push({ disconnect: () => removeEventListener('resize', relayout) });
  }

  // ---------------------------------------------------------------- applying a theme
  let worn = null;          // key of the theme the server says is worn
  let previewing = null;    // { key, timer, bar }

  function applyKey(key) {
    if (!valid(key)) key = null;
    const before = root.dataset.uiTheme || null;
    if (key) {
      root.dataset.uiTheme = key;
      root.classList.add('ui-themed');
      root.classList.remove('scenic-skin');
    } else {
      delete root.dataset.uiTheme;
      if (root.classList.contains('ui-themed')) {
        root.classList.remove('ui-themed');
        root.classList.add('scenic-skin');
      }
    }

    if (document.body && (before !== key || !!fx.layer !== !!key)) { fx.grown = before === key && fx.grown; mountFx(key); }
  }

  function wear(key, { remember = true } = {}) {
    worn = valid(key) ? key : null;
    if (remember) store.set(CACHE, worn);
    if (!previewing) applyKey(worn);
    renderAll();
  }

  function endPreview() {
    if (!previewing) return;
    clearTimeout(previewing.timer); clearInterval(previewing.tick);
    previewing.bar?.remove();
    previewing = null;
    applyKey(worn);
    renderAll();
  }

  function preview(key, ms = 20000) {
    if (!valid(key)) return;
    if (previewing) { clearTimeout(previewing.timer); clearInterval(previewing.tick); previewing.bar?.remove(); }
    previewing = { key };
    applyKey(key);
    if (!ms) return;
    const theme = themeList.find(t => keyOf(t.id) === key);
    const bar = html('div', 'ut-preview-bar');
    bar.setAttribute('role', 'status');
    let left = Math.round(ms / 1000);
    const label = html('span');
    const update = () => { label.textContent = `Đang xem thử «${theme?.name || key}» · ${left}s`; };
    update();
    bar.appendChild(label);
    if (theme && !theme.owned) {
      const buy = html('button', 'ut-buy');
      buy.type = 'button'; buy.textContent = `Mua ${theme.price_coins} 🪙`;
      buy.onclick = () => { endPreview(); buyTheme(theme.id); };
      bar.appendChild(buy);
    }
    const exit = html('button');
    exit.type = 'button'; exit.textContent = 'Thoát';
    exit.onclick = endPreview;
    bar.appendChild(exit);
    document.body.appendChild(bar);
    previewing.bar = bar;
    previewing.tick = setInterval(() => { left -= 1; update(); }, 1000);
    previewing.timer = setTimeout(endPreview, ms);
  }

  // Apply the cached theme now (before paint); build decorations once the body exists.
  const cached = store.get(CACHE);
  if (valid(cached) && store.get('tok_token')) { worn = cached; applyKey(cached); }

  // ---------------------------------------------------------------- server
  let themeList = [];
  let pending = false;
  let lastToken = null;
  const token = () => store.get('tok_token');

  async function api(path, options = {}) {
    const t = token();
    if (!t) throw new Error('Hãy đăng nhập trước.');
    const response = await fetch('/api/themes' + path, {
      ...options, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t, ...(options.headers || {}) }
    });
    const result = await response.json();
    if (!result.success) throw new Error(result.error?.message || result.message || 'Không thực hiện được.');
    return result.data;
  }
  const toast = (message, type) => (typeof showToast === 'function' ? showToast(message, type) : console.log(message));

  async function load() {
    const t = token();
    lastToken = t;
    if (!t) { themeList = []; wear(null); return; }
    try {
      const data = await api('');
      if (t !== token()) return;
      themeList = data.themes;
      wear(keyOf(data.equipped));
    } catch { renderAll(); }
  }

  async function buyTheme(id) {
    const theme = themeList.find(t => t.id === id);
    if (!theme || pending) return;
    const price = theme.unlock_source === 'EVENT' ? 'miễn phí (quà sự kiện)' : `với ${theme.price_coins} Xu`;
    if (!confirm(`Mua bộ giao diện «${theme.name}» ${price}? Giao diện sẽ được dùng ngay.`)) return;
    pending = true; renderAll();
    try {
      const data = await api('/' + encodeURIComponent(id) + '/buy', { method: 'POST' });
      if (typeof userCoins !== 'undefined' && Number.isFinite(data.coin_balance)) {
        try { userCoins = data.coin_balance; updateCoinsUI(); } catch {}
      }
      toast(`Đã mở khóa «${theme.name}»! Đổi giao diện bất cứ lúc nào trong Cài đặt.`, 'success');
      pending = false;
      await load();
    } catch (error) { toast(error.message, 'error'); }
    finally { pending = false; renderAll(); }
  }

  async function equip(id) {
    if (pending) return;
    pending = true; renderAll();
    try {
      await api('/equipped', { method: 'PUT', body: JSON.stringify({ theme_id: id }) });
      themeList.forEach(t => { t.equipped = t.id === id; });
      endPreview();
      wear(keyOf(id));
      const theme = themeList.find(t => t.id === id);
      toast(theme ? `Đã đổi sang giao diện «${theme.name}».` : 'Đã quay về giao diện mặc định.', 'success');
    } catch (error) { toast(error.message, 'error'); }
    finally { pending = false; renderAll(); }
  }

  // ---------------------------------------------------------------- UI: shop, library, settings
  function swatchVars(key) {
    const l = LOOKS[key];
    return `--sw-page:${l.page};--sw-side:${l.side};--sw-top:${l.top};--sw-card:${l.card};--sw-border:${l.border};--sw-fg:${l.fg};--sw-accent:${l.accent};--sw-accent2:${l.accent2};--sw-btn:linear-gradient(135deg,${l.accent},${l.accent2})`;
  }
  function mini(key) {
    const box = html('div', 'ut-mini', `<div class="ut-mini-side"><i></i><i></i><i></i><i></i></div>
      <div class="ut-mini-main"><div class="ut-mini-top"></div><div class="ut-mini-row"><div class="ut-mini-card"><b></b><u></u></div><div class="ut-mini-card"><b></b></div></div></div>
      <div class="ut-mini-art">${MINI_ART[key] || ''}</div>`);
    box.style.cssText = swatchVars(key);
    return box;
  }

  function renderShop() {
    const grid = document.getElementById('shop-themes-grid');
    if (!grid) return;
    grid.replaceChildren();
    if (!themeList.length) {
      if (token()) for (let i = 0; i < 3; i++) grid.appendChild(html('div', 'tt-skel-card', '<i></i><b></b><b></b><span></span>'));
      else grid.appendChild(html('p', 'ut-card-desc', 'Đăng nhập để xem các bộ giao diện.'));
      return;
    }
    themeList.filter(t => t.status === 'ACTIVE' || t.owned).forEach(theme => {
      const key = keyOf(theme.id);
      if (!valid(key)) return;
      const card = html('article', 'ut-card' + (theme.equipped ? ' is-equipped' : ''));
      card.dataset.themeId = theme.id;
      card.style.cssText = swatchVars(key);
      card.appendChild(mini(key));
      const body = html('div', 'ut-card-body');
      const info = html('div');
      const name = html('div', 'ut-card-name');
      name.append(theme.icon + ' ' + theme.name);
      info.append(name, html('div', 'ut-card-tag', theme.tagline + (theme.minimum_level > 1 ? ` · Cấp ${theme.minimum_level}+` : '')));
      const desc = html('p', 'ut-card-desc'); desc.textContent = theme.description; info.appendChild(desc);
      body.appendChild(info);
      card.appendChild(body);
      const actions = html('div', 'ut-card-actions');
      const tryBtn = html('button');
      tryBtn.type = 'button'; tryBtn.id = 'btn_theme_try_' + key;
      const isPreview = previewing?.key === key;
      tryBtn.textContent = isPreview ? 'Đang xem thử' : '👁 Xem thử';
      tryBtn.disabled = theme.equipped || isPreview;
      tryBtn.onclick = () => preview(key);
      const main = html('button', 'ut-main' + (theme.equipped ? ' is-on' : ''));
      main.type = 'button'; main.id = 'btn_theme_' + key;
      main.disabled = pending || theme.equipped;
      if (theme.equipped) main.textContent = '✓ Đang dùng';
      else if (theme.owned) { main.textContent = 'Dùng giao diện'; main.onclick = () => equip(theme.id); }
      else {
        main.innerHTML = theme.unlock_source === 'EVENT' ? 'Nhận quà sự kiện' : `Mua <span class="ut-price">${theme.price_coins}</span> 🪙`;
        main.onclick = () => buyTheme(theme.id);
      }
      actions.append(tryBtn, main);
      card.appendChild(actions);
      grid.appendChild(card);
    });
  }

  function renderSettings() {
    const box = document.getElementById('ui-theme-settings');
    if (!box) return;
    box.className = 'ut-settings';
    box.replaceChildren();
    const head = html('div', 'ut-settings-head');
    head.append(html('span', '', '🎨 Bộ giao diện của bạn'));
    const more = html('button'); more.type = 'button'; more.textContent = 'Mua thêm →';
    more.onclick = () => { if (typeof closeSettingsModal === 'function') closeSettingsModal(); window.SidebarNavigation?.openShop('shop-themes'); };
    head.appendChild(more);
    box.appendChild(head);
    const chips = html('div', 'ut-chips');
    const chip = (label, id, key) => {
      const b = html('button', 'ut-chip');
      b.type = 'button';
      b.setAttribute('aria-pressed', String((worn || null) === (key || null)));
      if (key) b.style.cssText = swatchVars(key);
      b.append(html('span', 'ut-dot'), label);
      b.disabled = pending;
      b.onclick = () => equip(id);
      return b;
    };
    chips.appendChild(chip('Mặc định', null, null));
    themeList.filter(t => t.owned).forEach(t => chips.appendChild(chip(t.icon + ' ' + t.name, t.id, keyOf(t.id))));
    box.appendChild(chips);
    if (!themeList.some(t => t.owned)) box.appendChild(html('p', 'ut-card-desc', 'Bạn chưa có bộ giao diện nào. Ghé Cửa hàng để xem thử và mua bằng Xu.'));
    const toggle = html('label', 'ut-fx-toggle');
    const input = html('input'); input.type = 'checkbox'; input.id = 'ui-theme-fx-enabled';
    input.checked = fxEnabled() && !reduced.matches; input.disabled = reduced.matches;
    input.onchange = () => { store.set(FX, input.checked ? null : 'off'); mountFx(root.dataset.uiTheme || null); };
    toggle.append(input, reduced.matches ? 'Hiệu ứng động (đã tắt vì máy bạn chọn giảm chuyển động)' : 'Hiệu ứng động (dơi bay, tuyết rơi...)');
    box.appendChild(toggle);
  }

  // Thư viện: an extra "Giao diện" tab next to Linh vật / Ngoại trang / Thành tựu.
  let libraryOn = false;
  function renderLibrary() {
    const tab = document.getElementById('collection-tab-themes');
    if (tab) {
      tab.querySelector('span').textContent = themeList.length ? themeList.filter(t => t.owned).length + '/' + themeList.length : '';
      tab.setAttribute('aria-pressed', String(libraryOn));
    }
    if (!libraryOn) return;
    const grid = document.getElementById('collection-grid');
    if (!grid) return;
    grid.classList.remove('is-grouped');
    grid.replaceChildren();
    const list = html('div', 'ut-lib-grid');
    themeList.forEach(theme => {
      const key = keyOf(theme.id);
      if (!valid(key)) return;
      const tile = html('button', 'ut-lib-tile' + (theme.owned ? '' : ' is-locked'));
      tile.type = 'button';
      tile.style.cssText = swatchVars(key);
      tile.appendChild(mini(key));
      tile.appendChild(html('strong', '', `${theme.icon} ${theme.name}`));
      tile.appendChild(html('span', '', theme.equipped ? '✓ Đang dùng' : theme.owned ? 'Đã sở hữu · bấm để dùng'
        : theme.unlock_source === 'EVENT' ? 'Quà sự kiện' : `Cửa hàng · ${theme.price_coins} Xu${theme.minimum_level > 1 ? ` · Cấp ${theme.minimum_level}` : ''}`));
      tile.onclick = () => {
        if (theme.owned) { if (!theme.equipped) equip(theme.id); return; }
        window.closeCollection?.();
        window.SidebarNavigation?.openShop('shop-themes');
      };
      list.appendChild(tile);
    });
    grid.appendChild(list);
    const detail = document.getElementById('collection-detail');
    if (detail) detail.hidden = true;
  }

  function showLibraryTab() {
    libraryOn = true;
    document.querySelectorAll('#collection-dialog [role="tab"]').forEach(b => b.setAttribute('aria-selected', 'false'));
    const events = document.getElementById('collection-events'); if (events) events.hidden = true;
    renderLibrary();
  }

  function renderAll() { renderShop(); renderSettings(); renderLibrary(); }

  // ---------------------------------------------------------------- wiring
  function hookNav() {
    if (typeof window.navTo === 'function' && !window.navTo.__ut) {
      const original = window.navTo;
      const wrapped = function (view) {
        const result = original.apply(this, arguments);
        root.classList.toggle('ut-quiet', QUIET_VIEWS.includes(view));
        if (view === 'shop') load();
        return result;
      };
      wrapped.__ut = true;
      window.navTo = wrapped;
    }
    if (typeof window.openCollection === 'function' && !window.openCollection.__ut) {
      const original = window.openCollection;
      const wrapped = function (startTab) {
        libraryOn = false;
        const events = document.getElementById('collection-events'); if (events) events.hidden = false;
        const result = original.apply(this, startTab === 'themes' ? ['items'] : arguments);
        renderLibrary();
        if (startTab === 'themes') showLibraryTab();
        if (!themeList.length) load();
        return result;
      };
      wrapped.__ut = true;
      window.openCollection = wrapped;
    }
  }

  function init() {
    const tab = document.getElementById('collection-tab-themes');
    if (tab) tab.onclick = showLibraryTab;
    // The library loads asynchronously and redraws its grid; keep the themes tab on top while chosen.
    const grid = document.getElementById('collection-grid');
    if (grid) new MutationObserver(() => {
      if (libraryOn && !grid.querySelector(':scope > .ut-lib-grid')) showLibraryTab();
    }).observe(grid, { childList: true });
    document.querySelectorAll('#collection-dialog [role="tab"]').forEach(b => b.addEventListener('click', () => {
      libraryOn = false;
      const events = document.getElementById('collection-events'); if (events) events.hidden = false;
      renderLibrary();
    }));
    hookNav();
    setTimeout(hookNav, 0);
    applyKey(previewing?.key || worn);
    if (root.dataset.uiTheme && !fx.layer) mountFx(root.dataset.uiTheme);
    load();
    // Account switches in this tab (login/logout) and in other tabs.
    setInterval(() => { if (token() !== lastToken) load(); }, 2500);
    addEventListener('storage', event => { if (event.key === 'tok_token') load(); });
    reduced.addEventListener?.('change', () => { mountFx(root.dataset.uiTheme || null); renderSettings(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();

  window.UiThemes = { preview, endPreview, reload: load, buy: buyTheme, equip, themes: () => themeList.slice(), keys: Object.keys(LOOKS) };
})();
