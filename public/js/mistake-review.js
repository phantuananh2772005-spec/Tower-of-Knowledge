// Trang Ôn lại câu sai: mở toàn màn hình từ bảng kết quả cuối chặng.
// Mỗi lần một câu sai, có thanh tiến độ, nút trước/sau và phần tổng kết.
// Thẻ câu hỏi do showStepReview (index.html) tạo, tệp này chỉ sắp xếp. Trả lời đúng thì thẻ gọi markReviewSolved(card).
(function () {
  let page, state;

  // Tạo nhanh một phần tử HTML.
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  // Dựng khung trang.
  function build() {
    page = el('section');
    page.id = 'mistake-review';
    page.hidden = true;
    page.setAttribute('role', 'dialog');
    page.setAttribute('aria-modal', 'true');
    page.setAttribute('aria-labelledby', 'mr-title');
    page.innerHTML = `
      <header class="mr-top">
        <button type="button" class="mr-back" data-mr="back"><span aria-hidden="true">←</span> Kết quả</button>
        <div class="mr-head"><p class="mr-kicker" data-mr="kicker"></p><h2 id="mr-title">Ôn lại câu sai</h2></div>
        <span class="mr-count" data-mr="count"></span>
      </header>
      <div class="mr-progress" data-mr="progress" aria-hidden="true"></div>
      <main class="mr-stage" data-mr="stage"><div class="mr-card" data-mr="card"></div></main>
      <footer class="mr-nav" data-mr="nav">
        <button type="button" class="mr-btn mr-btn-ghost" data-mr="prev">Câu trước</button>
        <button type="button" class="mr-btn" data-mr="next">Câu tiếp</button>
      </footer>`;
    document.body.append(page);
    const q = name => page.querySelector(`[data-mr="${name}"]`);
    q('back').onclick = () => close(true);
    q('prev').onclick = () => show(state.index - 1);
    q('next').onclick = () => show(state.index + 1);
    page.addEventListener('keydown', event => {
      if (event.key === 'Escape' && document.getElementById('modal-theory')?.classList.contains('hidden') !== false) close(true);
    });
    page.addEventListener('review-solved', () => render());
    page.q = q;
  }

  // Vẽ câu đang xem và thanh tiến độ.
  function render() {
    const { items, index } = state;
    const q = page.q;
    const done = index >= items.length;
    const solved = items.filter(item => item.dataset.solved === 'true').length;
    q('count').textContent = done ? `${solved}/${items.length} đúng` : `Câu ${index + 1}/${items.length}`;
    q('progress').replaceChildren(...items.map((item, i) => {
      const bar = el('i');
      if (item.dataset.solved === 'true') bar.dataset.state = 'solved';
      if (i === index) bar.dataset.current = 'true';
      return bar;
    }));
    q('nav').hidden = done;
    q('prev').disabled = index === 0;
    const current = items[index];
    const next = q('next');
    next.textContent = index === items.length - 1 ? 'Xem tổng kết' : 'Câu tiếp';
    next.classList.toggle('mr-btn-ready', current?.dataset.solved === 'true');
  }

  // Tổng kết sau câu cuối.
  function summary() {
    const { items, petSrc, petAlt, primary } = state;
    const solved = items.filter(item => item.dataset.solved === 'true').length;
    const box = el('div', 'mr-summary');
    if (petSrc) {
      const pet = el('img');
      pet.src = petSrc;
      pet.alt = petAlt || '';
      box.append(pet);
    }
    const all = solved === items.length;
    box.append(
      el('h3', '', all ? 'Ôn xong rồi!' : 'Đã xem hết các câu sai'),
      el('p', 'mr-summary-score', `Làm đúng lại ${solved}/${items.length} câu`),
      el('p', 'mr-summary-note', all ? 'Giờ thử lại chặng để lấy thêm sao nhé.' : 'Bạn có thể quay lại những câu chưa đúng, hoặc thử lại chặng.')
    );
    const actions = el('div', 'mr-summary-actions');
    if (primary) {
      const go = el('button', 'mr-btn', primary.label);
      go.type = 'button';
      go.onclick = () => primary.run();   // trang ôn đứng yên đến khi bài mới mở xong (closeLessonDialogs)
      actions.append(go);
    }
    if (!all) {
      const again = el('button', 'mr-btn mr-btn-ghost', 'Xem lại câu chưa đúng');
      again.type = 'button';
      again.onclick = () => show(items.findIndex(item => item.dataset.solved !== 'true'));
      actions.append(again);
    }
    const map = el('button', 'mr-btn mr-btn-ghost', 'Về bản đồ');
    map.type = 'button';
    map.onclick = () => close(false);
    actions.append(map);
    box.append(actions);
    return box;
  }

  // Chuyển tới một câu.
  function show(index) {
    state.index = Math.max(0, Math.min(index, state.items.length));
    const card = page.q('card');
    const done = state.index >= state.items.length;
    card.classList.toggle('is-summary', done);
    card.replaceChildren(done ? summary() : state.items[state.index]);
    card.classList.remove('mr-enter');
    void card.offsetWidth;
    card.classList.add('mr-enter');
    page.q('stage').scrollTop = 0;
    render();
    const focusTarget = done ? card.querySelector('button') : page.q('card');
    focusTarget?.focus?.({ preventScroll: true });
  }

  // Đóng, quay về bảng kết quả hoặc bản đồ.
  function close(backToResult) {
    if (!page || page.hidden) return;
    page.hidden = true;
    document.documentElement.classList.remove('mr-open');
    if (backToResult) state.onBack?.();
  }

  window.markReviewSolved = card => {
    if (card.dataset.solved === 'true') return;
    card.dataset.solved = 'true';
    card.dispatchEvent(new CustomEvent('review-solved', { bubbles: true }));
  };

  window.MistakeReview = {
    // items: các thẻ câu hỏi; kicker: dòng nhỏ phía trên như "Mục 1.1 · Chặng 2"; primary: nút chính { label, run }.
    open({ items, kicker, petSrc, petAlt, primary, onBack }) {
      if (!page) build();
      state = { items, petSrc, petAlt, primary, onBack, index: 0 };
      page.q('kicker').textContent = kicker || '';
      page.q('card').tabIndex = -1;
      page.hidden = false;
      document.documentElement.classList.add('mr-open');
      const first = items.findIndex(item => item.dataset.solved !== 'true');
      show(first === -1 ? 0 : first);
    },
    close: () => close(false),
  };
})();
