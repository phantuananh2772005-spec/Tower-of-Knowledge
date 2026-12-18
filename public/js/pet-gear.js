// Hats shared by every pet, drawn as pixel art and placed on the pet's head.
// Each pet's head is measured by hand (PETS below), and each hat is sized and seated to that head.
(function () {
  const K = '#2b2140';
  const GEAR = {
    head_sprout: { fit: 0.7, sink: 0.2, topper: true, rise: 0.32, colors: { k: K, G: '#6fd36a', g: '#3c9a3c' }, rows: [
      '.kk......kk.',
      'kGGk....kGGk',
      'kGgGk..kGgGk',
      '.kGgGkkGgGk.',
      '..kkGGGGkk..',
      '....kGGk....',
      '....kGGk....'] },
    head_beanie: { fit: 1.05, sink: 0.42, colors: { k: K, W: '#f8f4ec', R: '#e0504a', B: '#b23a36' }, rows: [
      '.......kk.......',
      '......kWWk......',
      '......kWWk......',
      '....kkkkkkkk....',
      '...kRRRRRRRRk...',
      '..kWWWWWWWWWWk..',
      '..kRRRRRRRRRRk..',
      '.kWWWWWWWWWWWWk.',
      '.kBBBBBBBBBBBBk.',
      '.kkkkkkkkkkkkkk.'] },
    head_gradcap: { fit: 1.15, sink: 0.38, colors: { k: K, N: '#33417a', D: '#222c58', Y: '#f5c542' }, rows: [
      '.......kk.......',
      '....kkkNNkkk....',
      '.kkkNNNNNNNNkkk.',
      'kNNNNNNNNNNNNNNk',
      '.kkkNNNNNNNNkkkY',
      '...kDDDDDDDDk.Y.',
      '...kDDDDDDDDk.Y.',
      '...kkkkkkkkkk.YY'] },
    head_headband: { fit: 1.02, sink: 0.62, colors: { k: K, R: '#e0443e', O: '#ff9a3c', Y: '#ffd65a' }, rows: [
      '......kYk.......',
      '.....kYOYk......',
      'kkkkkkROORkkkkkk',
      'kRRRRRRRRRRRRRRk',
      'kkkkkkkkkkkkkkkk'] },
    head_helmet: { fit: 1.08, sink: 0.5, colors: { k: K, S: '#c7d0dc', W: '#f4f7fb', D: '#8794a8', R: '#e0443e' }, rows: [
      '.......kk.......',
      '......kRRk......',
      '.....kkRRkk.....',
      '...kkSSSSSSkk...',
      '..kSSWSSSSSSSk..',
      '.kSSWSSSSSSSSSk.',
      '.kSSSSSSSSSSSSk.',
      '.kDDDDDDDDDDDDk.',
      '.kSkkkkkkkkkkSk.',
      '.kSk........kSk.',
      '.kkk........kkk.'] },
    head_bear_ears: { fit: 1.2, sink: 0.5, topper: true, rise: 0.22, colors: { k: K, B: '#9b6a43', P: '#f2a7b5' }, rows: [
      '.kkk..........kkk.',
      'kBBBk........kBBBk',
      'kBPBk........kBPBk',
      'kBBBk........kBBBk',
      '.kkk..........kkk.'] },
    head_tiara: { fit: 0.85, sink: 0.3, colors: { k: K, Y: '#f5c542', C: '#5ad1e8' }, rows: [
      '......kk......',
      '..k..kCCk..k..',
      '.kYk.kCCk.kYk.',
      '.kYYkYYYYkYYk.',
      'kYYYYYYYYYYYYk',
      'kkkkkkkkkkkkkk'] },
    head_season_cap: { fit: 1.1, sink: 0.42, colors: { k: K, C: '#3b82f6', Y: '#ffd65a' }, rows: [
      '.....kkkkk......',
      '...kkCCCCCkk....',
      '..kCCCCCCCCCk...',
      '..kCCCYYCCCCk...',
      '..kCCCYYCCCCkkkk',
      '..kCCCCCCCCCCCCk',
      '..kkkkkkkkkkkkkk'] },
    head_laurel: { fit: 1.05, sink: 0.4, topper: true, rise: 0.12, colors: { k: K, L: '#5fb35a' }, rows: [
      '.kk..........kk.',
      'kLLk.k....k.kLLk',
      '.kLLkLk..kLkLLk.',
      '..kLLLLkkLLLLk..',
      '...kkkkkkkkkk...'] },
    head_santa: { fit: 1.1, sink: 0.36, colors: { k: K, R: '#e0443e', W: '#ffffff' }, rows: [
      '............kk..',
      '..........kkWWk.',
      '........kkRRkWWk',
      '......kkRRRRkkk.',
      '.....kRRRRRRk...',
      '....kRRRRRRRRk..',
      '...kRRRRRRRRRRk.',
      '..kkkkkkkkkkkkkk',
      '..kWWWWWWWWWWWWk',
      '..kWWWWWWWWWWWWk',
      '..kkkkkkkkkkkkkk'] },
    head_mai: { fit: 0.6, sink: 0.25, topper: true, rise: 0.3, colors: { k: K, Y: '#ffd23f', O: '#f08a24', G: '#4f9a3f' }, rows: [
      '...kk.kk...',
      '..kYYkYYk..',
      '.kYYYOYYYk.',
      '..kYYYYYk..',
      '.kYYkkkYYk.',
      '..kk.G.kk..',
      '.....G.....'] },
    head_pumpkin: { fit: 1.12, sink: 0.4, colors: { k: K, O: '#ff8c2a', o: '#d9681a', G: '#4f9a3f' }, rows: [
      '.......kGk......',
      '.......kGk......',
      '...kkkkkkkkkk...',
      '..kOOoOOOOoOOk..',
      '.kOOOoOOOOoOOOk.',
      '.kOkkoOOOOokkOk.',
      '.kOOOoOOOOoOOOk.',
      '.kOOOoOOOOoOOOk.',
      '..kkkkkkkkkkkk..'] }
  };
  const circlet = color => ({ fit: 0.85, sink: 0.35, colors: { k: K, X: color }, rows: [
    '......kk......',
    '.....kXXk.....',
    '....kXXXXk....',
    'kkkkkXXXXkkkkk',
    'kXXXXXXXXXXXXk',
    'kkkkkkkkkkkkkk'] });
  GEAR.head_circlet_bronze = circlet('#cd7f32');
  GEAR.head_circlet_silver = circlet('#c8d0da');
  GEAR.head_circlet_gold = circlet('#f5c542');

  // Every pet's head, measured by hand on frame 0 of its animation, in the image's own pixels:
  // x = centre of the head, y = the brow line where a hat's brim sits (just above the eyes), w = how wide
  // the hat is. Pets with big ears, horns or something already on their head get a wider hat that covers
  // the base of them, so only the tips peek out and the hat keeps its shape. Small toppers (sprout,
  // flower, laurel, bear ears) keep to the head itself: `head` is its width where it differs from w.
  // `turn` is how far the pet looks to the right (degrees; 0 = face-on), and the hat is drawn turned as much.
  // `no` lists hats that do not suit a pet (its own ears doubled by bear ears, a hat lost behind horns,
  // ears floating off a box), and `hide` the frames per animation where the head is gone (the hedgehog
  // curls into a ball, the turtle hides behind its shield).
  // Keep the pet list and hats in step with config/pet-hats.js (the server refuses anything else).
  // A hat's brim sits on the brow line; toppers `rise` above it by a share of the head.
  const BRIM = 0.08; // share of a hat that comes down past the brow line
  const PETS = {
    sparky: { x: 51, y: 18, w: 34, turn: 35, head: 24, no: ['head_bear_ears'] },
    kitsune: { x: 62, y: 25, w: 40, turn: 15, head: 28, no: ['head_bear_ears'] },
    maneki_neko: { x: 50, y: 34, w: 42, head: 32, no: ['head_bear_ears'] },
    bambo_panda: { x: 52, y: 38, w: 42, head: 32, no: ['head_bear_ears'] },
    byte_robot: { x: 52, y: 31, w: 40, head: 36, no: ['head_headband', 'head_bear_ears', 'head_laurel'] },
    spike_hedgehog: { x: 52, y: 37, w: 26, turn: 35, hide: { attack: [9, 10, 11, 12, 13] }, no: ['head_bear_ears'] },
    pyra_phoenix: { x: 58, y: 39, w: 28, turn: 30, head: 24, no: ['head_bear_ears'] },
    astra_stag: { x: 63, y: 42, w: 26, turn: 45, head: 20, no: ['head_sprout', 'head_bear_ears'] },
    kim_quy_turtle: { x: 86, y: 67, w: 15, turn: 55, hide: { attack: [4, 5, 6, 7, 8, 9, 10, 11] }, no: ['head_bear_ears', 'head_laurel'] },
    golem: { x: 55, y: 43, w: 18, no: ['head_bear_ears'] },
    kylin_qilin: { x: 63, y: 41, w: 26, turn: 45, head: 20, no: ['head_bear_ears'] },
    inky_octopus: { x: 39, y: 34, w: 42, turn: 10, head: 38 },
    admin_aurum: { x: 62, y: 40, w: 30, turn: 50, head: 22, no: ['head_bear_ears'] },
    admin_nguyet: { x: 42, y: 47, w: 38, turn: 15, head: 28, no: ['head_bear_ears'] },
    bot_glitchy: { x: 57, y: 40, w: 40 },
    bot_tickbot: { x: 51, y: 38, w: 30, no: ['head_bear_ears'] },
  };
  const petOf = key => Object.entries(PETS).find(([name]) => String(key || '').includes(name))?.[1] || null;
  const fits = (pet, id) => { const p = petOf(pet); return Boolean(p && GEAR[id] && !(p.no || []).includes(id)); };
  const takesHat = pet => Boolean(petOf(pet));

  // Most pets look three-quarters to the right, so a hat drawn face-on would look pasted on. The hat is
  // turned the same way: its columns are laid round a cylinder and the cylinder is turned by `turn`
  // degrees, so the front (a crown's jewel, a cap's badge) moves towards the face, the far side narrows
  // and the near side widens. Every column keeps at least a sliver, so no outline is lost.
  const svgCache = {};
  const deg = Math.PI / 180;
  function columns(n, turn) {
    if (!turn) return Array.from({ length: n + 1 }, (_, i) => i);
    const t = turn * deg, edge = Math.PI / 2;
    const xs = [];
    for (let i = 0; i <= n; i++) {
      const a = Math.asin(Math.max(-1, Math.min(1, (2 * i) / n - 1)));
      // The front half is squeezed into what is left before the far edge, the back half spread over the rest.
      const b = a >= 0 ? t + a * (edge - t) / edge : t + a * (edge + t) / edge;
      xs.push((Math.sin(b) + 1) / 2 * n);
    }
    const least = 0.45;
    for (let i = 1; i <= n; i++) if (xs[i] - xs[i - 1] < least) xs[i] = xs[i - 1] + least;
    const k = n / xs[n];
    return xs.map(x => x * k);
  }
  function src(id, turn = 0) {
    const gear = GEAR[id];
    if (!gear) return null;
    const key = id + '@' + turn;
    if (svgCache[key]) return svgCache[key];
    const w = Math.max(...gear.rows.map(row => row.length)), h = gear.rows.length;
    const xs = columns(w, turn);
    let rects = '';
    gear.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (gear.colors[ch]) rects += `<rect x="${xs[x].toFixed(3)}" y="${y}" width="${(xs[x + 1] - xs[x] + 0.02).toFixed(3)}" height="1.02" fill="${gear.colors[ch]}"/>`;
    }));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${rects}</svg>`;
    return (svgCache[key] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
  }
  function ratio(id) {
    const gear = GEAR[id];
    return gear.rows.length / Math.max(...gear.rows.map(row => row.length));
  }

  // Animated pets. A GIF does not tell the page which frame it shows, so a hat on top of it stays put
  // while the head bobs, dips or lunges. While a hat is worn the pet is played from a strip of the
  // same frames instead (pet-gear-frames.js), and the hat moves with the head frame by frame.
  const pathOf = img => { try { return new URL(img.currentSrc || img.src, location.href).pathname; } catch { return ''; } };
  const animOf = img => window.PetGearFrames?.[pathOf(img)] || null;
  const strips = new Map();
  function stripFor(anim) {
    let strip = strips.get(anim.strip);
    if (!strip) {
      strip = new Image();
      strip.addEventListener('load', () => window.applyAccessoryVisuals?.(), { once: true });
      strip.src = anim.strip;
      strips.set(anim.strip, strip);
    }
    return strip.complete && strip.naturalWidth ? strip : null;
  }

  // One clock drives every animated pet that wears a hat, so the strip and the hat always show the same frame.
  const playing = new Set();
  let ticking = false;
  function show(p, frame) {
    const dx = p.anim.d[frame * 2] || 0, dy = p.anim.d[frame * 2 + 1] || 0, s = p.scale;
    p.sprite.style.backgroundPositionX = (p.ox - frame * p.anim.w * s) + 'px';
    p.hat.style.translate = `${dx * s}px ${dy * s}px`;
    p.hat.style.rotate = `${p.anim.r?.[frame] || 0}deg`;
    p.hat.style.opacity = p.hide.includes(frame) ? '0' : '';
  }
  function tick(now) {
    for (const p of playing) {
      if (!p.sprite.isConnected) { playing.delete(p); continue; }
      let t = now % p.total, frame = 0;
      while (t >= p.anim.ms[frame]) t -= p.anim.ms[frame++];
      if (frame === p.frame) continue;
      p.frame = frame;
      show(p, frame);
    }
    ticking = playing.size > 0;
    if (ticking) requestAnimationFrame(tick);
  }

  function place(host, img, id) {
    const gear = GEAR[id];
    if (!gear || !img || !fits(img.currentSrc || img.src, id)) return;
    if (!img.complete || !img.naturalWidth) {
      img.addEventListener('load', () => window.applyAccessoryVisuals?.(), { once: true });
      return;
    }
    const anim = animOf(img);
    const strip = anim && stripFor(anim);
    if (anim && !strip) return; // Drawn again once the strip has loaded.
    const cw = img.clientWidth, ch = img.clientHeight;
    if (!cw || !ch) return;
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const scale = Math.min(cw / nw, ch / nh);
    const ox = (cw - nw * scale) / 2, oy = (ch - nh * scale) / 2;
    // Offsets ignore transforms, so a bobbing or scaled host does not shift the hat.
    let ix = 0, iy = 0, node = img;
    while (node && node !== host) { ix += node.offsetLeft; iy += node.offsetTop; node = node.offsetParent; }
    if (node !== host) { const h = host.getBoundingClientRect(), b = img.getBoundingClientRect(); ix = b.left - h.left; iy = b.top - h.top; }
    const pet = petOf(img.currentSrc || img.src);
    const base = gear.topper ? pet.head || pet.w : pet.w;
    const width = Math.max(8, base * scale * gear.fit);
    const height = width * ratio(id);
    const look = getComputedStyle(img);
    const hat = document.createElement('img');
    hat.className = 'pet-gear';
    hat.src = src(id, pet.turn || 0); hat.alt = ''; hat.setAttribute('aria-hidden', 'true'); hat.draggable = false;
    hat.style.width = width + 'px';
    hat.style.height = height + 'px';
    hat.style.left = (ix + ox + pet.x * scale - width / 2) + 'px';
    hat.style.top = (iy + oy + (pet.y - (gear.rise || 0) * base) * scale - height * (1 - BRIM)) + 'px';
    // The head tilts about its brow line (pet-gear-frames.js), so the hat turns about the same point.
    hat.style.transformOrigin = `50% ${height * (1 - BRIM) + (gear.rise || 0) * base * scale}px`;
    if (anim) {
      // The strip takes the GIF's place (same box, same look); the GIF stays in the page, unseen.
      const sprite = document.createElement('div');
      sprite.className = 'pet-gear-sprite';
      sprite.setAttribute('aria-hidden', 'true');
      Object.assign(sprite.style, {
        left: ix + 'px', top: iy + 'px', width: cw + 'px', height: ch + 'px',
        backgroundImage: `url("${anim.strip}")`,
        backgroundSize: `${strip.naturalWidth * scale}px ${strip.naturalHeight * scale}px`,
        backgroundPosition: `${ox}px ${oy}px`,
        filter: look.filter, transform: look.transform, transformOrigin: look.transformOrigin
      });
      img.classList.add('pet-gear-hidden');
      host.appendChild(sprite);
      const state = /_attack\./.test(pathOf(img)) ? 'attack' : 'idle';
      const p = { sprite, hat, anim, scale, ox, hide: pet.hide?.[state] || [], frame: -1, total: anim.ms.reduce((a, b) => a + b, 0) };
      playing.add(p);
      show(p, 0);
      if (!ticking) { ticking = true; requestAnimationFrame(tick); }
    }
    host.appendChild(hat);
  }

  // Takes away what place() added to a host: hats, strips, and the hidden GIF.
  function clear(host) {
    host.querySelectorAll(':scope > .pet-gear, :scope > .pet-gear-sprite').forEach(el => el.remove());
    host.querySelectorAll('img.pet-gear-hidden').forEach(img => img.classList.remove('pet-gear-hidden'));
  }

  // Shows one frame on a host and holds it there (used by the frame-by-frame checks in tools/).
  function seek(host, frame) {
    for (const p of playing) if (host.contains(p.sprite)) { playing.delete(p); show(p, frame); }
  }

  window.PetGear = { has: id => Boolean(GEAR[id]), src, place, clear, seek, takesHat, fits };
})();
