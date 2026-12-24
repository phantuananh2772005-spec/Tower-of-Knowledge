// Hình và bảng trong bài lý thuyết, hình trong đề câu hỏi.
// Cú pháp soạn ở trang quản trị: ![chú thích](/assets/learn/uml/ten-hinh.svg) và bảng | cột | cột |.
// Chỉ nhận hình nằm sẵn trên web (đường dẫn /assets/...), không nhận địa chỉ bên ngoài.
(() => {
  const IMAGE = /!\[([^\]\n]*)\]\((\/assets\/[\w/-]+\.(?:svg|png|jpe?g|webp))\)/g;
  const escape = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  const style = document.createElement('style');
  style.textContent = `
    .rich-figure{display:block;margin:.75rem 0 0;text-align:center}
    .rich-figure button{display:inline-block;max-width:100%;padding:.5rem;border:1px solid var(--border);border-radius:.75rem;background:#fff;cursor:zoom-in;line-height:0}
    .rich-figure img{display:block;max-width:100%;height:auto}
    .rich-figure figcaption{margin-top:.35rem;font-size:.75rem;line-height:1.4;font-weight:400;color:var(--muted-foreground)}
    .rich-figure.in-stem img{max-height:min(38vh,20rem);width:auto}
    .rich-table{overflow-x:auto;border:1px solid var(--border);border-radius:.75rem}
    .rich-table table{width:100%;border-collapse:collapse;font-size:.8125rem;line-height:1.5}
    .rich-table th,.rich-table td{padding:.5rem .65rem;text-align:left;vertical-align:top;border-top:1px solid var(--border)}
    .rich-table tr:first-child>*{border-top:0}
    .rich-table th{font-weight:700;background:color-mix(in srgb,var(--border) 45%,transparent)}
    .rich-zoom{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:1rem;background:rgba(0,0,0,.8);overflow:auto;border:0;width:100%;max-width:none;height:100%;max-height:none}
    .rich-zoom img{background:#fff;border-radius:.5rem;padding:.75rem;width:min(1100px,100%);max-height:calc(100dvh - 5rem);object-fit:contain;cursor:zoom-out}
    .rich-zoom p{margin:.5rem 0 0;color:#fff;font-size:.8125rem;text-align:center}
    /* Màn hình ngang, thấp: hình bên trái, phương án bên phải để không phải cuộn. */
    @media (min-width:900px) and (max-height:820px){
      #practice-scroll-region:has(#q-prompt .rich-figure),div:has(>#b-prompt .rich-figure){display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:.5rem 1.5rem;align-items:start}
      div:has(>#b-prompt .rich-figure){grid-template-rows:auto 1fr}
      #practice-scroll-region:has(#q-prompt .rich-figure)>#q-feedback-box{grid-column:1/-1}
      div:has(>#b-prompt .rich-figure)>*{margin-block:0}
      div:has(>#b-prompt .rich-figure)>#b-prompt{grid-row:1/span 2}
      #extreme-q-prompt .in-stem img{max-height:30vh}
    }
    @media (max-width:640px){.rich-zoom img{width:auto;min-width:min(560px,170vw);max-height:none}}
  `;
  document.head.append(style);

  function figure(alt, src, inStem) {
    const size = inStem ? ' in-stem' : '';
    return `<figure class="rich-figure${size}"><button type="button" data-rich-zoom aria-label="Phóng to hình: ${escape(alt)}"><img src="${src}" alt="${escape(alt)}" loading="lazy"></button>${inStem ? '' : `<figcaption>${escape(alt)}</figcaption>`}</figure>`;
  }

  // Tách đề thành phần chữ và các hình.
  function split(stem) {
    const images = [];
    const text = String(stem ?? '').replace(IMAGE, (_, alt, src) => { images.push({ alt, src }); return ''; }).trim();
    return { text, images };
  }

  function stemHtml(stem) {
    const { text, images } = split(stem);
    return escape(text) + images.map(({ alt, src }) => figure(alt, src, true)).join('');
  }

  // Dòng chữ gọn cho bảng, danh sách ở trang quản trị.
  function plain(stem) {
    const { text, images } = split(stem);
    return images.length ? `${text} [có hình]` : text;
  }

  function imageLine(line) {
    const match = line.match(new RegExp(`^${IMAGE.source}$`));
    return match && figure(match[1], match[2], false);
  }

  const cells = row => row.replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
  const isRow = line => line.startsWith('|') && line.endsWith('|') && line.length > 2;
  const isRule = line => isRow(line) && cells(line).every(cell => /^:?-{2,}:?$/.test(cell));

  // rows: các dòng | ... | liền nhau; inline: hàm định dạng chữ trong ô.
  function table(rows, inline) {
    const hasHead = rows.length > 1 && isRule(rows[1]);
    const body = rows.filter(row => !isRule(row)).map((row, index) => {
      const tag = hasHead && index === 0 ? 'th' : 'td';
      return `<tr>${cells(row).map(cell => `<${tag}>${inline(cell)}</${tag}>`).join('')}</tr>`;
    });
    return `<div class="rich-table"><table>${body.join('')}</table></div>`;
  }

  // Sang câu khác hoặc hết trận thì hình đang phóng to của câu cũ phải đóng lại.
  function closeZoom() {
    document.querySelector('.rich-zoom[open]')?.close();
  }

  function zoom(source) {
    const box = document.createElement('dialog');
    box.className = 'rich-zoom';
    box.setAttribute('aria-label', source.alt);
    const holder = document.createElement('div');
    const image = document.createElement('img');
    image.src = source.src;
    image.alt = source.alt;
    const note = document.createElement('p');
    note.textContent = 'Bấm để đóng hình';
    holder.append(image, note);
    box.append(holder);
    box.addEventListener('click', () => box.close());
    box.addEventListener('keydown', event => event.stopPropagation()); // Esc chỉ đóng hình, không đóng cửa sổ bên dưới
    box.addEventListener('close', () => box.remove());
    document.body.append(box);
    box.showModal();
  }

  document.addEventListener('click', event => {
    const image = event.target.closest?.('[data-rich-zoom]')?.querySelector('img');
    if (!image) return;
    event.preventDefault();
    zoom(image);
  });

  window.RichContent = {
    split, plain, stemHtml, imageLine, isRow, table, closeZoom,
    setStem(element, stem) { closeZoom(); if (element) element.innerHTML = stemHtml(stem); }
  };
})();
