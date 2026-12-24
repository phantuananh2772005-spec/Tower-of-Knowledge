// Hộp hỏi lại theo giao diện của web, thay cho confirm() mặc định của trình duyệt.
// await askConfirm({ title, text, ok, price, danger }) trả về true khi người dùng đồng ý.
(() => {
  const style = document.createElement('style');
  style.textContent = `
    .ask-box{position:fixed;inset:0;margin:auto;width:min(23rem,calc(100vw - 2rem));height:fit-content;max-height:calc(100dvh - 2rem);overflow:auto;padding:1.5rem;border:1px solid var(--border);border-radius:1.5rem;background:var(--card);color:var(--foreground);text-align:center;box-shadow:0 25px 50px -12px rgba(0,0,0,.4)}
    .ask-box::backdrop{background:rgba(0,0,0,.6);backdrop-filter:blur(2px)}
    .ask-box .icon{display:grid;place-items:center;width:3.5rem;height:3.5rem;margin:0 auto .85rem;border-radius:1rem;border:1px solid var(--border);background:var(--background);font-size:1.6rem;line-height:1}
    .ask-box h3{font-size:1.0625rem;font-weight:700;line-height:1.4;overflow-wrap:anywhere}
    .ask-box p{margin-top:.4rem;font-size:.875rem;line-height:1.55;color:var(--muted-foreground);overflow-wrap:anywhere}
    .ask-box dl{display:grid;gap:.4rem;margin-top:1rem;padding:.75rem .9rem;border:1px solid var(--border);border-radius:.9rem;background:var(--background);font-size:.875rem}
    .ask-box dl div{display:flex;justify-content:space-between;gap:1rem}
    .ask-box dt{color:var(--muted-foreground)}
    .ask-box dd{font-weight:700}
    .ask-box .actions{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;margin-top:1.25rem}
    .ask-box .actions button{min-height:2.75rem;padding:.5rem .75rem;border-radius:.85rem;font-size:.875rem;font-weight:700;cursor:pointer}
    .ask-box [data-no]{border:1px solid var(--border)}
    .ask-box [data-no]:hover{background:var(--background)}
    .ask-box button:focus-visible{outline:2px solid var(--primary,#2563eb);outline-offset:2px}
  `;
  document.head.append(style);

  const row = (label, value) => {
    const line = document.createElement('div');
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = label;
    detail.textContent = `${value} Xu`;
    line.append(term, detail);
    return line;
  };

  window.askConfirm = function askConfirm({ title, text = '', ok = 'Đồng ý', cancel = 'Hủy', icon = '❔', price = null, danger = false }) {
    if (document.querySelector('.ask-box[open]')) return Promise.resolve(false);
    const box = document.createElement('dialog');
    box.className = 'ask-box';
    box.setAttribute('aria-labelledby', 'ask-title');
    box.innerHTML = `<div class="icon" aria-hidden="true"></div><h3 id="ask-title"></h3><p></p><dl></dl><div class="actions"><button type="button" data-no></button><button type="button" data-yes class="text-white transition ${danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'}"></button></div>`;
    box.querySelector('.icon').textContent = icon;
    box.querySelector('h3').textContent = title;
    const body = box.querySelector('p');
    if (text) body.textContent = text; else body.remove();
    const bill = box.querySelector('dl');
    const balance = typeof userCoins === 'number' ? userCoins : null;
    if (price === null) bill.remove();
    else {
      bill.append(row('Giá', price));
      if (balance !== null) bill.append(row('Bạn đang có', balance), balance >= price ? row('Còn lại', balance - price) : row('Còn thiếu', price - balance));
    }
    const yes = box.querySelector('[data-yes]');
    const no = box.querySelector('[data-no]');
    yes.textContent = ok;
    no.textContent = cancel;
    // Không đủ Xu thì không mời bấm mua để rồi báo lỗi.
    const short = price !== null && balance !== null && balance < price;
    if (short) {
      yes.remove();
      no.textContent = 'Đóng';
      no.style.gridColumn = '1 / -1';
    }
    document.body.append(box);
    return new Promise(resolve => {
      let agreed = false;
      yes.addEventListener('click', () => { agreed = true; box.close(); });
      no.addEventListener('click', () => box.close());
      box.addEventListener('click', event => { if (event.target === box) box.close(); });
      box.addEventListener('keydown', event => event.stopPropagation()); // Esc chỉ đóng hộp này, không đóng cửa sổ bên dưới
      box.addEventListener('close', () => { box.remove(); resolve(agreed); });
      box.showModal();
      (danger || short ? no : yes).focus();
    });
  };
})();
