/**
 * Adaptive Learning & Session Telemetry Business Rules
 * Pure business logic: Spaced repetition weighting, mastery scoring,
 * and adaptive question sampling.
 */

/**
 * How much a question needs practising again: 1 is neutral, higher comes back sooner, lower rests.
 * @param {number} weight - Weight before this answer
 * @param {number} streak - Consecutive correct answers, this one included (0 when it is wrong)
 * @param {object} attempt - { is_correct, seconds, lookups }: lookups = times the theory was opened
 * @returns {number} Weight after this answer, between 0.1 and 5
 */
function nextReviewWeight(weight, streak, { is_correct, seconds, lookups = 0 }) {
  const time = Math.max(0.5, Number(seconds) || 5);
  const scaled = factor => Math.round(weight * factor * 100) / 100;
  if (!is_correct) {
    // Wrong even after reading the theory is a deeper gap than a plain miss.
    return lookups > 0 ? Math.min(5, Math.max(2.5, scaled(2.2))) : Math.min(4, Math.max(2, scaled(1.8)));
  }
  // Correct, but slow or with help: keep it in rotation.
  if (time > 20 || lookups > 0) return Math.max(1, Math.min(1.8, scaled(1.1)));
  if (time > 8) return Math.max(0.4, scaled(0.7));
  if (streak >= 3) return Math.max(0.1, scaled(0.4));
  if (streak === 2) return Math.max(0.2, scaled(0.6));
  return Math.max(0.4, scaled(0.75));
}

/**
 * Aggregates overall session statistics from question details.
 * @param {Array<object>} details - Array of question attempt records
 * @returns {object} { thoi_gian_tong_giay, ti_le_dung, toc_do_trung_binh_giay, tong_so_lan_tra_cuu }
 */
function aggregateSessionTelemetry(details = []) {
  if (!details || details.length === 0) {
    return {
      thoi_gian_tong_giay: 0,
      ti_le_dung: 0,
      toc_do_trung_binh_giay: 0,
      tong_so_lan_tra_cuu: 0
    };
  }

  let totalTime = 0;
  let correctCount = 0;
  let totalLookups = 0;

  details.forEach(d => {
    totalTime += (Number(d.thoi_gian_giay) || 0);
    if (d.la_dung) correctCount++;
    totalLookups += (parseInt(d.so_lan_tra_cuu, 10) || 0);
  });

  const count = details.length;
  const pct = Math.round((correctCount / count) * 100);
  const avgSpeed = Math.round((totalTime / count) * 10) / 10;

  return {
    thoi_gian_tong_giay: Math.round(totalTime * 10) / 10,
    ti_le_dung: pct,
    toc_do_trung_binh_giay: avgSpeed,
    tong_so_lan_tra_cuu: totalLookups
  };
}

/**
 * Selects an adaptive subset of questions based on their review weights.
 * Target distribution:
 * - 40% High Weight (previously failed, looked up, or slow)
 * - 40% Unseen / Medium Weight (fresh concepts)
 * - 20% Low Weight / Mastered (cross-validation)
 *
 * @param {Array<object>} allQuestions - All candidate questions for the checkpoint/step
 * @param {object} reviewState - Map of { [ma_cau_hoi]: { weight, streak } }; absent = never answered
 * @param {number} targetCount - Desired number of questions to pick
 * @returns {Array<object>} Selected question array
 */
function selectAdaptiveQuestions(allQuestions = [], reviewState = {}, targetCount = 10) {
  if (!allQuestions || allQuestions.length === 0) return [];
  if (allQuestions.length <= targetCount) {
    return [...allQuestions].sort(() => Math.random() - 0.5);
  }

  const highWeightBucket = [];
  const unseenMediumBucket = [];
  const lowWeightBucket = [];

  allQuestions.forEach(q => {
    const mem = reviewState[q.ma_cau_hoi];
    if (!mem) {
      unseenMediumBucket.push(q);
    } else if (mem.weight >= 1.5 || mem.streak === 0) {
      highWeightBucket.push({ q, weight: mem.weight });
    } else if (mem.weight < 0.7 && mem.streak >= 2) {
      lowWeightBucket.push({ q, weight: mem.weight });
    } else {
      unseenMediumBucket.push(q);
    }
  });

  // Sort high weights descending (most critical first)
  highWeightBucket.sort((a, b) => b.weight - a.weight);

  const highTarget = Math.max(1, Math.round(targetCount * 0.4));
  const medTarget = Math.max(1, Math.round(targetCount * 0.4));
  const lowTarget = Math.max(1, targetCount - highTarget - medTarget);

  const selected = [];
  const selectedIds = new Set();

  function addCandidate(q) {
    if (q && !selectedIds.has(q.ma_cau_hoi)) {
      selected.push(q);
      selectedIds.add(q.ma_cau_hoi);
    }
  }

  // 1. Pick from high weight bucket (40%)
  for (let i = 0; i < highWeightBucket.length && selected.length < highTarget; i++) {
    addCandidate(highWeightBucket[i].q);
  }

  // 2. Pick from unseen/medium bucket (40%)
  const shuffledMed = [...unseenMediumBucket].sort(() => Math.random() - 0.5);
  for (let i = 0; i < shuffledMed.length && (selected.length < highTarget + medTarget); i++) {
    addCandidate(shuffledMed[i]);
  }

  // 3. Pick from low weight / mastered bucket (20%)
  const shuffledLow = lowWeightBucket.map(item => item.q).sort(() => Math.random() - 0.5);
  for (let i = 0; i < shuffledLow.length && selected.length < targetCount; i++) {
    addCandidate(shuffledLow[i]);
  }

  // 4. Fill any remaining spots from any unpicked question
  if (selected.length < targetCount) {
    const remaining = allQuestions.filter(q => !selectedIds.has(q.ma_cau_hoi)).sort(() => Math.random() - 0.5);
    for (const q of remaining) {
      if (selected.length >= targetCount) break;
      addCandidate(q);
    }
  }

  // Final shuffle so question order is natural
  return selected.sort(() => Math.random() - 0.5);
}

module.exports = {
  nextReviewWeight,
  aggregateSessionTelemetry,
  selectAdaptiveQuestions
};
