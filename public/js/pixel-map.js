// Pixel-art ground for the tower map, drawn by code (no image downloads).
// Each chapter is one season of the journey (spring, summer, autumn, winter), painted on a small canvas
// at 1/3 size and shown at 3x with image-rendering: pixelated, the same 3px pixel as the pedestals and the
// day/night switch. Props along the path follow the subject: databases and servers for CSDL, phones and
// clouds for digital transformation. A few tiny animations (blinking LEDs, butterflies, leaves, snow,
// fireflies at night) are CSS on top, and only run while their chapter is on screen.
(() => {
  const S = 3;
  const OUT = '#1d2b4d';

  // ---------- tiny deterministic random ----------
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  const hash = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) >>> 0; h = (h ^ (h >> 13)) * 1274126177 >>> 0; return (h ^ (h >> 16)) / 4294967296; };

  // ---------- seasons ----------
  const SEASONS = {
    spring: { ground: ['#a6d873', '#9bcf69', '#b2df82', '#8cc25e'], tuft: '#79b152', path: ['#f0dca6', '#e3c98b', '#c9a865'], edge: '#7fb85a',
      leaf: ['#c4ec8f', '#8fd062', '#5fa646', '#3f7f3a'], accent: ['#f7a8c8', '#fff3a8', '#ffffff'], fx: 'butterfly' },
    summer: { ground: ['#86c25a', '#7bb851', '#93cc66', '#6fae4a'], tuft: '#5d9a3e', path: ['#ead39a', '#dcc184', '#bf9b59'], edge: '#649f43',
      leaf: ['#a6dc6c', '#6bb544', '#3f8a35', '#2b6a2c'], accent: ['#e94b4b', '#ffd34d', '#ffffff'], fx: 'sparkle' },
    autumn: { ground: ['#c9bd6a', '#bdb05f', '#d4c879', '#ad9f53'], tuft: '#9a8a43', path: ['#ecd3a0', '#dcbd84', '#b58f55'], edge: '#a7964c',
      leaf: ['#ffc65a', '#f08a2c', '#c95a26', '#8f3b1f'], accent: ['#e2552d', '#ffb13d', '#8f3b1f'], fx: 'leaf' },
    winter: { ground: ['#eef4f7', '#e2ebf0', '#f7fbfc', '#d3dee6'], tuft: '#c3d0da', path: ['#c9d3dc', '#b6c2cd', '#8d9cab'], edge: '#cad6df',
      leaf: ['#9fd0b5', '#5f9e83', '#3e7863', '#2b5a4a'], accent: ['#ffffff', '#e94b4b', '#ffd34d'], fx: 'snow' }
  };

  // ---------- sprite builder ----------
  function grid(w, h) { return Array.from({ length: h }, () => Array(w).fill(null)); }
  function outline(g) {
    const h = g.length, w = g[0].length, out = g.map(r => r.slice());
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (g[y][x]) continue;
      if ((g[y][x - 1]) || (g[y][x + 1]) || (g[y - 1] && g[y - 1][x]) || (g[y + 1] && g[y + 1][x])) out[y][x] = OUT;
    }
    return out;
  }
  function blob(g, cx, cy, rx, ry, shade) {
    for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) {
      const nx = (x + .5 - cx) / rx, ny = (y + .5 - cy) / ry;
      if (nx * nx + ny * ny <= 1) g[y][x] = shade(nx, ny, x, y);
    }
  }
  function fromRows(rows, pal) { return rows.map(r => [...r].map(c => (c === '.' ? null : pal[c]))); }

  function tree(season, seed) {
    const L = SEASONS[season].leaf, A = SEASONS[season].accent, r = rng(seed);
    const g = grid(22, 28);
    for (let y = 17; y < 26; y++) for (let x = 9; x < 13; x++) g[y][x] = x === 9 ? '#a0703f' : x === 12 ? '#5e3c22' : '#7d5430';
    g[26][8] = g[26][13] = null;
    blob(g, 11, 10, 10, 9, (nx, ny, x, y) => {
      const d = nx * .7 + ny;
      let c = d < -.75 ? L[0] : d < .05 ? L[1] : d < .7 ? L[2] : L[3];
      if (hash(x, y, seed) < .06 && d < .5) c = L[0];
      return c;
    });
    if (season !== 'winter') for (let i = 0; i < 6; i++) { const x = 3 + Math.floor(r() * 16), y = 3 + Math.floor(r() * 13); if (g[y][x] && g[y][x] !== OUT) g[y][x] = season === 'autumn' ? A[1] : A[r() < .5 ? 0 : 1]; }
    return outline(g);
  }
  function pine(season, seed) {
    const L = SEASONS.winter.leaf, snow = season === 'winter';
    const g = grid(18, 30);
    for (let y = 24; y < 29; y++) for (let x = 8; x < 10; x++) g[y][x] = x === 8 ? '#7d5430' : '#5e3c22';
    const tiers = [[2, 9, 5], [8, 15, 7], [14, 23, 8]];
    for (const [top, bot, half] of tiers) for (let y = top; y <= bot; y++) {
      const w = Math.round(1 + (y - top) / (bot - top) * half);
      for (let x = 9 - w; x < 9 + w; x++) {
        const right = x >= 9;
        let c = y === bot ? L[3] : right ? L[2] : L[1];
        if (x === 9 - w) c = L[0];
        if (snow && (y - top) <= 1 + ((x * 7) % 3 === 0)) c = '#ffffff';
        g[y][x] = c;
      }
    }
    return outline(g);
  }
  function bush(season, seed) {
    const L = SEASONS[season].leaf, A = SEASONS[season].accent;
    const g = grid(16, 10);
    blob(g, 8, 6, 7, 4.5, (nx, ny) => (nx * .6 + ny < -.5 ? L[0] : nx * .6 + ny < .4 ? L[1] : L[2]));
    if (season === 'winter') {
      for (let x = 0; x < 16; x++) for (let y = 0; y < 10; y++) {
        if (!g[y][x]) continue;
        g[y][x] = '#ffffff'; if (g[y + 1] && g[y + 1][x]) g[y + 1][x] = '#e6eef3';
        break;
      }
    } else {
      for (let i = 0; i < 4; i++) { const x = 3 + ((seed * (i + 3)) % 10), y = 3 + ((seed + i) % 4); if (g[y][x]) g[y][x] = A[i % 2]; }
    }
    return outline(g);
  }
  function rock(season) {
    const g = grid(11, 8);
    blob(g, 5.5, 4.5, 5, 3.4, (nx, ny) => (nx * .6 + ny < -.6 ? '#d6d9cf' : nx * .6 + ny < .3 ? '#aab0a3' : '#838a7d'));
    if (season === 'winter') for (let x = 2; x < 9; x++) for (let y = 0; y < 8; y++) if (g[y][x]) { g[y][x] = '#ffffff'; break; }
    return outline(g);
  }
  function flowers(season, seed) {
    const A = SEASONS[season].accent, r = rng(seed), g = grid(12, 7);
    for (let i = 0; i < 4; i++) {
      const x = 1 + Math.floor(r() * 9), y = 1 + Math.floor(r() * 4), c = A[i % 2];
      g[y][x] = '#ffd34d'; if (g[y - 1]) g[y - 1][x] = c; g[y][x - 1] = c; g[y][x + 1] = c; if (g[y + 1]) g[y + 1][x] = '#4f8f3a';
    }
    return g;
  }
  const mushroom = () => outline(fromRows([
    '..rrrr..', '.rwrrwr.', 'rrrrrrrr', '..ssss..', '..ssss..', '..ssss..'
  ], { r: '#d8452f', w: '#ffffff', s: '#f3e6c8' }));
  const snowman = () => {
    const g = grid(12, 18);
    blob(g, 6, 5, 3.6, 3.6, (nx, ny) => (nx * .6 + ny < .4 ? '#ffffff' : '#d5e2ea'));
    blob(g, 6, 12.5, 5.2, 5, (nx, ny) => (nx * .6 + ny < .4 ? '#ffffff' : '#d5e2ea'));
    g[4][5] = g[4][7] = OUT; g[5][6] = '#f08a2c'; g[5][7] = '#f08a2c';
    g[8][3] = g[8][4] = g[8][5] = g[8][6] = g[8][7] = g[8][8] = '#e94b4b';
    g[11][6] = g[13][6] = OUT;
    return outline(g);
  };
  const lamp = () => outline(fromRows([
    '.yyy.', 'yYYYy', 'yYYYy', '.kkk.', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '.kkk.'
  ], { y: '#c98f1d', Y: '#ffe27a', k: '#39414f' }));
  const books = () => outline(fromRows([
    '.rrrrrrrrr', 'rRRRRRRRRr', 'bbbbbbbbb.', 'BBBBBBBBBb', '.ggggggggg', 'gGGGGGGGGg'
  ], { r: '#b8402f', R: '#e0604a', b: '#2f62c0', B: '#5b8be0', g: '#3f8a35', G: '#6bb544' }));

  // Subject props
  const database = () => {
    const g = grid(14, 18);
    for (let y = 3; y < 15; y++) for (let x = 1; x < 13; x++) g[y][x] = x < 4 ? '#6f8fd6' : x > 9 ? '#2d4f9a' : '#4a6fc2';
    blob(g, 7, 15, 6, 2.2, () => '#2d4f9a');
    for (const yy of [7, 11]) for (let x = 1; x < 13; x++) g[yy][x] = '#24417f';
    blob(g, 7, 3, 6, 2.2, (nx, ny) => (ny < 0 ? '#c7d8ff' : '#9cb8f2'));
    g[9][3] = '#5dff8a'; g[13][3] = '#5dff8a';
    return outline(g);
  };
  const server = () => {
    const rows = ['kkkkkkkkkk', 'kssssssssk', 'ksgsssssak', 'kkkkkkkkkk', 'kssssssssk', 'ksgsssssak', 'kkkkkkkkkk', 'kssssssssk', 'ksasssssgk', 'kkkkkkkkkk', 'kssssssssk', 'ksgsssssak', 'kkkkkkkkkk', '.k......k.'];
    return outline(fromRows(rows, { k: '#2b3240', s: '#55607a', g: '#5dff8a', a: '#ffb13d' }));
  };
  const keyProp = () => outline(fromRows([
    '.yyy.......', 'yY.Yyyyyyyy', 'yY.Yy.y.y..', '.yyy.......'
  ], { y: '#d39b22', Y: '#ffe27a' }));
  const tableSign = () => outline(fromRows([
    'wwwwwwwwwwwww', 'wbbbbbbbbbbbw', 'wppppwppppwpw', 'wwwwwwwwwwwww', 'wppppwppppwpw', 'wwwwwwwwwwwww', 'wppppwppppwpw', 'wwwwwwwwwwwww', '......t......', '......t......', '......t......', '.....ttt.....'
  ], { w: '#7d5430', b: '#2f62c0', p: '#fbf8ee', t: '#5e3c22' }));
  const phone = () => outline(fromRows([
    'kkkkkkk', 'kbbbbbk', 'kbccbbk', 'kbbbbbk', 'kbbgcbk', 'kbbbbbk', 'kbccbbk', 'kbbbbbk', 'kkkwkkk', 'kkkkkkk'
  ], { k: '#2b3240', b: '#4aa3ff', c: '#bde3ff', g: '#5dff8a', w: '#ffffff' }));
  const cloud = () => {
    const g = grid(18, 11);
    blob(g, 6, 7, 5, 3.6, (nx, ny) => (ny < -.2 ? '#ffffff' : '#dce9f7'));
    blob(g, 11, 5, 5.5, 4.4, (nx, ny) => (ny < -.2 ? '#ffffff' : '#dce9f7'));
    blob(g, 14, 7.5, 3.4, 3, (nx, ny) => (ny < -.2 ? '#ffffff' : '#dce9f7'));
    for (let x = 9; x < 12; x++) g[7][x] = '#4a6fc2'; g[6][10] = '#4a6fc2'; g[5][10] = '#4a6fc2'; g[6][9] = g[6][11] = '#4a6fc2';
    return outline(g);
  };
  const antenna = () => outline(fromRows([
    'a.......a', '.a.....a.', '..a.k.a..', '....k....', '...kkk...', '...k.k...', '...k.k...', '..k...k..', '..kk.kk..', '..k...k..', '.k.....k.', '.kk...kk.', 'kkkkkkkkk'
  ], { a: '#4aa3ff', k: '#5b6478' }));
  const qrSign = () => {
    const r = rng(7), g = grid(13, 15);
    for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) g[y][x + 1] = '#ffffff';
    const finder = (ox, oy) => { for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) g[oy + y][ox + x] = (x === 1 && y === 1) ? '#ffffff' : '#1d2b4d'; };
    for (let y = 1; y < 10; y++) for (let x = 2; x < 11; x++) if (r() < .45) g[y][x] = '#1d2b4d';
    finder(2, 1); finder(8, 1); finder(2, 7);
    for (let y = 11; y < 15; y++) g[y][6] = '#5e3c22';
    return outline(g);
  };
  const laptop = () => outline(fromRows([
    '.kkkkkkkkk.', '.kbbbbbbbk.', '.kbccbbbbk.', '.kbbbgbbbk.', '.kbbbbbbbk.', '.kkkkkkkkk.', 'sssssssssss', '.sssssssss.'
  ], { k: '#2b3240', b: '#4aa3ff', c: '#bde3ff', g: '#5dff8a', s: '#9aa3b5' }));

  // A small landmark per chapter: a cottage with the subject's emblem on its sign.
  function house(subject, season) {
    const roof = subject === 'csdl' ? ['#5b8be0', '#2f62c0', '#1f4590'] : subject === 'cds' ? ['#4fd1c5', '#2a9d8f', '#1d6f66'] : ['#e0604a', '#b8402f', '#7f2a20'];
    const W = 28, H = 26, g = grid(W, H);
    for (let y = 0; y < 10; y++) for (let x = 13 - y - 1; x <= 14 + y; x++) if (x >= 0 && x < W) g[y + 1][x] = y === 0 ? roof[0] : x < 14 - y + 1 ? roof[0] : x > 13 + y - 1 ? roof[2] : roof[1];
    for (let x = 2; x < 26; x++) g[11][x] = roof[2];
    for (let y = 12; y < 25; y++) for (let x = 4; x < 24; x++) g[y][x] = x < 6 ? '#fff3d6' : x > 21 ? '#d8c39a' : '#f2e3bf';
    for (let y = 17; y < 25; y++) for (let x = 12; x < 16; x++) g[y][x] = x === 12 ? '#9a6a3b' : '#7d5430';
    g[21][14] = '#ffd34d';
    for (const wx of [6, 18]) for (let y = 15; y < 19; y++) for (let x = wx; x < wx + 4; x++) g[y][x] = (x === wx + 1 || y === 16) ? '#7d5430' : '#9fd8ff';
    if (season === 'winter') for (let y = 1; y < 11; y++) for (let x = 0; x < W; x++) if (g[y][x] && (!g[y - 1][x])) g[y][x] = '#ffffff';
    for (let x = 3; x < 25; x++) g[25][x] = '#a89a7c';
    return outline(g);
  }

  const SUBJECT = {
    csdl: [['database', database, 'led'], ['server', server, 'led'], ['table', tableSign], ['database', database, 'led'], ['key', keyProp], ['server', server, 'led']],
    cds: [['phone', phone], ['cloud', cloud], ['antenna', antenna, 'wave'], ['qr', qrSign], ['laptop', laptop]],
    other: [['books', books], ['lamp', lamp, 'glow']]
  };
  function subjectOf(slug) {
    if (slug === 'csdl' || slug === 'co-so-du-lieu') return 'csdl';
    if (slug === 'cds' || slug === 'chuyen-doi-so') return 'cds';
    return 'other';
  }

  // ---------- painting ----------
  const spriteCache = new Map();
  function sprite(key, make) { if (!spriteCache.has(key)) spriteCache.set(key, make()); return spriteCache.get(key); }
  function draw(ctx, g, x0, y0) {
    for (let y = 0; y < g.length; y++) { let x = 0; const row = g[y];
      while (x < row.length) { const c = row[x]; if (!c) { x++; continue; } let e = x; while (e + 1 < row.length && row[e + 1] === c) e++; ctx.fillStyle = c; ctx.fillRect(x0 + x, y0 + y, e - x + 1, 1); x = e + 1; } }
  }
  function groundTile(season) {
    const key = 'tile-' + season;
    if (spriteCache.has(key)) return spriteCache.get(key);
    const P = SEASONS[season], c = document.createElement('canvas'); c.width = c.height = 32;
    const t = c.getContext('2d'); t.fillStyle = P.ground[0]; t.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const h = hash(x, y, season.length);
      if (h < .05) { t.fillStyle = P.ground[1]; t.fillRect(x, y, 1, 1); } else if (h > .97) { t.fillStyle = P.ground[2]; t.fillRect(x, y, 1, 1); }
    }
    for (let i = 0; i < 5; i++) { const x = Math.floor(hash(i, 3, 9) * 29) + 1, y = Math.floor(hash(i, 7, 9) * 29) + 2;
      t.fillStyle = P.tuft; t.fillRect(x, y, 1, 1); t.fillRect(x + 2, y, 1, 1); t.fillRect(x + 1, y - 1, 1, 1); }
    spriteCache.set(key, c);
    return c;
  }
  function disc(ctx, cx, cy, r) { for (let dy = -r; dy <= r; dy++) { const w = Math.floor(Math.sqrt(r * r - dy * dy + .3)); ctx.fillRect(Math.round(cx - w), Math.round(cy + dy), w * 2 + 1, 1); } }

  function paintSection(section, subject, index, style) {
    const detail = style === 'seasons';
    const season = section.dataset.season || 'spring', P = SEASONS[season];
    const W = Math.ceil(section.clientWidth / S), H = Math.ceil(section.clientHeight / S);
    if (!W || !H) return;
    let canvas = section.querySelector(':scope > .pm-ground');
    if (!canvas) { canvas = document.createElement('canvas'); canvas.className = 'pm-ground'; canvas.setAttribute('aria-hidden', 'true'); section.prepend(canvas); }
    canvas.width = W; canvas.height = H; canvas.style.width = W * S + 'px'; canvas.style.height = H * S + 'px';
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    if (detail) ctx.fillStyle = ctx.createPattern(groundTile(season), 'repeat'), ctx.fillRect(0, 0, W, H);
    // Seasons meet in a dithered band instead of a hard line.
    const prev = section.previousElementSibling?.classList.contains('garden-chapter') ? section.previousElementSibling.dataset.season : null;
    if (detail && prev && prev !== season) {
      const tile = groundTile(prev).getContext('2d').getImageData(0, 0, 32, 32).data, band = 28;
      for (let y = 0; y < band; y++) for (let x = 0; x < W; x++) {
        if (hash(x, y, 5) < (1 - y / band) * .95) { const i = ((y % 32) * 32 + (x % 32)) * 4; ctx.fillStyle = `rgb(${tile[i]},${tile[i + 1]},${tile[i + 2]})`; ctx.fillRect(x, y, 1, 1); }
      }
    }

    // Path through the stops, the same curve as the SVG trail, plus lead-ins from and to the chapter edges.
    const lane = section.querySelector('.garden-lane'), sb = section.getBoundingClientRect();
    const pts = [...section.querySelectorAll('.garden-stop')].map(stop => {
      const b = stop.querySelector('.garden-node').getBoundingClientRect();
      return { x: (b.left + b.width / 2 - sb.left) / S, y: (b.top + b.height * .7 - sb.top) / S };
    });
    if (!pts.length) return;
    const mid = (lane.getBoundingClientRect().left - sb.left + lane.clientWidth / 2) / S;
    const all = [{ x: mid, y: -4 }, ...pts, { x: mid, y: H + 4 }];
    const samples = [];
    for (let i = 1; i < all.length; i++) {
      const a = all[i - 1], b = all[i], my = (a.y + b.y) / 2, n = Math.max(8, Math.ceil(Math.abs(b.y - a.y) / 2));
      for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t;
        samples.push({ x: u * u * u * a.x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t * t * t * b.x, y: u * u * u * a.y + 3 * u * u * t * my + 3 * u * t * t * my + t * t * t * b.y }); }
    }
    if (!detail) {
      section.querySelector(':scope > .pm-fx')?.remove();
      const dark = document.documentElement.classList.contains('dark');
      if (style === 'sky') { paintSky(ctx, W, H, index, dark, samples, section); return; }
      if (style === 'notebook') { paintNotebook(ctx, W, H, index, dark, samples); return; }
      // Simple style: the ground is a plain colour from CSS; only a calm pixel path is drawn.
      // Drawn opaque; CSS sets its strength (and flips it to light in dark mode).
      ctx.fillStyle = '#1d2b4d'; samples.forEach(p => disc(ctx, p.x, p.y + 1, 6));
      return;
    }
    ctx.fillStyle = P.edge; samples.forEach(p => disc(ctx, p.x, p.y + 1, 7));
    ctx.fillStyle = P.path[2]; samples.forEach(p => disc(ctx, p.x, p.y, 6));
    ctx.fillStyle = P.path[0]; samples.forEach(p => disc(ctx, p.x, p.y, 5));
    // pebbles on the path
    samples.forEach((p, i) => { if (i % 5) return; const h = hash(Math.round(p.x), Math.round(p.y), index);
      if (h < .5) { ctx.fillStyle = P.path[1]; ctx.fillRect(Math.round(p.x + (h - .25) * 12), Math.round(p.y + (hash(i, 2) - .5) * 6), 2, 1); } });

    // Props: seeded positions away from the path, the stop labels and the chapter heading.
    const r = rng(index * 977 + W);
    const placed = [];
    const clear = (x, y, w, h) => {
      if (y < 30 || y + h > H - 4 || x < 2 || x + w > W - 2) return false;
      const cx = x + w / 2, cy = y + h;
      for (const p of samples) if (Math.abs(p.x - cx) < w / 2 + 16 && p.y > y - 14 && p.y < cy + 12) return false;
      for (const q of placed) if (x < q.x + q.w + 3 && x + w + 3 > q.x && y < q.y + q.h + 2 && y + h + 2 > q.y) return false;
      return true;
    };
    const nature = season === 'winter'
      ? [['pine', 4], ['bush', 2], ['rock', 2], ['snowman', .2]]
      : season === 'autumn' ? [['tree', 3], ['pine', 1], ['bush', 2], ['rock', 1.5], ['mushroom', 1.5], ['flowers', 1]]
      : [['tree', 3], ['bush', 2.5], ['flowers', 3], ['rock', 1.5]];
    const pick = () => { const tot = nature.reduce((s, n) => s + n[1], 0); let v = r() * tot; for (const n of nature) { v -= n[1]; if (v <= 0) return n[0]; } return nature[0][0]; };
    const make = (name, seed) => sprite(name + season + (seed % 4), () => ({
      tree: () => tree(season, seed % 4 + 1), pine: () => pine(season, seed), bush: () => bush(season, seed % 4 + 1), rock: () => rock(season),
      flowers: () => flowers(season, seed % 4 + 1), mushroom, snowman
    })[name]());
    const props = [], fx = [];
    const area = W * H, natureCount = Math.round(area / 2000), subjectCount = Math.max(3, Math.round(area / 5000));
    const tryPlace = (g, tag) => {
      for (let tries = 0; tries < 30; tries++) {
        const w = g[0].length, h = g.length, x = Math.floor(r() * (W - w)), y = Math.floor(r() * (H - h));
        if (clear(x, y, w, h)) { placed.push({ x, y, w, h }); props.push({ g, x, y, tag }); return true; }
      }
      return false;
    };
    const subj = SUBJECT[subject];
    // Landmark near the start of the chapter, beside the path.
    {
      const g = sprite('house' + subject + season, () => house(subject, season)), w = g[0].length, h = g.length;
      const start = pts[0];
      for (const dx of [-60, 40, -90, 70]) {
        const x = Math.round(start.x + dx), y = Math.round(start.y + 6);
        if (clear(x, y, w, h)) { placed.push({ x, y, w, h }); props.push({ g, x, y, tag: 'house' }); break; }
      }
    }
    for (let i = 0; i < subjectCount; i++) { const [name, mk, tag] = subj[(i + index) % subj.length]; tryPlace(sprite(name, mk), tag); }
    for (let i = 0; i < natureCount; i++) { const name = pick(); tryPlace(make(name, Math.floor(r() * 1000)), null); }
    props.sort((a, b) => (a.y + a.g.length) - (b.y + b.g.length)).forEach(p => {
      const w = p.g[0].length, h = p.g.length;
      ctx.fillStyle = 'rgba(29,43,77,.16)'; ctx.fillRect(p.x + 2, p.y + h - 1, w - 4, 2);
      draw(ctx, p.g, p.x, p.y);
      if (p.tag) fx.push(p);
    });

    // Small animated details over the canvas.
    section.querySelector(':scope > .pm-fx')?.remove();
    const layer = document.createElement('div'); layer.className = 'pm-fx'; layer.setAttribute('aria-hidden', 'true');
    let html = '';
    for (const p of fx) {
      const w = p.g[0].length, h = p.g.length;
      if (p.tag === 'led') html += `<i class="pm-led" style="left:${(p.x + 3) * S}px;top:${(p.y + Math.floor(h / 2)) * S}px;--d:${(r() * 2).toFixed(2)}s"></i>`;
      if (p.tag === 'wave') html += `<i class="pm-wave" style="left:${(p.x + w / 2) * S}px;top:${p.y * S}px"></i>`;
      if (p.tag === 'house') html += `<i class="pm-window" style="left:${(p.x + 6) * S}px;top:${(p.y + 15) * S}px"></i><i class="pm-window" style="left:${(p.x + 18) * S}px;top:${(p.y + 15) * S}px"></i>`;
      if (p.tag === 'glow') html += `<i class="pm-glow" style="left:${(p.x + w / 2) * S}px;top:${(p.y + 2) * S}px"></i>`;
    }
    const kind = P.fx, n = Math.round(area / 9000) + 3;
    for (let i = 0; i < n; i++) html += `<i class="pm-${kind}" style="left:${Math.floor(r() * W * S)}px;top:${Math.floor(r() * H * S)}px;--d:${(r() * 6).toFixed(2)}s;--s:${(4 + r() * 4).toFixed(2)}s"></i>`;
    for (let i = 0; i < n; i++) html += `<i class="pm-firefly" style="left:${Math.floor(r() * W * S)}px;top:${Math.floor(r() * H * S)}px;--d:${(r() * 4).toFixed(2)}s"></i>`;
    layer.innerHTML = html;
    canvas.after(layer);
  }

  // C. Sky: each chapter is a time of day, from dawn to night, as you climb. Stepped bands, a few clouds or stars.
  const SKY = [
    ['#ffe3c4', '#ffeed6', '#fff6e8'],   // dawn
    ['#cdeaff', '#def2ff', '#eef8ff'],   // day
    ['#f8c7a5', '#e9b6c6', '#cfaed9'],   // dusk
    ['#2d3770', '#262f63', '#1f2754']    // night
  ];
  const SKY_DARK = [['#26305e', '#222a55', '#1d244b'], ['#1f2a52', '#1b2549', '#172041'], ['#2a2450', '#251f48', '#201a40'], ['#151a3a', '#121633', '#0f132c']];
  function cloudAt(ctx, x, y, w, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x + 2, y, w - 4, 1); ctx.fillRect(x, y + 1, w, 3); ctx.fillRect(x + 1, y + 4, w - 2, 1);
    ctx.fillRect(x + Math.floor(w / 3), y - 2, Math.floor(w / 3), 2);
  }
  function paintSky(ctx, W, H, index, dark, samples, section) {
    const pal = (dark ? SKY_DARK : SKY)[index % 4], night = dark || index % 4 === 3;
    section.classList.toggle('pm-night', night);
    const band = Math.ceil(H / pal.length);
    pal.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, i * band, W, band + 1); });
    // dithered seams between bands
    for (let i = 1; i < pal.length; i++) for (let y = -3; y < 3; y++) for (let x = 0; x < W; x++)
      if ((x + y) % 2 === 0 && hash(x, y, i) < .5) { ctx.fillStyle = y < 0 ? pal[i] : pal[i - 1]; ctx.fillRect(x, i * band + y, 1, 1); }
    const r = rng(index * 31 + W);
    if (night) for (let i = 0; i < W * H / 900; i++) { ctx.fillStyle = r() < .8 ? '#ffffff' : '#ffe27a'; const x = Math.floor(r() * W), y = Math.floor(r() * H); ctx.fillRect(x, y, 1, 1); if (r() < .15) { ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); } }
    else for (let i = 0; i < W * H / 14000 + 2; i++) { const w = 10 + Math.floor(r() * 12); cloudAt(ctx, Math.floor(r() * (W - w)), 30 + Math.floor(r() * (H - 40)), w, '#ffffff'); }
    // the path as floating stepping stones
    ctx.fillStyle = night ? '#ffffff30' : '#ffffffb0';
    samples.forEach((p, i) => { if (i % 4 === 0) { ctx.fillRect(Math.round(p.x) - 3, Math.round(p.y), 6, 2); } });
  }
  // D. Notebook: squared paper, a red margin line and the path drawn as a pencil dash line.
  function paintNotebook(ctx, W, H, index, dark, samples) {
    ctx.fillStyle = dark ? '#1f2422' : '#fbf8ef'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = dark ? '#2b3330' : '#e9e3cf';
    for (let x = 4; x < W; x += 8) ctx.fillRect(x, 0, 1, H);
    for (let y = 4; y < H; y += 8) ctx.fillRect(0, y, W, 1);
    ctx.fillStyle = dark ? '#6b3a3a' : '#f1a7a0'; ctx.fillRect(Math.min(26, Math.floor(W * .06)), 0, 1, H);
    ctx.fillStyle = dark ? '#8fa0bf' : '#5b6b8c';
    samples.forEach((p, i) => { if (i % 6 < 3) ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y), 2, 2); });
    // a few pencil doodles in the margins
    const r = rng(index * 53 + W), doodles = [
      ['..x..', '.xxx.', 'xxxxx', '.x.x.'], ['....x', '...x.', 'x.x..', '.x...'], ['.xx.', 'x..x', 'x..x', '.xx.'], ['x...x', '.x.x.', '..x..', '.x.x.', 'x...x']
    ];
    ctx.fillStyle = dark ? '#55625d' : '#c9c1a6';
    for (let i = 0; i < Math.max(3, W * H / 9000); i++) {
      const d = doodles[Math.floor(r() * doodles.length)], side = r() < .5, x = side ? Math.floor(r() * W * .22) + 30 : W - Math.floor(r() * W * .22) - 8, y = 34 + Math.floor(r() * (H - 44));
      d.forEach((row, yy) => [...row].forEach((c, xx) => { if (c === 'x') ctx.fillRect(x + xx, y + yy, 1, 1); }));
    }
  }

  let io = null, ro = null, mo = null;
  const STYLES = ['simple', 'seasons', 'sky', 'notebook'];
  function paint(container, slug, style) {
    // Xem thử kiểu khác: thêm ?mapstyle=sky (simple | seasons | sky | notebook) vào địa chỉ, lựa chọn được nhớ lại.
    const asked = new URLSearchParams(location.search).get('mapstyle');
    if (STYLES.includes(asked)) localStorage.setItem('tok-map-style', asked);
    style = STYLES.includes(style) ? style : (STYLES.includes(localStorage.getItem('tok-map-style')) ? localStorage.getItem('tok-map-style') : 'simple');
    const subject = subjectOf(slug);
    container.classList.add('is-pixel-ground');
    container.classList.toggle('is-simple-ground', style !== 'seasons');
    STYLES.forEach(name => container.classList.toggle('pm-style-' + name, name === style));
    // Sky and notebook choose their colours when painting, so repaint on light/dark change.
    mo?.disconnect();
    if (style === 'sky' || style === 'notebook') {
      mo = new MutationObserver(() => container.querySelectorAll('.garden-chapter').forEach(s => { s.dataset.pmPainted = ''; if (s.classList.contains('pm-live')) { paintSection(s, subject, [...container.querySelectorAll('.garden-chapter')].indexOf(s), style); s.dataset.pmPainted = String(container.clientWidth); } }));
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
    io?.disconnect();
    const root = document.getElementById('app-main-scroll');
    const sections = [...container.querySelectorAll('.garden-chapter')];
    sections.forEach(s => { s.dataset.pmPainted = ''; });
    io = new IntersectionObserver(records => records.forEach(rec => {
      const s = rec.target;
      s.classList.toggle('pm-live', rec.isIntersecting);
      if (rec.isIntersecting && s.dataset.pmPainted !== String(container.clientWidth)) {
        paintSection(s, subject, sections.indexOf(s), style);
        s.dataset.pmPainted = String(container.clientWidth);
      }
    }), { root, rootMargin: '400px 0px' });
    sections.forEach(s => io.observe(s));
  }

  window.PixelMap = { paint, STYLES };
})();
