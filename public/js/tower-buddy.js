// Pet đồng hành khi leo tháp: pet đang mang theo ngồi cạnh nút Kiểm tra và nói chuyện với người học
// theo từng tình huống (vào chặng, đúng, sai, chuỗi đúng, câu cuối, nghĩ lâu...). Câu thoại nằm trong
// tower-buddy-lines.js, mỗi pet một bộ riêng. Chỉ là phần hiển thị: không ảnh hưởng chấm điểm.
(() => {
  'use strict';
  const IDLE_MS = 25000;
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

  let session = null, species = 'sparky', idleTimer = 0, moodTimer = 0, lastSay = 0;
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

  function say(kind, feel) {
    const line = pick(kind);
    if (!line) return;
    lastSay = Date.now();
    textEl.textContent = line;
    root.dataset.kind = kind;
    bubble.classList.remove('is-new');
    void bubble.offsetWidth;
    bubble.classList.add('is-new');
    mood(feel);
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
    session = null;
  }

  petBtn.addEventListener('click', () => {
    if (Date.now() - lastSay < 600) return;
    say('tap', 'is-happy');
    if (session && !session.currentAnswer) armIdle();
  });

  window.TowerBuddy = { question, answer, stop, speciesOf };
})();
