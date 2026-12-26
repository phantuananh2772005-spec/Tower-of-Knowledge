// Cửa sổ Thử thách hằng ngày: chọn gói, mỗi câu trả lời một lần, xem bảng xếp hạng trong ngày.
// Tiến độ lưu ở máy chủ nên đóng giữa chừng rồi mở lại vẫn làm tiếp.
(function () {
  'use strict';
  const state = { today: null, run: null, answers: new Map(), index: 0, busy: false };
  const esc = text => typeof escapeHtml === 'function' ? escapeHtml(text) : String(text ?? '');
  const toast = (message, kind = 'info') => (typeof showToast === 'function' ? showToast(message, kind) : alert(message));
  const body = () => document.getElementById('daily-body');
  const clock = seconds => {
    const s = Math.max(0, Math.round(seconds || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  // Gọi API /api/daily kèm phiên đăng nhập.
  async function api(path, payload) {
    const token = localStorage.getItem('tok_token');
    const response = await fetch('/api/daily' + path, payload === undefined
      ? { headers: { Authorization: 'Bearer ' + token } }
      : { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(payload) });
    const result = await response.json().catch(() => null);
    if (!result?.success) throw new Error(result?.error?.message || 'Không kết nối được máy chủ.');
    return result.data;
  }

  // Trạng thái hôm nay trên thẻ ở trang chọn chế độ.
  function setCardStatus(today) {
    const status = document.getElementById('card-status-daily');
    const badge = document.getElementById('card-daily-badge');
    if (!status || !today) return;
    const run = today.run;
    let text = 'Bấm để nhận gói hôm nay →';
    if (run?.finished_at) text = `✓ Đã xong hôm nay · ${run.accuracy_percent}% chính xác`;
    else if (run) text = `Đang làm dở · ${run.answers.length}/${run.question_count} câu →`;
    else if (!today.available_count) text = 'Đăng ký một môn để nhận gói →';
    status.innerHTML = `<span>${esc(text)}</span>`;
    if (badge) badge.textContent = run?.finished_at ? 'Đã xong' : 'Mỗi ngày';
  }

  async function openDailyChallenge() {
    if (!localStorage.getItem('tok_token')) return toast('Hãy đăng nhập để nhận thử thách hằng ngày.', 'info');
    document.getElementById('modal-daily').classList.remove('hidden');
    body().innerHTML = '<p class="text-xs text-[var(--muted-foreground)]">Đang tải gói hôm nay…</p>';
    try {
      const today = await api('/today');
      state.today = today;
      setCardStatus(today);
      if (!today.run) renderSetup(today);
      else if (today.run.finished_at) renderResult(today.run);
      else beginPlay(today.run);
    } catch (error) {
      body().innerHTML = `<p class="text-xs text-rose-500">${esc(error.message)}</p>`;
    }
  }

  function closeDailyChallenge() {
    document.getElementById('modal-daily').classList.add('hidden');
    if (state.run && !state.run.finished_at) setCardStatus({ ...state.today, run: { ...state.run, answers: [...state.answers.values()] } });
  }

  // Màn hình chọn cỡ gói.
  function renderSetup(today) {
    const subtitle = document.getElementById('daily-subtitle');
    if (subtitle) subtitle.textContent = `Ngày ${today.challenge_date.split('-').reverse().join('/')} · mỗi ngày một lượt`;
    if (!today.available_count) {
      body().innerHTML = `
        <div class="rounded-2xl border border-[var(--border)] p-4 text-xs space-y-2">
          <p class="font-semibold">Bạn chưa theo học môn nào có câu hỏi.</p>
          <p class="text-[var(--muted-foreground)]">Thử thách hằng ngày lấy câu từ các môn bạn đang leo tháp. Hãy đăng ký một môn trong Kho môn học rồi quay lại nhé.</p>
        </div>`;
      return;
    }
    const review = Math.min(today.review_available, 21);
    body().innerHTML = `
      <div class="grid grid-cols-3 gap-2 text-center text-xs">
        <div class="rounded-xl border border-[var(--border)] p-2.5"><p class="text-base font-bold">${today.subject_count}</p><p class="text-[10px] text-[var(--muted-foreground)]">môn đang học</p></div>
        <div class="rounded-xl border border-[var(--border)] p-2.5"><p class="text-base font-bold">${today.available_count}</p><p class="text-[10px] text-[var(--muted-foreground)]">câu trong kho</p></div>
        <div class="rounded-xl border border-[var(--border)] p-2.5"><p class="text-base font-bold">${today.review_available}</p><p class="text-[10px] text-[var(--muted-foreground)]">câu bạn đã gặp</p></div>
      </div>
      <p class="text-[11px] text-[var(--muted-foreground)] leading-relaxed">Khoảng 70% là câu ôn lại (ưu tiên câu bạn từng trả lời sai hoặc lâu chưa gặp), 30% là câu mới. Không giới hạn thời gian mỗi câu, nhưng mỗi câu chỉ trả lời một lần. Bảng xếp hạng tính theo độ chính xác${review ? '' : ', và hôm nay gói của bạn toàn câu mới'}.</p>
      <div class="space-y-2">
        <p class="text-xs font-semibold">Chọn gói hôm nay</p>
        <div class="grid grid-cols-3 gap-2">
          ${today.pack_sizes.map(size => `
            <button data-daily-pack="${size}" class="rounded-2xl border border-amber-500/40 hover:bg-amber-500/10 p-3 text-center cursor-pointer transition">
              <span class="block text-lg font-bold text-amber-600">${size}</span>
              <span class="block text-[10px] text-[var(--muted-foreground)]">câu${size > today.available_count ? ` (kho có ${today.available_count})` : ''}</span>
            </button>`).join('')}
        </div>
      </div>
      <button data-daily-board class="w-full py-2 rounded-xl border border-[var(--border)] text-xs font-semibold cursor-pointer">🏆 Xem bảng xếp hạng hôm nay</button>`;
    body().querySelectorAll('[data-daily-pack]').forEach(button => {
      button.onclick = () => startPack(Number(button.dataset.dailyPack), button);
    });
    body().querySelector('[data-daily-board]').onclick = () => renderLeaderboard(null);
  }

  async function startPack(size, button) {
    if (state.busy) return;
    state.busy = true;
    body().querySelectorAll('[data-daily-pack]').forEach(item => { item.disabled = true; });
    try {
      const run = await api('/start', { pack_size: size });
      beginPlay(run);
      setCardStatus({ ...state.today, run });
    } catch (error) {
      toast(error.message, 'error');
      body().querySelectorAll('[data-daily-pack]').forEach(item => { item.disabled = false; });
    } finally {
      state.busy = false;
    }
    void button;
  }

  // Vào làm bài, mở lại thì bắt đầu từ câu chưa trả lời.
  function beginPlay(run) {
    state.run = run;
    state.answers = new Map(run.answers.map(answer => [answer.position, answer]));
    state.index = run.questions.findIndex(question => !state.answers.has(question.position));
    if (state.index < 0) return finish();
    renderQuestion();
  }

  function correctSoFar() {
    return [...state.answers.values()].filter(answer => answer.is_correct).length;
  }

  // Vẽ câu hiện tại bằng bảng trả lời dùng chung (question-board.js).
  function renderQuestion() {
    const run = state.run;
    const q = run.questions[state.index];
    const done = state.answers.size;
    const subtitle = document.getElementById('daily-subtitle');
    if (subtitle) subtitle.textContent = `Gói ${run.pack_size} câu · ${run.review_count} câu ôn, ${run.question_count - run.review_count} câu mới`;
    body().innerHTML = `
      <div class="space-y-1.5">
        <div class="flex items-center justify-between text-[11px] font-semibold">
          <span>Câu ${state.index + 1}/${run.question_count}</span>
          <span data-daily-correct class="text-emerald-600">✓ ${correctSoFar()} đúng</span>
        </div>
        <div class="h-1.5 rounded-full bg-[var(--muted)] overflow-hidden"><div class="h-full bg-amber-500 transition-all" style="width:${Math.round(100 * done / run.question_count)}%"></div></div>
      </div>
      <h4 class="text-sm font-semibold leading-relaxed">${window.RichContent.stemHtml(q.type === 'ORDERING' ? (q.prompt || q.stem) : q.stem)}</h4>
      <div data-daily-board-area class="grid grid-cols-1 gap-2"></div>
      <div data-daily-feedback class="hidden rounded-xl border p-2.5 text-xs space-y-1"></div>
      <div class="flex items-center justify-between gap-2">
        <button data-daily-quit class="text-[11px] text-[var(--muted-foreground)] underline cursor-pointer">Kết thúc sớm</button>
        <button data-daily-next class="hidden px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"></button>
      </div>`;
    const area = body().querySelector('[data-daily-board-area]');
    const ctx = {
      canAnswer: () => !state.busy && state.run === run && run.questions[state.index] === q && !state.answers.has(q.position),
      answer: nativeAnswer => submit(q, nativeAnswer, area)
    };
    renderQuestionBoard(q, area, ctx);
    body().querySelector('[data-daily-quit]').onclick = async () => {
      const left = run.question_count - state.answers.size;
      const agreed = await askConfirm({
        icon: '🏁', title: 'Kết thúc sớm?', danger: true, ok: 'Kết thúc', cancel: 'Làm tiếp',
        text: `${left} câu chưa làm sẽ tính là sai và bạn không chơi lại được hôm nay.`
      });
      if (agreed && state.run === run) finish();
    };
  }

  // Gửi câu trả lời, máy chủ chấm rồi tô màu kết quả.
  async function submit(q, nativeAnswer, area) {
    if (state.busy) return;
    state.busy = true;
    area.querySelectorAll('button').forEach(button => { button.disabled = true; });
    try {
      const result = await api('/answer', { position: q.position, ...nativeAnswer });
      state.answers.set(q.position, { ...result, ...nativeAnswer });
      showQuestionBoardResult(q, nativeAnswer, result, area);
      if (result.boss_hit) window.notifyBossHit?.(result.boss_hit);
      const counter = body().querySelector('[data-daily-correct]');
      if (counter) counter.textContent = `✓ ${correctSoFar()} đúng`;
      if (typeof audioSettings !== 'undefined' && audioSettings?.quiz && typeof playAdvancedSound === 'function') {
        playAdvancedSound(result.is_correct ? 'quiz-correct' : 'quiz-wrong');
      }
      const feedback = body().querySelector('[data-daily-feedback]');
      feedback.className = 'rounded-xl border p-2.5 text-xs space-y-1 ' + (result.is_correct
        ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-rose-500/50 bg-rose-500/10');
      window.AnswerFx?.box(feedback, result.is_correct);
      feedback.innerHTML = `<p class="font-bold">${result.is_correct ? '✓ Chính xác!' : '✕ Chưa đúng'}</p>`
        + (result.is_correct || ['MATCHING', 'ORDERING'].includes(q.type) ? '' : `<p>Đáp án: ${esc(result.correct_answer)}</p>`)
        + (result.explanation ? `<p class="text-[var(--muted-foreground)]">${esc(result.explanation)}</p>` : '');
      const next = body().querySelector('[data-daily-next]');
      const last = state.answers.size >= state.run.question_count;
      next.textContent = last ? 'Xem kết quả 🏁' : 'Câu tiếp →';
      next.classList.remove('hidden');
      next.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      next.onclick = () => {
        if (last) return finish();
        state.index = state.run.questions.findIndex(question => !state.answers.has(question.position));
        renderQuestion();
      };
    } catch (error) {
      toast(error.message, 'error');
      area.querySelectorAll('button').forEach(button => { button.disabled = false; });
    } finally {
      state.busy = false;
    }
  }

  async function finish() {
    // Câu trả lời có thể còn đang gửi: đợi gửi xong rồi nộp gói, không bỏ qua lần bấm.
    while (state.busy) await new Promise(resolve => setTimeout(resolve, 100));
    if (!state.run || state.run.finished_at) return;
    state.busy = true;
    const button = body().querySelector('[data-daily-next]');
    if (button) { button.disabled = true; button.textContent = 'Đang chấm bài…'; }
    try {
      const result = await api('/finish', {});
      if (typeof refreshUserData === 'function') void refreshUserData();
      if (typeof refreshArenaExpQuota === 'function') void refreshArenaExpQuota();
      if (typeof loadDailyQuests === 'function') loadDailyQuests();
      state.run = result;
      setCardStatus({ ...state.today, run: result });
      renderResult(result);
    } catch (error) {
      toast(error.message, 'error');
      if (button) { button.disabled = false; button.textContent = 'Xem kết quả 🏁'; }
    } finally {
      state.busy = false;
    }
  }

  // Kết quả: tỉ lệ đúng, phần thưởng và thứ hạng.
  function renderResult(run) {
    const subtitle = document.getElementById('daily-subtitle');
    if (subtitle) subtitle.textContent = 'Hẹn gặp lại vào ngày mai!';
    const rank = run.rank ? `Hạng ${run.rank} hôm nay` : '';
    body().innerHTML = `
      <div class="text-center space-y-1">
        <p class="text-4xl font-bold text-amber-600">${run.accuracy_percent}%</p>
        <p class="text-xs text-[var(--muted-foreground)]">độ chính xác · ${run.correct_count}/${run.question_count} câu đúng · ${clock(run.duration_seconds)}</p>
        ${rank ? `<p class="text-xs font-semibold">${esc(rank)}</p>` : ''}
      </div>
      <div class="grid grid-cols-2 gap-2 text-center text-xs">
        <div class="rounded-xl border border-[var(--border)] p-2.5"><p class="font-bold">+${run.coins_awarded ?? 0} 🪙</p><p class="text-[10px] text-[var(--muted-foreground)]">Xu thưởng</p></div>
        <div class="rounded-xl border border-[var(--border)] p-2.5"><p class="font-bold">+${run.xp_awarded ?? 0} ⭐</p><p class="text-[10px] text-[var(--muted-foreground)]">Kinh nghiệm</p></div>
      </div>
      <div data-daily-leaderboard class="space-y-2"><p class="text-xs text-[var(--muted-foreground)]">Đang tải bảng xếp hạng…</p></div>`;
    void fillLeaderboard(body().querySelector('[data-daily-leaderboard]'));
  }

  async function renderLeaderboard() {
    body().innerHTML = `<div data-daily-leaderboard class="space-y-2"><p class="text-xs text-[var(--muted-foreground)]">Đang tải…</p></div>
      <button data-daily-back class="w-full py-2 rounded-xl border border-[var(--border)] text-xs font-semibold cursor-pointer">← Quay lại</button>`;
    body().querySelector('[data-daily-back]').onclick = () => renderSetup(state.today);
    await fillLeaderboard(body().querySelector('[data-daily-leaderboard]'));
  }

  // Bảng xếp hạng trong ngày.
  async function fillLeaderboard(target) {
    if (!target) return;
    try {
      const board = await api('/leaderboard');
      const myId = typeof currentUserAccount !== 'undefined' ? currentUserAccount?.userId : null;
      const row = entry => `
        <div class="flex items-center gap-2 px-3 py-2 rounded-xl border ${entry.user_id === myId ? 'border-amber-500 bg-amber-500/10' : 'border-[var(--border)]'} text-xs">
          <span class="w-7 font-bold text-center">${entry.rank <= 3 ? ['🥇', '🥈', '🥉'][entry.rank - 1] : '#' + entry.rank}</span>
          <span class="flex-1 min-w-0 truncate font-semibold">${esc(entry.display_name)}</span>
          <span class="text-[10px] text-[var(--muted-foreground)]">${entry.correct_count}/${entry.question_count} · ${clock(entry.duration_seconds)}</span>
          <span class="w-11 text-right font-bold text-amber-600">${entry.accuracy_percent}%</span>
        </div>`;
      const mineBelow = board.me && !board.top.some(entry => entry.user_id === board.me.user_id);
      target.innerHTML = `<p class="text-xs font-semibold">🏆 Bảng xếp hạng hôm nay · ${board.player_count} người</p>`
        + (board.top.length ? board.top.map(row).join('') : '<p class="text-xs text-[var(--muted-foreground)]">Chưa ai hoàn thành hôm nay. Hãy là người đầu tiên!</p>')
        + (mineBelow ? '<p class="text-center text-[10px] text-[var(--muted-foreground)]">…</p>' + row(board.me) : '');
    } catch (error) {
      target.innerHTML = `<p class="text-xs text-rose-500">${esc(error.message)}</p>`;
    }
  }

  // Cập nhật trạng thái thẻ mỗi khi thẻ hiện trên màn hình.
  let lastCardCheck = 0;
  function watchCard() {
    const card = document.getElementById('card-mode-daily');
    if (!card || typeof IntersectionObserver !== 'function') return;
    new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting) || !localStorage.getItem('tok_token')) return;
      if (Date.now() - lastCardCheck < 30000) return;
      lastCardCheck = Date.now();
      api('/today').then(today => { state.today = today; setCardStatus(today); }).catch(() => {});
    }).observe(card);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchCard);
  else watchCard();

  window.openDailyChallenge = openDailyChallenge;
  window.closeDailyChallenge = closeDailyChallenge;
})();
