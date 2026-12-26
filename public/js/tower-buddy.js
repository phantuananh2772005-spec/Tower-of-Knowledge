// Pet đồng hành khi leo tháp: pet đang mang theo đứng cạnh nút Kiểm tra và nói chuyện với người học
// theo từng tình huống (vào chặng, đúng, sai, chuỗi đúng, câu cuối, nghĩ lâu...). Câu thoại nằm trong
// tower-buddy-lines.js, mỗi pet một bộ riêng. Chỉ là phần hiển thị: không ảnh hưởng chấm điểm.
// Chỗ hiện câu: pet đứng cùng hàng với nút nên không đẩy bố cục lên.
//  - Câu sau khi trả lời (đúng, sai, chuỗi...) nằm liền ở cuối khung giải thích, thành một khối.
//  - Câu lúc khác (vào chặng, câu cuối, nghĩ lâu, bấm vào pet) là bong bóng nổi phía trên pet,
//    tự ẩn sau vài giây hoặc khi người học bắt đầu chọn đáp án, và không chặn thao tác bên dưới.
(() => {
  'use strict';
  const IDLE_MS = 25000;
  const BUBBLE_MS = 4200;
  const AFTER_ANSWER = new Set(['correct', 'fast', 'streak3', 'streak5', 'comeback', 'wrong', 'wrongAgain']);
  const FAST_SECONDS = 6;
  // Tên trong đường dẫn ảnh -> bộ câu. Tra theo tên (không theo đuôi .webp/.gif vì web thật lưu .gif).
  const SPECIES = [
    ['spike_hedgehog', 'spike'], ['maneki_neko', 'neko'], ['bambo_panda', 'bambo'], ['inky_octopus', 'inky'],
    ['kim_quy_turtle', 'kim_quy'], ['byte_robot', 'byte'], ['astra_stag', 'astra'], ['kylin_qilin', 'kylin'],
    ['pyra_phoenix', 'pyra'], ['stone_golem', 'golem'], ['admin_nguyet', 'nguyet'], ['admin_aurum', 'aurum'],
    ['kitsune', 'kitsune'], ['sparky', 'sparky']
  ];
  const BY_ID = { dragon: 'sparky', fox: 'kitsune', pet_sparky: 'sparky', pet_kitsune: 'kitsune' };

  const root = document.getElementById('tower-buddy');
  if (!root) return;
  const petBtn = document.getElementById('tower-buddy-pet');
  const nameEl = root.querySelector('.tower-buddy-name');
  const textEl = root.querySelector('.tower-buddy-text');
  const bubble = root.querySelector('.tower-buddy-bubble');

  let session = null, species = 'sparky', idleTimer = 0, moodTimer = 0, bubbleTimer = 0, lastSay = 0;
  const bags = new Map(); // "species/kind" -> câu chưa dùng, để không lặp lại tới khi dùng hết

  function speciesOf(pet) {
    const image = String(pet?.image || '').toLowerCase();
    const hit = SPECIES.find(([key]) => image.includes(key));
    if (hit) return hit[1];
    const id = String(pet?.id || '').toLowerCase();
    if (BY_ID[id]) return BY_ID[id];
    const byId = SPECIES.find(([key]) => id.includes(key) || id.includes(key.split('_')[0]));
    return byId ? byId[1] : 'sparky';
  }

  function learnerName(goi) {
    try {
      const full = String(currentUserAccount?.displayName || '').trim();
      // Chưa đặt tên hiển thị (đang dùng tên đăng nhập như thu_pet_8b8a) thì gọi theo kiểu của pet.
      if (!full || full === 'Học viên' || full === currentUserAccount?.username || /[_\d@]/.test(full)) return goi;
      const parts = full.split(/\s+/);
      return parts[parts.length - 1]; // tên gọi của người Việt là chữ cuối
    } catch { return goi; }
  }

  function pick(kind) {
    const set = window.TowerBuddyLines?.[species] || window.TowerBuddyLines?.sparky;
    const lines = set?.[kind];
    if (!lines?.length) return null;
    const key = species + '/' + kind;
    let bag = bags.get(key);
    if (!bag?.length) {
      bag = lines.map((_, i) => i).sort(() => Math.random() - 0.5);
      bags.set(key, bag);
    }
    return lines[bag.pop()].replaceAll('{ten}', learnerName(set.goi));
  }

  function paintPet() {
    const pet = typeof currentEquippedPet === 'undefined' ? null : currentEquippedPet;
    species = speciesOf(pet);
    const name = pet?.name || 'Rồng Nhỏ Sparky';
    nameEl.textContent = name.replace(/\s*👑\s*/g, '').trim();
    petBtn.setAttribute('aria-label', 'Trò chuyện với ' + nameEl.textContent);
    const src = pet?.image || '';
    const img = petBtn.querySelector('img:not(.pet-gear)');
    if (src) {
      if (!img || img.getAttribute('src') !== src) {
        petBtn.querySelectorAll(':scope > *').forEach(el => el.remove());
        const next = document.createElement('img');
        next.src = src; next.alt = ''; next.className = 'pixel-art select-none'; next.draggable = false;
        petBtn.appendChild(next);
        window.applyAccessoryVisuals?.();
      }
    } else if (!petBtn.querySelector('.tower-buddy-emoji')) {
      petBtn.textContent = '';
      const span = document.createElement('span');
      span.className = 'tower-buddy-emoji'; span.textContent = pet?.icon || '🐾';
      petBtn.appendChild(span);
    }
  }

  function mood(kind) {
    clearTimeout(moodTimer);
    root.classList.remove('is-happy', 'is-sad', 'is-cheer');
    void root.offsetWidth; // chạy lại hiệu ứng khi hai câu cùng loại đi liền nhau
    if (kind) root.classList.add(kind);
    moodTimer = setTimeout(() => root.classList.remove('is-happy', 'is-sad', 'is-cheer'), 1400);
  }

  function hideBubble() {
    clearTimeout(bubbleTimer);
    bubble.hidden = true;
  }

  // Dòng lời pet ở cuối khung giải thích sau khi trả lời.
  function feedbackLine() {
    const box = document.getElementById('q-feedback-box');
    if (!box) return null;
    let line = box.querySelector(':scope > .tb-feedback-line');
    if (!line) {
      line = document.createElement('p');
      line.className = 'tb-feedback-line';
      line.innerHTML = '<span class="tb-feedback-pet" aria-hidden="true"></span><span><b></b> <span></span></span>';
      box.appendChild(line);
    }
    return line;
  }
  function clearFeedbackLine() {
    document.querySelector('#q-feedback-box > .tb-feedback-line')?.remove();
  }

  function say(kind, feel) {
    const line = pick(kind);
    if (!line) return;
    lastSay = Date.now();
    root.dataset.kind = kind;
    mood(feel);
    const fb = AFTER_ANSWER.has(kind) ? feedbackLine() : null;
    if (fb) {
      hideBubble();
      fb.dataset.kind = kind;
      fb.querySelector('b').textContent = nameEl.textContent + ':';
      fb.querySelector('b + span').textContent = line;
      const img = petBtn.querySelector('img:not(.pet-gear)');
      const face = fb.querySelector('.tb-feedback-pet');
      face.textContent = '';
      if (img) { const mini = document.createElement('img'); mini.src = img.src; mini.alt = ''; face.appendChild(mini); }
      else face.textContent = petBtn.textContent || '🐾';
      return;
    }
    textEl.textContent = line;
    bubble.hidden = false;
    bubble.classList.remove('is-new');
    void bubble.offsetWidth;
    bubble.classList.add('is-new');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(hideBubble, kind === 'idle' || kind === 'tap' ? BUBBLE_MS + 1800 : BUBBLE_MS);
  }

  function armIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      const view = typeof currentAppView === 'undefined' ? 'play' : currentAppView;
      if (!session || session.currentAnswer || view !== 'play' || document.hidden) return;
      say('idle');
    }, IDLE_MS);
  }

  function ensureSession(s) {
    if (session === s) return false;
    session = s;
    s.buddy ??= { streak: 0, misses: 0, wrongPositions: new Set(), saidHalf: false, started: false };
    for (const a of s.submissions || []) {
      if (!a.is_correct) s.buddy.wrongPositions.add(a.position);
    }
    return true;
  }

  // Gọi mỗi khi một câu hỏi hiện ra.
  function question(s) {
    if (!s) return;
    ensureSession(s);
    paintPet();
    root.hidden = false;
    hideBubble();
    clearFeedbackLine();
    const q = typeof currentCourseQuestion === 'function' ? currentCourseQuestion(s) : null;
    const total = s.questions?.length || 0;
    const remaining = s.questionsQueue?.length ?? (total - s.qIndex);
    const number = Math.max(1, total - remaining + 1);
    const st = s.buddy;
    if (!st.started) {
      st.started = true;
      say('start', 'is-cheer');
    } else if (q && st.wrongPositions.has(q.position) && s.kind === 'MILESTONE') {
      say('retry', 'is-cheer');
    } else if (remaining === 1 && total > 1) {
      say('last', 'is-cheer');
    } else if (!st.saidHalf && total >= 4 && number === Math.ceil(total / 2) + 1) {
      st.saidHalf = true;
      say('half', 'is-happy');
    }
    armIdle();
  }

  // Gọi khi câu trả lời vừa được chấm.
  function answer(s, result) {
    if (!s || !result) return;
    ensureSession(s);
    clearTimeout(idleTimer);
    const st = s.buddy;
    if (result.is_correct) {
      const comeback = st.misses > 0;
      st.streak++;
      st.misses = 0;
      if (st.streak >= 5 && st.streak % 5 === 0) say('streak5', 'is-cheer');
      else if (st.streak === 3) say('streak3', 'is-cheer');
      else if (comeback) say('comeback', 'is-happy');
      else if (Number(result.seconds) > 0 && Number(result.seconds) <= FAST_SECONDS) say('fast', 'is-happy');
      else say('correct', 'is-happy');
    } else {
      st.streak = 0;
      st.misses++;
      st.wrongPositions.add(result.position);
      say(st.misses >= 2 ? 'wrongAgain' : 'wrong', 'is-sad');
    }
  }

  function stop() {
    clearTimeout(idleTimer);
    hideBubble();
    session = null;
  }

  // Người học bắt đầu chọn đáp án thì bong bóng nhường chỗ.
  document.getElementById('q-options-container')?.addEventListener('pointerdown', hideBubble);

  petBtn.addEventListener('click', () => {
    if (!bubble.hidden && Date.now() - lastSay > 400) { hideBubble(); return; }
    if (Date.now() - lastSay < 400) return;
    say('tap', 'is-happy');
    if (session && !session.currentAnswer) armIdle();
  });

  window.TowerBuddy = { question, answer, stop, speciesOf };
})();
