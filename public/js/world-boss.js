// Seasonal world boss: one shared HP bar for the whole server. Damage comes from correct answers on
// the tower roadmap and in the daily challenge (own subjects only); this file only shows it.
(function () {
  'use strict';
  const esc = text => typeof escapeHtml === 'function' ? escapeHtml(text) : String(text ?? '');
  const body = () => document.getElementById('boss-body');
  const BLOOM_LABEL = { REMEMBER: 'Nhớ', UNDERSTAND: 'Hiểu', APPLY: 'Vận dụng' };
  let lastState = null;

  async function load() {
    const response = await fetch('/api/boss', { headers: { Authorization: 'Bearer ' + localStorage.getItem('tok_token') } });
    const result = await response.json().catch(() => null);
    if (!result?.success) throw new Error(result?.error?.message || 'Không kết nối được máy chủ.');
    lastState = result.data;
    setCard(lastState);
    return lastState;
  }

  const percent = (hp, max) => Math.max(0, Math.min(100, Math.round(hp / max * 100)));
  const daysLeft = endsAt => Math.max(0, Math.ceil((new Date(endsAt) - Date.now()) / 86400000));

  function setCard(state) {
    const status = document.getElementById('card-status-boss');
    if (!status || !state) return;
    const { boss } = state;
    status.innerHTML = `<span class="text-lg leading-none" aria-hidden="true">${esc(boss.art)}</span>`
      + `<span class="flex-1 min-w-0"><span class="block truncate">${esc(boss.name)} · cấp ${boss.tier}</span>`
      + `<span class="block h-1.5 rounded-full bg-[var(--muted)] overflow-hidden mt-1"><span class="block h-full bg-red-500" style="width:${percent(boss.hp, boss.max_hp)}%"></span></span></span>`
      + `<span class="tabular-nums">${percent(boss.hp, boss.max_hp)}%</span>`;
  }

  function render(state) {
    const { boss, me, top, fallen } = state;
    const hpPct = percent(boss.hp, boss.max_hp);
    const todayPct = me ? percent(me.today_damage, me.daily_cap) : 0;
    const bloom = Object.entries(state.damage_by_bloom)
      .map(([level, damage]) => `${BLOOM_LABEL[level] || level} ${damage}`).join(' · ');
    body().innerHTML = `
      <div class="rounded-2xl border border-red-500/30 bg-red-500/5 p-4 space-y-3">
        <div class="flex items-center gap-3">
          <span class="text-5xl leading-none" aria-hidden="true">${esc(boss.art)}</span>
          <div class="flex-1 min-w-0">
            <p class="text-[10px] font-bold uppercase tracking-wider text-red-600">Mùa ${state.season_no} · Boss cấp ${boss.tier}</p>
            <h4 class="text-lg font-bold text-[var(--foreground)] truncate">${esc(boss.name)}</h4>
            <p class="text-[11px] text-[var(--muted-foreground)]">${boss.heroes} người đang góp sức · mùa còn ${daysLeft(state.season_ends_at)} ngày</p>
          </div>
        </div>
        <div>
          <div class="flex justify-between text-[11px] font-semibold mb-1">
            <span class="text-red-600">Máu Boss</span>
            <span class="tabular-nums text-[var(--foreground)]">${boss.hp.toLocaleString('vi-VN')} / ${boss.max_hp.toLocaleString('vi-VN')}</span>
          </div>
          <div class="h-3 rounded-full bg-[var(--muted)] overflow-hidden" role="progressbar" aria-label="Máu Boss" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${hpPct}">
            <div class="h-full bg-gradient-to-r from-red-500 to-orange-400" style="width:${hpPct}%"></div>
          </div>
        </div>
      </div>
      ${me ? `
      <div class="grid grid-cols-2 gap-2">
        <div class="rounded-xl border border-[var(--border)] p-3">
          <p class="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] font-semibold">Sát thương của bạn</p>
          <p class="text-xl font-bold tabular-nums text-[var(--foreground)]">${me.damage}</p>
          <p class="text-[10px] text-[var(--muted-foreground)]">${me.hits} câu đúng trúng Boss</p>
        </div>
        <div class="rounded-xl border border-[var(--border)] p-3">
          <p class="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] font-semibold">Hôm nay</p>
          <p class="text-xl font-bold tabular-nums text-[var(--foreground)]">${me.today_damage}<span class="text-xs text-[var(--muted-foreground)]"> / ${me.daily_cap}</span></p>
          <div class="h-1.5 rounded-full bg-[var(--muted)] overflow-hidden mt-1"><div class="h-full bg-amber-500" style="width:${todayPct}%"></div></div>
        </div>
      </div>` : ''}
      <div class="rounded-xl border border-[var(--border)] p-3 text-[11px] text-[var(--muted-foreground)] space-y-1">
        <p class="font-bold text-[var(--foreground)]">Cách đánh Boss</p>
        <p>Trả lời đúng câu hỏi của môn bạn đang học khi <b>leo tháp</b> hoặc làm <b>Thử thách hằng ngày</b>. Câu khó gây nhiều sát thương hơn: ${esc(bloom)}.</p>
        <p>Đúng liên tiếp khi leo tháp thì đòn mạnh hơn: từ 3 câu ×1,25, từ 5 câu ×1,5, từ 8 câu ×2. Linh thú đồng hành có thể thêm sát thương.</p>
        <p>Mỗi ngày tối đa ${me?.daily_cap ?? 300} sát thương. Khi Boss gục, mọi người góp sức đều nhận Xu và EXP (top 3 thêm thưởng), rồi Boss mạnh hơn xuất hiện.</p>
        <button type="button" onclick="closeWorldBoss(); navTo('saga')" class="mt-1 text-red-600 font-semibold hover:underline cursor-pointer">Đi leo tháp →</button>
      </div>
      <div>
        <p class="text-xs font-bold text-[var(--foreground)] mb-1.5">Bảng góp sức</p>
        ${top.length ? `<ol class="space-y-1">${top.map((row, index) => `
          <li class="flex items-center gap-2 text-xs rounded-lg px-2 py-1.5 ${index < 3 ? 'bg-amber-500/10' : ''}">
            <span class="w-5 text-center font-bold ${index < 3 ? 'text-amber-600' : 'text-[var(--muted-foreground)]'}">${index + 1}</span>
            <span class="flex-1 truncate text-[var(--foreground)]">${esc(row.display_name)}</span>
            <span class="tabular-nums font-semibold text-red-600">${row.damage}</span>
          </li>`).join('')}</ol>`
          : '<p class="text-[11px] text-[var(--muted-foreground)]">Chưa ai ra đòn. Hãy là người đầu tiên!</p>'}
      </div>
      ${fallen.length ? `
      <div>
        <p class="text-xs font-bold text-[var(--foreground)] mb-1.5">Boss đã hạ mùa này</p>
        <ul class="space-y-1">${fallen.map(row => `
          <li class="flex items-center gap-2 text-xs rounded-lg border border-[var(--border)] px-2 py-1.5">
            <span aria-hidden="true">${esc(row.art)}</span>
            <span class="flex-1 truncate text-[var(--foreground)]">${esc(row.name)} · cấp ${row.tier}</span>
            <span class="text-[var(--muted-foreground)]">${row.coins_awarded != null ? `+${row.coins_awarded} 🪙 +${row.xp_awarded} ⭐` : row.damage ? 'Đang phát thưởng' : 'Bạn chưa góp sức'}</span>
          </li>`).join('')}</ul>
      </div>` : ''}`;
  }

  async function openWorldBoss() {
    if (!localStorage.getItem('tok_token')) return typeof showToast === 'function' && showToast('Hãy đăng nhập để xem Boss mùa.', 'info');
    document.getElementById('modal-boss').classList.remove('hidden');
    body().innerHTML = '<p class="text-xs text-[var(--muted-foreground)]">Đang tải…</p>';
    try {
      render(await load());
    } catch (error) {
      body().innerHTML = `<p class="text-xs text-rose-500">${esc(error.message)}</p>`;
    }
  }

  function closeWorldBoss() {
    document.getElementById('modal-boss').classList.add('hidden');
  }

  // A small chip in the corner after a correct answer; never covers the question.
  let chipTimer = null;
  function notifyBossHit(hit) {
    if (!hit?.damage) return;
    let chip = document.getElementById('boss-hit-chip');
    if (!chip) {
      chip = document.createElement('div');
      chip.id = 'boss-hit-chip';
      chip.setAttribute('role', 'status');
      chip.className = 'boss-hit-chip';
      document.body.appendChild(chip);
    }
    chip.innerHTML = hit.defeated
      ? `🏆 Boss <b>${esc(hit.boss_name)}</b> đã gục! Mở Boss mùa để xem thưởng.`
      : `⚔️ -${hit.damage} máu <b>${esc(hit.boss_name)}</b>${hit.capped ? ' · đủ sát thương hôm nay' : ''}`;
    chip.classList.add('is-shown');
    clearTimeout(chipTimer);
    chipTimer = setTimeout(() => chip.classList.remove('is-shown'), hit.defeated ? 5000 : 2200);
    if (lastState && !hit.defeated && hit.hp_left != null) {
      lastState.boss.hp = hit.hp_left;
      setCard(lastState);
    }
  }

  // Boss bar above the question while climbing the tower: HP, the run of correct answers and how much
  // harder it makes the next hit. Values come back with each saved answer.
  const COMBO = [[8, 2], [5, 1.5], [3, 1.25]]; // same tiers as core/rules/study-power.rules.js
  const comboOf = streak => COMBO.find(([from]) => streak >= from)?.[1] ?? 1;
  const times = value => '×' + String(value).replace('.', ',');
  const lessonBar = () => document.getElementById('lesson-boss');

  function drawLesson(streak) {
    const bar = lessonBar();
    if (!lastState) return;
    const { boss, me } = lastState;
    const full = me && me.today_damage >= me.daily_cap;
    if (!bar.firstElementChild) {
      bar.innerHTML = `<span class="lesson-boss-art" aria-hidden="true"></span>
        <div class="lesson-boss-main"><div class="lesson-boss-head"><span></span><span class="lesson-boss-hp"></span></div>
        <div class="lesson-boss-track"><i></i></div></div>
        <div class="lesson-boss-combo"></div><span class="lesson-boss-pop" role="status"></span>`;
    }
    bar.querySelector('.lesson-boss-art').textContent = boss.art;
    bar.querySelector('.lesson-boss-head span').textContent = `Boss ${boss.name}` + (full ? ' · bạn đã đủ sát thương hôm nay' : '');
    bar.querySelector('.lesson-boss-hp').textContent = `${boss.hp.toLocaleString('vi-VN')} / ${boss.max_hp.toLocaleString('vi-VN')}`;
    bar.querySelector('.lesson-boss-track i').style.width = Math.max(0, boss.hp / boss.max_hp * 100) + '%';
    const combo = bar.querySelector('.lesson-boss-combo');
    combo.classList.toggle('is-hot', comboOf(streak) > 1);
    combo.innerHTML = `Chuỗi ${streak}<small>đòn ${times(comboOf(streak))}</small>`;
    bar.hidden = false;
  }

  function popLesson(text, kept = false) {
    const pop = lessonBar().querySelector('.lesson-boss-pop');
    if (!pop) return;
    pop.textContent = text;
    pop.className = 'lesson-boss-pop' + (kept ? ' is-kept' : '');
    void pop.offsetWidth;
    pop.classList.add('is-shown');
  }

  async function showLesson(session) {
    if (session.bossShown) return;
    session.bossShown = true;
    session.bossDamage = 0;
    lessonBar().hidden = true;
    try {
      await load();
      if (session === currentQuizSession) drawLesson(session.streak ?? 0);
    } catch { /* the lesson works without the bar */ }
  }

  function lessonAnswered(session, saved) {
    const hit = saved.boss_hit;
    if (saved.streak !== undefined) session.streak = saved.streak;
    session.bossDamage = (session.bossDamage ?? 0) + (hit?.damage ?? 0);
    const bar = lessonBar();
    // On the last step of a chapter challenge the pixel boss has the stage: use the small chip there.
    if (bar.hidden || !bar.offsetParent) return void (hit && notifyBossHit(hit));
    const strength = typeof currentEquippedPet !== 'undefined' && allPets.find(pet => pet.id === currentEquippedPet?.id)?.strength;
    if (hit && lastState) {
      if (hit.hp_left != null) lastState.boss.hp = hit.hp_left;
      if (lastState.me) lastState.me.today_damage = hit.today_damage;
    }
    drawLesson(session.streak ?? 0);
    if (saved.streak_kept) popLesson(`${strength?.name || 'Linh thú'}: giữ chuỗi ${saved.streak}`, true);
    if (!hit?.damage) return;
    bar.classList.remove('is-hit');
    void bar.offsetWidth;
    bar.classList.add('is-hit');
    popLesson(`-${hit.damage} máu` + (hit.combo > 1 ? ` · chuỗi ${times(hit.combo)}` : '')
      + (hit.pet_bonus ? ` · ${strength?.name || 'linh thú'} +${hit.pet_bonus}` : ''));
    if (hit.defeated) {
      notifyBossHit(hit);
      setTimeout(() => load().then(() => { if (session === currentQuizSession) drawLesson(session.streak ?? 0); }).catch(() => {}), 2500);
    }
  }

  function watchCard() {
    const card = document.getElementById('card-mode-boss');
    if (!card || typeof IntersectionObserver !== 'function') return;
    let checked = 0;
    new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting) || !localStorage.getItem('tok_token')) return;
      if (Date.now() - checked < 30000) return;
      checked = Date.now();
      load().catch(() => {});
    }).observe(card);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchCard);
  else watchCard();

  window.openWorldBoss = openWorldBoss;
  window.closeWorldBoss = closeWorldBoss;
  window.notifyBossHit = notifyBossHit;
  window.LessonBoss = { show: showLesson, answered: lessonAnswered };
})();
