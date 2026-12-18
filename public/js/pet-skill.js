// Pet skill in arena matches: one use per match. The server picks the help for the round's question
// type (remove two wrong options, filter the word bank, pre-match one pair, place the first token)
// and this file applies it to the board that index.html drew. A helped turn earns no fast bonus.
// Each use costs the pet 25 energy (window.petEnergy, filled by index.html); a tired pet cannot help.
(function () {
  'use strict';
  const SKILLS = {
    MULTIPLE_CHOICE: { name: 'Loại trừ', description: 'bỏ 2 phương án sai' },
    FILL_BLANK: { name: 'Lọc từ', description: 'bỏ một nửa số từ sai' },
    MATCHING: { name: 'Ghép mồi', description: 'ghép sẵn một cặp đúng' },
    ORDERING: { name: 'Mở đầu', description: 'đặt sẵn thẻ đầu tiên' }
  };
  const esc = text => typeof escapeHtml === 'function' ? escapeHtml(text) : String(text ?? '');
  const match = () => (typeof currentLiveMatch !== 'undefined' ? currentLiveMatch : null);
  const battle = () => (typeof B !== 'undefined' ? B : null);
  const socket = () => (typeof liveSocket !== 'undefined' ? liveSocket : null);
  const slot = () => document.getElementById('b-pet-skill');
  let current = null;
  let busy = false;

  function myUse() {
    const state = match();
    const me = battle()?.myUserId;
    return state?.pet_skills?.find(entry => entry.user_id === me) ?? null;
  }

  function petName() {
    return typeof currentEquippedPet !== 'undefined' && currentEquippedPet?.name ? currentEquippedPet.name : 'Thú cưng';
  }

  function render() {
    const box = slot();
    if (!box || !current) return;
    const used = myUse();
    const skill = SKILLS[current.type];
    if (!skill) {
      box.innerHTML = '';
      return;
    }
    const usedHere = used && used.round_no === current.round_no;
    const answered = battle()?.pDone || battle()?.answerPending;
    if (used && !usedHere) {
      box.innerHTML = `<p class="pet-skill-note">🐾 ${esc(petName())} đã dùng kỹ năng ở hiệp ${used.round_no}.</p>`;
      return;
    }
    if (usedHere) {
      box.innerHTML = `<p class="pet-skill-note is-active">🐾 ${esc(petName())} dùng <b>${esc(skill.name)}</b>: ${esc(skill.description)}. Hiệp này không có thưởng trả lời nhanh.</p>`;
      return;
    }
    const energy = window.petEnergy;
    const tired = energy && energy.value < energy.skill_cost;
    if (tired) {
      box.innerHTML = `<p class="pet-skill-note">😴 ${esc(petName())} đang mệt (${energy.value}/${energy.max} năng lượng, cần ${energy.skill_cost}). Cho Pet ăn ở trang Pet để dùng kỹ năng.</p>`;
      return;
    }
    const cost = energy ? `⚡ −${energy.skill_cost} · còn ${energy.value}` : '1 lần/trận';
    box.innerHTML = `<button type="button" class="pet-skill-button" data-pet-skill ${answered ? 'disabled' : ''}>
      <span aria-hidden="true">🐾</span>
      <span><b>${esc(skill.name)}</b> · ${esc(skill.description)}</span>
      <span class="pet-skill-count">${esc(cost)}</span>
    </button>`;
    box.querySelector('[data-pet-skill]').onclick = use;
  }

  function apply(question, hint) {
    const board = document.getElementById('b-options');
    if (!board || !hint) return;
    const fade = element => {
      element.disabled = true;
      element.classList.add('pet-skill-removed');
      element.setAttribute('aria-label', element.textContent + ' (đã bị loại)');
    };
    if (question.type === 'MULTIPLE_CHOICE') {
      for (const position of hint.positions || []) {
        const button = board.querySelector(`[data-position="${position}"]`);
        if (button) fade(button);
      }
    } else if (question.type === 'FILL_BLANK') {
      const words = new Set((hint.words || []).map(word => word.trim()));
      board.querySelectorAll('#arena-word-chips button').forEach(button => {
        if (words.has(button.textContent.trim())) fade(button);
      });
    } else if (question.type === 'MATCHING' && hint.pair) {
      const find = (column, text) => [...board.querySelectorAll(`#${column} button`)].find(button => button.textContent === text);
      const left = find('col-left', hint.pair.left);
      const right = find('col-right', hint.pair.right);
      // Goes through the normal pair check, so the board counts it like a pair the player found.
      if (left && right && !left.disabled) {
        left.click();
        setTimeout(() => right.click(), 60);
      }
    } else if (question.type === 'ORDERING' && hint.token) {
      const drop = document.getElementById('arena-sentence-drop');
      const placed = drop && !drop.querySelector('#arena-drop-placeholder') && drop.children.length > 0;
      if (!placed) {
        const chip = [...board.querySelectorAll('#arena-sentence-bank button')].find(button => button.textContent === hint.token);
        chip?.click();
      }
    }
  }

  async function use() {
    const state = match();
    const io = socket();
    if (busy || !current || !state?.id || battle()?.pDone || battle()?.answerPending || battle()?.over) return;
    if (!io?.connected) {
      if (typeof showToast === 'function') showToast('Mất kết nối, chưa dùng được kỹ năng.', 'error');
      return;
    }
    busy = true;
    const round = current.round_no;
    const question = current;
    // The screen can be a moment ahead of the server's saves; the skill needs the earlier rounds saved first.
    if (typeof roundOpenOnServer === 'function') await roundOpenOnServer(state.id, round);
    if (match()?.id !== state.id || current !== question || battle()?.over
        || battle()?.myAnswer?.round === round) {
      busy = false;
      return;
    }
    io.emit('use_pet_skill', { match_id: state.id, round_no: round }, reply => {
      busy = false;
      if (!reply?.ok) {
        if (typeof showToast === 'function') showToast(reply?.message || 'Chưa dùng được kỹ năng.', 'error');
        // The server's energy may differ from ours (refilled, or spent in another tab).
        if (window.petEnergy) fetch('/api/pets/energy', { headers: { Authorization: 'Bearer ' + localStorage.getItem('tok_token') } })
          .then(response => response.json()).then(result => { if (result.success && result.data) window.renderPetEnergy?.(result.data); })
          .catch(() => {});
        return;
      }
      const used = reply.data;
      if (used.energy && typeof window.renderPetEnergy === 'function') window.renderPetEnergy(used.energy);
      const live = match()?.id === state.id ? match() : state;
      live.pet_skills = [...(live.pet_skills || []).filter(entry => entry.user_id !== used.user_id),
        { user_id: used.user_id, round_no: used.round_no, skill: used.skill, hint: used.hint }];
      if (match()?.id !== state.id || current !== question) return;
      if (typeof audioSettings !== 'undefined' && audioSettings?.battle && typeof playAdvancedSound === 'function') {
        playAdvancedSound('click');
      }
      render();
      apply(question, used.hint);
    });
  }

  // Called by nextRound() once the round's board is drawn.
  function onRound(question) {
    listen();
    current = question;
    busy = false;
    render();
    const used = myUse();
    if (used && used.round_no === question.round_no && used.hint) apply(question, used.hint);
  }

  function lock() {
    slot()?.querySelector('[data-pet-skill]')?.setAttribute('disabled', '');
  }

  let listening = null;
  function listen() {
    const io = socket();
    if (!io || listening === io) return;
    listening = io;
    io.on('pet_skill_used', event => {
      const state = match();
      if (!state || event?.match_id !== state.id || event.user_id === battle()?.myUserId) return;
      state.pet_skills = [...(state.pet_skills || []).filter(entry => entry.user_id !== event.user_id),
        { user_id: event.user_id, round_no: event.round_no }];
      const status = document.getElementById('b-bot-status');
      if (status) status.textContent = `🐾 Đối thủ dùng kỹ năng ${event.name}`;
    });
  }

  window.PetSkill = { onRound, lock, apply, refresh: render, SKILLS };
})();
