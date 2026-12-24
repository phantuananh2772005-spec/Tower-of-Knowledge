// Practice bot for arena matches, shared by the browser and the server.
// A match against the bot runs entirely on the player's screen: the bot's moves come from a random
// sequence seeded by the server, so the server can replay the whole match from the player's answers
// alone when the result is sent at the end, and get exactly the same HP, hits and winner.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ArenaBot = factory();
})(globalThis, function () {
  'use strict';

  // Seconds a player has to answer each round, by question type (the server reads this table too).
  const ROUND_SECONDS = { MULTIPLE_CHOICE: 10, FILL_BLANK: 12, ORDERING: 16, MATCHING: 18 };

  // Extra seconds for questions that take longer to read: a diagram in the stem, or a long stem.
  function extraSeconds(stem) {
    const text = String(stem || '');
    const words = text.replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, '').trim();
    return (words.length < text.trim().length ? 10 : 0) + Math.min(8, Math.max(0, Math.ceil((words.length - 80) / 15)));
  }

  // Seconds to answer one round before any variant shortens it (the server uses the same number).
  function roundSeconds(type, stem) {
    return (ROUND_SECONDS[type] ?? 10) + extraSeconds(stem);
  }

  // Ways to fight the bot. `hp` replaces the match HP (null keeps rounds x 10),
  // `timeScale` shortens each round's timer, `style` picks how the bot plays.
  const VARIANTS = {
    normal: { id: 'normal', name: 'Cân sức', icon: '⚖️', hint: 'Bot tự điều chỉnh theo trận, dễ lật kèo', style: 'adaptive', timeScale: 1, hp: null },
    easy: { id: 'easy', name: 'Tập sự', icon: '🌱', hint: 'Bot chậm, hay sai: hợp để làm quen môn mới', style: 'easy', timeScale: 1, hp: null },
    hard: { id: 'hard', name: 'Cao thủ', icon: '🔥', hint: 'Bot nhanh và hiếm khi sai', style: 'hard', timeScale: 1, hp: null },
    blitz: { id: 'blitz', name: 'Tốc chiến', icon: '⚡', hint: 'Mỗi câu chỉ còn 60% thời gian, Bot ra đòn nhanh', style: 'blitz', timeScale: 0.6, hp: null },
    sudden: { id: 'sudden', name: 'Đột tử', icon: '💀', hint: 'Cả hai chỉ có 36 máu: 3 đòn là hạ', style: 'adaptive', timeScale: 1, hp: 36 }
  };
  const DEFAULT_VARIANT = 'normal';
  // 'random': the server picks one of the variants and the screen does not say which.
  const RANDOM = 'random';

  function variant(id) {
    return VARIANTS[id] || VARIANTS[DEFAULT_VARIANT];
  }

  function pick(id, random = Math.random) {
    if (id !== RANDOM) return VARIANTS[id] ? id : null;
    const ids = Object.keys(VARIANTS);
    return ids[Math.floor(random() * ids.length)];
  }

  // mulberry32: small, fast, and identical in every JavaScript engine.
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

  function roundMs(type, variantId, stem) {
    return Math.round(roundSeconds(type, stem) * variant(variantId).timeScale * 1000);
  }

  // One bot move. Always draws exactly two numbers so the sequence stays in step on both sides.
  // myHp/botHp/userCombo are the state when the round opens (before either answer).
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
    const limit = roundMs(type, variantId, stem);
    const wanted = (v.style === 'blitz' ? reading * 0.5 : reading) + think;
    const ms = Math.round(Math.min(limit - 400, Math.max(v.style === 'blitz' ? 900 : 2000, wanted * 1000)));
    return { correct: accuracyRoll < accuracy, ms, aggressive };
  }

  return { VARIANTS, DEFAULT_VARIANT, RANDOM, ROUND_SECONDS, roundSeconds, variant, pick, rng, roundMs, turn };
});
