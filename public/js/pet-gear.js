// Hats shared by every pet, drawn as pixel art and placed on the pet's head.
// The head is found from the pet image itself (its topmost opaque pixels), so new pets need no setup.
(function () {
  const K = '#2b2140';
  const GEAR = {
    head_sprout: { fit: 0.7, sink: 0.2, colors: { k: K, G: '#6fd36a', g: '#3c9a3c' }, rows: [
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
    head_bear_ears: { fit: 1.2, sink: 0.5, colors: { k: K, B: '#9b6a43', P: '#f2a7b5' }, rows: [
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
    head_laurel: { fit: 1.05, sink: 0.4, colors: { k: K, L: '#5fb35a' }, rows: [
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
    head_mai: { fit: 0.6, sink: 0.25, colors: { k: K, Y: '#ffd23f', O: '#f08a24', G: '#4f9a3f' }, rows: [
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

  // Pets whose shape fools the head finder. `at` gives the head by hand, as shares of the image:
  // x = centre of the head, y = top of the head, w = head width. dx/dy/scale nudge a found head.
  // Birds and side-on animals (phoenix, turtle, stag) wear the hat on the head, not on the crest,
  // shell or antlers. (The same heads are in tools/build_pet_gear_frames.py.)
  const TWEAKS = {
    pyra_phoenix: { at: { x: 0.56, y: 0.35, w: 0.25 } },
    kim_quy_turtle: { at: { x: 0.83, y: 0.665, w: 0.19 } },
    astra_stag: { at: { x: 0.625, y: 0.38, w: 0.18 } },
    kylin_qilin: { dx: 0.07, dy: 0.04 },
    stone_golem: { dy: 0.04, scale: 0.5 }
  };
  const tweakFor = img => Object.entries(TWEAKS).find(([key]) => (img.currentSrc || img.src).includes(key))?.[1] || {};
  // Which hats each pet may wear (matched against the image path or the pet id). Only pairs that were
  // checked frame by frame, idle and attack, and look right are listed; every other pet wears no shared
  // hat. Sparky's horns lift any hat off its head (it keeps its own witch hat), side-on and long-eared
  // pets (dragons, stag, phoenix, rabbit) leave hats floating, and the hedgehog curls into a ball.
  // Keep in step with config/pet-hats.js (the server refuses anything else).
  const CIRCLETS = ['head_circlet_bronze', 'head_circlet_silver', 'head_circlet_gold'];
  const FITS = {
    maneki_neko: ['head_beanie', 'head_gradcap', 'head_tiara', ...CIRCLETS, 'head_season_cap'],
    bambo_panda: ['head_sprout', 'head_beanie', 'head_gradcap', 'head_santa', 'head_tiara', ...CIRCLETS, 'head_season_cap', 'head_mai'],
    byte_robot: ['head_beanie', 'head_gradcap', 'head_santa', 'head_season_cap'],
    kitsune: ['head_tiara', ...CIRCLETS],
    bot_glitchy: ['head_sprout', 'head_beanie', 'head_gradcap', 'head_santa', 'head_tiara', ...CIRCLETS, 'head_season_cap'],
    bot_tickbot: ['head_beanie', 'head_gradcap', 'head_santa', 'head_tiara', ...CIRCLETS, 'head_season_cap']
  };
  const hatsFor = pet => Object.entries(FITS).find(([key]) => String(pet || '').includes(key))?.[1] || [];
  const fits = (pet, id) => hatsFor(pet).includes(id);
  const takesHat = pet => hatsFor(pet).length > 0;

  const svgCache = {};
  function src(id) {
    const gear = GEAR[id];
    if (!gear) return null;
    if (svgCache[id]) return svgCache[id];
    const w = Math.max(...gear.rows.map(row => row.length)), h = gear.rows.length;
    let rects = '';
    gear.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (gear.colors[ch]) rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${gear.colors[ch]}"/>`;
    }));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${rects}</svg>`;
    return (svgCache[id] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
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

  // Where the head is in frame 0, in the image's own pixels: top edge, centre and width of the top part.
  const anchors = new Map();
  function headOf(source, key, nw, nh) {
    if (anchors.has(key)) return anchors.get(key);
    let anchor = { top: 0, cx: nw / 2, width: nw * 0.5 };
    try {
      const canvas = document.createElement('canvas');
      canvas.width = nw; canvas.height = nh;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(source, 0, 0, nw, nh, 0, 0, nw, nh);
      const data = ctx.getImageData(0, 0, nw, nh).data;
      const opaque = (x, y) => data[(y * nw + x) * 4 + 3] > 60;
      const counts = new Array(nh).fill(0);
      let left = nw, right = 0;
      for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) if (opaque(x, y)) { counts[y]++; left = Math.min(left, x); right = Math.max(right, x); }
      const top0 = counts.findIndex(c => c > 0);
      if (top0 >= 0) {
        let bottom = nh - 1; while (counts[bottom] === 0) bottom--;
        const tall = bottom - top0 + 1;
        // Thin bits on top (ears, antlers, antennas) are skipped: the head starts where rows get wide.
        const upper = counts.slice(top0, top0 + Math.ceil(tall * 0.45));
        const widest = Math.max(...upper);
        let top = top0; while (counts[top] < widest * 0.4) top++;
        const band = Math.max(2, Math.round(tall * 0.15));
        let sum = 0, count = 0;
        for (let y = top; y <= Math.min(bottom, top + band); y++) for (let x = 0; x < nw; x++) if (opaque(x, y)) { sum += x; count++; }
        const cx = count ? sum / count : (left + right) / 2;
        // Head width: the solid run through the centre, a little below the top of the head.
        const y = Math.min(bottom, top + Math.round(tall * 0.12));
        let l = Math.round(cx), r = l;
        if (opaque(l, y)) { while (l > 0 && opaque(l - 1, y)) l--; while (r < nw - 1 && opaque(r + 1, y)) r++; }
        const run = opaque(Math.round(cx), y) ? r - l + 1 : counts[y];
        const width = Math.min((right - left + 1) * 0.6, Math.max(run, tall * 0.25));
        anchor = { top, cx, width };
      }
    } catch { /* Unreadable image: keep the centred guess. */ }
    anchors.set(key, anchor);
    return anchor;
  }

  // One clock drives every animated pet that wears a hat, so the strip and the hat always show the same frame.
  const playing = new Set();
  let ticking = false;
  function tick(now) {
    for (const p of playing) {
      if (!p.sprite.isConnected) { playing.delete(p); continue; }
      let t = now % p.total, frame = 0;
      while (t >= p.anim.ms[frame]) t -= p.anim.ms[frame++];
      if (frame === p.frame) continue;
      p.frame = frame;
      p.sprite.style.backgroundPositionX = (p.ox - frame * p.anim.w * p.scale) + 'px';
      p.hat.style.translate = `${p.anim.d[frame * 2] * p.scale}px ${p.anim.d[frame * 2 + 1] * p.scale}px`;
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
    const tweak = tweakFor(img);
    const head = tweak.at
      ? { top: tweak.at.y * nh, cx: tweak.at.x * nw, width: tweak.at.w * nw }
      : anim ? headOf(strip, anim.strip, anim.w, anim.h) : headOf(img, img.currentSrc || img.src, nw, nh);
    const drawnW = nw * scale, drawnH = nh * scale;
    const width = Math.max(8, head.width * scale * gear.fit * (tweak.scale || 1));
    const height = width * ratio(id);
    const hat = document.createElement('img');
    hat.className = 'pet-gear';
    hat.src = src(id); hat.alt = ''; hat.setAttribute('aria-hidden', 'true'); hat.draggable = false;
    hat.style.width = width + 'px';
    hat.style.height = height + 'px';
    hat.style.left = (ix + ox + head.cx * scale + (tweak.dx || 0) * drawnW - width / 2) + 'px';
    hat.style.top = (iy + oy + head.top * scale + (tweak.dy || 0) * drawnH - height * (1 - gear.sink)) + 'px';
    if (anim) {
      // The strip takes the GIF's place (same box, same look); the GIF stays in the page, unseen.
      const look = getComputedStyle(img);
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
      playing.add({ sprite, hat, anim, scale, ox, frame: -1, total: anim.ms.reduce((a, b) => a + b, 0) });
      if (!ticking) { ticking = true; requestAnimationFrame(tick); }
    }
    host.appendChild(hat);
  }

  // Takes away what place() added to a host: hats, strips, and the hidden GIF.
  function clear(host) {
    host.querySelectorAll(':scope > .pet-gear, :scope > .pet-gear-sprite').forEach(el => el.remove());
    host.querySelectorAll('img.pet-gear-hidden').forEach(img => img.classList.remove('pet-gear-hidden'));
  }

  window.PetGear = { has: id => Boolean(GEAR[id]), src, place, clear, takesHat, fits };
})();
