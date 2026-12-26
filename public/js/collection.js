// Màn hình Thư viện: lưới biểu tượng của mọi thú cưng, phụ kiện và thành tựu. Đã có thì sáng, chưa có thì mờ.
// Rê chuột hoặc bấm vào biểu tượng để xem chi tiết và cách nhận. Mở Thư viện cũng là lúc nhận các phần thưởng đã đủ điều kiện.
(function () {
  const KIND_LABEL = { shop: 'Cửa hàng', event: 'Sự kiện', special: 'Đặc biệt', hidden: 'Ẩn',
    achievement: 'Thành tựu', level: 'Cấp độ', season: 'Mùa giải' };
  const SLOT_LABEL = { HEAD: 'Mũ', AURA: 'Hào quang' };
  let data = null;
  let tab = 'pets';
  let pinned = null;
  let focusId = null;

  const $ = id => document.getElementById(id);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  const token = () => localStorage.getItem('tok_token');

  // Mục này đã mở khóa chưa.
  function isOpen(entry) {
    return tab === 'achievements' ? entry.unlocked : entry.owned;
  }

  // Hình của từng mục.
  function iconFor(entry, kind = tab) {
    const box = el('span', 'collection-icon');
    if (kind === 'pets' && entry.image) {
      const img = el('img');
      img.src = entry.image; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
      img.onerror = () => img.replaceWith(el('span', 'collection-emoji', entry.icon));
      box.appendChild(img);
    } else if (kind === 'items' && entry.id === 'sparky_witch_hat') {
      const img = el('img'); img.src = '/assets/accessories/sparky-witch-v7/witch-hat-v7.webp'; img.alt = '';
      box.appendChild(img);
    } else if (kind === 'items' && window.PetGear?.has(entry.id)) {
      const img = el('img'); img.src = PetGear.src(entry.id); img.alt = ''; img.className = 'collection-gear';
      box.appendChild(img);
    } else if (kind === 'items' && entry.slot === 'AURA' && typeof createAuraLayer === 'function') {
      box.appendChild(createAuraLayer(entry));
      box.appendChild(el('span', 'collection-emoji', entry.icon || '🐾'));
    } else {
      box.appendChild(el('span', 'collection-emoji', entry.icon || '✨'));
    }
    return box;
  }

  // Đếm số đã có trên tổng số.
  function counts() {
    return {
      pets: [data.pets.filter(p => p.owned).length, data.pets.length],
      items: [data.items.filter(i => i.owned).length, data.items.length],
      achievements: [data.achievements.filter(a => a.unlocked).length, data.achievements.length]
    };
  }

  function renderTabs() {
    const c = data && counts();
    document.querySelectorAll('#collection-dialog [role="tab"]').forEach(button => {
      button.querySelector('span').textContent = c ? c[button.dataset.tab].join('/') : '';
      button.setAttribute('aria-selected', String(button.dataset.tab === tab));
    });
    if (!c) return;
    const done = c.pets[0] + c.items[0] + c.achievements[0], all = c.pets[1] + c.items[1] + c.achievements[1];
    $('collection-progress').textContent = 'Đã mở ' + done + '/' + all + ' mục';
    const summary = $('settings-collection-summary');
    if (summary) summary.textContent = 'Đã mở ' + done + '/' + all + ' · Linh vật, ngoại trang, thành tựu';
  }

  // Sự kiện đang diễn ra và nút nhận quà.
  function renderEvents() {
    const box = $('collection-events');
    box.replaceChildren();
    if (!data) return;
    const running = {};
    for (const item of data.items) {
      if (item.source === 'EVENT' && item.event_state === 'active') (running[item.source_ref] ||= []).push(item);
    }
    for (const [ref, items] of Object.entries(running)) {
      const set = data.sets.find(entry => entry.id === items[0].set_id);
      const left = items.filter(item => !item.owned);
      const banner = el('div', 'collection-event');
      banner.append(el('span', 'collection-event-icon', set?.icon || '🎁'));
      const text = el('div');
      text.append(el('strong', null, (set?.name || 'Sự kiện') + ' đang diễn ra'));
      text.append(el('span', null, items[0].how.replace(' Nhận miễn phí trong Thư viện.', '')));
      banner.append(text);
      const button = el('button', 'collection-event-claim', left.length ? 'Nhận ' + left.length + ' món' : 'Đã nhận ✓');
      button.type = 'button'; button.disabled = !left.length;
      button.onclick = () => claimEvent(ref, button);
      banner.append(button);
      box.append(banner);
    }
  }

  // Một ô trong lưới.
  function tile(entry) {
    const open = isOpen(entry);
    const node = el('button', 'collection-tile' + (open ? ' is-open' : ' is-locked') + (entry.kind ? ' kind-' + entry.kind : ''));
    node.type = 'button';
    node.dataset.id = entry.id;
    node.setAttribute('aria-label', entry.name + (open ? ', đã mở' : ', chưa mở'));
    node.appendChild(iconFor(entry));
    if (!open) node.appendChild(el('span', 'collection-lock', '🔒'));
    if (entry.kind && entry.kind !== 'shop' && !(tab === 'items' && open)) node.appendChild(el('span', 'collection-kind', KIND_LABEL[entry.kind] || entry.kind));
    if (tab === 'items' && open && entry.acquired_at && Date.now() - new Date(entry.acquired_at) < 864e5) node.appendChild(el('span', 'collection-new', 'Mới'));
    node.addEventListener('mouseenter', () => { if (!pinned) showDetail(entry, node); });
    node.addEventListener('focus', () => showDetail(entry, node));
    node.addEventListener('mouseleave', () => { if (!pinned) hideDetail(); });
    node.addEventListener('click', () => pin(entry, node));
    return node;
  }
  function pin(entry, node) {
    const grid = $('collection-grid');
    if (pinned === node) { pinned = null; node.classList.remove('is-pinned'); hideDetail(); return; }
    grid.querySelector('.is-pinned')?.classList.remove('is-pinned');
    pinned = node; node.classList.add('is-pinned'); showDetail(entry, node);
  }

  // Vẽ lưới theo thẻ đang chọn.
  function renderGrid() {
    const grid = $('collection-grid');
    grid.replaceChildren();
    grid.classList.toggle('is-grouped', tab === 'items');
    hideDetail(true);
    if (!data) return;
    if (tab === 'items') {
      for (const set of [...data.sets, { id: null, name: 'Khác', icon: '✨' }]) {
        const members = data.items.filter(item => item.set_id === set.id);
        if (!members.length) continue;
        const section = el('section', 'collection-set');
        const head = el('div', 'collection-set-head');
        head.append(el('span', null, set.icon), el('strong', null, set.name),
          el('small', null, members.filter(item => item.owned).length + '/' + members.length));
        if (set.description) head.title = set.description;
        const row = el('div', 'collection-set-grid');
        members.forEach(item => row.append(tile(item)));
        section.append(head, row);
        grid.append(section);
      }
    } else {
      const row = el('div', 'collection-set-grid');
      data[tab].forEach(entry => row.append(tile(entry)));
      grid.append(row);
    }
    if (focusId) {
      const target = grid.querySelector('[data-id="' + CSS.escape(focusId) + '"]');
      focusId = null;
      if (target) { target.scrollIntoView({ block: 'center' }); target.click(); }
    }
  }

  // Bảng chi tiết cạnh biểu tượng.
  function showDetail(entry, node) {
    const box = $('collection-detail');
    const open = isOpen(entry);
    box.replaceChildren();
    const head = el('div', 'collection-detail-head');
    head.append(iconFor(entry));
    const title = el('div');
    title.append(el('strong', null, entry.name));
    const tags = el('div', 'collection-tags');
    tags.append(el('span', 'collection-state ' + (open ? 'is-open' : 'is-locked'),
      open ? (tab === 'achievements' ? 'Đã đạt' : 'Đã sở hữu') : 'Chưa mở'));
    if (tab === 'items') tags.append(el('span', 'collection-state', SLOT_LABEL[entry.slot] || entry.slot));
    title.append(tags);
    head.append(title);
    box.append(head);
    if (entry.description) box.append(el('p', null, entry.description));
    if (tab === 'items') {
      const set = data.sets.find(s => s.id === entry.set_id);
      box.append(el('p', 'collection-meta', (entry.pet_name ? 'Dành cho ' + entry.pet_name : 'Dùng chung cho mọi linh vật')
        + (set ? ' · ' + set.icon + ' ' + set.name : '')));
    }
    if (tab === 'achievements') {
      const bar = el('div', 'collection-bar');
      const fill = el('i'); fill.style.width = Math.round(entry.progress / entry.target * 100) + '%';
      bar.append(fill);
      box.append(bar, el('p', 'collection-meta', entry.progress + '/' + entry.target));
    }
    const how = el('p', 'collection-how');
    how.append(el('b', null, open ? 'Cách mở: ' : 'Cách mở khóa: '), document.createTextNode(entry.how));
    box.append(how);
    if (tab === 'achievements' && entry.rewards?.length) {
      const reward = el('p', 'collection-reward');
      reward.append(el('b', null, 'Phần thưởng: '), document.createTextNode(entry.rewards.map(r => r.icon + ' ' + r.name).join(', ')));
      box.append(reward);
    }
    if (tab === 'items' && open) box.append(el('p', 'collection-meta', 'Mặc trong Tủ đồ ở trang Linh vật.'));
    box.hidden = false;
    // Đặt cạnh biểu tượng nhưng không tràn ra ngoài hộp thoại.
    const dialogEl = $('collection-dialog'), dialog = dialogEl.getBoundingClientRect(), r = node.getBoundingClientRect(), scroll = dialogEl.scrollTop;
    const width = Math.min(290, dialog.width - 24);
    box.style.width = width + 'px';
    let left = r.left - dialog.left + r.width / 2 - width / 2;
    left = Math.max(12, Math.min(left, dialog.width - width - 12));
    box.style.left = left + 'px';
    const below = r.bottom - dialog.top + scroll + 8;
    box.style.top = below + 'px';
    requestAnimationFrame(() => {
      if (below - scroll + box.offsetHeight > dialog.height - 8) box.style.top = Math.max(8 + scroll, r.top - dialog.top + scroll - box.offsetHeight - 8) + 'px';
      box.classList.add('is-visible');
    });
  }
  function hideDetail(force) {
    const box = $('collection-detail');
    if (pinned && !force) return;
    if (force) pinned = null;
    box.classList.remove('is-visible');
    box.hidden = true;
  }

  // Báo các phần thưởng vừa nhận.
  function announce(ids) {
    if (!ids?.length || !data) return;
    const names = ids.map(id => data.items.find(item => item.id === id)).filter(Boolean).map(item => (item.icon || '✨') + ' ' + item.name);
    if (names.length && typeof showToast === 'function') {
      showToast('🎁 Mở khóa ngoại trang mới: ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' và ' + (names.length - 3) + ' món khác' : '') + '. Mặc thử trong Tủ đồ!', 'success');
    }
    if (typeof loadRealItems === 'function') loadRealItems();
  }

  // Gọi API lấy dữ liệu Thư viện.
  async function fetchCollection() {
    const t = token();
    if (!t) return null;
    const response = await fetch('/api/collection', { headers: { Authorization: 'Bearer ' + t }, cache: 'no-store' });
    const result = await response.json();
    if (!result.success) throw Error(result.error?.message || 'Không tải được thư viện.');
    if (t !== token()) return null;
    data = result.data;
    return data;
  }

  async function load() {
    $('collection-progress').textContent = 'Đang tải...';
    const grid = $('collection-grid');
    grid.classList.remove('is-grouped');
    grid.replaceChildren(...Array.from({ length: 12 }, () => el('i', 'tt-skel collection-skel')));
    try {
      const fresh = await fetchCollection();
      if (!fresh) return;
      renderTabs(); renderEvents(); renderGrid();
      announce(fresh.new_rewards);
    } catch (error) {
      $('collection-progress').textContent = error.message || 'Không tải được thư viện.';
      grid.replaceChildren();
    }
  }

  // Nhận quà sự kiện.
  async function claimEvent(ref, button) {
    button.disabled = true;
    try {
      const response = await fetch('/api/collection/events/' + encodeURIComponent(ref) + '/claim', {
        method: 'POST', headers: { Authorization: 'Bearer ' + token() }
      });
      const result = await response.json();
      if (!result.success) throw Error(result.error?.message || 'Không nhận được quà sự kiện.');
      await fetchCollection();
      renderTabs(); renderEvents(); renderGrid();
      announce([...result.data.claimed, ...result.data.new_rewards]);
    } catch (error) {
      if (typeof showToast === 'function') showToast(error.message, 'error');
      button.disabled = false;
    }
  }

  // Nhận phần thưởng đã đủ điều kiện ở chế độ ngầm: khi mở trang và khi vào trang Thú cưng, Cửa hàng, Tổng quan.
  let lastSync = 0;
  async function syncRewards() {
    if (!token() || Date.now() - lastSync < 15000) return;
    lastSync = Date.now();
    try {
      const fresh = await fetchCollection();
      if (fresh) { renderTabs(); announce(fresh.new_rewards); }
    } catch { /* Thư viện sẽ báo lỗi khi người học mở ra. */ }
  }
  window.syncCollectionRewards = syncRewards;

  window.openCollection = function (startTab, itemId) {
    const dialog = $('collection-dialog');
    if (!dialog) return;
    if (typeof closeSettingsModal === 'function') closeSettingsModal();
    if (startTab) tab = startTab;
    focusId = itemId || null;
    if (!dialog.open) dialog.showModal();
    renderTabs();
    load();
  };
  window.closeCollection = function () {
    hideDetail(true);
    $('collection-dialog')?.close();
  };

  document.addEventListener('DOMContentLoaded', () => {
    const dialog = $('collection-dialog');
    if (!dialog) return;
    dialog.addEventListener('click', event => { if (event.target === dialog) closeCollection(); });
    dialog.addEventListener('close', () => hideDetail(true));
    dialog.querySelectorAll('[role="tab"]').forEach(button => button.addEventListener('click', () => {
      tab = button.dataset.tab; renderTabs(); renderGrid();
    }));
    $('collection-grid').addEventListener('mouseleave', () => { if (!pinned) hideDetail(); });
    if (typeof window.navTo === 'function') {
      const original = window.navTo;
      window.navTo = function (view) {
        const result = original.apply(this, arguments);
        if (['hub', 'pet', 'shop'].includes(view)) syncRewards();
        return result;
      };
    }
    setTimeout(syncRewards, 2500);
  });
})();
