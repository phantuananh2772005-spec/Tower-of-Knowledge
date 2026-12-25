// The six season bosses and the punch shown after a correct answer (used by js/world-boss.js).
// Same 40x32 pixel style as the chapter bosses: frames are built with BossBattle.creature() (js/boss-battle.js).
// Names must match BOSSES in services/world-boss.service.js; an unknown name falls back to its emoji.
//   head   [x, y, width, height]: the part of the grid shown when only the face pops up
(() => {
  const B = window.BossBattle, O = B.OUTLINE;
  const FACE = { o: O, k: O, p: O, w: '#ffffff', m: '#7a2140', t: '#ff7a8a', f: '#ffffff' };
  const NO_MOUTH = { smile: null, open: null, grin: null, flat: null, wobble: null };
  const mouthOf = P => P.mouth || 'smile';

  const BOSSES = [
    {
      id: 'rong-lang-quen', name: 'Rồng Lãng Quên', head: [4, 0, 36, 25],
      palette: { ...FACE, b: '#3fb8a5', d: '#25857f', h: '#a5f0dc', c: '#d5f7e4', s: '#93d9c4', y: '#ffe9a8', g: '#d9a441', v: '#7f6bd1', n: '#1f5f63' },
      frames: B.creature((d, P) => {
        const lift = P.windup ? -2 : 0, puff = P.frame ? 1 : 0;
        d.ellipse(20, 27, 9, 5, 'b', 'd'); d.rect(15, 19, 11, 5, 'b'); d.rect(23, 19, 3, 5, 'd'); d.ellipse(20, 27, 5, 5, 'c');
        // Frilled ears.
        d.rows(4, 7 + lift, ['v.....', 'vv....', 'vvvv..', '.vvvvv', 'vvvvvv', '.vvvvv', '..vvv.']);
        d.rows(30, 7 + lift, ['.....v', '....vv', '..vvvv', 'vvvvv.', 'vvvvvv', 'vvvvv.', '.vvv..']);
        // Antlers.
        d.rows(10, 0, ['y..y..', 'yy.y..', '.yyy..', '..yyy.', '...ggg']);
        d.rows(24, 0, ['..y..y', '..y.yy', '..yyy.', '.yyy..', 'ggg...']);
        d.ellipse(20, 12, 11, 8.5, 'b', 'd');
        d.rows(18, 4, ['.n.n', 'n.n.']);
        d.rows(12, 6, ['hh', 'h.']);
        // Snout with nostrils; the jaw drops when it roars.
        const m = mouthOf(P), open = m === 'open' || m === 'grin';
        if (open) { d.rect(13, 19, 14, 4, 'm'); d.rect(17, 21, 6, 2, 't'); d.rect(14, 23, 12, 1, 's'); }
        d.ellipse(20, 17, 8.5, 3.8, 'c', 's');
        d.px(16, 16, 'n'); d.px(17, 16, 'n'); d.px(23, 16, 'n'); d.px(24, 16, 'n');
        if (open) { d.px(15, 20, 'w'); d.px(15, 21, 'w'); d.px(24, 20, 'w'); d.px(24, 21, 'w'); }
        else if (m === 'wobble') d.rows(16, 18, ['.k.k.k.k', 'k.k.k.k.']);
        else d.rows(15, 18, ['k........k', '.kkkkkkkk.']);
        d.face(20, 8, { gap: 1, mouths: NO_MOUTH });
        // Drifting mist.
        d.rows(5 - puff, 24, ['..hh..', '.hhhhh', 'hhhhhh']); d.rows(29 + puff, 25, ['.hhh..', 'hhhhhh']);
      }, { eyes: 'sleepy' })
    },
    {
      id: 'golem-mo-ho', name: 'Golem Mơ Hồ', head: [7, 0, 30, 25],
      palette: { ...FACE, b: '#c2b2cf', d: '#8f7fa6', h: '#ece2f3', n: '#665779', r: '#ffe066', g: '#7fc76a' },
      frames: B.creature((d, P) => {
        d.rect(9, 24, 23, 7, 'b'); d.rect(27, 24, 5, 7, 'd');
        if (P.windup) { d.rect(5, 15, 5, 9, 'b'); d.rect(31, 15, 5, 9, 'd'); }
        else if (P.attack) { d.rect(2, 19, 9, 6, 'b'); d.rect(31, 22, 5, 8, 'd'); }
        else { d.rect(5, 22, 5, 8, 'b'); d.rect(31, 22, 5, 8, 'd'); }
        // Long stone head, heavy brow.
        d.rect(12, 1, 17, 24, 'b'); d.rect(25, 1, 4, 24, 'd');
        d.rect(10, 7, 21, 3, 'b'); d.rect(26, 7, 5, 3, 'd'); d.rect(11, 9, 19, 1, 'n');
        d.rows(12, 1, ['ggg.ggggg...ggggg', 'g.g...g......g.g.']);
        d.rows(18, 2, ['rrr.', '..r.', '.r..', '....', '.r..']);
        d.rows(13, 3, ['hh', 'h.', 'h.']); d.rows(25, 3, ['.n', 'n.', '.n']);
        d.face(20, 10, { mouths: NO_MOUTH });
        // Long nose.
        d.rect(19, 9, 3, 8, 'h'); d.rect(18, 15, 5, 2, 'h'); d.rect(22, 10, 1, 7, 'n'); d.rect(18, 17, 5, 1, 'n');
        const m = mouthOf(P);
        if (m === 'open' || m === 'grin') { d.rect(15, 19, 11, 4, 'k'); d.rect(16, 20, 9, 2, 'm'); d.rect(16, 19, 2, 1, 'w'); d.rect(23, 19, 2, 1, 'w'); }
        else if (m === 'wobble') d.rows(16, 20, ['.k.k.k.k.', 'k.k.k.k.k']);
        else d.rows(16, 20, ['kkkkkkkkk']);
        d.rows(13, 20, ['n.', 'nn', '.n']);
      }, { eyes: 'open', mouth: 'flat' })
    },
    {
      id: 'hydra-nham-lan', name: 'Hydra Nhầm Lẫn', head: [0, 0, 40, 24],
      palette: { ...FACE, b: '#8fcf4f', d: '#5a9a38', h: '#dcf7a8', c: '#f4f3b8', n: '#38702f', r: '#ff9a3d', q: '#d96a24', u: '#52a8f0', v: '#2f74c0' },
      frames: B.creature((d, P) => {
        const s = P.frame ? 1 : 0, out = P.attack ? 2 : 0, hurt = P.hurt;
        // Side necks and heads: orange left, blue right.
        const side = (x, flip, c, k) => {
          const y = 8 + (flip ? s : 1 - s);
          d.ellipse(x, y, 6, 5, c, k);
          d.rect(flip ? x - 9 : x + 2, y + 1, 8, 4, flip ? c : k);
        };
        d.rect(6, 14, 5, 13, 'r'); d.rect(30, 14, 5, 13, 'v');
        d.rect(8, 23, 8, 6, 'q'); d.rect(25, 23, 8, 6, 'v');
        const ly = 9 + s, ry = 10 - s;
        d.ellipse(7 - out, ly, 5.5, 5, 'r', 'q'); d.rect(1 - out, ly + 1, 6, 4, 'r');
        d.ellipse(33 + (out ? 1 : 0), ry, 5.5, 5, 'u', 'v'); d.rect(34, ry + 1, 6, 4, 'v');
        if (hurt) { d.rows(5, ly - 3, ['k.k', '.k.', 'k.k']); d.rows(32, ry - 3, ['k.k', '.k.', 'k.k']); }
        else { d.rows(5 - out, ly - 3, ['www', 'pww', 'pww']); d.rows(32, ry - 3, ['www', 'wwp', 'wwp']); }
        d.rect(2 - out, ly + 3, 5, 1, 'k'); d.rect(34, ry + 3, 5, 1, 'k');
        d.rows(7 - out, ly - 6, ['q.q', 'qqq']); d.rows(31, ry - 6, ['v.v', 'vvv']);
        // Main head and body.
        d.ellipse(20, 26, 9, 6, 'b', 'd'); d.rect(16, 18, 9, 12, 'b'); d.rect(17, 20, 7, 11, 'c');
        for (let y = 22; y < 31; y += 3) d.rect(17, y, 7, 1, 'h');
        d.rows(14, 0, ['n..n.n..n....', 'nn.nnnn.nn...', '.nnnnnnnn....']);
        d.ellipse(20, 11, 10, 9, 'b', 'd');
        d.rows(13, 5, ['hh', 'h.']);
        d.px(18, 13, 'n'); d.px(22, 13, 'n');
        d.face(20, 6, { gap: 0, mouthDy: 9, mouths: { smile: ['kkkkkkkkkkk', '.w.......w.'], flat: ['kkkkkkkkk'], open: ['kkkkkkkkkkk', 'kwmmmmmmmwk', 'kmmttttmmmk', '.kkkkkkkkk.'], grin: ['kkkkkkkkkkk', 'kwmmmmmmmwk', '.kkkkkkkkk.'], wobble: ['.k.k.k.k.', 'k.k.k.k.k'] } });
      }, { eyes: 'angry' })
    },
    {
      id: 'bo-cap-hoc-vet', name: 'Bọ Cạp Học Vẹt', head: [2, 0, 38, 28],
      palette: { ...FACE, b: '#e0592f', d: '#a83a26', h: '#ffa071', c: '#ffc48a', n: '#6e2320', y: '#ffd23f', g: '#46b85f', u: '#3f8fe0' },
      frames: B.creature((d, P) => {
        const up = P.windup ? -3 : P.frame ? 1 : 0, jab = P.attack ? -3 : 0;
        // Tail: arches over the head, tipped with parrot feathers and a sting.
        d.rect(29, 17, 5, 5, 'd'); d.rect(31, 12, 5, 6, 'b'); d.rect(30, 7, 5, 6, 'd'); d.rect(26, 3, 6, 5, 'b');
        d.rect(31, 12, 5, 1, 'n'); d.rect(30, 7, 5, 1, 'n');
        d.rows(17 + jab, 1, ['...gg.ggg', '..yyyyygg', '.yyyyyyuu', 'yy...yyuu', 'y.....u..']);
        // Legs.
        for (const x of [9, 13, 26, 30]) { d.rect(x, 26, 2, 5, 'd'); }
        // Claws.
        const claw = (x, y, flip) => d.rows(x, y, flip ? ['.dd..dd.', 'ddd..ddd', 'ddd..ddd', 'dddddddd', '.dddddd.', '..dddd..'] : ['.bb..bb.', 'hbb..bbb', 'bbb..bbb', 'bbbbbbbb', '.bbbbbb.', '..bbbb..']);
        claw(1 + jab / 3, 10 + up, false); d.rect(5, 16 + up, 4, 8 - up, 'b');
        d.ellipse(18, 20, 11, 9, 'b', 'd');
        d.rect(28, 23, 6, 3, 'b'); d.rows(31, 17 - (P.frame ? 1 : 0), ['.n....n.', 'nbb..bbn', 'nbb..bbn', 'nbbbbbbn', '.nbbbbn.', '..nbbn..']);
        d.rows(10, 14, ['hh', 'h.']);
        d.rows(11, 26, ['cccccccccccccc', '.cccccccccccc.']);
        d.face(18, 14, { mouthDy: 6, mouths: { smile: ['kkkkkkkk', '.wk..kw.'], grin: ['kkkkkkkk', 'kwwkwwwk', '.kkkkkk.'], open: ['kkkkkkkk', 'kwmmmmwk', 'kmmttmmk', '.kkkkkk.'] } });
      }, { eyes: 'angry' })
    },
    {
      id: 'quy-xao-nhang', name: 'Quỷ Xao Nhãng', head: [7, 0, 31, 24],
      palette: { ...FACE, b: '#e2496b', d: '#a82b50', h: '#ff9bb0', y: '#fff0b8', g: '#dba83e', n: '#3a2350', v: '#5a3a78', s: '#7fe3ff', l: '#222c4a' },
      frames: B.creature((d, P) => {
        // Body, arms, phone.
        d.rect(13, 22, 15, 7, 'b'); d.rect(24, 22, 4, 7, 'd'); d.rect(13, 26, 15, 3, 'y');
        d.rows(13, 26, ['..n...n...n...n', '.nn..nn..nn..nn']);
        d.rect(14, 29, 4, 2, 'd'); d.rect(23, 29, 4, 2, 'd');
        const px = P.attack ? 1 : 5, py = P.windup ? 13 : 19;
        if (P.hurt) d.rows(4, 25, ['llllll', 'lssssl', 'llllll']);
        else { d.rect(px, py, 5, 8, 'l'); d.rect(px + 1, py + 1, 3, 5, 's'); }
        d.rect(P.hurt ? 9 : px + 4, P.hurt ? 22 : py + 4, P.attack ? 9 : 5, 3, 'b');
        d.rect(28, 22, 4, 3, 'd'); d.rect(30, 24, 3, 4, 'd');
        // Horns, wild hair, head.
        d.rows(8, 0, ['yy....', 'yyy...', '.yyy..', '.ggyy.', '..ggyy', '...ggg']);
        d.rows(27, 0, ['....yy', '...yyy', '..yyy.', '.yygg.', 'yygg..', 'ggg...']);
        d.rows(6, 11, ['bb..', 'hbbb', '.bbb', '..bb']); d.rows(31, 11, ['..dd', 'dddd', 'ddd.', 'dd..']);
        d.ellipse(20.5, 13, 11, 9.5, 'b', 'd');
        d.rows(12, 2, ['...n...nn...n....', '..nnn.nnnn.nnn...', '.nnnnnnnnnnnnnn..', 'nnnnvnnnnvnnnnnnn', 'nn.nn.nnn.nn.nnnn']);
        d.rows(11, 9, ['h', 'h']);
        d.face(20.5, 8, { mouthDy: 6, mouths: { smile: ['kkkkkkkkkk', 'wk......kw', 'w........w'], flat: ['kkkkkkkkkk', 'w........w'], grin: ['kkkkkkkkkk', 'kwwkwwkwwk', '.kkkkkkkk.'], open: ['kkkkkkkkkk', 'kwmmmmmmwk', 'kmmttttmmk', '.kkkkkkkk.'], wobble: ['.k.k.k.k.k', 'k.k.k.k.k.'] } });
      }, { eyes: 'angry' })
    },
    {
      id: 'dai-bang-tri-hoan', name: 'Đại Bàng Trì Hoãn', head: [6, 0, 32, 24],
      palette: { ...FACE, b: '#ffffff', d: '#cfd6ea', h: '#ffffff', n: '#7a5136', q: '#573723', y: '#ffc62e', g: '#df8f1a', u: '#5b7fe0', v: '#3a57ad', s: '#c6d6ff', r: '#ff7a8a' },
      frames: B.creature((d, P) => {
        const flap = P.windup ? -5 : P.frame ? 1 : 0;
        // Wings and body.
        d.rows(2, 17 + flap, ['.nnnnnnn', 'nnnnnnnn', 'nnnnnnnn', 'qnnqnnqn', 'q.nq.nqn', '...q..qn']);
        d.rows(31, 17 + flap, ['qqqqqqq.', 'qqqqqqqq', 'qqqqqqqq', 'qnqqnqqn', 'qnq.nq.n', 'qn..n...']);
        d.ellipse(20, 24, 10.5, 7, 'n', 'q');
        for (const [x, y] of [[14, 25], [18, 26], [22, 25], [16, 28], [20, 29]]) d.rows(x, y, ['q.q', '.q.']);
        d.rows(14, 29, ['y.y.', 'yyyy']); d.rows(23, 29, ['y.y.', 'yyyy']);
        // White head with a ruff.
        d.ellipse(20, 13, 10.5, 9, 'b', 'd');
        d.rows(10, 20, ['bb.bb.bbb.bb.dd.ddd', '.b..b..b...b..d..d.']);
        // Heavy beak; opens when it screeches.
        const m = mouthOf(P), open = m === 'open' || m === 'grin';
        d.face(20, 8, { gap: 1, mouths: NO_MOUTH });
        if (open) { d.rect(17, 18, 7, 3, 'm'); d.rect(18, 19, 5, 1, 't'); d.rect(18, 21, 5, 1, 'g'); }
        d.rows(16, 13, ['..yyyyy..', '.yyyyyyg.', 'yyyyyyygg', '.yyyyygg.', '...yygg..'].concat(open ? [] : ['....gg...']));
        d.px(18, 14, 'q'); d.px(22, 14, 'q');
        if (m === 'wobble') d.rows(15, 16, ['k.k.k.k.k.k']); else if (!open) d.rows(15, 16, ['kk.......kk']);
        // Nightcap.
        d.rows(10, 0, ['.....uuuuuuvv.......', '...uuuuuuuuuuvvv....', '..uusuuuusuuuuvvvv..', '.uuuuuuuuuuuusvvvvv.', 'sssssssssssssssssvvv']);
        d.rect(30, 4, 3, 4, 'v'); d.rows(30, 8, ['.yy.', 'yyyg', 'yygg', '.gg.']);
      }, { eyes: 'sleepy' })
    }
  ];

  const byName = name => BOSSES.find(boss => boss.name === name);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  // Rows of letters -> one inline SVG, optionally cropped to [x, y, width, height].
  const cache = new Map();
  function rowsToSvg(key, rows, palette, box = [0, 0, rows[0].length, rows.length]) {
    if (cache.has(key)) return cache.get(key);
    let body = '';
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length;) {
        const letter = row[x];
        let end = x + 1;
        while (row[end] === letter) end++;
        if (palette[letter]) body += `<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="${palette[letter]}"/>`;
        x = end;
      }
    });
    const svg = `<svg viewBox="${box.join(' ')}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${body}</svg>`;
    cache.set(key, svg);
    return svg;
  }

  function art(boss, pose = 'idle', index = 0, headOnly = false) {
    const list = boss.frames[pose];
    const frame = index % list.length;
    const [x, y, width, height] = boss.head;
    // The attack pose leans to the left, so the head crop follows it.
    const box = headOnly ? [pose === 'attack' ? Math.max(0, x - 3) : x, y, width, height] : undefined;
    return rowsToSvg([boss.id, pose, frame, headOnly].join(), list[frame], boss.palette, box);
  }

  // How the boss looks by the HP it has left: calm above 60%, furious from 30 to 60%, worn out below 30%.
  const mood = (hp, max) => !(max > 0) || hp / max > .6 ? 'idle' : hp / max >= .3 ? 'attack' : 'dazed';

  // The comic-book burst of a punch: spiky rings, white in the middle, navy outline.
  const SIZE = 45;
  const BURST_ROWS = Array.from({ length: SIZE }, (_, y) => Array.from({ length: SIZE }, (_, x) => {
    const dx = x - 22, dy = y - 22;
    const spike = Math.abs(((Math.atan2(dy, dx) / Math.PI * 5.5) % 1 + 1) % 1 - .5) * 2; // 11 spikes, 0 = valley, 1 = tip
    const reach = Math.hypot(dx, dy) / (12.5 + 9.5 * spike);
    return reach < .42 ? 'w' : reach < .68 ? 'y' : reach < .9 ? 'r' : reach < 1 ? 'o' : '.';
  }).join(''));
  const burstSvg = () => rowsToSvg('burst', BURST_ROWS, { w: '#ffffff', y: '#ffd23f', r: '#ff7a2f', o: O });
  const starSvg = () => rowsToSvg('star', ['...o...', '..oyo..', 'oooyooo', 'oyyyyyo', '.oyyyo.', '.oyoyo.', '.oo.oo.'], { o: O, y: '#ffd23f' });

  // The boss leans in from the right edge, takes a punch, sees stars and is gone. Never blocks the page.
  // hit = { boss_name, art, damage, combo, defeated, hp_left, max_hp }
  let running = 0;
  async function punch(hit, host = document.body) {
    const boss = byName(hit.boss_name);
    const turn = ++running;
    const gone = () => turn !== running;
    let el = document.getElementById('boss-punch');
    if (!el) {
      el = document.createElement('div');
      el.id = 'boss-punch';
      el.setAttribute('role', 'status');
    }
    if (el.parentNode !== host) host.appendChild(el);
    el.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    el.innerHTML = `<div class="bp-body"><div class="bp-face"></div><div class="bp-stars" aria-hidden="true">${`<i>${starSvg()}</i>`.repeat(3)}</div></div>
      <div class="bp-burst" aria-hidden="true">${burstSvg()}</div><div class="bp-bits" aria-hidden="true">${'<i></i>'.repeat(10)}</div>
      <div class="bp-damage">-${Number(hit.damage)}${hit.combo > 1 ? `<small>×${String(hit.combo).replace('.', ',')}</small>` : ''}</div>`;
    el.className = 'is-shown';
    const body = el.querySelector('.bp-body'), face = el.querySelector('.bp-face');
    const draw = (pose, index) => {
      if (boss) face.innerHTML = art(boss, pose, index, true);
      else face.textContent = hit.art || '👾';
    };
    const still = reduced();
    const move = (target, frames, options) => still ? null : target.animate(frames, options);

    if (!still) {
      draw(mood(hit.hp_left + hit.damage, hit.max_hp));
      move(el, [{ transform: 'translateX(105%)' }, { transform: 'translateX(-6%)' }, { transform: 'none' }], { duration: 170, easing: 'ease-out' });
      await wait(210);
      if (gone()) return;
    }

    // Impact: white frame, burst, the head snaps back, the number slams onto the face.
    draw('flash');
    el.classList.add('is-hit');
    move(el.querySelector('.bp-burst'), [
      { transform: 'scale(.25) rotate(-14deg)', opacity: 1 }, { transform: 'scale(1.12) rotate(4deg)', opacity: 1, offset: .3 },
      { transform: 'scale(1)', opacity: 1, offset: .65 }, { transform: 'scale(1.3) rotate(6deg)', opacity: 0 }
    ], { duration: 430, easing: 'ease-out', fill: 'forwards' });
    move(el.querySelector('.bp-damage'), [{ transform: 'scale(2.4) rotate(-10deg)', opacity: 0 }, { transform: 'scale(.86) rotate(-6deg)', opacity: 1, offset: .55 }, { transform: 'rotate(-6deg)', opacity: 1 }], { duration: 230, easing: 'ease-in' });
    move(body, [
      { transform: 'none' }, { transform: 'translate(13%,-4%) rotate(17deg) scale(1.12,.84)', offset: .16 }, { transform: 'translate(13%,-4%) rotate(17deg) scale(1.12,.84)', offset: .34 },
      { transform: 'translate(-5%,2%) rotate(-10deg) scale(.95,1.06)', offset: .6 }, { transform: 'translate(2%,0) rotate(5deg)', offset: .82 }, { transform: 'none' }
    ], { duration: 520, easing: 'ease-out' });
    el.querySelectorAll('.bp-bits i').forEach((bit, index) => {
      const angle = index / 10 * Math.PI * 2 + .3, far = 70 + index % 3 * 22;
      move(bit, [{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(angle) * far}px,${Math.sin(angle) * far * .8}px)`, opacity: 1, offset: .75 }, { transform: `translate(${Math.cos(angle) * far * 1.1}px,${Math.sin(angle) * far * .8 + 14}px)`, opacity: 0 }], { duration: 480, easing: 'cubic-bezier(.1,.7,.4,1)', fill: 'forwards' });
    });
    await wait(still ? 0 : 120);
    if (gone()) return;
    draw('hurt');
    await wait(still ? 0 : 260);
    if (gone()) return;

    // Dizzy: stars circle the head while it sways.
    el.classList.add('is-dizzy');
    el.querySelectorAll('.bp-stars i').forEach((star, index) => {
      const path = Array.from({ length: 13 }, (_, step) => {
        const angle = (step / 12 + index / 3) * Math.PI * 2;
        return { transform: `translate(${Math.cos(angle) * 230}%,${Math.sin(angle) * 65}%) scale(${.85 + Math.sin(angle) * .25})` };
      });
      star.style.transform = path[0].transform;
      move(star, path, { duration: 760, iterations: Infinity });
    });
    move(body, [{ transform: 'rotate(0)' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(0)' }, { transform: 'rotate(5deg)' }, { transform: 'rotate(0)' }], { duration: 760, iterations: Infinity });
    for (let step = 0; step < 4; step++) {
      draw('dazed', step);
      await wait(225);
      if (gone()) return;
    }
    if (hit.defeated) {
      for (const step of [0, 1, 2]) {
        draw('defeat', step);
        await wait(260);
        if (gone()) return;
      }
    }
    await move(el, [{ transform: 'none' }, { transform: 'translateX(110%)' }], { duration: 180, easing: 'ease-in' })?.finished.catch(() => {});
    if (!gone()) el.className = '';
  }

  window.SeasonBoss = {
    punch,
    // Full-body picture of a boss for the boss window and its card; emoji when there is no drawing.
    picture(name, emoji, hp, max) {
      const boss = byName(name);
      return boss ? art(boss, max > 0 && hp <= 0 ? 'defeat' : mood(hp, max), max > 0 && hp <= 0 ? 1 : 0) : `<span>${emoji}</span>`;
    },
    get list() { return BOSSES.slice(); }, art
  };
})();
