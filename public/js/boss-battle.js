// Boss battle for the end-of-chapter challenge on the tower map.
// When the learner plays the last step of a BOSS milestone, a small pixel arena sits above the question:
// a right answer makes the pet strike the boss, a wrong one lets the boss strike back. Purely visual:
// grading, scores and the pass rule stay on the server (70%), this file only mirrors them.
//
// Adding a boss: call BossBattle.register({...}) with
//   id, name, title          short id, display name, one-line epithet
//   palette                  { letter: '#hex' } colours used by the frames
//   frames                   { idle:[f,f], windup:[f], attack:[f], hurt:[f], flash:[f], dazed:[f,f],
//                              defeat:[f,f,f], laugh:[f,f] }, each f = array of equal-length strings
//                              ('.' = empty, any other letter = a palette colour). makeSlimeFrames()
//                              shows how to build them from code instead of by hand.
//   shot                     one frame (rows) for the boss's projectile
//   scene                    { sky, hill, ground, grass, nightSky, nightHill, nightGround, nightGrass }
//   lines                    { intro, hurt, attack, dazed, lose, win }: what the boss says
// Which boss shows up: the last chapter of a course meets the final boss (final: true, the dragon); chapter 1
// gets the 1st other boss, chapter 2 the 2nd, and so on (wrapping when there are more chapters than bosses).
// A course can pin its own order with BossBattle.order(slug, ids).
(() => {
  const SCALE = 3;
  const OUTLINE = '#1d2b4d'; // same navy as the pixel day/night switch and the map pedestals
  const roster = [];
  const courseOrder = new Map();
  const svgCache = new Map();
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(resolve => setTimeout(resolve, reduced() ? Math.min(ms, 120) : ms));

  // ---------- pixel drawing ----------
  // Rows of letters -> one inline SVG, joining runs of one colour into a single rect.
  function rowsToSvg(rows, palette, cls) {
    const key = cls + '|' + JSON.stringify(palette) + '|' + rows.join('/');
    if (svgCache.has(key)) return svgCache.get(key);
    const h = rows.length, w = rows[0].length;
    let body = '';
    for (let y = 0; y < h; y++) {
      let x = 0;
      while (x < w) {
        const c = rows[y][x];
        if (c === '.' || !palette[c]) { x++; continue; }
        let end = x;
        while (end + 1 < w && rows[y][end + 1] === c) end++;
        body += `<rect x="${x}" y="${y}" width="${end - x + 1}" height="1" fill="${palette[c]}"/>`;
        x = end + 1;
      }
    }
    const svg = `<svg class="${cls}" viewBox="0 0 ${w} ${h}" width="${w * SCALE}" height="${h * SCALE}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${body}</svg>`;
    svgCache.set(key, svg);
    return svg;
  }

  // Draw a 1px outline (letter o) around every filled pixel of a char grid.
  function outline(grid) {
    const H = grid.length, W = grid[0].length;
    const solid = (x, y) => y >= 0 && y < H && x >= 0 && x < W && grid[y][x] !== '.' && grid[y][x] !== 'o';
    const out = grid.map(row => row.slice());
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (grid[y][x] === '.' && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) out[y][x] = 'o';
    }
    return out;
  }

  const toRows = grid => grid.map(row => row.join(''));
  const put = (grid, x, y, c) => { if (grid[y] && x >= 0 && x < grid[y].length) grid[y][x] = c; };
  const stamp = (grid, x0, y0, rows) => rows.forEach((row, dy) => [...row].forEach((c, dx) => { if (c !== '.') put(grid, x0 + dx, y0 + dy, c); }));

  // A crowned slime drawn from a few numbers, so every pose stays on model.
  // pose: w/h body half-width and height, eyes: open|angry|x|happy|dazed, mouth: smile|open|grin|flat|wobble,
  // flash: whole body white (hit frame), crown: 'on' | 'tilt' | 'off' (fallen beside the puddle).
  function slimePose({ w, h, eyes = 'open', mouth = 'smile', flash = false, crown = 'on' }) {
    const W = 40, H = 32, cx = 20, base = H - 2;
    const grid = Array.from({ length: H }, () => Array(W).fill('.'));
    const top = base - h + 1;
    for (let y = top; y <= base; y++) {
      const rel = (base - y) / h;
      let hw = w * Math.pow(Math.max(0, 1 - Math.pow(rel, 2.2)), 1 / 2.2);
      if (y >= base - 1) hw += 1; // the slime spreads a little where it sits
      const half = Math.max(1, Math.round(hw));
      for (let x = cx - half; x < cx + half; x++) {
        let c = 'b';
        if ((x >= cx + half * 0.62 && y > top + 2) || y >= base - 1) c = 'd';
        if (y === top || (y === top + 1 && Math.abs(x - cx + .5) > half - 2)) c = 'b';
        put(grid, x, y, flash ? 'f' : c);
      }
    }
    if (!flash) {
      // Shine on the upper left.
      const sy = top + Math.max(2, Math.round(h * 0.18)), sx = cx - Math.round(w * 0.55);
      stamp(grid, sx, sy, ['hh.', 'h..', 'h..'].slice(0, h > 8 ? 3 : 1));
      // A few drips on the floor.
      put(grid, cx - w - 1, base, 'd'); put(grid, cx + w, base, 'd');
    }
    // Face.
    const ey = top + Math.max(2, Math.round(h * 0.35));
    const lx = cx - 7, rx = cx + 2;
    const eyeArt = {
      open: ['.ww.', 'wwww', 'ppww', 'pkww', '.ww.'],
      angry: ['kk..', '.wkk', 'wwww', 'ppww', 'pkw.'],
      x: ['k..k', '.kk.', '.kk.', 'k..k'],
      happy: ['....', '.kk.', 'k..k'],
      dazed: ['kkkk', '...k', '.kk.', 'k...', 'kkkk']
    }[eyes];
    const eyeArtR = eyes === 'angry' ? ['..kk', 'kkw.', 'wwww', 'ppww', 'pkw.'] : eyeArt;
    if (h >= 7) {
      stamp(grid, lx, ey, eyeArt);
      stamp(grid, rx + 1, ey, eyeArtR);
      const my = ey + 5;
      const mouthArt = {
        smile: ['k...k', '.kkk.'],
        open: ['kkkkk', 'kmmmk', 'kmtmk', '.kkk.'],
        grin: ['kkkkkk', 'kmmmmk', '.kkkk.'],
        flat: ['.kkk.'],
        wobble: ['.k.k.', 'k.k.k']
      }[mouth];
      if (my + mouthArt.length <= base) stamp(grid, cx - 3, my, mouthArt);
    } else {
      // Melted puddle: just two crossed eyes.
      stamp(grid, cx - 4, base - 2, ['k.k']); stamp(grid, cx + 2, base - 2, ['k.k']);
    }
    // Crown.
    const crownArt = ['y..y..y', 'yy.y.yy', 'yyyryyy', 'ggggggg'];
    if (crown === 'on') stamp(grid, cx - 4, top - 4, crownArt);
    else if (crown === 'tilt') stamp(grid, cx - 2, top - 4, ['.y..y..y', 'yy.y.yy.', 'yyyryyy.', 'gggggg..']);
    else if (crown === 'off') stamp(grid, cx + 7, base - 7, ['y.y.y', 'yyyyy', 'yyryy', 'ggggg']);
    return toRows(outline(grid));
  }

  function makeSlimeFrames() {
    return {
      idle: [slimePose({ w: 13, h: 18 }), slimePose({ w: 14, h: 17 })],
      windup: [slimePose({ w: 11, h: 21, eyes: 'angry', mouth: 'flat' })],
      attack: [slimePose({ w: 15, h: 16, eyes: 'angry', mouth: 'open' })],
      flash: [slimePose({ w: 14, h: 17, flash: true })],
      hurt: [slimePose({ w: 15, h: 16, eyes: 'x', mouth: 'wobble', crown: 'tilt' })],
      dazed: [slimePose({ w: 14, h: 16, eyes: 'dazed', mouth: 'wobble', crown: 'tilt' }), slimePose({ w: 15, h: 15, eyes: 'dazed', mouth: 'wobble', crown: 'tilt' })],
      defeat: [
        slimePose({ w: 15, h: 13, eyes: 'x', mouth: 'wobble', crown: 'tilt' }),
        slimePose({ w: 17, h: 8, eyes: 'x', mouth: 'flat', crown: 'tilt' }),
        slimePose({ w: 18, h: 4, eyes: 'x', crown: 'off' })
      ],
      laugh: [slimePose({ w: 13, h: 19, eyes: 'happy', mouth: 'grin' }), slimePose({ w: 14, h: 17, eyes: 'happy', mouth: 'open' })]
    };
  }

  // ---------- any other boss: one draw function, every pose from it ----------
  // draw(d, P) paints the boss with the helpers on d (px, rect, ellipse, rows, face); P is the pose:
  // { frame 0|1, dx, dy, eyes, mouth, windup, attack, hurt, laugh }. creature() applies the shifts,
  // the white hit flash, sinking into the ground for the defeat frames, and the navy outline.
  const EYES = {
    open: ['.ww.', 'wwww', 'ppww', 'pkww', '.ww.'],
    angry: ['kk..', '.wkk', 'wwww', 'ppww', 'pkw.'],
    angryR: ['..kk', 'kkw.', 'wwww', 'ppww', 'pkw.'],
    x: ['k..k', '.kk.', '.kk.', 'k..k'],
    happy: ['....', '.kk.', 'k..k'],
    dazed: ['kkkk', '...k', '.kk.', 'k...', 'kkkk'],
    sleepy: ['....', 'kkkk', 'wwww', 'ppww', '.ww.'],
    dot: ['....', '.pp.', '.pp.', '....']
  };
  const MOUTHS = {
    smile: ['k...k', '.kkk.'],
    open: ['kkkkk', 'kmmmk', 'kmtmk', '.kkk.'],
    grin: ['kkkkkk', 'kmmmmk', '.kkkk.'],
    flat: ['.kkk.'],
    wobble: ['.k.k.', 'k.k.k']
  };
  const POSES = {
    idle: [{ frame: 0 }, { frame: 1, dy: 1 }],
    windup: [{ dy: -2, eyes: 'angry', mouth: 'flat', windup: true }],
    attack: [{ dx: -2, eyes: 'angry', mouth: 'open', attack: true, frame: 1 }],
    flash: [{ flash: true }],
    hurt: [{ dx: 2, eyes: 'x', mouth: 'wobble', hurt: true }],
    dazed: [{ eyes: 'dazed', mouth: 'wobble', hurt: true }, { eyes: 'dazed', mouth: 'wobble', hurt: true, dy: 1, frame: 1 }],
    defeat: [{ eyes: 'x', mouth: 'wobble', hurt: true, sink: 4 }, { eyes: 'x', mouth: 'flat', hurt: true, sink: 11 }, { eyes: 'x', hurt: true, sink: 19 }],
    laugh: [{ eyes: 'happy', mouth: 'grin', dy: -1, laugh: true }, { eyes: 'happy', mouth: 'open', laugh: true, frame: 1 }]
  };

  function creaturePose(draw, P, look) {
    const W = 40, H = 32, base = H - 2;
    const grid = Array.from({ length: H }, () => Array(W).fill('.'));
    const sx = P.dx || 0, sy = (P.dy || 0) + (P.sink || 0);
    const d = {
      W, H, base, cx: 20,
      px(x, y, c) { x = Math.round(x + sx); y = Math.round(y + sy); if (y >= 0 && y <= base && x >= 0 && x < W) grid[y][x] = c; },
      rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d.px(x + i, y + j, c); },
      // Filled ellipse: light colour b, darker d on the right side (light comes from the upper left).
      ellipse(cx, cy, rx, ry, b, dk = b, from = -Infinity, to = Infinity) {
        for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
          if (y < from || y > to) continue;
          for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
            if (((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1) d.px(x, y, x + .5 >= cx + rx * .45 ? dk : b);
          }
        }
      },
      rows(x, y, art) { art.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') d.px(x + i, y + j, c); })); },
      face(cx, ey, { mouthDy = 5, mouths = {}, gap = 0 } = {}) {
        const eyes = P.eyes || look.eyes || 'open';
        const left = EYES[eyes] || EYES.open;
        const right = eyes === 'angry' ? EYES.angryR : left;
        d.rows(cx - 7 - gap, ey, left);
        d.rows(cx + 3 + gap, ey, right);
        const mouth = { ...MOUTHS, ...mouths }[P.mouth || look.mouth || 'smile'];
        if (mouth) d.rows(cx - Math.floor(mouth[0].length / 2), ey + mouthDy, mouth);
      }
    };
    draw(d, P);
    if (P.flash) for (const row of grid) for (let x = 0; x < W; x++) if (!'.kp'.includes(row[x])) row[x] = 'f';
    return toRows(outline(grid));
  }

  function creature(draw, look = {}) {
    const frames = {};
    for (const [name, list] of Object.entries(POSES)) frames[name] = list.map(P => creaturePose(draw, { frame: 0, ...P }, look));
    return frames;
  }

  const STAR = ['..y..', '.yyy.', 'yyhyy', '.yyy.', '..y..'];
  const STAR_PAL = { y: '#ffd23f', h: '#fff7c2' };
  const HEART = ['.rr.rr.', 'rhrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'];
  const HEART_FULL = { r: '#e8445a', h: '#ffb3bd' };
  const HEART_EMPTY = { r: '#4a5470', h: '#4a5470' };

  // ---------- roster ----------
  function register(def) {
    const i = roster.findIndex(b => b.id === def.id);
    if (i >= 0) roster[i] = def; else roster.push(def);
    return def;
  }

  register({
    id: 'slime-lu-lan',
    name: 'Slime Lú Lẫn',
    title: 'Kẻ nuốt trí nhớ',
    palette: { o: OUTLINE, b: '#7ad36b', d: '#4ea65a', h: '#d8ffc9', w: '#ffffff', p: OUTLINE, k: OUTLINE, m: '#7a2140', t: '#ff7a8a', y: '#ffd23f', g: '#d49a1c', r: '#e8445a', f: '#ffffff' },
    frames: makeSlimeFrames(),
    shot: ['.oo.', 'obbo', 'obdo', '.oo.'],
    scene: { sky: '#bfe6ff', hill: '#9fd49a', ground: '#7cbf6b', grass: '#5e9e54', nightSky: '#1b2447', nightHill: '#25406a', nightGround: '#2f5b4a', nightGrass: '#22463a' },
    lines: {
      intro: 'Ta sẽ làm ngươi quên sạch bài!',
      hurt: ['Ối!', 'Á á!', 'Nhớ dai thế!', 'Đau quá!'],
      attack: ['Nhầy nhụa đây!', 'Quên rồi hả?', 'Hô hô!'],
      dazed: 'Ư... đầu ta quay mòng mòng...',
      lose: 'Không... ta tan chảy mất...',
      win: 'Hô hô! Về ôn lại đi nhé!'
    }
  });

  function order(courseSlug, ids) { courseOrder.set(courseSlug, ids); }

  // The last chapter of a course always meets the final boss (final: true); the other chapters take the
  // remaining bosses in roster order, wrapping if the course has more chapters than bosses.
  function pick({ chapterIndex = 0, chapterCount = 0, courseSlug } = {}) {
    const ids = courseOrder.get(courseSlug);
    if (ids?.length) {
      const found = roster.find(b => b.id === ids[chapterIndex % ids.length]);
      if (found) return found;
    }
    const finalBoss = roster.find(b => b.final);
    if (finalBoss && chapterCount > 1 && chapterIndex === chapterCount - 1) return finalBoss;
    const regular = roster.filter(b => !b.final);
    return regular.length ? regular[Math.max(0, chapterIndex) % regular.length] : roster[0];
  }

  // ---------- one battle ----------
  const sample = list => Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list;
  const neededToPass = total => Math.ceil(total * 0.695); // same rule as the result dialog (server: score >= 70%)

  class Battle {
    constructor(host, boss, { total, chapterNumber, petImage, petName }) {
      this.boss = boss;
      this.total = total;
      this.need = neededToPass(total);
      this.lives = total - this.need + 1; // one more wrong answer than this and 70% is out of reach
      this.hits = 0;
      this.misses = 0;
      this.queue = Promise.resolve();
      this.loopTimer = null;
      this.state = 'idle';
      const s = boss.scene;
      const el = document.createElement('section');
      el.className = 'bb-arena';
      el.dataset.boss = boss.id;
      el.setAttribute('aria-label', `Đấu trùm ${boss.name}`);
      el.style.cssText = `--bb-sky:${s.sky};--bb-hill:${s.hill};--bb-ground:${s.ground};--bb-grass:${s.grass};--bb-night-sky:${s.nightSky};--bb-night-hill:${s.nightHill};--bb-night-ground:${s.nightGround};--bb-night-grass:${s.nightGrass}`;
      el.innerHTML = `
        <div class="bb-hud">
          <div class="bb-side bb-you"><span class="bb-name">${escapeText(petName || 'Bạn')}</span><span class="bb-hearts" role="img"></span></div>
          <div class="bb-chip">Thử thách${chapterNumber ? ' · Chương ' + chapterNumber : ''}</div>
          <div class="bb-side bb-foe"><span class="bb-name">${escapeText(boss.name)}</span><span class="bb-bar" role="img"></span></div>
        </div>
        <div class="bb-stage">
          <div class="bb-hills" aria-hidden="true"></div>
          <div class="bb-ground" aria-hidden="true"></div>
          <div class="bb-pet"><img alt="" decoding="async"></div>
          <div class="bb-boss"><i class="bb-shadow" aria-hidden="true"></i><div class="bb-sprite"></div></div>
          <div class="bb-fx" aria-hidden="true"></div>
          <p class="bb-say" aria-live="polite"></p>
          <div class="bb-banner" aria-live="assertive"></div>
        </div>`;
      host.prepend(el);
      this.el = el;
      this.pet = el.querySelector('.bb-pet');
      this.petImg = this.pet.querySelector('img');
      this.petImg.src = petImage;
      this.bossEl = el.querySelector('.bb-boss');
      this.sprite = el.querySelector('.bb-sprite');
      this.fx = el.querySelector('.bb-fx');
      this.sayEl = el.querySelector('.bb-say');
      this.banner = el.querySelector('.bb-banner');
      this.heartsEl = el.querySelector('.bb-hearts');
      this.barEl = el.querySelector('.bb-bar');
      this.frame('idle', 0);
    }

    frame(name, i = 0) {
      const list = this.boss.frames[name] || this.boss.frames.idle;
      this.sprite.innerHTML = rowsToSvg(list[i % list.length], this.boss.palette, 'bb-boss-art');
    }

    // Idle breathing (two frames), or the dazed wobble once the boss is down.
    loop(name) {
      clearInterval(this.loopTimer);
      this.state = name;
      let i = 0;
      this.frame(name, 0);
      if (reduced()) return;
      this.loopTimer = setInterval(() => this.frame(name, ++i), name === 'laugh' ? 220 : 480);
    }

    drawHud() {
      const left = Math.max(0, this.lives - this.misses);
      this.heartsEl.innerHTML = Array.from({ length: this.lives }, (_, i) =>
        `<i class="bb-heart${i < left ? '' : ' is-lost'}">${rowsToSvg(HEART, i < left ? HEART_FULL : HEART_EMPTY, 'bb-heart-art')}</i>`).join('');
      this.heartsEl.setAttribute('aria-label', `Còn ${left}/${this.lives} tim`);
      const hp = Math.max(0, this.need - this.hits);
      this.barEl.innerHTML = Array.from({ length: this.need }, (_, i) => `<i class="${i < hp ? 'is-on' : ''}"></i>`).join('');
      this.barEl.setAttribute('aria-label', `Máu trùm còn ${hp}/${this.need}`);
      this.barEl.classList.toggle('is-low', hp > 0 && hp <= Math.ceil(this.need / 4));
    }

    say(text, ms = 1600) {
      if (!text) return;
      clearTimeout(this.sayTimer);
      this.sayEl.textContent = text;
      this.sayEl.classList.add('is-on');
      this.sayTimer = setTimeout(() => this.sayEl.classList.remove('is-on'), ms);
    }

    showBanner(text, tone) {
      this.banner.textContent = text;
      this.banner.className = 'bb-banner is-on ' + (tone || '');
    }

    get downed() { return this.hits >= this.need; }
    get beaten() { return this.misses >= this.lives; }

    run(job) {
      this.queue = this.queue.then(job).catch(() => {});
      return this.queue;
    }

    // Boss drops in from the top, squashes on landing, says its line.
    intro(resumed) {
      this.drawHud();
      return this.run(async () => {
        if (this.downed) { this.loop('dazed'); return; }
        if (resumed || reduced()) { this.loop('idle'); this.say(this.boss.lines.intro, 2200); return; }
        this.frame('windup');
        await this.bossEl.animate([{ transform: 'translateY(-150px)' }, { transform: 'translateY(0)' }], { duration: 420, easing: 'steps(7, end)' }).finished;
        this.frame('attack');
        this.shake(this.el.querySelector('.bb-stage'), 3, 160);
        await wait(140);
        this.loop('idle');
        this.say(this.boss.lines.intro, 2200);
      });
    }

    shake(node, px, ms) {
      if (reduced()) return;
      node.animate([
        { transform: 'translate(0,0)' }, { transform: `translate(${px}px,0)` }, { transform: `translate(-${px}px,0)` },
        { transform: `translate(${px}px,0)` }, { transform: 'translate(0,0)' }
      ], { duration: ms, easing: 'steps(4, end)' });
    }

    // A projectile flying from one actor to the other in stepped, arcing hops.
    async fly(art, palette, from, to, cls, ms) {
      const stage = this.el.querySelector('.bb-stage').getBoundingClientRect();
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      const node = document.createElement('div');
      node.className = 'bb-shot ' + cls;
      node.innerHTML = rowsToSvg(art, palette, 'bb-shot-art');
      this.fx.appendChild(node);
      const x0 = a.left + a.width * .5 - stage.left, y0 = a.top + a.height * .45 - stage.top;
      const x1 = b.left + b.width * .5 - stage.left, y1 = b.top + b.height * .5 - stage.top;
      const frames = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        const arc = Math.sin(Math.PI * t) * 26;
        frames.push({ transform: `translate(${Math.round(x0 + (x1 - x0) * t)}px, ${Math.round(y0 + (y1 - y0) * t - arc)}px) rotate(${i * 90}deg)` });
      }
      if (!reduced()) await node.animate(frames, { duration: ms, easing: 'linear' }).finished;
      node.remove();
      return { x: x1, y: y1 };
    }

    pop(text, at, tone) {
      const node = document.createElement('span');
      node.className = 'bb-pop ' + (tone || '');
      node.textContent = text;
      node.style.left = at.x + 'px';
      node.style.top = at.y + 'px';
      this.fx.appendChild(node);
      node.animate([{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: 'translate(-50%,-180%)', opacity: 1, offset: .7 }, { transform: 'translate(-50%,-200%)', opacity: 0 }],
        { duration: reduced() ? 400 : 900, easing: 'steps(6, end)' }).finished.then(() => node.remove());
    }

    burst(at, colors, n = 10) {
      if (reduced()) return;
      for (let i = 0; i < n; i++) {
        const bit = document.createElement('i');
        bit.className = 'bb-bit';
        bit.style.background = colors[i % colors.length];
        bit.style.left = at.x + 'px';
        bit.style.top = at.y + 'px';
        this.fx.appendChild(bit);
        const angle = (Math.PI * 2 * i) / n + Math.random() * .4;
        const d = 30 + Math.random() * 26;
        bit.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${Math.cos(angle) * d}px, ${Math.sin(angle) * d - 10}px)`, opacity: 0 }],
          { duration: 520, easing: 'steps(6, end)' }).finished.then(() => bit.remove());
      }
    }

    // Right answer: the pet hops forward and throws a star; the boss flashes white and loses a block.
    strike(crit) {
      return this.run(async () => {
        if (!reduced()) this.pet.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(26px) translateY(-6px)' }, { transform: 'translateX(0)' }], { duration: 380, easing: 'steps(5, end)' });
        await wait(150);
        const at = await this.fly(STAR, STAR_PAL, this.pet, this.sprite, 'is-star', 300);
        this.hits++;
        clearInterval(this.loopTimer);
        this.frame('flash');
        this.burst(at, ['#ffd23f', '#ffffff', this.boss.palette.b]);
        this.pop(crit ? 'Chí mạng!' : '-1', at, crit ? 'is-crit' : 'is-hit');
        this.drawHud();
        if (!reduced()) this.bossEl.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(0)' }], { duration: 300, easing: 'steps(3, end)' });
        await wait(90);
        this.frame('hurt');
        await wait(380);
        if (this.downed) {
          this.loop('dazed');
          this.say(this.boss.lines.dazed, 2000);
        } else {
          this.loop('idle');
          this.say(sample(this.boss.lines.hurt), 900);
        }
      });
    }

    // Wrong answer: the boss winds up and spits at the pet; one heart breaks.
    counter() {
      return this.run(async () => {
        clearInterval(this.loopTimer);
        this.frame(this.downed ? 'dazed' : 'windup');
        if (!reduced()) await this.sprite.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-6px)' }, { transform: 'translateY(0)' }], { duration: 260, easing: 'steps(3, end)' }).finished;
        this.frame(this.downed ? 'dazed' : 'attack');
        this.say(sample(this.boss.lines.attack), 1100);
        const at = await this.fly(this.boss.shot, this.boss.palette, this.sprite, this.pet, 'is-glob', 340);
        this.misses++;
        this.burst(at, [this.boss.palette.b, this.boss.palette.d, '#ffffff'], 8);
        this.pet.classList.add('is-hit');
        this.shake(this.pet, 5, 300);
        this.drawHud();
        const lost = this.heartsEl.querySelectorAll('.bb-heart.is-lost');
        lost[lost.length - 1]?.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'steps(3, end)' });
        await wait(420);
        this.pet.classList.remove('is-hit');
        if (this.beaten && !this.downed) {
          this.pet.classList.add('is-tired');
          this.loop('laugh');
          this.say(this.boss.lines.win, 1800);
          await wait(900);
        }
        this.loop(this.downed ? 'dazed' : 'idle');
      });
    }

    // End of the step: melt away on a pass, gloat on a fail. Resolves when the scene is over.
    finish(passed) {
      return this.run(async () => {
        clearInterval(this.loopTimer);
        if (passed) {
          this.say(this.boss.lines.lose, 1600);
          for (const i of [0, 1, 2]) {
            this.frame('flash'); await wait(70);
            this.frame('defeat', i); await wait(260);
          }
          const box = this.sprite.getBoundingClientRect(), stage = this.el.querySelector('.bb-stage').getBoundingClientRect();
          this.burst({ x: box.left + box.width / 2 - stage.left, y: box.bottom - 12 - stage.top }, [this.boss.palette.b, this.boss.palette.h, '#ffd23f'], 16);
          if (!reduced()) this.pet.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-14px)' }, { transform: 'translateY(0)' }, { transform: 'translateY(-8px)' }, { transform: 'translateY(0)' }], { duration: 640, easing: 'steps(6, end)' });
          this.showBanner('Hạ gục ' + this.boss.name + '!', 'is-win');
          await wait(1300);
        } else {
          this.pet.classList.add('is-tired');
          this.loop('laugh');
          this.say(this.boss.lines.win, 1800);
          this.showBanner('Chưa hạ được trùm', 'is-lose');
          await wait(1500);
          clearInterval(this.loopTimer);
        }
      });
    }

    destroy() {
      clearInterval(this.loopTimer);
      clearTimeout(this.sayTimer);
      this.el.remove();
    }
  }

  function escapeText(text) {
    return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ---------- hooks used by the lesson screen (index.html) ----------
  let current = null; // { session, battle }

  function chapterOf(mocId) {
    const course = typeof liveCourseData !== 'undefined' ? liveCourseData : null;
    const index = course?.chapters?.findIndex(ch => (ch.milestones || []).some(m => m.id === mocId)) ?? -1;
    return { index: Math.max(0, index), number: index >= 0 ? index + 1 : null, count: course?.chapters?.length ?? 0, slug: course?.slug };
  }

  function petInfo() {
    const pet = typeof currentEquippedPet !== 'undefined' ? currentEquippedPet : null;
    const fallback = typeof SPARKY_ANIM_GIF !== 'undefined' ? SPARKY_ANIM_GIF : '/assets/pets/sparky.webp';
    return { image: pet?.image || fallback, name: pet?.name || 'Sparky' };
  }

  const isBossStep = session => session?.kind === 'STEP' && session.milestoneKind === 'BOSS' && session.step === session.totalSteps;

  // Called each time a question is drawn: builds the arena on the first question of a boss step,
  // removes it for any other kind of session.
  function sync(session, opts = {}) {
    if (!isBossStep(session) && !opts.force) { stop(); return; }
    if (current?.session === session) return;
    stop();
    const host = document.getElementById('play-practice-container');
    if (!host) return;
    const chapter = opts.chapter ?? chapterOf(session.mocId);
    const boss = opts.boss ? roster.find(b => b.id === opts.boss) || pick(chapter) : pick({ chapterIndex: chapter.index, chapterCount: chapter.count, courseSlug: chapter.slug });
    const pet = petInfo();
    const battle = new Battle(host, boss, { total: session.questions.length, chapterNumber: chapter.number, petImage: opts.petImage || pet.image, petName: pet.name });
    // Resuming a half-played step: replay the score so far without the animations.
    const latest = new Map();
    (session.submissions || []).forEach(a => latest.set(a.position, a.is_correct));
    latest.forEach(ok => { if (ok) battle.hits++; else battle.misses++; });
    if (battle.beaten && !battle.downed) battle.pet.classList.add('is-tired');
    current = { session, battle };
    document.getElementById('view-play')?.classList.add('has-boss-battle');
    battle.intro(latest.size > 0);
  }

  // Called with each graded answer of the boss step.
  function answer(session, result, question) {
    if (!current || current.session !== session || !result) return;
    if (result.is_correct) current.battle.strike(question?.bloom_level === 'APPLY');
    else current.battle.counter();
  }

  async function finish(session, passed) {
    if (!current || current.session !== session) return;
    await current.battle.finish(passed);
  }

  function stop() {
    current?.battle.destroy();
    current = null;
    document.getElementById('view-play')?.classList.remove('has-boss-battle');
  }

  window.BossBattle = { register, order, pick, sync, answer, finish, stop, isBossStep, makeSlimeFrames, slimePose, creature, OUTLINE, get roster() { return roster.slice(); }, get active() { return current; } };
})();
