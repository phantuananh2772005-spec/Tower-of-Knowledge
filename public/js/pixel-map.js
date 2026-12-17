// Nền pixel cho "Bản đồ leo tháp", vẽ bằng code (không tải ảnh).
// Bản đồ đi theo bộ giao diện người học đang mặc (js/ui-themes.js, html[data-ui-theme]); chưa mặc bộ nào thì là bầu trời.
// Mỗi chủ đề có: màu nền, đường nối giữa các chặng, vài đồ vật đặt thưa ở hai bên, bệ riêng (js/pixel-pedestal.js)
// và vài chuyển động nhỏ (chim bay, tuyết rơi, dơi...). Vẽ trên canvas 1/3 kích thước rồi phóng 3 lần cho ra pixel 3px,
// cùng cỡ pixel với bệ và nút sáng/tối. Mỗi chương chỉ vẽ khi sắp cuộn tới, chuyển động chỉ chạy khi chương đang hiện.
// Xem thử một chủ đề mà không cần mua: thêm ?maptheme=winter (sky | sakura | winter | ocean | halloween | tet | galaxy),
// ?maptheme=auto để quay về theo bộ giao diện.
(() => {
  const S = 3;
  const root = document.documentElement;

  // ---------- helpers ----------
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  const hash = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) >>> 0; h = (h ^ (h >> 13)) * 1274126177 >>> 0; return (h ^ (h >> 16)) / 4294967296; };
  const grid = (w, h) => Array.from({ length: h }, () => Array(w).fill(null));
  function outline(g, col = '#1d2b4d') {
    const h = g.length, w = g[0].length, out = grid(w + 2, h + 2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y + 1][x + 1] = g[y][x];
    for (let y = 0; y < h + 2; y++) for (let x = 0; x < w + 2; x++) {
      if (out[y][x]) continue;
      const n = (xx, yy) => yy > 0 && yy <= h && xx > 0 && xx <= w && g[yy - 1][xx - 1];
      if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1)) out[y][x] = col;
    }
    return out;
  }
  function blob(g, cx, cy, rx, ry, shade) {
    for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) {
      const nx = (x + .5 - cx) / rx, ny = (y + .5 - cy) / ry;
      if (nx * nx + ny * ny <= 1) g[y][x] = shade(nx, ny, x, y);
    }
  }
  function fromRows(rows, pal) { const w = Math.max(...rows.map(r => r.length)); return rows.map(r => [...r.padEnd(w, '.')].map(c => (c === '.' ? null : pal[c] || null))); }
  const cache = new Map();
  const sprite = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  function draw(ctx, g, x0, y0) {
    for (let y = 0; y < g.length; y++) { let x = 0; const row = g[y];
      while (x < row.length) { const c = row[x]; if (!c) { x++; continue; } let e = x; while (e + 1 < row.length && row[e + 1] === c) e++; ctx.fillStyle = c; ctx.fillRect(x0 + x, y0 + y, e - x + 1, 1); x = e + 1; } }
  }
  function disc(ctx, cx, cy, r) { for (let dy = -r; dy <= r; dy++) { const w = Math.floor(Math.sqrt(r * r - dy * dy + .3)); ctx.fillRect(Math.round(cx - w), Math.round(cy + dy), w * 2 + 1, 1); } }
  // A grid (or several frames side by side) as a data URL, for the small CSS-animated pieces.
  function art(key, frames) {
    return sprite('url-' + key, () => {
      const list = frames(), w = list[0][0].length, h = list[0].length, c = document.createElement('canvas');
      c.width = w * list.length; c.height = h;
      const ctx = c.getContext('2d');
      list.forEach((g, i) => draw(ctx, g, i * w, 0));
      return { url: c.toDataURL(), w, h, n: list.length };
    });
  }
  // One moving piece: <i> with the sprite as background, frames stepped by CSS.
  function piece(a, cls, x, y, vars = '') {
    return `<i class="pm-a ${cls}" style="left:${Math.round(x)}px;top:${Math.round(y)}px;width:${a.w * S}px;height:${a.h * S}px;background-image:url(${a.url});background-size:${a.w * a.n * S}px ${a.h * S}px;--fw:${-a.w * a.n * S}px;${vars}"></i>`;
  }

  // ---------- shared sprite makers ----------
  function cloudGrid(w, seed, top, under) {
    const h = Math.max(5, Math.round(w * .45)), g = grid(w, h), r = rng(seed), n = 2 + Math.floor(w / 9);
    for (let i = 0; i < n; i++) {
      const cx = w * (.18 + .64 * i / Math.max(1, n - 1)), rr = h * (.3 + r() * .2) * (i === 0 || i === n - 1 ? .72 : 1);
      blob(g, cx, h - rr - .5, rr * 1.2, rr, (nx, ny) => (ny < .25 ? top : under));
    }
    for (let x = Math.round(w * .12); x < Math.round(w * .88); x++) g[h - 1][x] = under;
    return g;
  }
  function tree(pal, trunk, seed, extra) {
    const g = grid(22, 28), r = rng(seed);
    for (let y = 17; y < 27; y++) for (let x = 9; x < 13; x++) g[y][x] = x === 9 ? trunk[0] : x === 12 ? trunk[2] : trunk[1];
    blob(g, 11, 10, 10, 9, (nx, ny, x, y) => {
      const d = nx * .7 + ny;
      let c = d < -.75 ? pal[0] : d < .05 ? pal[1] : d < .7 ? pal[2] : pal[3];
      if (hash(x, y, seed) < .07 && d < .5) c = pal[0];
      return c;
    });
    if (extra) for (let i = 0; i < 7; i++) { const x = 3 + Math.floor(r() * 16), y = 3 + Math.floor(r() * 13); if (g[y][x]) g[y][x] = extra[i % extra.length]; }
    return outline(g);
  }
  function bushGrid(pal, seed, dots, snow) {
    const g = grid(16, 9);
    blob(g, 8, 5.5, 7.5, 4, (nx, ny) => (nx * .6 + ny < -.5 ? pal[0] : nx * .6 + ny < .4 ? pal[1] : pal[2]));
    if (snow) for (let x = 0; x < 16; x++) for (let y = 0; y < 9; y++) if (g[y][x]) { g[y][x] = '#ffffff'; if (g[y + 1]?.[x]) g[y + 1][x] = '#e6eef3'; break; }
    if (dots) for (let i = 0; i < 5; i++) { const x = 2 + Math.floor(hash(i, seed, 4) * 12), y = 2 + Math.floor(hash(seed, i, 5) * 5); if (g[y][x]) g[y][x] = dots[i % dots.length]; }
    return outline(g);
  }
  const birdFrames = (c, o) => [
    fromRows(['k.....k', '.k...k.', '..kkk..', '...k...'], { k: c }),
    fromRows(['.......', 'kk...kk', '..kkk..', '...k...'], { k: c })
  ].map(g => (o ? outline(g, o) : g));
  function moonGrid(r, c, shade, crescent) {
    const n = r * 2 + 2, g = grid(n, n);
    blob(g, r + 1, r + 1, r, r, (nx, ny, x, y) => (hash(x, y, 9) < .08 ? shade : c));
    if (crescent) blob(g, r + 1 + r * .55, r + 1 - r * .25, r * .9, r * .9, () => null);
    return g;
  }

  // ---------- themes ----------
  // ground(ctx, W, H, i, dark, r)  nền;  path(ctx, pts, dark, r)  đường nối;  props(dark)  [tên, hàm vẽ, độ hay gặp, hiệu ứng]
  // fx(dark, W, H, r, i)  chuyển động;  night(dark)  nền tối thì chữ sáng.
  const T = {};

  // Bầu trời: mây làm bệ, khinh khí cầu là boss; chim, máy bay nhỏ, mây lớn trôi chậm. Tối: sao và trăng.
  T.sky = {
    bg: dark => (dark ? '#1a2350' : '#cfe8fb'),
    night: dark => dark,
    ground(ctx, W, H, i, dark, r) {
      if (dark) {
        for (let k = 0; k < W * H / 520; k++) { const x = Math.floor(r() * W), y = Math.floor(r() * H); ctx.fillStyle = r() < .85 ? '#c9d3ff' : '#ffe9a0'; ctx.fillRect(x, y, 1, 1); }
        if (i === 0) draw(ctx, sprite('moon-sky', () => outline(moonGrid(7, '#fff3c4', '#f1df9a', true), '#3a4578')), W - 40, 36);
        return;
      }
      for (let k = 0; k < H / 70; k++) { const w = 20 + Math.floor(r() * 26); draw(ctx, sprite('far' + (k % 5) + w, () => cloudGrid(w, k * 13 + w, '#e4f2fd', '#d8ecfb')), Math.floor(r() * (W - w)), 30 + Math.floor(r() * (H - 50))); }
    },
    path(ctx, pts, dark) {
      // a dotted contrail between the clouds
      pts.forEach((p, k) => { if (k % 6) return; ctx.fillStyle = dark ? '#3c4a85' : '#ffffff'; const big = (k / 6) % 2; ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y), big ? 3 : 2, 2); });
    },
    props: dark => [
      ['balloon', () => outline(fromRows(['..rrrrr..', '.rryyyrr.', 'rryyyyyrr', 'rryyyyyrr', 'rryyyyyrr', '.rryyyrr.', '..rryrr..', '...ryr...', '...n.n...', '...bbb...', '...bbb...'], { r: dark ? '#b8343a' : '#e94b4b', y: dark ? '#e0b43a' : '#ffd34d', n: '#6d4020', b: '#8a5a2e' })), 1],
      ['kite', () => outline(fromRows(['...r...', '..rry..', '.rrryy.', 'rrrryyy', '.bbbyy.', '..bby..', '...b...'], { r: '#e94b4b', y: '#ffd34d', b: '#4aa3ff' })), dark ? 0 : .6]
    ],
    fx(dark, W, H, r) {
      let h = '';
      const cl = n => art('bigcloud' + n + dark, () => [cloudGrid(30 + n * 8, n * 7 + 3, dark ? '#4a5590' : '#ffffff', dark ? '#3a4578' : '#e8f2fc')]);
      for (let k = 0; k < Math.max(2, H / 260); k++) h += piece(cl(k % 3), 'pm-drift', -140, 50 + r() * (H * S - 120), `--dx:${W * S + 280}px;--s:${70 + r() * 50}s;--d:${-r() * 90}s;opacity:${dark ? .5 : .85}`);
      if (dark) {
        for (let k = 0; k < H / 40; k++) h += `<i class="pm-star" style="left:${Math.floor(r() * W * S)}px;top:${Math.floor(r() * H * S)}px;--d:${(r() * 4).toFixed(2)}s"></i>`;
      } else {
        const b = art('bird', () => birdFrames('#2b3550'));
        for (let k = 0; k < Math.max(1, H / 500); k++) {
          const y = 60 + r() * (H * S - 140), d = -r() * 40, s = 26 + r() * 14;
          for (let j = 0; j < 3; j++) h += piece(b, 'pm-drift pm-flap', -60 - j * 26, y + (j % 2) * 14 + j * 4, `--dx:${W * S + 200}px;--s:${s}s;--d:${d}s`);
        }
      }
      const plane = art('plane' + dark, () => [outline(fromRows(['r................', 'rr...............', 'rrwwwwwwwwwwwww..', 'wwwbwbwbwbwbwwwww', '.wwwwwwwwwwwwwwww', '....gggggg.......', '......gg.........'], { w: dark ? '#c9d1e6' : '#ffffff', b: dark ? '#ffe27a' : '#4aa3ff', r: '#e94b4b', g: '#a9b4c6' }))]);
      h += piece(plane, 'pm-drift pm-plane', -90, 80 + r() * (H * S * .5), `--dx:${W * S + 200}px;--s:${44 + r() * 20}s;--d:${-r() * 60}s`);
      return h;
    }
  };

  // Hoa anh đào: đường đi phủ cánh hoa, cây anh đào, đèn đá, ao cá koi; cánh hoa rơi.
  T.sakura = {
    bg: dark => (dark ? '#2a1d2a' : '#fbf0f2'),
    night: dark => dark,
    ground(ctx, W, H, i, dark, r) {
      for (let k = 0; k < W * H / 500; k++) { ctx.fillStyle = dark ? '#352535' : (r() < .5 ? '#f3e1e6' : '#eef0df'); const x = Math.floor(r() * W), y = Math.floor(r() * H); ctx.fillRect(x, y, 2, 1); }
    },
    path(ctx, pts, dark, r) {
      const cols = dark ? ['#b5607f', '#d27a9c', '#8d4a64'] : ['#f7a8c8', '#ffc6db', '#ef86ad'];
      pts.forEach((p, k) => { if (k % 2) return; for (let j = 0; j < 3; j++) { ctx.fillStyle = cols[Math.floor(r() * 3)]; const a = r() * 6.28, d = r() * 6; ctx.fillRect(Math.round(p.x + Math.cos(a) * d), Math.round(p.y + Math.sin(a) * d * .7), r() < .3 ? 2 : 1, 1); } });
    },
    props: () => [
      ['tree', s => tree(['#ffd6e6', '#f7a8c8', '#e57fa8', '#b8577f'], ['#6d4a3a', '#5a3a2c', '#3f2820'], s % 3 + 1, ['#ffffff', '#ffd6e6']), 3],
      ['lantern', () => outline(fromRows(['....g....', '..ggggg..', 'GGGGGGGGG', '...ggg...', '..gyyyg..', '..gyYyg..', '..gyyyg..', '.ggggggg.', '...ggg...', '...ggg...', '..ggggg..', '.ggggggg.'], { g: '#b9b2aa', G: '#8f877e', y: '#ffd98a', Y: '#fff3c4' }), '#3b2433'), 1.4, 'flame'],
      ['pond', () => { const g = grid(24, 11); blob(g, 12, 5.5, 11.5, 5, (nx, ny) => (nx * nx + ny * ny > .7 ? '#b9b2aa' : ny < -.2 ? '#bfe9f5' : '#8fd3e8')); g[5][8] = g[5][9] = g[5][10] = '#f08a2c'; g[4][10] = '#ffffff'; g[7][14] = g[7][15] = g[7][16] = '#ffffff'; g[6][16] = '#f08a2c'; return outline(g, '#3b2433'); }, .8],
      ['bush', s => bushGrid(['#ffd6e6', '#f7a8c8', '#e57fa8'], s, ['#ffffff']), 1.6],
      ['dango', () => outline(fromRows(['.ppp.', '.ppp.', '.www.', '.www.', '.ggg.', '.ggg.', '..k..', '..k..', '..k..'], { p: '#f7a8c8', w: '#fff8ee', g: '#9ccf7a', k: '#a0703f' })), .5]
    ],
    fx(dark, W, H, r) {
      let h = '';
      for (let k = 0; k < H / 45; k++) h += `<i class="pm-petal" style="left:${Math.floor(r() * W * S)}px;top:${Math.floor(r() * H * S)}px;--d:${(-r() * 9).toFixed(2)}s;--s:${(7 + r() * 5).toFixed(2)}s"></i>`;
      return h;
    }
  };

  // Mùa đông: dấu chân trên tuyết, thông phủ tuyết, cáo tuyết, quả cầu tuyết, người tuyết, xe trượt; tuyết rơi.
  T.winter = {
    bg: dark => (dark ? '#1d2a40' : '#e6f0f7'),
    night: dark => dark,
    ground(ctx, W, H, i, dark, r) {
      for (let k = 0; k < W * H / 300; k++) { ctx.fillStyle = dark ? (r() < .7 ? '#24344e' : '#3a4d6c') : (r() < .7 ? '#e0ebf3' : '#ffffff'); ctx.fillRect(Math.floor(r() * W), Math.floor(r() * H), r() < .2 ? 2 : 1, 1); }
    },
    path(ctx, pts, dark) {
      // footprints: two prints side by side, a step apart
      ctx.fillStyle = dark ? '#34476a' : '#c9d9e6';
      pts.forEach((p, k) => {
        if (k % 5) return;
        const n = pts[Math.min(pts.length - 1, k + 1)], dx = n.x - p.x, dy = n.y - p.y, l = Math.hypot(dx, dy) || 1, side = (k / 5) % 2 ? 2 : -2;
        const x = Math.round(p.x - dy / l * side), y = Math.round(p.y + dx / l * side);
        ctx.fillRect(x, y, 2, 3); ctx.fillRect(x, y - 2, 2, 1);
      });
    },
    props: () => [
      ['pine', s => { const g = grid(18, 30), L = ['#9fd0b5', '#5f9e83', '#3e7863', '#2b5a4a'];
        for (let y = 24; y < 29; y++) for (let x = 8; x < 10; x++) g[y][x] = x === 8 ? '#7d5430' : '#5e3c22';
        for (const [top, bot, half] of [[2, 9, 5], [8, 15, 7], [14, 23, 8]]) for (let y = top; y <= bot; y++) {
          const w = Math.round(1 + (y - top) / (bot - top) * half);
          for (let x = 9 - w; x < 9 + w; x++) { let c = y === bot ? L[3] : x >= 9 ? L[2] : L[1]; if (x === 9 - w) c = L[0]; if ((y - top) <= 1 + ((x * 7 + s) % 3 === 0)) c = '#ffffff'; g[y][x] = c; }
        }
        return outline(g); }, 3],
      ['fox', () => outline(fromRows([
        '.w...w..........', '.ww.ww..........', 'wwwwwww.........', 'wkwwwkw.........', 'wwwwwwww........', 'kwwwwwww........', '.wwwwwwww....ww.',
        '..wwwwwwww..wwww', '..wwwwwwwwwwwwsw', '..wwswwwwwwwwsw.', '..ws.ws.wwwww...'
      ], { w: '#ffffff', s: '#cfe0ee', k: '#1d2b4d' })), 1],
      ['globe', () => { const g = grid(12, 14); blob(g, 6, 5.5, 5.5, 5.5, (nx, ny) => (nx < -.3 && ny < -.3 ? '#ffffff' : ny > .45 ? '#ffffff' : '#d7eefc')); g[5][6] = g[6][5] = g[6][6] = g[6][7] = '#3e7863'; g[7][6] = '#7d5430'; g[2][8] = g[4][3] = '#ffffff';
        for (let y = 11; y < 14; y++) for (let x = 1; x < 11; x++) g[y][x] = y === 12 ? '#f2c14e' : '#a0522d'; return outline(g); }, .8],
      ['snowman', () => { const g = grid(12, 18);
        blob(g, 6, 5, 3.6, 3.6, (nx, ny) => (nx * .6 + ny < .4 ? '#ffffff' : '#d5e2ea'));
        blob(g, 6, 12.5, 5.2, 5, (nx, ny) => (nx * .6 + ny < .4 ? '#ffffff' : '#d5e2ea'));
        g[4][5] = g[4][7] = '#1d2b4d'; g[5][6] = g[5][7] = '#f08a2c'; for (let x = 3; x < 9; x++) g[8][x] = '#e94b4b'; g[11][6] = g[13][6] = '#1d2b4d';
        return outline(g); }, .7],
      ['sled', () => outline(fromRows(['.rrrrrrrrrrr..', 'rRRRRRRRRRRRr.', '.y..y....y..yk', 'kkkkkkkkkkkkk.'], { r: '#c8161d', R: '#e94b4b', y: '#7d5430', k: '#5b6478' })), .6],
      ['bush', s => bushGrid(['#9fd0b5', '#5f9e83', '#3e7863'], s, null, true), 1.4]
    ],
    fx(dark, W, H, r) {
      let h = '';
      for (let k = 0; k < H / 30; k++) h += `<i class="pm-snow" style="left:${Math.floor(r() * W * S)}px;top:${Math.floor(r() * H * S)}px;--d:${(-r() * 8).toFixed(2)}s;--s:${(6 + r() * 5).toFixed(2)}s"></i>`;
      return h;
    }
  };

  // Biển: lá sen làm bệ, dây thừng nối phao giữa các chặng, thuyền buồm, chai thư, vịt; cá nhảy, hải âu.
  T.ocean = {
    bg: dark => (dark ? '#0f3a4c' : '#86d4df'),
    night: dark => dark,
    ground(ctx, W, H, i, dark, r) {
      for (let y = 2; y < H; y += 7) for (let x = 0; x < W; x += 3) {
        const h = hash(x, y, 2);
        if (h < .06) { ctx.fillStyle = dark ? '#1a5066' : '#b0e8ef'; ctx.fillRect(x, y, 4, 1); ctx.fillRect(x + 1, y - 1, 2, 1); }
        else if (h > .93) { ctx.fillStyle = dark ? '#0b3040' : '#6fc3d1'; ctx.fillRect(x, y, 3, 1); }
      }
    },
    path(ctx, pts, dark, r, free) {
      // a rope running between floats
      ctx.fillStyle = dark ? '#8a6a45' : '#a0703f';
      pts.forEach((p, k) => { if (k % 2 === 0) ctx.fillRect(Math.round(p.x), Math.round(p.y) + 3, 1, 1); });
      const buoy = sprite('buoy', () => outline(fromRows(['.rrr.', 'rrwrr', 'wwwww', 'rrwrr', '.rrr.'], { r: '#e94b4b', w: '#ffffff' }), '#174b52'));
      pts.forEach((p, k) => { if (k % 22 === 11 && free(p)) draw(ctx, buoy, Math.round(p.x) - 3, Math.round(p.y)); });
    },
    props: () => [
      ['leaf', s => { const g = grid(10, 6); blob(g, 5, 3, 5, 2.8, (nx, ny) => (ny < -.2 ? '#8fd862' : '#5fb84a')); g[1][6] = g[2][6] = g[1][7] = null; if (s % 3 === 0) { g[2][3] = g[2][4] = '#ffb3cf'; g[1][4] = '#ff8fb8'; } return outline(g, '#174b52'); }, 3],
      ['boat', () => outline(fromRows([
        '......k.......', '......kw......', '......kww.....', '......kwww....', '......kwwww...', '......kwwwww..', '....r.kwwwwww.', '...rr.kwwwwwww', '..rrr.k.......',
        'bbbbbbbbbbbbbb', '.bBBBBBBBBBBb.', '..bbbbbbbbbb..'
      ], { w: '#ffffff', r: '#e94b4b', k: '#6d4020', b: '#7d5430', B: '#a0703f' }), '#174b52'), .8],
      ['bottle', () => outline(fromRows(['..gggggggg..', '.gGGGgggggcc', '.gGpGgggggcc', '..gggggggg..'], { g: '#5fb08f', G: '#bde8d4', p: '#fbf3dc', c: '#a0703f' }), '#174b52'), .6],
      ['rock', () => { const g = grid(14, 8); blob(g, 7, 4.5, 6.5, 3.4, (nx, ny) => (nx * .6 + ny < -.5 ? '#c9cfc4' : nx * .6 + ny < .3 ? '#9aa39a' : '#76807a')); g[2][6] = g[3][5] = g[3][6] = g[3][7] = g[4][6] = '#ff8c5a'; g[2][4] = '#3f8a35'; g[1][4] = '#5fb84a'; return outline(g, '#174b52'); }, .9],
      ['duck', () => outline(fromRows(['.....yyy..', '....yyyky.', '....yyyyoo', 'y...yyyy..', 'yyyyyyyyy.', 'yyyyyyyyy.', '.yyyyyyy..'], { y: '#ffd34d', o: '#f08a2c', k: '#1d2b4d' }), '#174b52'), .5]
    ],
    fx(dark, W, H, r) {
      let h = '';
      const fish = art('fish', () => [outline(fromRows(['..oooo..o', '.okoooOoo', 'ooooooooo', '.oooooo.o', '..oooo...'], { o: '#ff8c2b', O: '#ffd34d', k: '#1d2b4d' }), '#174b52')]);
      for (let k = 0; k < H / 220; k++) h += piece(fish, 'pm-jump', r() * (W * S - 60), 80 + r() * (H * S - 140), `--d:${(-r() * 7).toFixed(2)}s`);
      if (!dark) { const g = art('gull', () => birdFrames('#ffffff', '#5b6b8c')); for (let k = 0; k < Math.max(1, H / 450); k++) h += piece(g, 'pm-drift pm-flap', -60, 60 + r() * (H * S - 140), `--dx:${W * S + 200}px;--s:${30 + r() * 15}s;--d:${-r() * 40}s`); }
      for (let k = 0; k < H / 50; k++) h += `<i class="pm-glint" style="left:${Math.floor(r() * W * S)}px;top:${Math.floor(r() * H * S)}px;--d:${(r() * 4).toFixed(2)}s"></i>`;
      return h;
    }
  };

  // Đêm bí ngô: bia mộ, bộ xương nằm, khúc xương, đầu lâu, bí ngô, nến, cây khô; dơi bay, ma lướt qua.
  T.halloween = {
    bg: dark => (dark ? '#17111f' : '#241a33'),
    night: () => true,
    ground(ctx, W, H, i, dark, r) {
      for (let k = 0; k < W * H / 220; k++) { const x = Math.floor(r() * W), y = Math.floor(r() * H); ctx.fillStyle = r() < .6 ? (dark ? '#21182c' : '#2e2240') : (dark ? '#2a3a2c' : '#33452f'); ctx.fillRect(x, y, 1, 1); if (r() < .3) ctx.fillRect(x - 1, y - 1, 1, 1), ctx.fillRect(x + 1, y - 1, 1, 1); }
      // fog: a few soft dithered banks
      for (let k = 0; k < H / 200; k++) { const cx = r() * W, cy = 40 + r() * (H - 60), rx = 30 + r() * 40; ctx.fillStyle = dark ? '#2a2138' : '#3a2e52';
        for (let y = -6; y <= 6; y++) for (let x = -rx; x <= rx; x++) if ((x / rx) ** 2 + (y / 6) ** 2 < 1 && (Math.round(x) + y) % 2 === 0 && hash(Math.round(cx + x), Math.round(cy + y), 4) < .3 * (1 - (x / rx) ** 2)) ctx.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1); }
      if (i === 0) draw(ctx, sprite('moon-h', () => outline(moonGrid(9, '#fff1b8', '#ecd98c', false), '#0d0814')), W - 46, 34);
    },
    path(ctx, pts, dark, r, free) {
      ctx.fillStyle = dark ? '#2b2138' : '#3a2d4f'; pts.forEach(p => disc(ctx, p.x, p.y + 1, 4));
      ctx.fillStyle = dark ? '#3b3050' : '#4d3f66'; pts.forEach((p, k) => { if (k % 4 === 0) ctx.fillRect(Math.round(p.x + (hash(k, 1) - .5) * 6), Math.round(p.y + (hash(k, 2) - .5) * 4), 2, 1); });
      const bone = sprite('bone', () => fromRows(['w...w', '.www.', 'w...w'], { w: '#e8e2d2' }));
      pts.forEach((p, k) => { if (k % 26 === 13 && free(p)) draw(ctx, bone, Math.round(p.x) + 6, Math.round(p.y)); });
    },
    props: () => [
      ['tomb', () => outline(fromRows(['...gggg...', '.gggggggg.', 'gGGGGGGGGg', 'gGkGkkGGGg', 'gGGGGGGGGg', 'gGkkGkkGGg', 'gGGGGGGGGg', 'gGGGGGGGGg', 'gGGGGGGGGg', 'dddddddddd'], { g: '#8a829c', G: '#a69fb8', k: '#5d5570', d: '#4a3f5e' }), '#0d0814'), 2],
      ['cross', () => outline(fromRows(['...gg...', '...gg...', 'gggGGggg', 'gGGGGGGg', '...gG...', '...gG...', '...gG...', '..dddd..'], { g: '#7a7290', G: '#a69fb8', d: '#4a3f5e' }), '#0d0814'), 1],
      ['skeleton', () => outline(fromRows(['.www...............', 'wkwkw..w.w.w.w.....', 'wwwwwwwwwwwwwwwwww.', '.www...w.w.w.w..w..', '...............w.w.', '.................ww'], { w: '#e8e2d2', k: '#1b1529' }), '#0d0814'), .7],
      ['bones', () => outline(fromRows(['ww...ww', '.wwwww.', 'ww...ww'], { w: '#e8e2d2' }), '#0d0814'), 1],
      ['skull', () => outline(fromRows(['.wwwww.', 'wwwwwww', 'wkkwkkw', 'wkkwkkw', 'wwwkwww', '.wwwww.', '.w.w.w.'], { w: '#e8e2d2', k: '#1b1529' }), '#0d0814'), .9],
      ['pumpkin', () => { const g = grid(13, 10); blob(g, 6.5, 6, 6.3, 4, (nx, ny, x) => (Math.abs(Math.abs(nx) - .45) < .08 ? '#c95a26' : nx < -.5 ? '#ffb35c' : '#f08a2c'));
        g[0][6] = g[1][6] = g[1][7] = '#3f8a35'; g[4][4] = g[4][8] = g[5][4] = g[5][8] = g[5][3] = g[5][9] = '#ffe27a'; for (let x = 4; x < 10; x++) g[7][x] = '#ffe27a'; g[8][5] = g[8][7] = '#ffe27a'; return outline(g, '#0d0814'); }, 1.6, 'flame'],
      ['candles', () => outline(fromRows(['..f......', '..F...f..', '..w...F..', '..w...w.f', 'f.w...w.F', 'F.w...w.w', 'w.w...w.w', 'kkkkkkkkk'], { f: '#ffd34d', F: '#ff8c2b', w: '#f1ecdf', k: '#4a3f5e' }), '#0d0814'), 1.1, 'flame'],
      ['deadtree', () => outline(fromRows([
        '........k.......', '..k.....k...k...', '...k...kk..k....', '....k..k..k.....', '.....k.k.k...k..', 'k.....kkk...k...', '.k.....kk..k....', '..kk...kkkk.....',
        '....k..kk.......', '.....kkkk.......', '......kkk.......', '......kkk.......', '......kkk.......', '......kkkk......', '.....kkkkkk.....'
      ], { k: '#4a3d5e' }), '#0d0814'), .9]
    ],
    fx(dark, W, H, r) {
      let h = '';
      const bat = art('bat', () => [fromRows(['kk.....kk', '.kk.k.kk.', '..kkkkk..', '....k....'], { k: '#0d0814' }), fromRows(['.........', '...kkk...', '.kkkkkkk.', 'kk..k..kk'], { k: '#0d0814' })]);
      for (let k = 0; k < Math.max(2, H / 300); k++) h += piece(bat, 'pm-drift pm-flap pm-bat', -40, 50 + r() * (H * S - 120), `--dx:${W * S + 120}px;--s:${16 + r() * 12}s;--d:${-r() * 30}s`);
      const ghost = art('ghost', () => [outline(fromRows(['..wwwww..', '.wwwwwww.', 'wwkwwwkww', 'wwkwwwkww', 'wwwwwwwww', 'wwwwkwwww', 'wwwwwwwww', 'w.ww.ww.w'], { w: '#f4f0ff', k: '#2a2035' }), '#8f86c8')]);
      h += piece(ghost, 'pm-drift pm-ghost', -40, 120 + r() * (H * S - 240), `--dx:${W * S + 120}px;--s:${50 + r() * 20}s;--d:${-r() * 60}s`);
      return h;
    }
  };

  // Tết: mâm son làm bệ, trống Tết là boss; đường rải cánh mai và xu vàng; cây mai, chậu quất, bánh chưng, lì xì, pháo.
  T.tet = {
    bg: dark => (dark ? '#2a1414' : '#fff3e3'),
    night: dark => dark,
    ground(ctx, W, H, i, dark) {
      ctx.fillStyle = dark ? '#331a18' : '#fae7cd';
      for (let y = 8; y < H; y += 24) for (let x = ((y / 24 | 0) % 2) * 12 + 6; x < W; x += 24) { ctx.fillRect(x, y - 1, 1, 1); ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y + 1, 1, 1); }
    },
    path(ctx, pts, dark, r, free) {
      pts.forEach((p, k) => { ctx.fillStyle = r() < .75 ? (dark ? '#c9a227' : '#ffd23f') : (dark ? '#a8302c' : '#e2332f'); const a = r() * 6.28, d = r() * 5; ctx.fillRect(Math.round(p.x + Math.cos(a) * d), Math.round(p.y + Math.sin(a) * d * .7), 1, 1); });
      const coin = sprite('coin', () => outline(fromRows(['.yyy.', 'yYkYy', 'ykkky', 'yYkYy', '.yyy.'], { y: '#f2b705', Y: '#ffe27a', k: '#b8860b' }), '#5e080c'));
      pts.forEach((p, k) => { if (k % 28 === 14 && free(p)) draw(ctx, coin, Math.round(p.x) - 9, Math.round(p.y) - 1); });
    },
    props: () => [
      ['mai', s => tree(['#fff1a0', '#ffd23f', '#f2b705', '#c48a1d'], ['#6d4a3a', '#5a3a2c', '#3f2820'], s % 3 + 1, ['#e2332f', '#ffffff']), 2.4],
      ['quat', () => { const g = grid(14, 17); blob(g, 7, 5.5, 6.5, 5.5, (nx, ny, x, y) => (hash(x, y, 8) < .18 ? '#ff9a1f' : ny < -.3 ? '#7ccf62' : '#3f9a4f'));
        for (let y = 11; y < 17; y++) for (let x = 3 + (y > 14); x < 11 - (y > 14); x++) g[y][x] = y === 12 ? '#f2b705' : '#c8161d'; return outline(g, '#2a0a0a'); }, 1.2],
      ['banhchung', () => outline(fromRows(['gggggggggg', 'gGGGsGGGGg', 'gGGGsGGGGg', 'ssssssssss', 'gGGGsGGGGg', 'gGGGsGGGGg', 'gggggggggg'], { g: '#2f7a3a', G: '#4fa35a', s: '#e8dcb0' }), '#2a0a0a'), 1],
      ['lixi', () => outline(fromRows(['rrrrrrr', 'rRRRRRr', 'rRyyyRr', 'rRyRyRr', 'rRyyyRr', 'rRRRRRr', 'rrrrrrr'], { r: '#c8161d', R: '#e2332f', y: '#f2b705' }), '#2a0a0a'), .9],
      ['phao', () => outline(fromRows(['...k...', '...k...', 'rr.k.rr', 'RR.k.RR', '..rkr..', '..RkR..', 'rr.k.rr', 'RR.k.RR', '..rkr..', '..RkR..', '...y...'], { r: '#c8161d', R: '#e94b4b', k: '#5e080c', y: '#f2b705' }), '#2a0a0a'), .7]
    ],
    fx(dark, W, H, r) {
      let h = '';
      for (let k = 0; k < H / 60; k++) h += `<i class="pm-mai" style="left:${Math.floor(r() * W * S)}px;top:${Math.floor(r() * H * S)}px;--d:${(-r() * 9).toFixed(2)}s;--s:${(7 + r() * 5).toFixed(2)}s"></i>`;
      if (dark) for (let k = 0; k < Math.max(1, H / 500); k++) h += `<i class="pm-firework" style="left:${Math.floor(40 + r() * (W * S - 80))}px;top:${Math.floor(60 + r() * (H * S - 120))}px;--d:${(-r() * 6).toFixed(2)}s"></i>`;
      return h;
    }
  };

  // Ngân Hà: các mốc là trạm vệ tinh; đường nối là chòm sao; hành tinh có vành, mặt trăng nhỏ, thiên thạch, tên lửa;
  // sao băng, đĩa bay, phi hành gia trôi.
  T.galaxy = {
    bg: dark => (dark ? '#0b0a24' : '#141238'),
    night: () => true,
    ground(ctx, W, H, i, dark, r) {
      // nebula: dithered clouds of colour
      for (let k = 0; k < H / 260; k++) { const cx = r() * W, cy = r() * H, rx = 30 + r() * 50, ry = 18 + r() * 26, c = r() < .5 ? (dark ? '#1c1546' : '#2a1f5e') : (dark ? '#0f1c48' : '#16285e');
        ctx.fillStyle = c;
        for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) { const d = (x / rx) ** 2 + (y / ry) ** 2; if (d < 1 && hash(Math.round(cx + x), Math.round(cy + y), 6) < (1 - d) * .8) ctx.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1); } }
      for (let k = 0; k < W * H / 420; k++) { ctx.fillStyle = r() < .8 ? '#e9e4ff' : '#7fe6ff'; const x = Math.floor(r() * W), y = Math.floor(r() * H); ctx.fillRect(x, y, 1, 1); if (r() < .05) { ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); } }
    },
    path(ctx, pts, dark, r, free) {
      ctx.fillStyle = '#6f5fd0'; pts.forEach((p, k) => { if (k % 3 === 0) ctx.fillRect(Math.round(p.x), Math.round(p.y) + 2, 1, 1); });
      ctx.fillStyle = '#e9e4ff'; pts.forEach((p, k) => { if (k % 18 === 9 && free(p)) { const x = Math.round(p.x), y = Math.round(p.y) + 2; ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); } });
    },
    props: () => [
      ['planet', s => { const g = grid(22, 12), c = [['#ffb36b', '#e98a3c'], ['#7fd1ff', '#3f8fd8'], ['#c69cff', '#8a5ed8']][s % 3];
        blob(g, 11, 6, 5, 5, (nx, ny, x, y) => (y % 3 === 0 ? c[1] : nx < -.4 ? '#ffffff' : c[0]));
        for (let x = 0; x < 22; x++) { const y = Math.round(6 + (x - 11) * .18); const d = Math.abs(x - 11); if (d > 4 || y > 6) { if (d < 11) g[y][x] = '#e9d8ff'; } }
        return outline(g, '#05051a'); }, 1],
      ['moon', () => { const g = grid(10, 10); blob(g, 5, 5, 4.6, 4.6, (nx, ny, x, y) => (hash(x, y, 3) < .15 ? '#8e98b8' : nx < -.3 && ny < -.3 ? '#eef1fb' : '#c9d1e6')); return outline(g, '#05051a'); }, 1],
      ['asteroid', s => { const g = grid(9, 7); blob(g, 4.5, 3.5, 4.2, 3, (nx, ny, x, y) => (hash(x, y, s) < .2 ? '#5e5468' : nx * .6 + ny < -.3 ? '#a89cb5' : '#7d7290')); return outline(g, '#05051a'); }, 1.6],
      ['rocket', () => outline(fromRows(['...rr...', '..rwwr..', '..wwww..', '.wwbbww.', '.wwbbww.', '.wwwwww.', '.wwwwww.', 'rwwwwwwr', 'rr.ww.rr', 'r..ff..r', '...FF...'], { r: '#e94b4b', w: '#eef1fb', b: '#3fd6ff', f: '#ffd34d', F: '#ff8c2b' }), '#05051a'), .6]
    ],
    fx(dark, W, H, r) {
      let h = '';
      for (let k = 0; k < H / 45; k++) h += `<i class="pm-star" style="left:${Math.floor(r() * W * S)}px;top:${Math.floor(r() * H * S)}px;--d:${(r() * 4).toFixed(2)}s"></i>`;
      for (let k = 0; k < Math.max(1, H / 400); k++) h += `<i class="pm-shoot" style="left:${Math.floor(r() * W * S)}px;top:${Math.floor(r() * H * S * .8)}px;--d:${(-r() * 9).toFixed(2)}s"></i>`;
      const ufo = art('ufo', () => [outline(fromRows(['....ccc....', '...cCCCc...', '.ggggggggg.', 'gygygygygyg', '.ggggggggg.'], { c: '#7fe6ff', C: '#d8f7ff', g: '#9aa3c0', y: '#ffe27a' }), '#05051a')]);
      h += piece(ufo, 'pm-drift pm-ufo', -50, 80 + r() * (H * S - 200), `--dx:${W * S + 140}px;--s:${38 + r() * 18}s;--d:${-r() * 50}s`);
      const astro = art('astro', () => [outline(fromRows(['..wwwww...', '.wwvvvww..', '.wvVvvvw..', '.wwvvvww..', '..wwwww...', '.wwwwwwww.', 'ww.wwww.ww', 'w..wwww..w', '...ww.ww..', '...ww.ww..'], { w: '#f3f5ff', v: '#3a6fd8', V: '#bde3ff' }), '#05051a')]);
      h += piece(astro, 'pm-float', 20 + r() * (W * S - 80), 120 + r() * (H * S - 240), `--d:${(-r() * 8).toFixed(2)}s`);
      return h;
    }
  };

  const THEMES = Object.keys(T);
  function theme() {
    let q = null;
    try {
      q = new URLSearchParams(location.search).get('maptheme');
      if (q === 'auto') sessionStorage.removeItem('tok-map-theme');
      else if (THEMES.includes(q)) sessionStorage.setItem('tok-map-theme', q);
      q = sessionStorage.getItem('tok-map-theme');
    } catch {}
    if (THEMES.includes(q)) return q;
    const worn = root.dataset.uiTheme;
    return THEMES.includes(worn) ? worn : 'sky';
  }

  // ---------- painting one chapter ----------
  function paintSection(section, name, index) {
    const th = T[name], dark = root.classList.contains('dark');
    const W = Math.ceil(section.clientWidth / S), H = Math.ceil(section.clientHeight / S);
    if (!W || !H) return;
    let canvas = section.querySelector(':scope > .pm-ground');
    if (!canvas) { canvas = document.createElement('canvas'); canvas.className = 'pm-ground'; canvas.setAttribute('aria-hidden', 'true'); section.prepend(canvas); }
    canvas.width = W; canvas.height = H; canvas.style.width = W * S + 'px'; canvas.style.height = H * S + 'px';
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = th.bg(dark); ctx.fillRect(0, 0, W, H);
    const r = rng(index * 977 + W * 7 + name.length);
    th.ground(ctx, W, H, index, dark, r);

    // Path: the same curve as the stops, plus lead-ins from and to the chapter edges.
    const lane = section.querySelector('.garden-lane'), sb = section.getBoundingClientRect();
    const stops = [...section.querySelectorAll('.garden-stop')].map(stop => {
      const b = stop.querySelector('.garden-node').getBoundingClientRect();
      return { x: (b.left + b.width / 2 - sb.left) / S, y: (b.top + b.height * .7 - sb.top) / S };
    });
    section.querySelector(':scope > .pm-fx')?.remove();
    if (!stops.length) return;
    const mid = (lane.getBoundingClientRect().left - sb.left + lane.clientWidth / 2) / S;
    const all = [{ x: mid, y: -4 }, ...stops, { x: mid, y: H + 4 }];
    const pts = [];
    for (let i = 1; i < all.length; i++) {
      const a = all[i - 1], b = all[i], my = (a.y + b.y) / 2, n = Math.max(8, Math.ceil(Math.abs(b.y - a.y) / 2));
      for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t;
        pts.push({ x: u * u * u * a.x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t * t * t * b.x, y: u * u * u * a.y + 3 * u * u * t * my + 3 * u * t * t * my + t * t * t * b.y }); }
    }
    // Leave the pedestals themselves clear of path marks.
    const path = pts.filter(p => !stops.some(s => Math.abs(p.x - s.x) < 18 && p.y > s.y - 14 && p.y < s.y + 6));
    // Big path marks (floats, coins, bones, stars) also keep off the step labels.
    const free = p => !stops.some(s => Math.abs(p.x - s.x) < 32 && p.y > s.y - 18 && p.y < s.y + 30);
    th.path(ctx, path, dark, r, free);

    // Props: few, in the margins, away from the path, the labels and the chapter heading.
    const placed = [];
    const clear = (x, y, w, h) => {
      if (y < 34 || y + h > H - 4 || x < 2 || x + w > W - 2) return false;
      const cx = x + w / 2;
      for (const p of pts) if (Math.abs(p.x - cx) < w / 2 + 30 && p.y > y - 16 && p.y < y + h + 22) return false;
      for (const q of placed) if (x < q.x + q.w + 8 && x + w + 8 > q.x && y < q.y + q.h + 16 && y + h + 16 > q.y) return false;
      return true;
    };
    const list = th.props(dark).filter(p => p[2] > 0), total = list.reduce((s, p) => s + p[2], 0);
    const pick = () => { let v = r() * total; for (const p of list) { v -= p[2]; if (v <= 0) return p; } return list[0]; };
    const props = [], count = Math.max(2, Math.round(H / 95));
    for (let i = 0; i < count; i++) {
      const [key, make, , tag] = pick(), seed = Math.floor(r() * 6);
      const g = sprite(name + key + seed + dark, () => make(seed)), w = g[0].length, h = g.length;
      for (let tries = 0; tries < 24; tries++) {
        const x = Math.floor(r() * (W - w)), y = Math.floor(r() * (H - h));
        if (clear(x, y, w, h)) { placed.push({ x, y, w, h }); props.push({ g, x, y, tag }); break; }
      }
    }
    props.sort((a, b) => (a.y + a.g.length) - (b.y + b.g.length)).forEach(p => {
      const w = p.g[0].length, h = p.g.length;
      ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(p.x + 2, p.y + h - 1, w - 4, 2);
      draw(ctx, p.g, p.x, p.y);
    });

    // Moving pieces on top (paused unless the chapter is on screen, see CSS .pm-live).
    const layer = document.createElement('div'); layer.className = 'pm-fx'; layer.setAttribute('aria-hidden', 'true');
    let html = th.fx(dark, W, H, r, index);
    for (const p of props) if (p.tag === 'flame') html += `<i class="pm-flame" style="left:${(p.x + p.g[0].length / 2) * S}px;top:${(p.y + 2) * S}px;--d:${(r() * 2).toFixed(2)}s"></i>`;
    layer.innerHTML = html;
    canvas.after(layer);
  }

  // ---------- entry ----------
  let io = null, mo = null, current = null, lastLook = '';
  function swapPedestals(container, name) {
    const PX = window.PixelPedestal;
    if (!PX) return;
    container.querySelectorAll('.garden-node').forEach(node => {
      node.querySelectorAll(':scope > .pp-base, :scope > .pp-extra').forEach(el => el.remove());
      node.insertAdjacentHTML('afterbegin', PX.pedestal(node.classList.contains('is-boss'), name));
      const old = node.querySelector(':scope > .pp-icon');
      if (old) old.outerHTML = node.classList.contains('is-boss') ? PX.trophy(name) : PX.book(name);
    });
  }
  function dress(container, name) {
    const dark = root.classList.contains('dark'), map = container.closest('.garden-map') || container;
    container.classList.add('is-pixel-ground', 'is-simple-ground');
    THEMES.forEach(t => container.classList.toggle('pm-theme-' + t, t === name));
    container.classList.toggle('pm-night', T[name].night(dark));
    map.classList.toggle('pm-night', T[name].night(dark));
    map.style.setProperty('--pm-bg', T[name].bg(dark));
  }
  function paint(container) {
    const name = theme();
    current = name; lastLook = name + root.classList.contains('dark');
    dress(container, name);
    // The stops were just built with this theme's pedestals; only redraw them when the theme differs.
    if (container.dataset.pmPedestals !== name) { swapPedestals(container, name); container.dataset.pmPedestals = name; }
    const sections = [...container.querySelectorAll('.garden-chapter')];
    const repaintAll = () => sections.forEach(s => { s.dataset.pmPainted = ''; if (s.classList.contains('pm-live')) { paintSection(s, current, sections.indexOf(s)); s.dataset.pmPainted = String(container.clientWidth); } });
    // Wearing another theme, or switching light/dark, redraws the map in place.
    mo?.disconnect();
    mo = new MutationObserver(() => {
      if (!container.isConnected) { mo.disconnect(); return; }
      const next = theme(), look = next + root.classList.contains('dark');
      if (look === lastLook) return;
      lastLook = look;
      if (next !== current) { current = next; swapPedestals(container, next); container.dataset.pmPedestals = next; }
      dress(container, current);
      repaintAll();
    });
    mo.observe(root, { attributes: true, attributeFilter: ['class', 'data-ui-theme'] });
    io?.disconnect();
    sections.forEach(s => { s.dataset.pmPainted = ''; });
    // Observer callbacks run after the frame is shown. Paint what is on screen now, so the ground never blinks.
    const view = document.getElementById('app-main-scroll')?.getBoundingClientRect() || { top: 0, bottom: innerHeight };
    const onScreen = sections.filter(s => { const b = s.getBoundingClientRect(); return b.height && b.bottom > view.top && b.top < view.bottom; });
    onScreen.forEach(s => { paintSection(s, current, sections.indexOf(s)); s.dataset.pmPainted = String(container.clientWidth); s.classList.add('pm-live'); });
    io = new IntersectionObserver(records => records.forEach(rec => {
      const s = rec.target;
      s.classList.toggle('pm-live', rec.isIntersecting);
      if (rec.isIntersecting && s.dataset.pmPainted !== String(container.clientWidth)) {
        paintSection(s, current, sections.indexOf(s));
        s.dataset.pmPainted = String(container.clientWidth);
      }
    }), { root: document.getElementById('app-main-scroll'), rootMargin: '400px 0px' });
    sections.forEach(s => io.observe(s));
  }

  window.PixelMap = { paint, theme, THEMES };
})();
