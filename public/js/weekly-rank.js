// Weekly rank on screen: the rewards and rank line on the step result, the small board that shows a
// climb, the line on the home page, last week's summary and the "Tuần này" tab of the leaderboard.
// Every number comes from the server (services/weekly-rank.service.js); this file only shows it.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MEDALS = ['🥇', '🥈', '🥉'];
  const CLIMB_DELAY_MS = 1300;
  const SLIDE_MS = 1500;
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const petThumb = pet => pet?.image_path
    ? `<img src="${esc(pet.image_path)}" alt="" class="pixel-art">` : `<span aria-hidden="true">${esc(pet?.icon || '🐾')}</span>`;

  async function api(path, body) {
    const token = localStorage.getItem('tok_token');
    const response = await fetch('/api/weekly-rank' + path, {
      method: body ? 'POST' : 'GET', cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token, ...(body && { 'Content-Type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) })
    });
    const result = await response.json().catch(() => null);
    if (!result?.success) throw new Error(result?.error?.message || 'Không tải được hạng tuần.');
    return result.data;
  }
  const markSeen = () => api('/seen', {}).catch(() => {});

  const gapText = (next, rank) => next
    ? `còn ${next.xp_needed} EXP để vượt ${next.display_name}` : rank === 1 ? 'bạn đang dẫn đầu' : '';

  // ---------- Step result ----------
  let climbTimer = 0;

  function showResult(result, bossDamage) {
    clearTimeout(climbTimer);
    const box = $('step-review-gains');
    if (!box) return;
    const bonus = result.pet_bonus;
    const petName = typeof currentEquippedPet !== 'undefined' && currentEquippedPet?.name || 'Linh thú';
    const chips = [
      result.xp_awarded > 0 && `<li class="is-xp">+${result.xp_awarded} EXP</li>`,
      result.coins_awarded > 0 && `<li class="is-coin">+${result.coins_awarded} Xu</li>`,
      bossDamage > 0 && `<li class="is-boss">${bossDamage} sát thương Boss</li>`
    ].filter(Boolean);
    const rank = result.weekly_rank;
    const bonusText = bonus ? [bonus.xp && `+${bonus.xp} EXP`, bonus.coins && `+${bonus.coins} Xu`].filter(Boolean).join(', ') : '';
    box.hidden = !chips.length;
    box.innerHTML = `<ul>${chips.join('')}</ul>`
      + (bonusText ? `<p class="gain-pet">Đã gồm ${esc(bonusText)} nhờ ${esc(petName)}</p>` : '')
      + (rank ? `<p class="gain-rank"><b>Hạng ${rank.rank} tuần này</b>${gapText(rank.next, rank.rank) ? ' · ' + esc(gapText(rank.next, rank.rank)) : ''}</p>` : '');
    if (!rank) return;
    notice = null;
    markSeen();
    if (rank.climbed) climbTimer = setTimeout(() => { if ($('step-review-dialog').open) showClimb(rank, result.xp_awarded); }, CLIMB_DELAY_MS);
  }

  // ---------- Climb board ----------
  let animations = [];
  const dialog = () => $('weekly-rank-dialog');

  function rowHtml(row) {
    return `<li class="wr-row${row.is_me ? ' is-me' : ''}" data-rank="${row.rank}">
      <span class="wr-rank">${MEDALS[row.rank - 1] ?? row.rank}</span>
      <span class="wr-pet">${petThumb(row.pet)}</span>
      <span class="wr-name">${esc(row.display_name)}</span>
      <span class="wr-xp">${row.xp} EXP</span></li>`;
  }

  function open(html, label) {
    const box = dialog();
    box.setAttribute('aria-label', label);
    box.innerHTML = `<div class="wr-card">${html}</div>`;
    if (!box.open) box.showModal();
  }

  function finishSlide() {
    const running = animations.filter(animation => animation.playState === 'running');
    running.forEach(animation => animation.finish());
    return running.length > 0;
  }

  function showClimb(rank, xp) {
    const medal = MEDALS[rank.rank - 1];
    open(`${medal ? `<p class="wr-medal" aria-hidden="true">${medal}</p>` : ''}
      <h2>Bạn lên hạng ${rank.rank}!</h2>
      <p class="wr-sub">${xp ? `+${xp} EXP · ` : ''}${rank.week_xp} EXP tuần này</p>
      <ol class="wr-board">${rank.neighbours.map(rowHtml).join('')}</ol>
      <p class="wr-next">${esc(gapText(rank.next, rank.rank)).replace(/^./, c => c.toUpperCase())}</p>
      <div class="wr-actions"><button type="button" class="wr-primary" data-wr="continue">Học tiếp</button>
      <button type="button" class="wr-secondary" data-wr="board">Xem bảng xếp hạng</button></div>`, 'Lên hạng tuần');
    if (typeof audioSettings !== 'undefined' && audioSettings?.quiz && typeof playAdvancedSound === 'function') playAdvancedSound('success');
    slide(rank);
  }

  // Start from the order before the award (me below everyone I passed), then slide to the new order.
  function slide(rank) {
    animations = [];
    if (reduced()) return;
    const rows = [...dialog().querySelectorAll('.wr-row')];
    const me = rows.find(row => row.classList.contains('is-me'));
    const passed = rows.filter((row, index) => rank.neighbours[index].passed);
    if (!me || !passed.length) return;
    const step = passed[0].offsetTop - me.offsetTop;
    const timing = { duration: SLIDE_MS, delay: 500, easing: 'cubic-bezier(.3,.9,.3,1)', fill: 'backwards' };
    animations.push(me.animate([
      { transform: `translateY(${step * passed.length}px)` },
      { transform: `translateY(${step * passed.length / 2}px) scale(1.04)` },
      { transform: 'none' }
    ], timing));
    for (const row of passed) {
      animations.push(row.animate([{ transform: `translateY(${-step}px)` }, { transform: 'none' }], timing));
    }
    // Ranks change while the rows pass each other.
    const labels = [[me, rank.previous_rank], ...passed.map(row => [row, Number(row.dataset.rank) - 1])]
      .map(([row, before]) => ({ el: row.querySelector('.wr-rank'), before }));
    for (const label of labels) {
      label.after = label.el.textContent;
      label.el.textContent = MEDALS[label.before - 1] ?? label.before;
    }
    animations[0].finished.catch(() => {}).then(() => labels.forEach(({ el, after }) => { el.textContent = after; }));
  }

  function openBoard() {
    dialog().close();
    if ($('step-review-dialog').open) $('step-review-dialog').close();
    navTo('minigame');
    arenaTab('rank');
    setRank('week');
  }

  function onDialogClick(event) {
    const action = event.target.closest('[data-wr]')?.dataset.wr;
    if (action === 'board') return openBoard();
    if (action === 'close') return dialog().close();
    if (action === 'continue') {
      dialog().close();
      const review = $('step-review-dialog');
      const next = $('step-review-action');
      if (!review.open) return;
      if (next.dataset.next === 'true') next.click();
      else review.close();
      return;
    }
    // A tap anywhere skips the slide first, then closes.
    if (!finishSlide()) dialog().close();
  }

  // ---------- Home page ----------
  let notice = null;
  let homeRequest = null;

  function renderLine(me) {
    const line = $('hub-weekly-rank');
    if (!line) return;
    line.hidden = false;
    line.classList.toggle('is-passed', Boolean(notice && me));
    if (typeof currentUserAccount !== 'undefined' && currentUserAccount?.role === 'ADMIN') {
      line.querySelector('.hd-weekly-text').innerHTML = '<b>Hạng tuần</b> · tài khoản quản trị không xếp hạng';
      return;
    }
    const gap = me && gapText(me.next, me.rank);
    line.querySelector('.hd-weekly-text').innerHTML = !me
      ? '<b>Hạng tuần</b> · học một chặng để vào bảng tuần này'
      : notice
        ? `<b>${notice.by ? esc(notice.by) + (notice.count > 1 ? ` và ${notice.count - 1} người nữa` : '') + ' vừa vượt bạn' : 'Bạn vừa bị vượt'}</b>`
          + ` · hạng ${me.rank}, ${esc(gap)}`
        : `<b>Hạng ${me.rank} tuần này</b> · ${me.xp} EXP${gap ? ' · ' + esc(gap) : ''}`;
  }

  function showLastWeek(week) {
    if (typeof userCoins !== 'undefined') {
      userCoins = Number(week.coin_balance);
      updateCoinsUI();
    }
    const [year, month, day] = week.week_start.split('-').map(Number);
    const end = new Date(Date.UTC(year, month - 1, day + 6));
    const medal = MEDALS[week.rank - 1];
    open(`${medal ? `<p class="wr-medal" aria-hidden="true">${medal}</p>` : ''}
      <h2>Tuần trước bạn đứng hạng ${week.rank}</h2>
      <p class="wr-sub">${day}/${month} đến ${end.getUTCDate()}/${end.getUTCMonth() + 1} · ${week.xp} EXP</p>
      ${week.coins_awarded ? `<p class="wr-prize">+${week.coins_awarded} Xu đã vào ví của bạn</p>` : ''}
      <ol class="wr-board">${week.top.map(rowHtml).join('')}</ol>
      <p class="wr-next">Bảng tuần mới bắt đầu từ 0 EXP cho tất cả mọi người.</p>
      <div class="wr-actions"><button type="button" class="wr-primary" data-wr="close">Bắt đầu tuần mới</button></div>`, 'Kết quả tuần trước');
  }

  async function home() {
    if (!localStorage.getItem('tok_token') || homeRequest) return;
    homeRequest = api('/home');
    try {
      const { me, passed, last_week: lastWeek } = await homeRequest;
      if (typeof currentAppView !== 'undefined' && currentAppView !== 'hub') return;
      if (passed) notice = passed;
      renderLine(me);
      if (lastWeek && !document.querySelector('dialog[open]')) showLastWeek(lastWeek);
      if (passed || lastWeek) markSeen();
    } catch (error) {
      console.warn('weekly rank:', error.message);
    } finally {
      homeRequest = null;
    }
  }

  // ---------- "Tuần này" tab ----------
  async function renderBoard() {
    const list = $('rank-list');
    list.innerHTML = '<div class="p-5 text-xs text-[var(--muted-foreground)]">Đang tải…</div>';
    try {
      const { rows, ends_at: endsAt, reward_coins: rewards } = await api('/');
      if (typeof rankType !== 'undefined' && rankType !== 'week') return;
      const days = Math.max(1, Math.ceil((new Date(endsAt) - Date.now()) / 86400000));
      list.innerHTML = `<p class="wr-board-note">Tính theo EXP kiếm được khi học và chơi từ thứ Hai · còn ${days} ngày · top 3 nhận ${rewards.join(', ')} Xu</p>`
        + (rows.length ? `<ol class="wr-board is-full">${rows.map(rowHtml).join('')}</ol>`
          : '<div class="p-5 text-xs text-[var(--muted-foreground)]">Tuần này chưa ai có EXP. Học một chặng để đứng đầu bảng.</div>');
    } catch (error) {
      list.innerHTML = `<div class="p-5 text-xs text-rose-500">${esc(error.message)}</div>`;
    }
  }

  function reset() {
    notice = null;
    clearTimeout(climbTimer);
    if ($('hub-weekly-rank')) $('hub-weekly-rank').hidden = true;
  }

  dialog()?.addEventListener('click', onDialogClick);
  window.WeeklyRank = { showResult, showClimb, home, renderBoard, openBoard, reset };
})();
