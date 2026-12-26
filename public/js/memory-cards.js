// Lật Thẻ Trí Nhớ: lật hai thẻ, máy chủ trả lời có phải một cặp không.
// Thẻ câu hỏi (màu vàng) ghép với thẻ đáp án (màu xanh).
(function () {
  'use strict';
  const state = { options: null, game: null, open: [], matched: new Set(), busy: false, moves: 0, timer: null, startedAt: 0 };
  const esc = text => typeof escapeHtml === 'function' ? escapeHtml(text) : String(text ?? '');
  const toast = (message, kind = 'info') => (typeof showToast === 'function' ? showToast(message, kind) : alert(message));
  const body = () => document.getElementById('memory-body');
  const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const sound = name => {
    if (typeof audioSettings !== 'undefined' && audioSettings?.quiz && typeof playAdvancedSound === 'function') playAdvancedSound(name);
  };

  // Gọi API /api/memory kèm phiên đăng nhập.
  async function api(path, payload) {
    const token = localStorage.getItem('tok_token');
    const response = await fetch('/api/memory' + path, payload === undefined
      ? { headers: { Authorization: 'Bearer ' + token } }
      : { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(payload) });
    const result = await response.json().catch(() => null);
    if (!result?.success) throw new Error(result?.error?.message || 'Không kết nối được máy chủ.');
    return result.data;
  }

  function stopTimer() {
    if (state.timer) clearInterval(state.timer);
    state.timer = null;
  }

  async function openMemoryCards() {
    if (!localStorage.getItem('tok_token')) return toast('Hãy đăng nhập để chơi Lật Thẻ Trí Nhớ.', 'info');
    document.getElementById('modal-memory').classList.remove('hidden');
    body().innerHTML = '<p class="text-xs text-[var(--muted-foreground)]">Đang tải…</p>';
    try {
      state.options = await api('/options');
      renderSetup();
    } catch (error) {
      body().innerHTML = `<p class="text-xs text-rose-500">${esc(error.message)}</p>`;
    }
  }

  function closeMemoryCards() {
    stopTimer();
    state.game = null;
    document.getElementById('modal-memory').classList.add('hidden');
  }

  // Chọn môn và cỡ bàn.
  function renderSetup() {
    const options = state.options;
    if (!options.subjects.length) {
      body().innerHTML = `<div class="rounded-2xl border border-[var(--border)] p-4 text-xs space-y-2">
        <p class="font-semibold">Bạn chưa theo học môn nào có câu hỏi.</p>
        <p class="text-[var(--muted-foreground)]">Lật Thẻ dùng câu hỏi của các môn bạn đang leo tháp. Hãy đăng ký một môn rồi quay lại nhé.</p></div>`;
      return;
    }
    body().innerHTML = `
      <p class="text-[11px] text-[var(--muted-foreground)] leading-relaxed">Lật hai thẻ một lượt. Thẻ vàng là câu hỏi hoặc thuật ngữ, thẻ xanh là đáp án hoặc định nghĩa. Tìm hết các cặp với càng ít lượt càng tốt. Thẻ ưu tiên lấy từ các mốc bạn đã leo.</p>
      <div class="space-y-1.5">
        <label for="memory-subject" class="text-xs font-semibold block">Môn ôn tập</label>
        <select id="memory-subject" class="w-full text-xs font-semibold bg-[var(--background)] border border-[var(--border)] rounded-xl px-3 py-2 cursor-pointer">
          ${options.subjects.length > 1 ? '<option value="">Tất cả môn đang học</option>' : ''}
          ${options.subjects.map(subject => `<option value="${esc(subject.id)}">${esc(subject.name)}</option>`).join('')}
        </select>
      </div>
      <div class="space-y-1.5">
        <p class="text-xs font-semibold">Số cặp thẻ</p>
        <div class="grid grid-cols-3 gap-2">
          ${options.pair_counts.map((count, index) => `
            <button data-memory-size="${count}" class="rounded-2xl border border-sky-500/40 hover:bg-sky-500/10 p-3 text-center cursor-pointer transition">
              <span class="block text-lg font-bold text-sky-600">${count}</span>
              <span class="block text-[10px] text-[var(--muted-foreground)]">cặp · ${['Dễ', 'Vừa', 'Khó'][index]}</span>
            </button>`).join('')}
        </div>
      </div>
      <p class="text-[11px] text-center ${options.rewards_left ? 'text-emerald-600' : 'text-[var(--muted-foreground)]'}">${options.rewards_left
        ? `Hôm nay còn ${options.rewards_left}/${options.rewarded_runs_per_day} ván có thưởng Xu & EXP`
        : 'Hôm nay đã hết lượt có thưởng, bạn vẫn chơi ôn tập thoải mái'}</p>`;
    body().querySelectorAll('[data-memory-size]').forEach(button => {
      button.onclick = () => start(Number(button.dataset.memorySize));
    });
  }

  // Mở ván mới.
  async function start(pairCount) {
    if (state.busy) return;
    state.busy = true;
    const subject = document.getElementById('memory-subject')?.value || null;
    try {
      const game = await api('/start', subject ? { pair_count: pairCount, subject_id: subject } : { pair_count: pairCount });
      Object.assign(state, { game, open: [], matched: new Set(), moves: 0, startedAt: Date.now() });
      renderBoard();
      stopTimer();
      state.timer = setInterval(() => {
        const el = body().querySelector('[data-memory-time]');
        if (el) el.textContent = clock((Date.now() - state.startedAt) / 1000);
      }, 500);
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      state.busy = false;
    }
  }

  // Vẽ bàn thẻ úp.
  function renderBoard() {
    const game = state.game;
    const cols = game.cards.length > 16 ? 'grid-cols-4 sm:grid-cols-5' : 'grid-cols-3 sm:grid-cols-4';
    body().innerHTML = `
      <div class="flex items-center justify-between text-[11px] font-semibold">
        <span data-memory-found>Đã ghép 0/${game.pair_count} cặp</span>
        <span>Lượt: <span data-memory-moves>0</span> · ⏱ <span data-memory-time>0:00</span></span>
      </div>
      <div class="grid ${cols} gap-2" data-memory-grid>
        ${game.cards.map(card => `
          <button class="memory-card" data-card="${esc(card.id)}" data-side="${card.side}" aria-label="Thẻ úp">
            <span class="memory-card-inner">
              <span class="memory-card-face memory-card-back" aria-hidden="true">?</span>
              <span class="memory-card-face memory-card-front ${card.side === 'FRONT' ? 'is-question' : 'is-answer'}">${esc(card.text)}</span>
            </span>
          </button>`).join('')}
      </div>
      <button data-memory-quit class="text-[11px] text-[var(--muted-foreground)] underline cursor-pointer">Bỏ ván này</button>`;
    body().querySelectorAll('[data-card]').forEach(button => { button.onclick = () => flip(button); });
    body().querySelector('[data-memory-quit]').onclick = () => { stopTimer(); state.game = null; renderSetup(); };
  }

  // Lật một thẻ; đủ hai thẻ thì hỏi máy chủ, sai thì úp lại.
  async function flip(button) {
    const id = button.dataset.card;
    if (state.busy || !state.game || state.matched.has(id) || state.open.includes(id) || state.open.length >= 2) return;
    button.classList.add('is-open');
    button.setAttribute('aria-label', button.querySelector('.memory-card-front').textContent);
    state.open.push(id);
    sound('click');
    if (state.open.length < 2) return;
    state.busy = true;
    const [first, second] = state.open;
    const cards = state.open.map(cardId => body().querySelector(`[data-card="${cardId}"]`));
    try {
      const result = await api('/flip', { game_id: state.game.game_id, first, second });
      state.moves = result.moves;
      body().querySelector('[data-memory-moves]').textContent = result.moves;
      if (result.match) {
        state.matched.add(first);
        state.matched.add(second);
        cards.forEach(card => card.classList.add('is-matched'));
        body().querySelector('[data-memory-found]').textContent = `Đã ghép ${result.pairs_found}/${state.game.pair_count} cặp`;
        sound('quiz-correct');
        state.open = [];
        if (result.done) await finish();
      } else {
        cards.forEach(card => card.classList.add('is-wrong'));
        await new Promise(resolve => setTimeout(resolve, 900));
        cards.forEach(card => {
          card.classList.remove('is-open', 'is-wrong');
          card.setAttribute('aria-label', 'Thẻ úp');
        });
        state.open = [];
      }
    } catch (error) {
      toast(error.message, 'error');
      cards.forEach(card => card.classList.remove('is-open', 'is-wrong'));
      state.open = [];
    } finally {
      state.busy = false;
    }
  }

  // Xong ván: hiện số lượt, thời gian và phần thưởng.
  async function finish() {
    stopTimer();
    try {
      const result = await api('/finish', { game_id: state.game.game_id });
      state.game = null;
      if (result.coins_awarded && typeof refreshUserData === 'function') void refreshUserData();
      if (typeof refreshArenaExpQuota === 'function') void refreshArenaExpQuota();
      state.options.rewards_left = result.rewards_left;
      body().innerHTML = `
        <div class="text-center space-y-1">
          <p class="text-3xl">🃏</p>
          <p class="text-base font-bold">Hoàn thành ${result.pair_count} cặp!</p>
          <p class="text-xs text-[var(--muted-foreground)]">${result.moves} lượt lật · ${clock(result.duration_seconds)}${result.sharp ? ' · 🎯 Trí nhớ sắc bén' : ''}</p>
        </div>
        <div class="grid grid-cols-2 gap-2 text-center text-xs">
          <div class="rounded-xl border border-[var(--border)] p-2.5"><p class="font-bold">+${result.coins_awarded} 🪙</p><p class="text-[10px] text-[var(--muted-foreground)]">Xu thưởng</p></div>
          <div class="rounded-xl border border-[var(--border)] p-2.5"><p class="font-bold">+${result.xp_awarded} ⭐</p><p class="text-[10px] text-[var(--muted-foreground)]">Kinh nghiệm</p></div>
        </div>
        <p class="text-[11px] text-center text-[var(--muted-foreground)]">${result.coins_awarded ? `Còn ${result.rewards_left} ván có thưởng hôm nay.` : 'Ván này không có thưởng vì hôm nay đã hết lượt có thưởng.'}</p>
        <button data-memory-again class="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">Chơi ván mới</button>`;
      body().querySelector('[data-memory-again]').onclick = renderSetup;
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  window.openMemoryCards = openMemoryCards;
  window.closeMemoryCards = closeMemoryCards;
})();
