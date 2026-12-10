// Thư viện: a compact grid of icons for every pet, item and achievement. Unlocked entries are lit,
// locked ones dimmed. Hover, focus or click an icon to see its details and how to unlock it.
(function () {
  const TABS = { pets: 'Linh vật', items: 'Vật phẩm', achievements: 'Thành tựu' };
  const KIND_LABEL = { shop: 'Cửa hàng', event: 'Sự kiện', special: 'Đặc biệt', hidden: 'Ẩn' };
  let data = null;
  let tab = 'pets';
  let pinned = null;

  const $ = id => document.getElementById(id);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  function entries() {
    return data ? data[tab] : [];
  }
  function isOpen(entry) {
    return tab === 'achievements' ? entry.unlocked : entry.owned;
  }

  function iconFor(entry) {
    const box = el('span', 'collection-icon');
    if (tab === 'pets' && entry.image) {
      const img = el('img');
      img.src = entry.image; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
      img.onerror = () => img.replaceWith(el('span', 'collection-emoji', entry.icon));
      box.appendChild(img);
    } else if (tab === 'items' && entry.id === 'sparky_witch_hat') {
      const img = el('img'); img.src = '/assets/accessories/sparky-witch-v7/witch-hat-v7.png'; img.alt = '';
      box.appendChild(img);
    } else if (tab === 'items' && entry.slot === 'AURA') {
      box.appendChild(el('span', 'pet-aura-layer pet-aura--' + entry.id));
      box.appendChild(el('span', 'collection-emoji', '🐾'));
    } else {
      box.appendChild(el('span', 'collection-emoji', entry.icon || '✨'));
    }
    return box;
  }

  function renderTabs() {
    document.querySelectorAll('#collection-dialog [role="tab"]').forEach(button => {
      const list = data ? data[button.dataset.tab] : [];
      const done = list.filter(entry => button.dataset.tab === 'achievements' ? entry.unlocked : entry.owned).length;
      button.querySelector('span').textContent = data ? done + '/' + list.length : '';
      button.setAttribute('aria-selected', String(button.dataset.tab === tab));
    });
    if (data) {
      const all = [...data.pets, ...data.items, ...data.achievements];
      const done = data.pets.filter(p => p.owned).length + data.items.filter(i => i.owned).length
        + data.achievements.filter(a => a.unlocked).length;
      $('collection-progress').textContent = 'Đã mở ' + done + '/' + all.length + ' mục';
      const summary = $('settings-collection-summary');
      if (summary) summary.textContent = 'Đã mở ' + done + '/' + all.length + ' · Linh vật, vật phẩm, thành tựu';
    }
  }

  function renderGrid() {
    const grid = $('collection-grid');
    grid.replaceChildren();
    hideDetail(true);
    for (const entry of entries()) {
      const open = isOpen(entry);
      const tile = el('button', 'collection-tile' + (open ? ' is-open' : ' is-locked') + (entry.kind ? ' kind-' + entry.kind : ''));
      tile.type = 'button';
      tile.dataset.id = entry.id;
      tile.setAttribute('aria-label', entry.name + (open ? ', đã mở' : ', chưa mở'));
      tile.appendChild(iconFor(entry));
      if (!open) tile.appendChild(el('span', 'collection-lock', '🔒'));
      if (entry.kind && entry.kind !== 'shop') tile.appendChild(el('span', 'collection-kind', KIND_LABEL[entry.kind]));
      tile.addEventListener('mouseenter', () => { if (!pinned) showDetail(entry, tile); });
      tile.addEventListener('focus', () => showDetail(entry, tile));
      tile.addEventListener('mouseleave', () => { if (!pinned) hideDetail(); });
      tile.addEventListener('click', () => {
        if (pinned === tile) { pinned = null; tile.classList.remove('is-pinned'); hideDetail(); return; }
        grid.querySelector('.is-pinned')?.classList.remove('is-pinned');
        pinned = tile; tile.classList.add('is-pinned'); showDetail(entry, tile);
      });
      grid.appendChild(tile);
    }
  }

  function showDetail(entry, tile) {
    const box = $('collection-detail');
    const open = isOpen(entry);
    box.replaceChildren();
    const head = el('div', 'collection-detail-head');
    head.append(iconFor(entry));
    const title = el('div');
    title.append(el('strong', null, entry.name));
    const state = el('span', 'collection-state ' + (open ? 'is-open' : 'is-locked'),
      open ? (tab === 'achievements' ? 'Đã đạt' : 'Đã sở hữu') : 'Chưa mở');
    title.append(state);
    head.append(title);
    box.append(head);
    if (entry.description) box.append(el('p', null, entry.description));
    if (tab === 'items') box.append(el('p', 'collection-meta', entry.pet_name ? 'Dành cho ' + entry.pet_name : 'Dùng được cho mọi linh vật'));
    if (tab === 'achievements') {
      const bar = el('div', 'collection-bar');
      const fill = el('i'); fill.style.width = Math.round(entry.progress / entry.target * 100) + '%';
      bar.append(fill);
      box.append(bar, el('p', 'collection-meta', entry.progress + '/' + entry.target));
    }
    const how = el('p', 'collection-how');
    how.append(el('b', null, open ? 'Cách mở: ' : 'Cách mở khóa: '), document.createTextNode(entry.how));
    box.append(how);
    box.hidden = false;
    // Sit next to the icon, inside the dialog.
    const dialogEl = $('collection-dialog'), dialog = dialogEl.getBoundingClientRect(), r = tile.getBoundingClientRect(), scroll = dialogEl.scrollTop;
    const width = Math.min(280, dialog.width - 24);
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

  async function load() {
    const token = localStorage.getItem('tok_token');
    if (!token) return;
    $('collection-progress').textContent = 'Đang tải...';
    $('collection-grid').replaceChildren(...Array.from({ length: 12 }, () => el('i', 'tt-skel collection-skel')));
    try {
      const response = await fetch('/api/collection', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
      const result = await response.json();
      if (!result.success) throw Error(result.error?.message || 'Không tải được thư viện.');
      data = result.data;
      renderTabs(); renderGrid();
    } catch (error) {
      $('collection-progress').textContent = error.message || 'Không tải được thư viện.';
      $('collection-grid').replaceChildren();
    }
  }

  window.openCollection = function () {
    const dialog = $('collection-dialog');
    if (!dialog) return;
    if (typeof closeSettingsModal === 'function') closeSettingsModal();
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
    dialog.querySelector('.collection-grid').addEventListener('mouseleave', () => { if (!pinned) hideDetail(); });
  });
})();
