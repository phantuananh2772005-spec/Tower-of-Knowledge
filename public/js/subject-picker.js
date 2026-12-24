// Chọn môn khi thi đấu: môn của mình (đang học, đã học xong) có ngôi sao và nằm trên cùng, có ô tìm.
// Thẻ <select> vẫn giữ giá trị như cũ; một nút trong suốt nằm trên nó để mở bảng chọn này.
(() => {
  const IDS = ['lobby-subject', 'casual-subject', 'rank-subject', 'extreme-subject-select'];
  const STAR = '★ ';
  const escape = text => String(text ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const plain = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();

  const style = document.createElement('style');
  style.textContent = `
    .subject-pick{position:relative;display:inline-block;max-width:100%;vertical-align:middle}
    .subject-pick:has(>select[hidden]){display:none}
    .subject-pick>select{pointer-events:none;max-width:100%;text-overflow:ellipsis}
    .arena-garden-subject .subject-pick,.subject-pick:has(>.w-full){display:block}
    .subject-pick>button{position:absolute;inset:0;width:100%;border-radius:.75rem;background:transparent;cursor:pointer}
    .subject-pick>button:focus-visible{outline:2px solid var(--primary,#2563eb);outline-offset:2px}
    .subject-pick>button:disabled{cursor:not-allowed}
    .subject-panel{position:fixed;inset:0;margin:auto;width:min(30rem,calc(100vw - 1.5rem));height:fit-content;max-height:min(38rem,calc(100dvh - 1.5rem));padding:0;border:1px solid var(--border);border-radius:1.25rem;background:var(--card);color:var(--foreground);overflow:hidden}
    .subject-panel[open]{display:flex;flex-direction:column}
    .subject-panel::backdrop{background:rgba(0,0,0,.6)}
    .subject-panel header{flex:none;padding:1rem 1rem .75rem;border-bottom:1px solid var(--border)}
    .subject-panel header>div{display:flex;align-items:center;justify-content:space-between;gap:.75rem;margin-bottom:.65rem}
    .subject-panel h3{font-size:1rem;font-weight:700}
    .subject-panel header button{width:2.25rem;height:2.25rem;border-radius:.75rem;font-size:1.1rem;line-height:1;color:var(--muted-foreground);cursor:pointer}
    .subject-panel header button:hover{background:var(--background)}
    .subject-panel input{width:100%;min-height:2.75rem;padding:0 .85rem;border:1px solid var(--border);border-radius:.75rem;background:var(--background);color:var(--foreground);font-size:1rem}
    .subject-panel .list{overflow-y:auto;overscroll-behavior:contain;padding:.5rem}
    .subject-panel h4{padding:.6rem .6rem .3rem;font-size:.75rem;font-weight:700;color:var(--muted-foreground)}
    .subject-panel .item{display:flex;align-items:center;gap:.65rem;width:100%;min-height:2.75rem;padding:.5rem .6rem;border-radius:.75rem;text-align:left;font-size:.875rem;line-height:1.35;cursor:pointer}
    .subject-panel .item:hover,.subject-panel .item:focus-visible{background:var(--background);outline:none}
    .subject-panel .item:focus-visible{box-shadow:inset 0 0 0 2px var(--primary,#2563eb)}
    .subject-panel .item[aria-current]{background:color-mix(in srgb,var(--primary,#2563eb) 12%,transparent);font-weight:700}
    .subject-panel .item i{flex:none;width:1.25rem;text-align:center;font-style:normal;font-size:1.1rem;color:#f59e0b}
    .subject-panel .item span{flex:1;min-width:0;overflow-wrap:anywhere}
    .subject-panel .item small{flex:none;font-size:.75rem;font-weight:600;color:var(--muted-foreground)}
    .subject-panel .none{padding:1.5rem 1rem;text-align:center;font-size:.875rem;color:var(--muted-foreground)}
  `;
  document.head.append(style);

  const isDone = course => Number(course.total_milestones) > 0 && Number(course.completed_milestones) === Number(course.total_milestones);

  // Đang học trước, đã học xong sau, rồi tới các môn khác theo thứ tự của kho môn.
  function group(all = allSystemCourses, mine = myEnrolledCourses) {
    const byId = new Map(mine.map(course => [course.id, course]));
    const own = mine.filter(course => all.some(item => item.id === course.id));
    return {
      own: [...own.filter(course => !isDone(course)), ...own.filter(isDone)],
      others: all.filter(course => !byId.has(course.id))
    };
  }

  // Các lựa chọn cho thẻ <select>, đã xếp thứ tự và gắn sao.
  function options(label = course => course.name) {
    const { own, others } = group();
    return [
      ...own.map(course => new Option(STAR + label(course), course.id)),
      ...others.map(course => new Option(label(course), course.id))
    ];
  }

  // Thay lựa chọn mà giữ môn người học đã tự chọn; chưa chọn thì lấy môn đầu tiên của họ.
  function fill(select, nodes) {
    const kept = select.dataset.picked === select.value ? select.value : null;
    select.replaceChildren(...nodes);
    if (kept && nodes.some(option => option.value === kept)) select.value = kept;
  }

  const status = course => isDone(course) ? 'Đã học xong' : `Đang học · ${Math.round(Number(course.completion_percent) || 0)}%`;

  function matches(course, query) {
    if (!query) return true;
    const name = plain(course.name);
    const initials = name.split(/[^a-z0-9]+/).filter(Boolean).map(word => word[0]).join('');
    return name.includes(query) || initials.includes(query.replace(/\s/g, ''));
  }

  function item(course, current, note) {
    return `<button type="button" class="item" data-id="${escape(course.id)}"${course.id === current ? ' aria-current="true"' : ''}><i aria-hidden="true">${note ? '★' : ''}</i><span>${escape(course.name)}</span>${note ? `<small>${escape(note)}</small>` : ''}</button>`;
  }

  function listHtml(select, text) {
    const query = plain(text);
    const { own, others } = group();
    const mine = own.filter(course => matches(course, query));
    const rest = others.filter(course => matches(course, query));
    const all = !query && [...select.options].find(option => option.value === 'all');
    if (!mine.length && !rest.length) return '<p class="none">Không có môn nào khớp.</p>';
    return (all ? item({ id: 'all', name: all.text }, select.value) : '')
      + (mine.length ? `<h4>Môn của bạn</h4>${mine.map(course => item(course, select.value, status(course))).join('')}` : '')
      + (rest.length ? `<h4>${own.length ? 'Môn khác' : 'Tất cả môn'}</h4>${rest.map(course => item(course, select.value)).join('')}` : '');
  }

  function open(select) {
    if (select.disabled || document.querySelector('.subject-panel')) return;
    const panel = document.createElement('dialog');
    panel.className = 'subject-panel';
    panel.setAttribute('aria-label', 'Chọn môn');
    panel.innerHTML = '<header><div><h3>Chọn môn</h3><button type="button" data-close aria-label="Đóng">✕</button></div><input type="search" placeholder="Tìm môn, ví dụ: csdl" aria-label="Tìm môn" autocomplete="off"></header><div class="list"></div>';
    const input = panel.querySelector('input');
    const list = panel.querySelector('.list');
    const render = () => { list.innerHTML = listHtml(select, input.value); list.scrollTop = 0; };
    const choose = id => {
      panel.close();
      // Đang mở bảng mà quyền chọn môn chuyển sang người khác thì thôi.
      if (select.disabled) return;
      const changed = select.value !== id;
      select.value = id;
      select.dataset.picked = id;
      if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
    };
    input.addEventListener('input', render);
    panel.addEventListener('click', event => {
      if (event.target === panel || event.target.closest('[data-close]')) return panel.close();
      const chosen = event.target.closest('.item');
      if (chosen) choose(chosen.dataset.id);
    });
    panel.addEventListener('keydown', event => {
      event.stopPropagation(); // Esc chỉ đóng bảng này, không đóng cửa sổ bên dưới
      const items = [...list.querySelectorAll('.item')];
      if (event.key === 'Enter' && event.target === input && items.length) {
        event.preventDefault();
        choose((input.value.trim() ? items[0] : list.querySelector('[aria-current]') || items[0]).dataset.id);
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      const next = items.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1);
      (next < 0 ? input : items[Math.min(next, items.length - 1)])?.focus();
    });
    panel.addEventListener('close', () => panel.remove());
    render();
    document.body.append(panel);
    panel.showModal();
    panel.style.height = `${panel.offsetHeight}px`; // lọc bớt môn thì bảng không nhảy chỗ
    // Điện thoại: không tự bật bàn phím che mất danh sách.
    if (matchMedia('(pointer:coarse)').matches) panel.querySelector('[data-close]').focus();
    else input.focus();
    list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }

  function attach(select) {
    if (!select || select.parentElement.classList.contains('subject-pick')) return;
    const wrap = document.createElement('span');
    wrap.className = 'subject-pick';
    select.replaceWith(wrap);
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    wrap.append(select, button);
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    const sync = () => {
      button.disabled = select.disabled;
      button.title = select.disabled ? 'Chủ phòng chọn môn' : 'Chọn môn';
    };
    new MutationObserver(sync).observe(select, { attributes: true, attributeFilter: ['disabled'] });
    sync();
    const describe = () => button.setAttribute('aria-label', `Chọn môn, đang chọn ${select.selectedOptions[0]?.text.replace(STAR, '') || 'chưa có'}`);
    describe();
    button.addEventListener('focus', describe);
    button.addEventListener('click', () => open(select));
  }

  window.SubjectPicker = { group, options, fill, matches };
  const start = () => IDS.forEach(id => attach(document.getElementById(id)));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
