// Lịch sử Xu của người học: mỗi khoản nhận, tiêu và số dư sau đó (GET /api/economy/transactions).
(function () {
  'use strict';
  const LIMIT = 100;
  const LABELS = {
    STREAK_REWARD: 'Thưởng chuỗi ngày', MILESTONE_REWARD: 'Thưởng bài học', MATCH_REWARD: 'Thưởng trận đấu',
    EXTREME_REWARD: 'Thưởng Cực Hạn', DAILY_QUEST_REWARD: 'Thưởng nhiệm vụ ngày', ONBOARDING_REWARD: 'Quà người mới',
    SEASON_REWARD: 'Thưởng mùa giải', TOUR_REWARD: 'Thưởng xem hướng dẫn', DAILY_CHALLENGE_REWARD: 'Thưởng thử thách ngày',
    MEMORY_GAME_REWARD: 'Thưởng Lật thẻ', WORLD_BOSS_REWARD: 'Thưởng Boss mùa', WEEKLY_RANK_REWARD: 'Thưởng hạng tuần',
    PET_PURCHASE: 'Mua linh vật', ACCESSORY_PURCHASE: 'Mua phụ kiện', THEME_PURCHASE: 'Mua giao diện',
    PET_FEED: 'Cho linh vật ăn', PET_STROKE: 'Vuốt ve linh vật', ADMIN_ADJUSTMENT: 'Quản trị viên điều chỉnh'
  };
  const QUESTS = { STUDY: 'Học 1 chặng', BATTLE: 'Đấu 1 trận', PET_CARE: 'Chăm sóc Pet' };
  const MODES = { RANKED: 'Đấu hạng', CASUAL: 'Đấu giao hữu', PRACTICE: 'Đấu với máy' };
  const RESULTS = { WIN: 'Thắng', LOSE: 'Thua', DRAW: 'Hòa' };
  const FILTERS = [['all', 'Tất cả'], ['in', 'Nhận'], ['out', 'Tiêu']];
  const EMPTY = { all: 'Chưa có khoản Xu nào.', in: 'Chưa nhận khoản Xu nào.', out: 'Chưa tiêu khoản Xu nào.' };
  let rows = [];
  let isCut = false;
  let filter = 'all';
  let request = 0;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const dialog = el('dialog', 'collection-dialog coin-history');
  dialog.id = 'coin-history-dialog';
  dialog.setAttribute('aria-labelledby', 'coin-history-title');
  const head = el('div', 'collection-head');
  const heading = el('div');
  const title = el('h2', '', '🪙 Lịch sử Xu');
  title.id = 'coin-history-title';
  const balance = el('p');
  heading.append(title, balance);
  const close = el('button', 'collection-close', '✕');
  close.type = 'button';
  close.setAttribute('aria-label', 'Đóng lịch sử Xu');
  close.addEventListener('click', () => dialog.close());
  head.append(heading, close);
  const tabs = el('div', 'collection-tabs');
  tabs.setAttribute('role', 'tablist');
  FILTERS.forEach(([key, label]) => {
    const tab = el('button', '', label);
    tab.type = 'button';
    tab.dataset.filter = key;
    tab.setAttribute('role', 'tab');
    tab.addEventListener('click', () => { filter = key; render(); });
    tabs.append(tab);
  });
  const list = el('div', 'coin-history-list');
  dialog.append(head, tabs, list);
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  document.body.append(dialog);

  function message(text, retry) {
    const box = el('div', 'coin-history-empty', text);
    if (retry) {
      const again = el('button', '', 'Thử lại');
      again.type = 'button';
      again.addEventListener('click', load);
      box.append(again);
    }
    list.replaceChildren(box);
  }

  // Ghi chú trong sổ dùng mã nhiệm vụ và mã trận đấu, hiện ra bằng tiếng Việt.
  function noteOf(entry) {
    return (entry.note || '').replace(/^Thưởng nhiệm vụ (\w+)$/, (text, code) => QUESTS[code] || text)
      .replace(/^(\w+) · (\w+)$/, (text, mode, result) => MODES[mode] && RESULTS[result] ? `${MODES[mode]} · ${RESULTS[result]}` : text);
  }

  function row(entry) {
    const item = el('div', 'coin-history-row');
    const info = el('div', 'coin-history-info');
    info.append(el('strong', '', LABELS[entry.kind] || 'Giao dịch Xu'));
    const when = new Date(entry.occurred_at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
    info.append(el('span', '', [when, noteOf(entry)].filter(Boolean).join(' · ')));
    const amount = el('div', 'coin-history-amount ' + (entry.delta > 0 ? 'is-in' : 'is-out'));
    amount.append(el('strong', '', (entry.delta > 0 ? '+' : '−') + Math.abs(entry.delta).toLocaleString('vi-VN')));
    amount.append(el('span', '', 'Còn ' + entry.balance_after.toLocaleString('vi-VN')));
    item.append(info, amount);
    return item;
  }

  function render() {
    tabs.querySelectorAll('button').forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.filter === filter)));
    const shown = rows.filter(entry => filter === 'all' || (filter === 'in') === (entry.delta > 0));
    if (!shown.length) { message(EMPTY[filter]); return; }
    list.replaceChildren(...shown.map(row));
    if (isCut) list.append(el('p', 'coin-history-more', `Chỉ hiện ${LIMIT} khoản gần nhất.`));
    list.scrollTop = 0;
  }

  async function load() {
    const current = ++request;
    const token = localStorage.getItem('tok_token');
    message('Đang tải...');
    try {
      const response = await fetch('/api/economy/transactions?limit=' + LIMIT, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
      const result = await response.json().catch(() => null);
      if (current !== request || token !== localStorage.getItem('tok_token')) return;
      if (!result?.success) throw new Error(result?.error?.message || 'Không tải được lịch sử Xu.');
      rows = result.data.filter(entry => entry.delta !== 0); // vuốt ve linh vật được ghi sổ nhưng không tốn Xu
      isCut = result.data.length === LIMIT;
      if (rows.length) balance.textContent = `Bạn đang có ${rows[0].balance_after.toLocaleString('vi-VN')} Xu`;
      render();
    } catch (error) {
      if (current === request) message(error instanceof TypeError ? 'Không kết nối được máy chủ.' : error.message, true);
    }
  }

  window.openCoinHistory = () => {
    rows = [];
    isCut = false;
    filter = 'all';
    balance.textContent = `Bạn đang có ${Number(userCoins || 0).toLocaleString('vi-VN')} Xu`;
    render();
    if (!dialog.open) dialog.showModal();
    return load();
  };
})();
