// Chạy được ở hai nơi: Node.js thì xuất module, trình duyệt thì gắn vào biến ArenaBot.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ArenaBot = factory();
})(globalThis, function () {
  'use strict';

  // Số giây cho mỗi dạng câu hỏi (máy chủ cũng đọc bảng này).
  const ROUND_SECONDS = { MULTIPLE_CHOICE: 10, FILL_BLANK: 12, ORDERING: 16, MATCHING: 18 };

  // Thêm giờ cho câu cần đọc lâu: đề có hình hoặc đề dài.
  function extraSeconds(stem) {
    const text = String(stem || '');
    const words = text.replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, '').trim();
    return (words.length < text.trim().length ? 10 : 0) + Math.min(8, Math.max(0, Math.ceil((words.length - 80) / 15)));
  }

  // Thời gian của một câu trước khi kiểu đấu rút ngắn.
  function roundSeconds(type, stem) {
    return (ROUND_SECONDS[type] ?? 10) + extraSeconds(stem);
  }

  // Các kiểu đấu với bot. hp thay cho máu mặc định (null là số câu x 10), timeScale rút ngắn thời gian,
  // style là cách bot chơi.
  const VARIANTS = {
    normal: { id: 'normal', name: 'Cân sức', icon: '⚖️', hint: 'Bot tự điều chỉnh theo trận, dễ lật kèo', style: 'adaptive', timeScale: 1, hp: null },
    easy: { id: 'easy', name: 'Tập sự', icon: '🌱', hint: 'Bot chậm, hay sai: hợp để làm quen môn mới', style: 'easy', timeScale: 1, hp: null },
    hard: { id: 'hard', name: 'Cao thủ', icon: '🔥', hint: 'Bot nhanh và hiếm khi sai', style: 'hard', timeScale: 1, hp: null },
    blitz: { id: 'blitz', name: 'Tốc chiến', icon: '⚡', hint: 'Mỗi câu chỉ còn 60% thời gian, Bot ra đòn nhanh', style: 'blitz', timeScale: 0.6, hp: null },
    sudden: { id: 'sudden', name: 'Đột tử', icon: '💀', hint: 'Cả hai chỉ có 36 máu: 3 đòn là hạ', style: 'adaptive', timeScale: 1, hp: 36 }
  };
  const DEFAULT_VARIANT = 'normal';
  // random: máy chủ chọn ngẫu nhiên một kiểu, màn hình không cho biết là kiểu nào.
  const RANDOM = 'random';

  // Thông tin kiểu đấu, mã lạ thì dùng kiểu mặc định.
  function variant(id) {
    return VARIANTS[id] || VARIANTS[DEFAULT_VARIANT];
  }

  // Chọn kiểu đấu lúc tạo trận.
  function pick(id, random = Math.random) {
    if (id !== RANDOM) return VARIANTS[id] ? id : null;
    const ids = Object.keys(VARIANTS);
    return ids[Math.floor(random() * ids.length)];
  }

  // Bộ sinh số ngẫu nhiên mulberry32: cùng hạt giống thì mọi máy ra cùng một dãy số.
  function rng(seed) {
    let state = seed >>> 0;
    return function next() {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Thời gian một câu tính bằng mili giây, đã tính kiểu đấu.
  function roundMs(type, variantId, stem) {
    return Math.round(roundSeconds(type, stem) * variant(variantId).timeScale * 1000);
  }

  // Một nước đi của bot: đúng hay sai và trả lời sau bao lâu. Luôn lấy đúng hai số ngẫu nhiên để hai bên không lệch dãy.
  // myHp, botHp, userCombo là trạng thái lúc câu hỏi mở ra.
  function turn({ variantId, next, type, stem, myHp, botHp, userCombo }) {
    const accuracyRoll = next();
    const timeRoll = next();
    const v = variant(variantId);
    const reading = Math.min(2.8, Math.max(1.2, 0.8 + String(stem || '').length * 0.022));
    let accuracy;
    let think;
    let aggressive = false;
    if (v.style === 'easy') {
      accuracy = 0.5;
      think = 3 + timeRoll * 3.5;
    } else if (v.style === 'hard') {
      accuracy = 0.88;
      aggressive = true;
      think = 0.6 + timeRoll * 1.6;
    } else if (v.style === 'blitz') {
      accuracy = 0.7;
      aggressive = true;
      think = 0.4 + timeRoll * 1.4;
    } else {
      // Kiểu tự điều chỉnh: người chơi đang dẫn thì bot đánh gắt hơn, người chơi đang thua thì bot nhẹ tay.
      const lead = myHp - botHp;
      if (lead >= 20 || userCombo >= 2) {
        aggressive = true;
        accuracy = 0.85;
        think = 0.8 + timeRoll * 1.4;
      } else if (myHp <= 35 || lead <= -25) {
        accuracy = 0.52;
        think = 3.2 + timeRoll * 2.8;
      } else {
        accuracy = 0.72;
        think = 1.8 + timeRoll * 2.2;
      }
    }
    // Bot trả lời trước khi hết giờ và không nhanh đến mức vô lý.
    const limit = roundMs(type, variantId, stem);
    const wanted = (v.style === 'blitz' ? reading * 0.5 : reading) + think;
    const ms = Math.round(Math.min(limit - 400, Math.max(v.style === 'blitz' ? 900 : 2000, wanted * 1000)));
    return { correct: accuracyRoll < accuracy, ms, aggressive };
  }

  return { VARIANTS, DEFAULT_VARIANT, RANDOM, ROUND_SECONDS, roundSeconds, variant, pick, rng, roundMs, turn };
});
