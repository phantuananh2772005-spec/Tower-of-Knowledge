// Mũ dùng chung cho mọi thú cưng, vẽ dạng pixel và đặt lên đầu.
// Đầu từng con được đo bằng tay (bảng PETS), mũ được chỉnh cỡ theo số đo đó.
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

  // Số đo đầu của từng con ở khung hình đầu tiên, tính theo pixel của ảnh:
  // x = giữa đầu, y = đường chân mày (nơi đặt vành mũ), w = bề rộng mũ. Con có tai to hoặc sừng thì mũ rộng hơn để che phần gốc.
  // head = bề rộng cho món nhỏ như mầm cây, vòng nguyệt quế, khi khác với w.
  // turn = con đó quay mặt sang phải bao nhiêu độ, mũ cũng xoay theo.
  // no = các mũ không hợp. Danh sách này phải khớp với config/pet-hats.js vì máy chủ kiểm tra lại.
  // Vành mũ nằm ở đường chân mày; món nhỏ thì nhô lên thêm một phần (rise).
  const BRIM = 0.08; // phần mũ phủ xuống dưới đường chân mày
  const PETS = {
    sparky: { x: 51, y: 18, w: 34, turn: 35, head: 24, no: ['head_bear_ears'] },
    kitsune: { x: 62, y: 25, w: 40, turn: 15, head: 28, no: ['head_bear_ears'] },
    maneki_neko: { x: 50, y: 34, w: 42, head: 32, no: ['head_bear_ears'] },
    bambo_panda: { x: 52, y: 38, w: 42, head: 32, no: ['head_bear_ears'] },
    byte_robot: { x: 52, y: 31, w: 40, head: 36, no: ['head_headband', 'head_bear_ears', 'head_laurel'] },
    spike_hedgehog: { x: 52, y: 37, w: 26, turn: 35, no: ['head_bear_ears'] },
    pyra_phoenix: { x: 58, y: 39, w: 28, turn: 30, head: 24, no: ['head_bear_ears'] },
    astra_stag: { x: 63, y: 42, w: 26, turn: 45, head: 20, no: ['head_sprout', 'head_bear_ears'] },
    kim_quy_turtle: { x: 86, y: 67, w: 15, turn: 55, no: ['head_bear_ears', 'head_laurel'] },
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

  // Phần lớn thú cưng quay nghiêng, mũ vẽ thẳng sẽ trông như dán lên. Mũ được quấn quanh một hình trụ rồi xoay theo độ turn:
  // phần trước dời về phía mặt, phía xa hẹp lại, phía gần rộng ra.
  const svgCache = {};
  const deg = Math.PI / 180;
  function columns(n, turn) {
    if (!turn) return Array.from({ length: n + 1 }, (_, i) => i);
    const t = turn * deg, edge = Math.PI / 2;
    const xs = [];
    for (let i = 0; i <= n; i++) {
      const a = Math.asin(Math.max(-1, Math.min(1, (2 * i) / n - 1)));
      // Nửa trước dồn vào phần còn lại trước mép xa, nửa sau trải ra phần còn lại.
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

  // Thú cưng có ảnh động: trình duyệt không cho biết ảnh GIF đang ở khung nào nên mũ sẽ đứng yên trong khi đầu lắc.
  // Vì vậy khi đội mũ, thú cưng được phát từ dải hình riêng (pet-gear-frames.js) và mũ di chuyển theo từng khung.
  // Cơ sở dữ liệu cũ còn tên .gif/.png nên tra theo tên tệp .webp tương ứng.
  const pathOf = img => {
    try { return new URL(img.currentSrc || img.src, location.href).pathname.replace(/\.(?:gif|png|jpe?g|avif)$/i, '.webp'); } catch { return ''; }
  };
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

  // Một đồng hồ chung cho mọi thú cưng, nên thân và mũ luôn cùng một khung hình.
  const playing = new Set();
  let ticking = false;
  function show(p, frame) {
    const dx = p.anim.d[frame * 2] || 0, dy = p.anim.d[frame * 2 + 1] || 0, s = p.scale;
    p.sprite.style.backgroundPositionX = (p.ox - frame * p.anim.w * s) + 'px';
    p.hat.style.translate = `${dx * s}px ${dy * s}px`;
    p.hat.style.rotate = `${p.anim.r?.[frame] || 0}deg`;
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
    if (anim && !strip) return; // Dải khung hình tải xong sẽ vẽ lại.
    const cw = img.clientWidth, ch = img.clientHeight;
    if (!cw || !ch) return;
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const scale = Math.min(cw / nw, ch / nh);
    const ox = (cw - nw * scale) / 2, oy = (ch - nh * scale) / 2;
    // offset không tính biến đổi CSS, nên thú cưng đang nhún cũng không làm lệch mũ.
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
    // Đầu nghiêng quanh đường chân mày thì mũ cũng xoay quanh điểm đó.
    hat.style.transformOrigin = `50% ${height * (1 - BRIM) + (gear.rise || 0) * base * scale}px`;
    if (anim) {
      // Dải hình thế chỗ ảnh GIF, ảnh gốc vẫn còn trên trang nhưng ẩn đi.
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
      const p = { sprite, hat, anim, scale, ox, frame: -1, total: anim.ms.reduce((a, b) => a + b, 0) };
      playing.add(p);
      show(p, 0);
      if (!ticking) { ticking = true; requestAnimationFrame(tick); }
    }
    host.appendChild(hat);
  }

  // Gỡ mọi thứ place() đã thêm: mũ, dải hình, và hiện lại ảnh gốc.
  function clear(host) {
    host.querySelectorAll(':scope > .pet-gear, :scope > .pet-gear-sprite').forEach(el => el.remove());
    host.querySelectorAll('img.pet-gear-hidden').forEach(img => img.classList.remove('pet-gear-hidden'));
  }

  // Dừng ở một khung hình cụ thể.
  function seek(host, frame) {
    for (const p of playing) if (host.contains(p.sprite)) { playing.delete(p); show(p, frame); }
  }

  window.PetGear = { has: id => Boolean(GEAR[id]), src, place, clear, seek, takesHat, fits };
})();
