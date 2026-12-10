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
  // shell or antlers; Gloop already has a cap, so the hat sits on its body beside it.
  const TWEAKS = {
    pyra_phoenix: { at: { x: 0.56, y: 0.35, w: 0.25 } },
    kim_quy_turtle: { at: { x: 0.83, y: 0.665, w: 0.19 } },
    astra_stag: { at: { x: 0.625, y: 0.38, w: 0.18 } },
    bot_gloop: { at: { x: 0.57, y: 0.585, w: 0.34 } },
    kylin_qilin: { dx: 0.07, dy: 0.04 },
    stone_golem: { dy: 0.04, scale: 0.5 }
  };
  const tweakFor = img => Object.entries(TWEAKS).find(([key]) => (img.currentSrc || img.src).includes(key))?.[1] || {};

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

  // Where the head is, in the image's own pixels: top edge, centre and width of the top part.
  const anchors = new Map();
  function headOf(img) {
    const key = img.currentSrc || img.src;
    if (anchors.has(key)) return anchors.get(key);
    const nw = img.naturalWidth, nh = img.naturalHeight;
    let anchor = { top: 0, cx: nw / 2, width: nw * 0.5 };
    try {
      const canvas = document.createElement('canvas');
      canvas.width = nw; canvas.height = nh;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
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

  function place(host, img, id) {
    const gear = GEAR[id];
    if (!gear || !img) return;
    if (!img.complete || !img.naturalWidth) {
      img.addEventListener('load', () => window.applyAccessoryVisuals?.(), { once: true });
      return;
    }
    const cw = img.clientWidth, ch = img.clientHeight;
    if (!cw || !ch) return;
    const scale = Math.min(cw / img.naturalWidth, ch / img.naturalHeight);
    const ox = (cw - img.naturalWidth * scale) / 2, oy = (ch - img.naturalHeight * scale) / 2;
    // Offsets ignore transforms, so a bobbing or scaled host does not shift the hat.
    let ix = 0, iy = 0, node = img;
    while (node && node !== host) { ix += node.offsetLeft; iy += node.offsetTop; node = node.offsetParent; }
    if (node !== host) { const h = host.getBoundingClientRect(), b = img.getBoundingClientRect(); ix = b.left - h.left; iy = b.top - h.top; }
    const tweak = tweakFor(img);
    const head = tweak.at
      ? { top: tweak.at.y * img.naturalHeight, cx: tweak.at.x * img.naturalWidth, width: tweak.at.w * img.naturalWidth }
      : headOf(img);
    const drawnW = img.naturalWidth * scale, drawnH = img.naturalHeight * scale;
    const width = Math.max(8, head.width * scale * gear.fit * (tweak.scale || 1));
    const height = width * ratio(id);
    const hat = document.createElement('img');
    hat.className = 'pet-gear';
    hat.src = src(id); hat.alt = ''; hat.setAttribute('aria-hidden', 'true'); hat.draggable = false;
    hat.style.width = width + 'px';
    hat.style.height = height + 'px';
    hat.style.left = (ix + ox + head.cx * scale + (tweak.dx || 0) * drawnW - width / 2) + 'px';
    hat.style.top = (iy + oy + head.top * scale + (tweak.dy || 0) * drawnH - height * (1 - gear.sink)) + 'px';
    host.appendChild(hat);
  }

  window.PetGear = { has: id => Boolean(GEAR[id]), src, place };
})();
