// Answer boards for every question type, shared by Extreme and the daily challenge.
// renderQuestionBoard(q, container, { canAnswer(), answer(nativeAnswer, choiceIdx) }) draws the board
// and returns the option list shown (multiple choice and fill-blank), so callers can match a choice.
// showQuestionBoardResult(q, sentAnswer, feedback, container) colours the board after grading.
(function () {
  'use strict';
  const chipClass = 'px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--card)] hover:border-rose-500/60 hover:bg-rose-500/5 text-xs font-bold text-[var(--foreground)] transition cursor-pointer shadow-2xs';
  const submitClass = 'px-4 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-xs hover:bg-rose-500 transition shadow cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
  const good = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
  const bad = 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
  const esc = text => typeof escapeHtml === 'function' ? escapeHtml(text) : String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  // audioSettings and playAdvancedSound are page globals declared in index.html.
  const tick = () => {
    if (typeof audioSettings !== 'undefined' && audioSettings?.quiz && typeof playAdvancedSound === 'function') playAdvancedSound('click');
  };
  const shuffle = items => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  function choices(q, container, ctx) {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const opts = shuffle(q.options);
    opts.forEach((option, idx) => {
      const btn = document.createElement('button');
      btn.id = `btn_extreme_opt_${idx}`;
      btn.dataset.position = option.position;
      btn.className = 'w-full text-left px-3.5 py-2 sm:py-2.5 rounded-xl border border-[var(--border)] hover:border-rose-500/60 hover:bg-rose-500/5 transition flex items-center justify-between cursor-pointer group shadow-2xs';
      btn.innerHTML = `
        <div class="flex items-center gap-2.5 min-w-0 pr-2">
          <span class="w-6 h-6 rounded-lg border border-[var(--border)] flex items-center justify-center text-[11px] font-bold font-mono text-[var(--muted-foreground)] group-hover:border-rose-500 group-hover:text-rose-500 group-hover:bg-rose-500/10 shrink-0 transition-colors">${letters[idx] ?? idx + 1}</span>
          <span class="text-xs sm:text-[13px] text-[var(--foreground)] group-hover:text-rose-500 font-medium leading-snug break-words">${esc(option.text)}</span>
        </div>`;
      btn.onclick = () => {
        if (ctx.canAnswer()) ctx.answer({ selected_option_position: option.position }, idx);
      };
      container.appendChild(btn);
    });
    return opts;
  }

  // Fill-blank: tap a word from the bank to drop it into the gap.
  function fillBlank(q, container, ctx) {
    const sentence = document.createElement('div');
    sentence.className = 'p-3 rounded-xl bg-[var(--muted)]/40 border border-[var(--border)] text-xs sm:text-[13px] leading-relaxed';
    sentence.innerHTML = esc(q.sentence_template || '{blank}').replace(/\{blank\}/g,
      '<span data-board-blank class="inline-block px-3 py-0.5 mx-1 rounded-lg border-2 border-dashed border-rose-400 font-bold min-w-[80px] text-center">_____</span>');
    const chips = document.createElement('div');
    chips.className = 'flex flex-wrap gap-2';
    const opts = q.options.map(text => ({ text }));
    opts.forEach((option, idx) => {
      const btn = document.createElement('button');
      btn.className = chipClass;
      btn.dataset.boardChip = option.text;
      btn.textContent = option.text;
      btn.onclick = () => {
        if (!ctx.canAnswer()) return;
        const blank = sentence.querySelector('[data-board-blank]');
        if (blank) blank.textContent = option.text;
        ctx.answer({ submitted_text: option.text }, idx);
      };
      chips.appendChild(btn);
    });
    container.append(sentence, chips);
    return opts;
  }

  // Matching: pick a left item, then a right item; tap again to change a pair; confirm when all are paired.
  function matching(q, container, ctx) {
    const pairs = new Map();
    let selectedLeft = 0;
    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-2 gap-2 text-xs';
    const leftCol = document.createElement('div');
    const rightCol = document.createElement('div');
    leftCol.className = rightCol.className = 'flex flex-col gap-2';
    leftCol.innerHTML = '<p class="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">Thuật ngữ</p>';
    rightCol.innerHTML = '<p class="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">Định nghĩa</p>';
    grid.append(leftCol, rightCol);
    const actions = document.createElement('div');
    actions.className = 'flex items-center justify-between pt-1';
    const count = document.createElement('span');
    count.className = 'text-[11px] text-[var(--muted-foreground)]';
    const submit = document.createElement('button');
    submit.className = submitClass;
    submit.textContent = 'Xác nhận nối ✓';
    actions.append(count, submit);

    const card = (text, side) => {
      const btn = document.createElement('button');
      btn.dataset.side = side;
      btn.dataset.text = text;
      btn.className = 'relative w-full text-left p-2 rounded-xl border border-[var(--border)] bg-[var(--card)] transition cursor-pointer leading-snug break-words min-h-[42px] ' + (side === 'L' ? 'font-bold' : 'font-medium');
      btn.innerHTML = `<span data-badge class="hidden absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center"></span><span>${esc(text)}</span>`;
      return btn;
    };
    const lefts = q.left_items.map(text => card(text, 'L'));
    const rights = q.right_items.map(text => card(text, 'R'));
    leftCol.append(...lefts);
    rightCol.append(...rights);

    const paint = () => {
      const order = [...pairs.keys()];
      lefts.forEach((btn, idx) => {
        const n = order.indexOf(idx);
        const badge = btn.querySelector('[data-badge]');
        badge.classList.toggle('hidden', n < 0);
        badge.textContent = n + 1;
        for (const cls of ['border-rose-500', 'ring-2', 'ring-rose-500/30']) btn.classList.toggle(cls, selectedLeft === idx);
        btn.classList.toggle('bg-rose-500/10', n >= 0);
      });
      rights.forEach((btn, idx) => {
        const owner = order.find(left => pairs.get(left) === idx);
        const badge = btn.querySelector('[data-badge]');
        badge.classList.toggle('hidden', owner === undefined);
        badge.textContent = order.indexOf(owner) + 1;
        btn.classList.toggle('bg-rose-500/10', owner !== undefined);
      });
      count.textContent = `Đã nối ${pairs.size}/${lefts.length} cặp`;
      submit.disabled = pairs.size !== lefts.length;
    };
    lefts.forEach((btn, idx) => {
      btn.onclick = () => {
        if (!ctx.canAnswer()) return;
        selectedLeft = selectedLeft === idx ? null : idx;
        paint();
      };
    });
    rights.forEach((btn, idx) => {
      btn.onclick = () => {
        if (!ctx.canAnswer() || selectedLeft === null) return;
        for (const [left, right] of pairs) if (right === idx) pairs.delete(left);
        pairs.set(selectedLeft, idx);
        selectedLeft = lefts.findIndex((_, left) => !pairs.has(left));
        if (selectedLeft < 0) selectedLeft = null;
        tick();
        paint();
      };
    });
    submit.onclick = () => {
      if (!ctx.canAnswer() || pairs.size !== lefts.length) return;
      ctx.answer({ response: { kind: 'MATCHING', pairs: [...pairs].map(([left, right]) => ({
        left: q.left_items[left], right: q.right_items[right]
      })) } }, null);
    };
    paint();
    container.append(grid, actions);
    return [];
  }

  // Ordering: tap cards to line them up, tap a placed card to take it back.
  function ordering(q, container, ctx) {
    let placed = [];
    const drop = document.createElement('div');
    drop.dataset.boardDrop = '';
    drop.className = 'min-h-[48px] p-2 rounded-xl border-2 border-dashed border-[var(--border)] flex flex-wrap gap-1.5 items-center';
    const bank = document.createElement('div');
    bank.className = 'flex flex-wrap gap-1.5';
    const actions = document.createElement('div');
    actions.className = 'flex items-center justify-between pt-1';
    const reset = document.createElement('button');
    reset.className = 'px-3 py-1.5 rounded-lg border border-[var(--border)] text-xs text-[var(--muted-foreground)] cursor-pointer';
    reset.textContent = '↺ Làm lại';
    const submit = document.createElement('button');
    submit.className = submitClass;
    submit.textContent = 'Xác nhận thứ tự ✓';
    actions.append(reset, submit);

    const paint = () => {
      drop.replaceChildren();
      if (!placed.length) {
        drop.innerHTML = `<span class="text-xs italic text-[var(--muted-foreground)]">Chạm các thẻ bên dưới theo đúng thứ tự (${q.token_count} thẻ)...</span>`;
      }
      placed.forEach((tokenIdx, slot) => {
        const chip = document.createElement('button');
        chip.className = 'px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-400 text-xs font-bold cursor-pointer';
        chip.textContent = `${slot + 1}. ${q.tokens[tokenIdx]} ✕`;
        chip.onclick = () => {
          if (!ctx.canAnswer()) return;
          placed.splice(slot, 1);
          paint();
        };
        drop.appendChild(chip);
      });
      bank.replaceChildren();
      q.tokens.forEach((token, tokenIdx) => {
        if (placed.includes(tokenIdx)) return;
        const chip = document.createElement('button');
        chip.className = chipClass;
        chip.textContent = token;
        chip.disabled = placed.length >= q.token_count;
        chip.onclick = () => {
          if (!ctx.canAnswer() || placed.length >= q.token_count) return;
          placed.push(tokenIdx);
          paint();
        };
        bank.appendChild(chip);
      });
      submit.disabled = placed.length !== q.token_count;
    };
    reset.onclick = () => {
      if (!ctx.canAnswer()) return;
      placed = [];
      paint();
    };
    submit.onclick = () => {
      if (!ctx.canAnswer() || placed.length !== q.token_count) return;
      ctx.answer({ response: { kind: 'ORDERING', tokens: placed.map(index => q.tokens[index]) } }, null);
    };
    paint();
    container.append(drop, bank, actions);
    return [];
  }

  function renderQuestionBoard(q, container, ctx) {
    if (q.type === 'FILL_BLANK') return fillBlank(q, container, ctx);
    if (q.type === 'MATCHING') return matching(q, container, ctx);
    if (q.type === 'ORDERING') return ordering(q, container, ctx);
    return choices(q, container, ctx);
  }

  function showQuestionBoardResult(q, answer, result, container) {
    container.querySelectorAll('button').forEach(button => { button.disabled = true; });
    if (q.type === 'MULTIPLE_CHOICE') {
      // Replace the whole class list: hover and group-hover colours would otherwise win over the result.
      const base = 'w-full text-left px-3.5 py-2 sm:py-2.5 rounded-xl border-2 flex items-center justify-between transition ';
      container.querySelectorAll('[data-position]').forEach(btn => {
        const position = Number(btn.dataset.position);
        if (position === result.correct_option_position) btn.className = base + good;
        else if (position === answer?.selected_option_position) btn.className = base + 'pair-shake-error ' + bad;
        else btn.className = base + 'border-[var(--border)] opacity-35';
      });
      return;
    }
    if (q.type === 'FILL_BLANK') {
      const correct = (result.correct_answer || '').trim().toLowerCase();
      container.querySelectorAll('[data-board-chip]').forEach(chip => {
        const text = chip.dataset.boardChip;
        if (text.trim().toLowerCase() === correct) chip.className = 'px-3 py-2 rounded-xl border-2 text-xs font-bold ' + good;
        else if (text === answer?.submitted_text) chip.className = 'px-3 py-2 rounded-xl border-2 text-xs font-bold pair-shake-error ' + bad;
        else chip.classList.add('opacity-35');
      });
      return;
    }
    const key = document.createElement('div');
    key.className = 'rounded-xl border p-2.5 text-xs space-y-1 ' + (result.is_correct ? good : 'border-[var(--border)]');
    if (q.type === 'MATCHING' && Array.isArray(result.correct_pairs)) {
      const mine = new Map((answer?.response?.pairs || []).map(pair => [pair.left.trim(), pair.right.trim()]));
      key.innerHTML = '<p class="font-bold">Cặp đúng</p>' + result.correct_pairs.map(pair => {
        const ok = mine.get(pair.left.trim()) === pair.right.trim();
        return `<p class="${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${ok ? '✓' : '✕'} ${esc(pair.left)} → ${esc(pair.right)}</p>`;
      }).join('');
    } else if (q.type === 'ORDERING' && Array.isArray(result.correct_order)) {
      const mine = answer?.response?.tokens || [];
      key.innerHTML = '<p class="font-bold">Thứ tự đúng</p><div class="flex flex-wrap gap-1.5">' + result.correct_order.map((token, idx) => {
        const ok = (mine[idx] || '').trim() === token.trim();
        return `<span class="px-2 py-1 rounded-lg border ${ok ? good : bad}">${idx + 1}. ${esc(token)}</span>`;
      }).join('') + '</div>';
      const drop = container.querySelector('[data-board-drop]');
      if (drop) drop.className += ' ' + (result.is_correct ? 'border-emerald-500' : 'border-rose-500');
    } else {
      return;
    }
    container.querySelectorAll('button').forEach(button => button.classList.add('opacity-60'));
    container.appendChild(key);
  }

  window.renderQuestionBoard = renderQuestionBoard;
  window.showQuestionBoardResult = showQuestionBoardResult;
})();
