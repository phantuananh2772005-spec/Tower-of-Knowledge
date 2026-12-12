// Pixel-art pieces for the tower map: the pedestal under each step, a book, a trophy and the small badges.
// Same idea as the day/night switch (js/season-switch.js): a small pixel grid drawn as one inline SVG with
// crispEdges, no image downloads. Colours come from CSS classes (css/tower-map.css), so one drawing serves
// every state (open, current, done, locked, boss) and dark mode.
(() => {
  const cache = new Map();

  // Join pixels of one class into horizontal runs so a pedestal is ~60 rects instead of ~400.
  function rects(grid, w, h) {
    let out = '';
    for (let y = 0; y < h; y++) {
      let x = 0;
      while (x < w) {
        const c = grid[y][x];
        if (!c) { x++; continue; }
        let end = x;
        while (end + 1 < w && grid[y][end + 1] === c) end++;
        out += `<rect class="${c}" x="${x}" y="${y}" width="${end - x + 1}" height="1"/>`;
        x = end + 1;
      }
    }
    return out;
  }

  function fromRows(rows, palette) {
    const h = rows.length, w = rows[0].length;
    const grid = rows.map(row => [...row].map(ch => palette[ch] || ''));
    return { w, h, body: rects(grid, w, h) };
  }

  // A round stone pedestal seen from above at a slant: an elliptical top face and a band of side below it.
  function pedestal(boss) {
    const key = boss ? 'boss' : 'base';
    if (cache.has(key)) return cache.get(key);
    const W = boss ? 38 : 32, H = boss ? 19 : 17, side = boss ? 6 : 5;
    const cx = W / 2, cy = boss ? 6.5 : 6, rx = W / 2 - 1.6, ry = boss ? 5.3 : 4.9;
    const grid = Array.from({ length: H }, () => Array(W).fill(''));
    const inTop = (x, y) => ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inTop(x, y)) grid[y][x] = 'pp-t';
    for (let x = 0; x < W; x++) {
      let bottom = -1;
      for (let y = 0; y < H; y++) if (grid[y][x] === 'pp-t') bottom = y;
      if (bottom < 0) continue;
      for (let y = bottom + 1; y <= bottom + side && y < H - 1; y++) {
        grid[y][x] = y === bottom + side || y === H - 2 ? 'pp-d' : x % 5 === 2 && y > bottom + 1 ? 'pp-d' : 'pp-s';
      }
      grid[bottom][x] = 'pp-r'; // the front lip of the top face
    }
    // Light catches the back rim of the top face.
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
      if (grid[y][x] === 'pp-t') { if (x > 3 && x < W - 4) grid[y][x] = 'pp-h'; break; }
    }
    // Where the pet or icon stands: a soft pixel shadow in the middle of the top face.
    const sx = boss ? 8 : 7, sy = 1.6;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (grid[y][x] === 'pp-t' && ((x + .5 - cx) / sx) ** 2 + ((y + .5 - (cy + 1)) / sy) ** 2 <= 1) grid[y][x] = 'pp-sh';
    }
    // 1px outline around the whole shape.
    const solid = (x, y) => y >= 0 && y < H && x >= 0 && x < W && grid[y][x] && grid[y][x] !== 'pp-o';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!grid[y][x] && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) grid[y][x] = 'pp-o';
    }
    const svg = `<svg class="pp-base" viewBox="0 0 ${W} ${H}" width="${W * 3}" height="${H * 3}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${rects(grid, W, H)}</svg>`;
    cache.set(key, svg);
    return svg;
  }

  function sprite(key, cls, rows, palette, scale) {
    if (cache.has(key)) return cache.get(key);
    const { w, h, body } = fromRows(rows, palette);
    const svg = `<svg class="${cls}" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${body}</svg>`;
    cache.set(key, svg);
    return svg;
  }

  // Open book with an orange bookmark. o outline, c cover, k cover shade, p page, l text line, m bookmark.
  const book = () => sprite('book', 'pp-icon pp-book', [
    '..oooooo.oooo..',
    '.oppppppoppmmo.',
    'opllllppopplmmo',
    'oppppppoppplmmo',
    'opllllpoplllmmo',
    'oppppppopppmmmo',
    'oplllppopllllpo',
    'oppppppoppppppo',
    'occccccocccccco',
    '.okkkkkkkkkkko.',
    '..ooooooooooo..'
  ], { o: 'pi-o', c: 'pi-c', k: 'pi-k', p: 'pi-p', l: 'pi-l', m: 'pi-m' }, 3);

  // Trophy for the end-of-chapter challenge. y gold, h highlight, d gold shade.
  const trophy = () => sprite('trophy', 'pp-icon pp-trophy', [
    '..ooooooooo..',
    'oooyhyyyyyooo',
    'oyoyhyyyyyoyo',
    'oyoyhyyyyyoyo',
    '.ooyyyyyyydo.',
    '...oyyyyydo..',
    '....oyyydo...',
    '.....oydo....',
    '.....oydo....',
    '....oyyydo...',
    '...ooooooooo.',
    '...oddddddo..',
    '...oooooooo..'
  ], { o: 'pi-o', y: 'pt-y', h: 'pt-h', d: 'pt-d' }, 3);

  const check = () => sprite('check', 'pp-badge-art', [
    '.ooooooo.',
    'ogggggggo',
    'oggggggwo',
    'ogwgggwwo',
    'ogwwgwwgo',
    'oggwwwggo',
    'ogggwgggo',
    '.ooooooo.'
  ], { o: 'pi-o', g: 'pb-g', w: 'pb-w' }, 3);

  const lock = () => sprite('lock', 'pp-badge-art', [
    '..ooooo..',
    '.oo...oo.',
    '.o.....o.',
    'ooooooooo',
    'olllllllo',
    'olllolllo',
    'olllolllo',
    'olllllllo',
    'ooooooooo'
  ], { o: 'pi-o', l: 'pb-l' }, 3);

  // ---------- Bệ theo chủ đề bản đồ (js/pixel-map.js chọn chủ đề) ----------
  // Mỗi chủ đề vẽ bệ cùng khung 32x17 (thử thách 38x19) để pet, sách, cúp và huy hiệu vẫn đứng đúng chỗ.
  // Màu viết thẳng vào hình; trạng thái "chưa mở" được làm xám bằng CSS, "đã qua" có dấu tích.
  const H01 = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) >>> 0; h = (h ^ (h >> 13)) * 1274126177 >>> 0; return (h ^ (h >> 16)) / 4294967296; };
  const blank = (W, H) => Array.from({ length: H }, () => Array(W).fill(''));
  // Elliptical top face + side band, with the same slots as the stone pedestal.
  function disk(W, H, side, cy, rx, ry, shadow = true) {
    const cx = W / 2, g = blank(W, H);
    const d = (x, y) => ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d(x, y) <= 1) g[y][x] = 't';
    const bottoms = [];
    for (let x = 0; x < W; x++) {
      let b = -1;
      for (let y = 0; y < H; y++) if (g[y][x] === 't') b = y;
      bottoms[x] = b;
      if (b < 0) continue;
      for (let y = b + 1; y <= b + side && y < H - 1; y++) g[y][x] = y === b + side || y === H - 2 ? 'd' : 's';
      g[b][x] = 'r';
    }
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (g[y][x] === 't') { if (x > 3 && x < W - 4) g[y][x] = 'h'; break; }
    if (shadow) {
      const sx = W > 34 ? 8 : 7;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === 't' && ((x + .5 - cx) / sx) ** 2 + ((y + .5 - (cy + 1)) / 1.6) ** 2 <= 1) g[y][x] = 'sh';
    }
    return { g, d, cx, cy, rx, ry, bottoms, side };
  }
  function ring(g, W, H) {
    const solid = (x, y) => y >= 0 && y < H && x >= 0 && x < W && g[y][x] && g[y][x] !== 'o';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!g[y][x] && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) g[y][x] = 'o';
  }
  // Runs of one slot become one <rect>; slots in `cls` also get a class (for a CSS flicker or blink).
  function paintSvg(g, pal, cls, attrs, extraClass = {}) {
    const H = g.length, W = g[0].length;
    let body = '';
    for (let y = 0; y < H; y++) {
      let x = 0;
      while (x < W) {
        const k = g[y][x];
        if (!k || !pal[k]) { x++; continue; }
        let e = x;
        while (e + 1 < W && g[y][e + 1] === k) e++;
        body += `<rect x="${x}" y="${y}" width="${e - x + 1}" height="1" fill="${pal[k]}"${extraClass[k] ? ` class="${extraClass[k]}"` : ''}/>`;
        x = e + 1;
      }
    }
    return `<svg class="${cls}" viewBox="0 0 ${W} ${H}" width="${W * 3}" height="${H * 3}" shape-rendering="crispEdges" aria-hidden="true" focusable="false"${attrs || ''}>${body}</svg>`;
  }

  const THEMED = {
    // Bầu trời: bệ là đám mây bồng bềnh; thử thách là giỏ khinh khí cầu.
    sky(boss) {
      if (boss) {
        const W = 38, H = 19, k = disk(W, H, 7, 6.5, 15.6, 4.8, false), g = k.g;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const v = g[y][x];
          if (v === 't' || v === 'h') g[y][x] = k.d(x, y) > .62 ? 'rim' : 'in';
          if (v === 's') g[y][x] = (x + y) % 3 === 0 ? 'wv' : 's';
          if (v === 'r') g[y][x] = 'rim2';
        }
        ring(g, W, H);
        const base = paintSvg(g, { in: '#6b3f1f', rim: '#e0a96a', rim2: '#c98b4a', s: '#c98b4a', wv: '#9a5f2c', d: '#6d4020', o: '#1d2b4d' }, 'pp-base pp-themed');
        // Envelope: round top, tapering skirt, stripes by gore, ropes down to the basket rim.
        const EW = 38, EH = 36, e = blank(EW, EH), cx = 19;
        for (let y = 0; y < 26; y++) {
          const hw = y <= 11 ? Math.sqrt(Math.max(0, 132 - (y - 11.5) ** 2)) : 11.5 - (y - 11.5) * .62;
          for (let x = 0; x < EW; x++) {
            const u = (x + .5 - cx) / hw;
            if (Math.abs(u) > 1) continue;
            const gore = Math.floor((Math.asin(u) / Math.PI + .5) * 6);
            let c = gore % 2 ? 'cr' : 'rd';
            if (u < -.55 && y < 16) c = gore % 2 ? 'crh' : 'rdh';
            if (u > .6) c = gore % 2 ? 'crs' : 'rds';
            if (y === 14 || y === 15) c = 'band';
            e[y][x] = c;
          }
        }
        for (let x = 17; x < 21; x++) { e[26][x] = 'brn'; e[27][x] = 'brn'; }
        const rope = (x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); if (!e[y][x]) e[y][x] = 'rp'; } };
        rope(14, 24, 4, 35); rope(24, 24, 34, 35);
        ring(e, EW, EH);
        // ropes are thin lines: no outline around them
        for (let y = 25; y < EH; y++) for (let x = 0; x < EW; x++) if (e[y][x] === 'o' && ![e[y][x - 1], e[y][x + 1], e[y - 1]?.[x], e[y + 1]?.[x]].some(n => n && n !== 'o' && n !== 'rp')) e[y][x] = '';
        const extra = paintSvg(e, { rd: '#e94b4b', rdh: '#ff7b6b', rds: '#b8343a', cr: '#fff3d6', crh: '#ffffff', crs: '#e9d6ae', band: '#ffd34d', brn: '#6d4020', rp: '#6d4020', o: '#1d2b4d' }, 'pp-extra pp-balloon', ' style="bottom:48px"');
        return base + extra;
      }
      const W = 32, H = 17, g = blank(W, H);
      const puffs = [[16, 8.5, 13.5, 5.2], [8, 7, 5, 4.2], [14, 5, 5.5, 4.4], [20.5, 5, 5.2, 4.2], [26, 7.2, 4.8, 3.8], [4.5, 10, 3.8, 3], [27.5, 10.2, 3.8, 3]];
      const inside = (x, y) => puffs.some(([cx, cy, rx, ry]) => ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1);
      for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) if (inside(x, y)) g[y][x] = 't';
      for (let x = 0; x < W; x++) {
        let top = -1, bot = -1;
        for (let y = 0; y < H; y++) if (g[y][x]) { if (top < 0) top = y; bot = y; }
        if (bot < 0) continue;
        g[top][x] = 'h';
        for (let y = bot - 2; y <= bot; y++) if (g[y]?.[x]) g[y][x] = y === bot ? 'd' : 's';
      }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === 't' && ((x + .5 - 16) / 7) ** 2 + ((y + .5 - 8) / 1.6) ** 2 <= 1) g[y][x] = 'sh';
      ring(g, W, H);
      return paintSvg(g, { t: '#f8fbff', h: '#ffffff', s: '#dbe8f6', d: '#b9cfe8', sh: '#e8f0fa', o: '#7f9fc6' }, 'pp-base pp-themed pp-cloud');
    },

    // Đông: bệ đá phủ tuyết, cột băng nhỏ; thử thách là quả cầu tuyết.
    winter(boss) {
      const W = boss ? 38 : 32, H = boss ? 19 : 17, k = disk(W, H, boss ? 6 : 5, boss ? 6.5 : 6, W / 2 - 1.6, boss ? 5.3 : 4.9), g = k.g;
      for (let x = 0; x < W; x++) {
        const b = k.bottoms[x]; if (b < 0) continue;
        const spill = H01(x, 1, 7) < .55 ? 1 + (H01(x, 2, 7) < .4) : 0;
        for (let y = b + 1; y <= b + spill; y++) if (g[y][x] === 's') g[y][x] = 'snow';
        if (!boss && x % 4 === 1 && H01(x, 3, 7) < .7) for (let y = b + 1 + spill; y <= b + 2 + spill; y++) if (g[y][x] === 's') g[y][x] = 'ice';
        if (boss && g[b + 3]?.[x] === 's') g[b + 3][x] = 'gold';
      }
      ring(g, W, H);
      const pal = boss
        ? { t: '#f7fbff', h: '#ffffff', sh: '#e2edf7', r: '#d4e4f1', snow: '#eef5fb', s: '#a0522d', d: '#6b3416', gold: '#f2c14e', o: '#1d2b4d' }
        : { t: '#f7fbff', h: '#ffffff', sh: '#e2edf7', r: '#d4e4f1', snow: '#eef5fb', ice: '#bfe3ff', s: '#8b9bb0', d: '#66768c', o: '#1d2b4d' };
      const base = paintSvg(g, pal, 'pp-base pp-themed');
      if (!boss) return base;
      // Glass dome: a soft circle with a rim, a highlight and a few flakes inside.
      const EW = 34, EH = 26, e = blank(EW, EH), R = 15.5;
      for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) {
        const dd = Math.hypot(x + .5 - 17, y + .5 - 16.5);
        if (dd > R) continue;
        e[y][x] = dd > R - 1 ? 'rim' : 'glass';
        if (dd < R - 2 && dd > R - 4 && x < 15 && y < 13 && (x + y) % 2 === 0) e[y][x] = 'hi';
        if (e[y][x] === 'glass' && H01(x, y, 11) < .035) e[y][x] = 'flake';
      }
      const extra = paintSvg(e, { glass: '#d7eefc', rim: '#ffffff', hi: '#ffffff', flake: '#ffffff' }, 'pp-extra pp-dome', ' style="bottom:30px"');
      return base + extra;
    },

    // Biển: bệ là lá sen nổi; thử thách là đảo cát nhỏ có cây dừa.
    ocean(boss) {
      if (boss) {
        const W = 38, H = 19, k = disk(W, H, 5, 7, 16.4, 5.6), g = k.g;
        for (let x = 0; x < W; x++) { const b = k.bottoms[x]; if (b >= 0 && g[b + 5]?.[x]) g[b + 5][x] = 'foam'; if (b >= 0 && g[b + 4]?.[x] === 'd') g[b + 4][x] = 's'; }
        ring(g, W, H);
        const base = paintSvg(g, { t: '#f3d79a', h: '#fff0c2', sh: '#e6c47e', r: '#e0bd73', s: '#c9a05a', d: '#a8823f', foam: '#e9fbff', o: '#174b52' }, 'pp-base pp-themed');
        const palm = [
          '....LLLL..............',
          '..LLllllLL....LLLL....',
          '.Lll....llL.LLllllLL..',
          'L.........LLll....llL.',
          '.........LLtL.......LL',
          '.......LLl.t.LL.......',
          '......Ll...t...lL.....',
          '......L....t....L.....',
          '..........ct..........',
          '..........ctc.........',
          '...........t..........',
          '...........tt.........',
          '............t.........',
          '............t.........',
          '............tt........',
          '.............t........',
          '.............t........',
          '.............tt.......',
          '..............t.......',
          '..............t.......',
          '..............tt......'
        ];
        const e = palm.map(r => [...r].map(c => ({ L: 'lf', l: 'lf2', t: 'tr', c: 'co' })[c] || ''));
        ring(e, e[0].length, e.length);
        const extra = paintSvg(e, { lf: '#3f9a4f', lf2: '#7ccf62', tr: '#9a6a3b', co: '#6d4020', o: '#174b52' }, 'pp-extra pp-palm', ' style="bottom:33px;left:auto;right:-14px;transform:none"');
        return base + extra;
      }
      const W = 32, H = 17, k = disk(W, H, 2, 7, 14.4, 5.6), g = k.g;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!g[y][x]) continue;
        const dx = x + .5 - k.cx, dy = (y + .5 - k.cy) * 2.6, ang = Math.atan2(dy, dx) * 180 / Math.PI;
        if (ang > 18 && ang < 46 && (g[y][x] === 't' || g[y][x] === 'sh' || g[y][x] === 'r' || g[y][x] === 's' || g[y][x] === 'd')) { g[y][x] = ''; continue; }
        if (g[y][x] === 't' && [-150, -110, -70, -30, 90, 140].some(a => Math.abs(((ang - a + 540) % 360) - 180) < 4) && Math.hypot(dx, dy) > 4) g[y][x] = 'v';
      }
      ring(g, W, H);
      return paintSvg(g, { t: '#5fb84a', h: '#8fd862', sh: '#57ad44', v: '#4a9a3b', r: '#3f8a35', s: '#2f6e2a', d: '#25561f', o: '#174b52' }, 'pp-base pp-themed');
    },

    // Bí ngô: bệ là quả bí khắc mặt (mắt sáng nhấp nháy); thử thách là phiến đá trước bia mộ.
    halloween(boss) {
      if (boss) {
        const W = 38, H = 19, k = disk(W, H, 6, 6.5, 16.4, 5.3), g = k.g;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((g[y][x] === 't' || g[y][x] === 's') && H01(x, y, 3) < .12) g[y][x] = 'moss';
        ring(g, W, H);
        const base = paintSvg(g, { t: '#6e6480', h: '#8f86a3', sh: '#5e5570', moss: '#4f7a4a', r: '#4f4760', s: '#3d364b', d: '#2a2535', o: '#0d0814' }, 'pp-base pp-themed');
        const tomb = [
          '.......gggggggg.......',
          '.....ggGGGGGGGGgg.....',
          '....gGGGGGGGGGGGGg....',
          '...gGGGGGGGGGGGGGGg...',
          '..gGGGGGGGGGGGGGGGGg..',
          '..gGGkkGkGkkkGGGGGGg..',
          '..gGGkGkGkGGkGGGGGGg..',
          '..gGGkkGkGkkkGGGGGGg..',
          '..gGGkGkGkGGGGGGGGGg..',
          '..gGGGGGGGGGGGGGGGGg..',
          '..gGGGGGGGGGGGGcGGGg..',
          '..gGGGGGGGGGGGcGGGGg..',
          '..gGGGGGGGGGGGGcGGGg..',
          '..gGGGGGGGGGGGGGGGGg..',
          '..gGGGGGGGGGGGGGGGGg..',
          '..gGGGGGGGGGGGGGGGGg..',
          '..gGGGGGGGGGGGGGGGGg..',
          '..gGGGGGGGGGGGGGGGGg..',
          '..gGGGGGGGGGGGGGGGGg..'
        ];
        const e = tomb.map(r => [...r].map(c => ({ g: 'ts', G: 'tl', k: 'tk', c: 'tc' })[c] || ''));
        ring(e, e[0].length, e.length);
        const extra = paintSvg(e, { ts: '#6f6886', tl: '#9a93ab', tk: '#4a4360', tc: '#5d5570', o: '#0d0814' }, 'pp-extra pp-tomb', ' style="bottom:36px"');
        return base + extra;
      }
      const W = 32, H = 17, k = disk(W, H, 6, 6, 14.4, 4.9, false), g = k.g;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v = g[y][x]; if (!v) continue;
        const nx = (x + .5 - k.cx) / k.rx;
        const col = Math.abs(nx);
        const ribLine = [.36, .72].some(r => Math.abs(col - r) < .045);
        if ((v === 't' || v === 'h') && ribLine) g[y][x] = 'rib';
        if (v === 's' && ribLine) g[y][x] = 'srib';
      }
      // carved face on the side band, lit from inside
      const b = k.bottoms[16], cx = 16;
      const face = [[cx - 6, b + 2], [cx - 5, b + 2], [cx - 5, b + 1], [cx + 4, b + 2], [cx + 5, b + 2], [cx + 4, b + 1],
        ...[-5, -4, -3, -2, -1, 0, 1, 2, 3, 4].map(dx => [cx + dx, b + 4]), [cx - 4, b + 5], [cx - 1, b + 5], [cx + 2, b + 5], [cx - 3, b + 3], [cx, b + 3], [cx + 3, b + 3]];
      face.forEach(([x, y]) => { if (g[y]?.[x] === 's' || g[y]?.[x] === 'srib' || g[y]?.[x] === 'd') g[y][x] = 'glow'; });
      ring(g, W, H);
      return paintSvg(g, { t: '#f08a2c', h: '#ffb35c', sh: '#e07a22', rib: '#c95a26', r: '#c95a26', s: '#e5782a', srib: '#b14d1f', d: '#8f3b1f', glow: '#ffe27a', o: '#120c1c' }, 'pp-base pp-themed', '', { glow: 'pp-flicker' });
    },

    // Ngân Hà: bệ là trạm vệ tinh có tấm pin hai bên; thử thách là trạm lớn có chảo ăng-ten.
    galaxy(boss) {
      const W = boss ? 38 : 32, H = boss ? 19 : 17, k = disk(W, H, 4, boss ? 7 : 6.5, boss ? 11.5 : 9.4, boss ? 4.6 : 4.2), g = k.g;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v = g[y][x]; if (!v) continue;
        const dd = k.d(x, y);
        if ((v === 't' || v === 'h') && dd > .5 && dd < .68) g[y][x] = 'ringc';
        if (v === 's' && x % 3 === 1) g[y][x] = x % 2 ? 'lc' : 'lr';
      }
      const pw = boss ? 6 : 6, py0 = boss ? 4 : 3, py1 = boss ? 10 : 9;
      const left = [1, 1 + pw], right = [W - 1 - pw, W - 1];
      for (const [x0, x1] of [left, right]) for (let y = py0; y < py1; y++) for (let x = x0; x < x1; x++) if (!g[y][x]) g[y][x] = (x - x0) % 2 === 1 && y % 2 === 0 ? 'pl' : 'pn';
      const strutY = Math.round((py0 + py1) / 2);
      for (let x = left[1]; x < W - 1 - pw; x++) if (!g[strutY][x]) g[strutY][x] = 'st';
      ring(g, W, H);
      const base = paintSvg(g, { t: '#c9d1e6', h: '#eef1fb', sh: '#b3bcd6', ringc: '#8e98b8', r: '#8e98b8', s: '#6b7598', d: '#4a5272', lc: '#5ff2ff', lr: '#ff6b8b', pn: '#2f5fc9', pl: '#9ec3ff', st: '#8e98b8', o: '#05051a' }, 'pp-base pp-themed', '', { lc: 'pp-blink', lr: 'pp-blink2' });
      if (!boss) return base;
      const dish = [
        '.....ww......',
        '...wwWWw.....',
        '..wWWWWWw....',
        '.wWWWWWWWw...',
        '.wWWWkWWWw...',
        'wWWWWWWWWw...',
        '.wwWWWWWw....',
        '...wwwww.k...',
        '.........k...',
        '.........k...',
        '........kkk..',
        '.........r...'
      ];
      const e = dish.map(r => [...r].map(c => ({ w: 'dw', W: 'dW', k: 'dk', r: 'dr' })[c] || ''));
      ring(e, e[0].length, e.length);
      const extra = paintSvg(e, { dw: '#c9d1e6', dW: '#eef1fb', dk: '#6b7598', dr: '#ff6b8b', o: '#05051a' }, 'pp-extra pp-dish', ' style="bottom:40px;left:auto;right:-6px;transform:none"', { dr: 'pp-blink2' });
      return base + extra;
    },

    // Anh đào: bệ đá có cánh hoa rơi trên mặt; thử thách có cổng torii đỏ phía sau.
    sakura(boss) {
      const W = boss ? 38 : 32, H = boss ? 19 : 17, k = disk(W, H, boss ? 6 : 5, boss ? 6.5 : 6, W / 2 - 1.6, boss ? 5.3 : 4.9), g = k.g;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v = g[y][x]; if (!v) continue;
        const h = H01(x, y, 21);
        if ((v === 't' || v === 'h' || v === 'r') && h < .09) g[y][x] = h < .045 ? 'p1' : 'p2';
        if (v === 's' && h < .03) g[y][x] = 'p1';
      }
      ring(g, W, H);
      const base = paintSvg(g, { t: '#e5dfd8', h: '#f5f1ec', sh: '#d6cfc6', r: '#c2b9b0', s: '#a79d93', d: '#7e746b', p1: '#f7a8c8', p2: '#ef86ad', o: '#3b2433' }, 'pp-base pp-themed');
      if (!boss) return base;
      const torii = [
        'kkk..............................kkk',
        '.kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk.',
        '..rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr..',
        '.....rr.........kkkk.........rr.....',
        '.....rr.........kyyk.........rr.....',
        '..rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr..',
        '.....rr......................rr.....',
        '.....rr......................rr.....',
        '.....rr......................rr.....',
        '.....rr......................rr.....',
        '.....rr......................rr.....',
        '.....rr......................rr.....',
        '.....rr......................rr.....',
        '.....rr......................rr.....',
        '.....rr......................rr.....',
        '.....rr......................rr.....',
        '.....rr......................rr.....',
        '.....rr......................rr.....',
        '....kkkk....................kkkk....'
      ];
      const e = torii.map(r => [...r].map(c => ({ k: 'tk', r: 'tr', y: 'ty' })[c] || ''));
      ring(e, e[0].length, e.length);
      const extra = paintSvg(e, { tk: '#2b2b33', tr: '#d9363e', ty: '#f2c14e', o: '#3b2433' }, 'pp-extra pp-torii', ' style="bottom:30px"');
      return base + extra;
    },

    // Tết: bệ là mâm sơn son viền vàng; thử thách là trống Tết.
    tet(boss) {
      if (boss) {
        const W = 38, H = 19, k = disk(W, H, 7, 6.5, 16.4, 5.3, false), g = k.g;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const v = g[y][x]; if (!v) continue;
          const dd = k.d(x, y);
          if (v === 't' || v === 'h') g[y][x] = dd > .8 ? 'rim' : dd < .12 ? 'ctr' : dd < .2 ? 'gold' : 'skin';
        }
        for (let x = 0; x < W; x++) { const b = k.bottoms[x]; if (b < 0) continue; if (x % 3 === 0) { if (g[b + 1]?.[x] === 's') g[b + 1][x] = 'stud'; if (g[b + 6]?.[x] === 's') g[b + 6][x] = 'stud'; } }
        ring(g, W, H);
        return paintSvg(g, { skin: '#f0d9a8', rim: '#c8161d', ctr: '#d62828', gold: '#f2b705', r: '#a51219', s: '#c8161d', stud: '#f2b705', d: '#7a0b10', o: '#2a0a0a' }, 'pp-base pp-themed');
      }
      const W = 32, H = 17, k = disk(W, H, 3, 6.5, 14.4, 5), g = k.g;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v = g[y][x]; if (!v) continue;
        const dd = k.d(x, y);
        if (v === 't' || v === 'h') g[y][x] = dd > .74 ? 'rim' : dd > .5 && dd < .58 ? 'line' : 't';
        if (v === 's' && x % 4 === 2) g[y][x] = 'dot';
      }
      ring(g, W, H);
      return paintSvg(g, { t: '#c8161d', sh: '#b0131a', rim: '#f2b705', line: '#e09a0a', r: '#d49a05', s: '#8e0f14', dot: '#f2b705', d: '#5e080c', o: '#2a0a0a' }, 'pp-base pp-themed');
    }
  };

  // pedestal(boss) = bệ đá cũ; pedestal(boss, 'sky' | 'winter' | ...) = bệ theo chủ đề bản đồ.
  const classic = pedestal;
  function themedPedestal(boss, theme) {
    if (!theme || !THEMED[theme]) return classic(boss);
    const key = theme + (boss ? '-boss' : '');
    if (!cache.has(key)) cache.set(key, THEMED[theme](boss));
    return cache.get(key);
  }

  // ---------- Sách (chặng) và cúp (thử thách) theo chủ đề ----------
  // Vẽ không viền rồi tự thêm viền 1px, cùng cỡ với sách/cúp gốc để đặt đúng giữa mặt bệ.
  function icon(rows, pal, cls, outline, live = {}) {
    const w = Math.max(...rows.map(r => r.length)), h = rows.length;
    const g = blank(w + 2, h + 2);
    rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.' && c !== ' ') g[y + 1][x + 1] = c; }));
    ring(g, w + 2, h + 2);
    return paintSvg(g, { ...pal, o: outline }, 'pp-icon ' + cls, '', live);
  }
  // Open book: two pages, spine, cover; themes add wings, snow, an eye...
  function openBookRows(mark) {
    const rows = [];
    for (let y = 0; y < 6; y++) {
      let r = '';
      for (let x = 0; x < 13; x++) {
        if (x === 6) r += y === 0 ? '.' : 's';
        else if (mark && x === 11 && y < 5) r += 'm';
        else if ((y === 2 || y === 4) && ((x > 0 && x < 5) || (x > 7 && x < 11))) r += 'l';
        else r += 'p';
      }
      rows.push(r);
    }
    rows.push('ccccccccccccc', '.kkkkkkkkkkk.');
    return rows;
  }
  const scrollRows = ['.kk.........kk.', 'kEEpppppppppEEk', 'kEEplllplllpEEk', 'kEEpppppppppEEk', 'kEEpllplllllEEk', 'kEEpppppppppEEk', '.kk.........kk.'];
  const starRows = ['.....y.....', '....yyy....', '....yhy....', 'yyyyyhyyyyy', '.yyyhhhyyy.', '..yyyyyyy..', '...yyyyy...', '..yyy.yyy..', '.yy.....yy.'];
  const cupRows = ['yyyyyyyyy', 'yhyyyyyyd', 'yhyyyyyyd', '.yhyyyyd.', '..yyyyd..', '...yyd...', '...yyd...', '..yyyyd..', '.ddddddd.'];

  const ICONS = {
    sky: {
      book: () => { const b = openBookRows(false), wl = ['WW..', 'WWW.', '.WWW', '..WW', '...w'], wr = ['..WW', '.WWW', 'WWW.', 'WW..', 'w...'];
        return icon(b.map((r, y) => (wl[y] || '....') + r + (wr[y] || '....')), { p: '#fbf8ee', l: '#9fb3d6', s: '#7f9fc6', c: '#4aa3ff', k: '#2f7fd0', W: '#ffffff', w: '#dbe8f6' }, 'pp-book', '#1d2b4d'); },
      trophy: () => icon(['rb.......br', '.rb.....br.', '..rb...br..', '...rb.br...', '....rbr....', ...starRows], { y: '#f6c445', h: '#fff1a8', r: '#e94b4b', b: '#4aa3ff' }, 'pp-trophy', '#1d2b4d')
    },
    sakura: {
      book: () => icon(scrollRows, { p: '#fff6ee', l: '#e57fa8', E: '#f7a8c8', k: '#8a4a5e' }, 'pp-book', '#3b2433'),
      trophy: () => {
        const n = 13, rows = Array.from({ length: n }, () => Array(n).fill('.'));
        for (let a = 0; a < 5; a++) { const cx = 6.5 + Math.cos(a * 1.2566 - 1.57) * 3.4, cy = 6 + Math.sin(a * 1.2566 - 1.57) * 3.4;
          for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot(x + .5 - cx, y + .5 - cy); if (d < 2.7) rows[y][x] = d < 1.2 ? 'P' : 'p'; } }
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot(x + .5 - 6.5, y + .5 - 6); if (d < 2.2) rows[y][x] = d < 1 ? 'h' : 'y'; }
        return icon(rows.map(r => r.join('')), { p: '#f7a8c8', P: '#ffd6e6', y: '#f6c445', h: '#fff1a8' }, 'pp-trophy', '#3b2433');
      }
    },
    winter: {
      book: () => { const b = openBookRows(true); b.unshift('.nnn.n..nnnn.'); b[1] = 'nnnnnp.pnnnnn'; b.push('..i...i...i..');
        return icon(b, { n: '#ffffff', p: '#fbf8ee', l: '#9fb3d6', s: '#7f9fc6', m: '#e94b4b', c: '#5fa8d9', k: '#3b7fb8', i: '#bfe3ff' }, 'pp-book', '#1d2b4d'); },
      trophy: () => icon(['.n.......n.', 'nyyyyyyyyyn', ...cupRows.map(r => '.' + r + '.').slice(1)], { y: '#9fd8ff', h: '#ffffff', d: '#5fa8d9', n: '#ffffff' }, 'pp-trophy', '#1d2b4d')
    },
    ocean: {
      book: () => icon(['..gggggggg...', '.gGpppppppgcc', '.gGplllllpgcc', '.gGpppppppgcc', '..gggggggg...'], { g: '#5fb08f', G: '#bde8d4', p: '#fbf3dc', l: '#c9a05a', c: '#a0703f' }, 'pp-book', '#174b52'),
      trophy: () => icon(['.cCc.cCc.cCc.', '.bbbbbbbbbbb.', 'bBBBBBBBBBBBb', 'yyyyyyyyyyyyy', 'bbbbbykybbbbb', 'bBBBByyyBBBBb', 'bBBBBBBBBBBBb', 'bBBBBBBBBBBBb', 'yyyyyyyyyyyyy'],
        { b: '#7d5430', B: '#a0703f', y: '#f2c14e', k: '#3b2a1a', c: '#f6c445', C: '#fff1a8' }, 'pp-trophy', '#174b52')
    },
    halloween: {
      book: () => { const b = openBookRows(true); b[2] = b[2].slice(0, 8) + 'eex' + b[2].slice(11); b[3] = b[3].slice(0, 8) + 'exe' + b[3].slice(11);
        return icon(b, { p: '#efe3c2', l: '#8a6a45', s: '#6b4f8a', m: '#5fd38a', c: '#5b2a86', k: '#3b1a5a', e: '#ffffff', x: '#e94b4b' }, 'pp-book', '#0d0814'); },
      trophy: () => icon(['...kkkkkkk...', '..k.......k..', '.k..c.C.c..k.', 'ooooooooooooo', 'oOyyOOOOOyyOo', 'oOOyOOOOOyOOo', 'oOOOOOyOOOOOo', 'oOyyyyyyyyyOo', '.oOyOyOyOyOo.', '..ooooooooo..'],
        { o: '#c95a26', O: '#f08a2c', y: '#ffe27a', k: '#3b2a1a', c: '#a173e6', C: '#5fd38a' }, 'pp-trophy', '#0d0814', { y: 'pp-flicker' })
    },
    tet: {
      book: () => icon(scrollRows, { p: '#e2332f', l: '#f2b705', E: '#f2b705', k: '#5e080c' }, 'pp-book', '#2a0a0a'),
      trophy: () => icon(['..yy.....yy..', '.yHHy...yHHy.', '.yHHHyyyHHHy.', 'yyHHHHHHHHHyy', 'yYYYYYYYYYYYy', 'yYYYYYYYYYYYy', '.ddddddddddd.'], { y: '#f2b705', H: '#fff1a8', Y: '#f6c445', d: '#c48a1d' }, 'pp-trophy', '#2a0a0a')
    },
    galaxy: {
      book: () => icon(['kkkkkkkkkkkkk', 'kbbbbbbbbbbbk', 'kbCCbbbbbbbbk', 'kbbbbCCCCbbbk', 'kbCCbbbbbbbbk', 'kbbbbCCCbbbbk', 'kbbbbbbbbbbbk', 'kkkkkkwkkkkkk'], { k: '#4a5272', b: '#2a4fa8', C: '#7fe6ff', w: '#eef1fb' }, 'pp-book', '#05051a', { C: 'pp-blink' }),
      trophy: () => icon([...starRows, '....ppp....', '...ppppp...'], { y: '#b9a6ff', h: '#eef1fb', p: '#6b7598' }, 'pp-trophy', '#05051a')
    }
  };
  function themedIcon(kind, theme) {
    if (!theme || !ICONS[theme]) return kind === 'trophy' ? trophy() : book();
    const key = 'icon-' + theme + kind;
    if (!cache.has(key)) cache.set(key, ICONS[theme][kind]());
    return cache.get(key);
  }

  window.PixelPedestal = { pedestal: themedPedestal, themes: Object.keys(THEMED), book: t => themedIcon('book', t), trophy: t => themedIcon('trophy', t), check, lock };
})();
