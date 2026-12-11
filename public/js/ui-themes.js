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
      return `<path d="M2 8C6 2 15 1 21 8c-6 7-15 6-19 0z" fill="${c1}"/><path d="M20 8l7-6v12z" fill="${c2}"/>
        <path d="M9 3c1 3 1 7 0 10" stroke="#ffffff88" stroke-width="1.2" fill="none"/><circle cx="6.5" cy="7" r="1.2" fill="#0b2530"/>`;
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
    const run = () => { box.innerHTML = ''; build(box, rects()); };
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
  function maiTree({ x0, y0, len, top, bottom, clearX = -1, clearY = 0, scale = 1 }) {
    seed = 31;
    const SPEED = 150 * scale;
    const segs = [], spots = [];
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
        const kids = depth === 0 ? 7 : depth === 1 ? 3 : 2;
        for (let k = 0; k < kids; k++) {
          const f = depth === 0 ? (k + .3 + rnd() * .5) / kids : .25 + rnd() * .65;
          const p = pts[Math.min(n - 1, first + Math.round(f * (n - 1 - first)))];
          if (!p) continue;
          const side = depth === 0 ? (k % 3 === 2 ? 1 : -1) : (k % 2 ? 1 : -1);
          const kl = L * (depth === 0 ? .34 : .52) * (.7 + rnd() * .5);
          grow(p[0], p[1], p[3] + side * (.55 + rnd() * .5), kl, p[4] * .6, depth + 1, p[2]);
        }
      }
      // Mai flowers sit in little clusters along the twigs and at their tips.
      if (depth >= 1) for (let i = 2; i < n; i++) if (rnd() < (depth >= 2 ? .55 : .3)) spots.push([pts[i][0] + (rnd() - .5) * 6, pts[i][1] + (rnd() - .5) * 6]);
      if (depth >= 1) spots.push([pts[n][0], pts[n][1]]);
    }
    grow(x0, y0, -.03, len, 10 * scale, 0, 0);
    const growEnd = Math.max(...segs.map(sg => sg[5] + sg[6]));
    // Buds and flowers open in a wave from the trunk base outwards.
    const every_ = Math.max(1, Math.ceil(spots.length / 110));
    const order = spots.filter((_, i) => i % every_ === 0).map(p => [p, Math.hypot(p[0] - x0, p[1] - y0)]).sort((a, b) => a[1] - b[1]);
    const far = order.length ? order[order.length - 1][1] : 1;
    let markup = '<g stroke-linecap="round" fill="none">';
    for (const [x1, y1, x2, y2, w, d, dur, depth] of segs) {
      markup += `<path class="ut-seg" pathLength="1" style="--d:${f1(d)}s;--dur:${Math.max(.02, dur).toFixed(3)}s" d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" stroke="${depth ? '#4a372c' : '#3b2b22'}" stroke-width="${f1(w)}"/>`;
      if (depth === 0 && w > 4) markup += `<path class="ut-seg" pathLength="1" style="--d:${f1(d)}s;--dur:${Math.max(.02, dur).toFixed(3)}s" d="M${f1(x1)} ${f1(y1 - w * .22)}L${f1(x2)} ${f1(y2 - w * .22)}" stroke="#7a604e" stroke-width="${f1(w * .22)}" opacity=".7"/>`;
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
        + `<g class="ut-bud${opens ? ' ut-opens' : ''}" style="--d:${f1(tb)}s;--o2:${opens ? f1(tf) : 999}s"><path d="M0 1C-2.6 0-2.8-4 0-6.2 2.8-4 2.6 0 0 1z" fill="#c3c95a" stroke="#6f7a2a" stroke-width=".6"/><path d="M-1.2-4.6C-.4-5.8.4-5.8 1.2-4.6" stroke="#ffd23f" stroke-width="1.2" fill="none"/></g>`;
      if (opens) {
        markup += `<g class="ut-bloom" style="--d:${f1(tf)}s">${[0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a})" d="M0 0C-4.6-1.6-5.6-8.6 0-10 5.6-8.6 4.6-1.6 0 0z" fill="#ffd23f" stroke="#eaa600" stroke-width=".6"/>`).join('')}`
          + `<g stroke="#c2410c" stroke-width=".55">${[20, 80, 140, 200, 260, 320].map(a => `<path transform="rotate(${a})" d="M0 0V-4.6"/>`).join('')}</g><circle r="1.9" fill="#f08c00"/></g>`;
        flowers.push([x, y]);
        lastBloom = Math.max(lastBloom, tf + .9);
      }
      markup += '</g>';
    });
    return { markup, flowers, fallAt: lastBloom + .8 };
  }

  // Particles that fall (snow, petals) or rise (bubbles).
  function particles(layer, count, make, { rise = false, min = 10, max = 18 } = {}) {
    if (still()) return;
    const n = narrow() ? Math.ceil(count / 2) : count;
    for (let i = 0; i < n; i++) {
      const p = html('div', 'ut-fall' + (rise ? ' ut-rise' : ''));
      p.style.cssText = `--x:${f1(rand(-2, 100))}%;--fd:${f1(rand(min, max))}s;--d:${f1(-rand(0, max))}s;--dx:${f1(rand(-80, 80))}px;--r:${f1(rand(-300, 300))}deg;--dd:${f1(rand(2.4, 4.5))}s`;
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

  const SCENES = {
    halloween(layer) {
      placed((box, r) => {
        // Pumpkin vine: from the corner where menu meets header, along the header and down the menu edge.
        const x0 = r.mainLeft - (r.side ? 6 : 0), y0 = r.topBottom - 3;
        const lenH = Math.max(120, r.W - x0 - 16);
        const h = html('div', 'ut-abs', svg(lenH, 40, vine({
          len: lenH, map: (a, c) => [a, 12 + c], dur: 11, pumpkins: narrow() ? [.45, .85] : [.22, .52, .84], jack: 1, sides: [-1, 1, -1]
        }), '', `0 0 ${lenH} 40`));
        h.style.transform = `translate(${f1(x0)}px, ${f1(y0 - 12)}px)`;
        box.appendChild(h);
        // Down the menu edge: edges may overlap, only the page content may not.
        if (r.side) {
          const lenV = Math.max(100, (r.side.bottom - r.topBottom) * .62);
          const v = html('div', 'ut-abs', svg(40, lenV, vine({ len: lenV, map: (a, c) => [14 + c, a], dur: 9, sides: [1, 1, -1], pumpkins: [.7], amp: 4 }), '', `0 0 40 ${lenV}`));
          v.style.transform = `translate(${f1(r.side.right - 15)}px, ${f1(y0)}px)`;
          box.appendChild(v);
        }
      });
      // Behind the content: the corner web with its spider.
      placed((box, r) => {
        // Corner spider web with a spider on a thread.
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
      // A bat flies in, swoops, turns around, flies back and leaves.
      every(16000, 28000, () => {
        // Stays in the header band so it never covers buttons or text below.
        const { W, mainLeft, topBottom } = rects();
        const y = Math.max(2, topBottom / 2 - 18), dir = Math.random() < .5 ? 1 : -1;
        const span = W - mainLeft, X = p => dir > 0 ? mainLeft + p * span : W - p * span;
        fly(svg(46, 29, ART.bat, 'ut-bat', '0 0 64 40'), 'ut-bat-wrap', [
          [X(-.08), y - 6, dir], [X(.25), y + 8, dir, 6 * dir], [X(.5), y - 6, dir, -4 * dir], [X(.62), y + 4, -dir],
          [X(.45), y + 10, -dir, -6 * dir], [X(.3), y - 4, -dir], [X(.36), -50, dir, -10 * dir]
        ], 9500);
      }, 2500);
      // A shy ghost peeks up from the bottom of the page, waves, and sinks back.
      every(34000, 52000, () => {
        const { mainLeft, H } = rects();
        const x = mainLeft + rand(30, 220);
        fly(svg(46, 56, ART.ghost), 'ut-ghost', [[x, H + 10], [x, H - 64, 1, -4], [x + 6, H - 70, 1, 5], [x - 4, H - 66, 1, -5], [x, H - 64], [x, H + 10]], 6200, 'ease-in-out', true);
      }, 9000);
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
        const tree = maiTree({ x0: r.mainLeft - 12, y0: r.topBottom - 5, len: Math.min(760, (r.W - r.mainLeft) * (narrow() ? .9 : .56)),
          top: 4, bottom: r.topBottom + 16, clearX, clearY: r.topBottom - 14, scale: narrow() ? .7 : 1 });
        const holder = html('div', 'ut-abs', svg(r.W, r.topBottom + 50, tree.markup));
        box.appendChild(holder);
        mai.flowers = tree.flowers;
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
      layer.style.color = 'var(--ut-flake)';
      placed((box, r) => {
        // Icicles grow under the header.
        const len = r.W - r.mainLeft - 8;
        seed = 23;
        let ice = '';
        for (let x = 10; x < len - 6; x += 18 + rnd() * 16) {
          const h = 8 + rnd() * 22, w = 5 + rnd() * 5, d = f1(rnd() * 2.4);
          ice += `<path class="ut-icicle" style="--d:${d}s" d="M${f1(x - w / 2)} 0Q${f1(x)} 2 ${f1(x + w / 2)} 0L${f1(x + .6)} ${f1(h)}Q${f1(x)} ${f1(h + 1.5)} ${f1(x - .6)} ${f1(h)}z" fill="url(#ut-ice)" stroke="#a9d4f2" stroke-width=".6"/>`;
          if (h > 22 && rnd() > .5) ice += `<circle class="ut-drip" style="--d:${f1(rnd() * 5)}s" cx="${f1(x)}" cy="${f1(h + 3)}" r="1.6" fill="#9fd3f5"/>`;
        }
        ice += '<defs><linearGradient id="ut-ice" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#bfe3fb" stop-opacity=".8"/></linearGradient></defs>';
        const i = html('div', 'ut-abs', svg(len, 40, ice));
        i.style.transform = `translate(${f1(r.mainLeft + 4)}px, ${f1(r.topBottom - 1)}px)`;
        box.appendChild(i);
      });
      // Behind the menu card: snow resting on its top.
      placed((box, r) => {
        // Snow resting on top of the menu card.
        if (r.side) {
          const w = r.side.width;
          const cap = html('div', 'ut-abs ut-snowcap', svg(w, 20, `<path class="ut-pop" style="--d:.4s;--o:50% 100%" d="M2 18C4 8 14 6 22 9 30 2 46 3 52 9 62 4 78 5 84 10 96 3 112 6 116 11 128 4 146 5 152 10 166 4 182 6 188 11 200 5 218 6 224 12 236 6 ${w - 4} 8 ${w - 2} 18z" fill="#fff" stroke="#cfe6f7" stroke-width="1"/>`, '', `0 0 ${w} 20`));
          cap.style.transform = `translate(${f1(r.side.left)}px, ${f1(r.side.top - 12)}px)`;
          box.appendChild(cap);
        }
      }, true);
      particles(layer, 26, i => i % 3 ? `<i style="display:block;width:${4 + (i % 4)}px;height:${4 + (i % 4)}px;border-radius:50%;background:currentColor;opacity:.85;box-shadow:0 0 4px #ffffffaa"></i>` : svg(12, 12, ART.snowflake, '', '0 0 14 14'), { min: 11, max: 20 });
      // A snowman peeks in from the bottom-right corner and waves.
      every(28000, 42000, () => {
        const { W, H } = rects(), x = W - rand(110, 200);
        const man = `<circle cx="30" cy="62" r="22" fill="#fff" stroke="#9cc3e2" stroke-width="1.5"/><circle cx="30" cy="28" r="15" fill="#fff" stroke="#9cc3e2" stroke-width="1.5"/>
          <path d="M16 17h28l-4-15H20z" fill="#2f4b6b"/><rect x="13" y="15" width="34" height="5" rx="2.5" fill="#d6336c"/>
          <circle cx="25" cy="27" r="2" fill="#17324a"/><circle cx="35" cy="27" r="2" fill="#17324a"/><path d="M30 31l11 3-11 1z" fill="#f08c00"/>
          <path d="M16 41c9 5 19 5 28 0l2 5c-10 6-22 6-32 0z" fill="#3b8fd9"/><path d="M48 52l16-14m-5 4 4 4" stroke="#7a4b12" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
        fly(svg(70, 86, man), 'ut-snowman', [[x, H + 10], [x, H - 80, 1, -3], [x, H - 80, 1, 5], [x, H - 80, 1, -5], [x, H - 80, 1, 4], [x, H + 10]], 6500, 'ease-in-out', true);
      }, 5000);
    },

    sakura(layer) {
      placed((box, r) => {
        const s = narrow() ? .55 : .75;
        const b = html('div', 'ut-abs', svg(260 * s, 220 * s, branch({
          flip: true, fill: '#ffc4d6', center: '#e0628a', notched: true, wood: '#6b3a2a', dur: 5,
          flowers: [[42, 70, 1.1], [60, 86, .5], [212, 102, 1], [206, 128, .5], [102, 76, 1], [110, 100, .5], [22, 108, .95], [52, 104, .5], [196, 120, .9], [150, 140, .5], [170, 152, .85], [86, 110, .8], [132, 128, .45]]
        }), '', '0 0 260 220'));
        b.style.transform = `translate(${f1(r.mainLeft - 6)}px, ${f1(r.H - 220 * s)}px)`;
        box.appendChild(b);
      }, true);
      placed((box, r) => {
        // A smaller sprig peeking over the header's right side.
        if (!narrow()) {
          const t = html('div', 'ut-abs', svg(150, 70, `<path class="ut-grow-path" pathLength="1" style="--dur:3s" d="M150 10C120 14 96 26 60 30 40 32 22 40 6 52" stroke="#6b3a2a" stroke-width="3" fill="none" stroke-linecap="round"/>
            ${[[60, 30, 1], [100, 20, .9], [30, 40, .8], [128, 14, .5], [8, 52, .75]].map(([x, y, sc], i) => `<g transform="translate(${x} ${y}) scale(${sc})"><g class="ut-pop" style="--d:${f1(1.5 + i * .3)}s">${ART.flower('#ffc4d6', '#e0628a', 7, true)}</g></g>`).join('')}`));
          t.style.transform = `translate(${f1(r.W - 150)}px, ${f1(r.topBottom - 14)}px)`;
          box.appendChild(t);
        }
      });
      particles(layer, 14, i => svg(14, 14, `<path transform="translate(7 7) rotate(${i * 33})" d="M0-6C4-4 5 2 0 6-5 2-4-4 0-6z" fill="${i % 4 ? '#ffc4d6' : '#ff9ebb'}" stroke="#f29bb6" stroke-width=".5"/>`), { min: 12, max: 20 });
      // A butterfly flutters across now and then.
      every(24000, 38000, () => {
        const { W, H } = rects(), y = rand(H * .3, H * .7);
        fly(svg(26, 22, '<g class="ut-bfly"><path d="M13 11C8 0 0 2 2 9c1 4 6 4 11 2zM13 11c5-11 13-9 11-2-1 4-6 4-11 2zM13 12c-4 2-8 7-5 9 3 1 5-4 5-9zm0 0c4 2 8 7 5 9-3 1-5-4-5-9z" fill="#f7a8c1" stroke="#c2416c" stroke-width=".7"/></g><path d="M13 7v10" stroke="#4a2b36" stroke-width="1.4"/>'),
          'ut-butterfly', [[-30, y], [W * .25, y - 60, 1, 10], [W * .5, y + 20, 1, -8], [W * .75, y - 40, 1, 6], [W + 30, y - 10]], 14000, 'linear', true);
      }, 6000);
    },

    ocean(layer, back) {
      back.appendChild(html('div', 'ut-caustics'));
      placed((box, r) => {
        const weed = (x0, flip) => {
          let g = '';
          [[10, 120, '#2f9e6e', 5.2], [26, 160, '#21825a', 4.4], [42, 100, '#38b27c', 6], [56, 136, '#2a8f63', 4.8]].forEach(([x, h, c, sd], i) => {
            g += `<path class="ut-weed" style="--sd:${sd}s" d="M${x} 170C${x - 10} ${170 - h * .3} ${x + 12} ${170 - h * .55} ${x} ${170 - h * .8} ${x - 6} ${170 - h * .9} ${x + 2} ${170 - h} ${x + 4} ${170 - h}C${x + 8} ${170 - h * .8} ${x + 18} ${170 - h * .55} ${x + 6} ${170 - h * .3}L${x + 7} 170z" fill="${c}" opacity=".85"/>`;
          });
          g += '<path d="M0 170c10-10 22-12 34-6 10-8 24-8 36 2v4z" fill="#d9c79a"/><circle cx="20" cy="160" r="5" fill="#ff8fab" opacity=".8"/>';
          const w = html('div', 'ut-abs', svg(72, 170, g));
          w.style.transform = `translate(${f1(x0)}px, ${f1(r.H - 170)}px)${flip ? ' scaleX(-1)' : ''}`;
          box.appendChild(w);
        };
        weed(r.mainLeft + 4, false);
        if (!narrow()) weed(r.W - 76, true);
      }, true);
      particles(back, 18, i => `<i style="display:block;width:${6 + (i % 5) * 3}px;height:${6 + (i % 5) * 3}px;border-radius:50%;border:1.5px solid #ffffffcc;background:radial-gradient(circle at 30% 30%,#ffffffcc 0 18%,#9ff0ea33 40%,transparent 70%)"></i>`, { rise: true, min: 9, max: 17 });
      // A little school of fish swims across.
      every(14000, 24000, () => {
        const { W, H, topBottom } = rects(), dir = Math.random() < .5 ? 1 : -1, y = rand(topBottom + 60, H * .7);
        const colors = [['#ff8a3d', '#ff6b1a'], ['#ffd43b', '#fab005'], ['#74c0fc', '#4dabf7']][Math.floor(Math.random() * 3)];
        const n = 3 + Math.floor(Math.random() * 3);
        for (let k = 0; k < n; k++) {
          const dy = (k % 2 ? 1 : -1) * k * 9, lag = k * 22;
          const xa = dir > 0 ? -60 - lag : W + 60 + lag, xb = dir > 0 ? W + 80 - lag : -80 + lag;
          fly(svg(28, 16, ART.fish(...colors)), 'ut-fish', [[xa, y + dy, -dir], [(xa + xb) / 2, y + dy - 24, -dir, 3], [xb, y + dy + 8, -dir]], 12000 + k * 300, 'linear', true);
        }
      }, 3000);
    },

    galaxy(layer, back) {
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
        const p = html('div', 'ut-abs', `<div class="ut-bob">${svg(120, 120, `<defs><radialGradient id="ut-pl" cx=".35" cy=".3"><stop offset="0" stop-color="#c9bcff"/><stop offset=".6" stop-color="#8b74ff"/><stop offset="1" stop-color="#4b33c9"/></radialGradient></defs>
          <ellipse cx="60" cy="62" rx="54" ry="13" fill="none" stroke="#3fd6ff" stroke-width="3" opacity=".55" transform="rotate(-18 60 62)"/>
          <circle cx="60" cy="60" r="30" fill="url(#ut-pl)"/><path d="M33 52c14 6 38 6 53-1M31 66c16 5 40 5 57-2" stroke="#ffffff55" stroke-width="3" fill="none"/>
          <path d="M7 79Q60 92 113 45" fill="none" stroke="#3fd6ff" stroke-width="3" opacity=".9"/>
          <circle cx="18" cy="24" r="6" fill="#ffd8a8"/><circle cx="16" cy="22" r="1.5" fill="#f0b77a"/>`)}</div>`);
        p.style.transform = `translate(${f1(r.W - (narrow() ? 100 : 150))}px, ${f1(r.H - (narrow() ? 150 : 170))}px)`;
        box.appendChild(p);
      }, true);
      // Shooting stars.
      every(7000, 13000, () => {
        const { W, topBottom, H } = rects();
        const x = rand(W * .35, W * .95), y = rand(topBottom, H * .35);
        fly('<i style="display:block;width:120px;height:2px;border-radius:2px;background:linear-gradient(90deg,transparent,var(--ut-star))"></i>', 'ut-shoot',
          [[x, y, 1, -28], [x - 240, y + 130, 1, -28]], 1100, 'ease-in', true).animate([{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 0 }], { duration: 1100 });
      }, 2000);
      // A tiny rocket crosses the sky.
      every(30000, 46000, () => {
        const { W, H } = rects(), y = rand(H * .25, H * .6);
        fly(svg(46, 22, '<path d="M8 11C14 3 30 2 42 11 30 20 14 19 8 11z" fill="#eef1ff" stroke="#6a4cf0" stroke-width="1.2"/><circle cx="28" cy="11" r="3.4" fill="#3fd6ff" stroke="#6a4cf0"/><path d="M14 6l-6-5 2 8zm0 10-6 5 2-8z" fill="#ff6b6b"/><path d="M8 11 0 8l3 3-3 3z" fill="#ffb347"/>'),
          'ut-rocket', [[-60, y, 1, -6], [W * .5, y - 50, 1, -4], [W + 60, y - 110, 1, -8]], 11000, 'linear', true);
      }, 12000);
    }
  };

  function mountFx(key) {
    clearFx();
    fx.key = key;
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
  let scenicWas = null;

  function applyKey(key) {
    if (!valid(key)) key = null;
    const before = root.dataset.uiTheme || null;
    if (key) {
      if (!root.classList.contains('ui-themed')) scenicWas = root.classList.contains('scenic-skin');
      root.dataset.uiTheme = key;
      root.classList.add('ui-themed');
      root.classList.remove('scenic-skin');
    } else {
      delete root.dataset.uiTheme;
      if (root.classList.contains('ui-themed')) {
        root.classList.remove('ui-themed');
        if (scenicWas ?? store.get('tok-scenic-skin') !== 'off') root.classList.add('scenic-skin');
      }
    }
    const box = document.getElementById('scenic-skin-enabled');
    if (box) box.disabled = !!key;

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
      grid.appendChild(html('p', 'ut-card-desc', token() ? 'Đang tải các bộ giao diện...' : 'Đăng nhập để xem các bộ giao diện.'));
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
