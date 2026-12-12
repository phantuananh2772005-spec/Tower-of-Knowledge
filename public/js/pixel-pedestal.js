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

  window.PixelPedestal = { pedestal, book, trophy, check, lock };
})();
