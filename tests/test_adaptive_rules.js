const assert = require('assert');
const {
  nextReviewWeight,
  aggregateSessionTelemetry,
  selectAdaptiveQuestions
} = require('../core/rules/adaptive.rules');

console.log('=== TEST ADAPTIVE RULES & SESSION TELEMETRY ===');

// 1. Fast correct answers push the weight down
let weight = 1;
for (const streak of [1, 2, 3]) weight = nextReviewWeight(weight, streak, { is_correct: true, seconds: 4 });
assert.ok(weight <= 0.25, `Expected deep mastery weight <= 0.25, got ${weight}`);

// 2. A miss raises it; a miss after reading the theory raises it more
assert.strictEqual(nextReviewWeight(1, 0, { is_correct: false, seconds: 15 }), 2);
assert.strictEqual(nextReviewWeight(1, 0, { is_correct: false, seconds: 25, lookups: 2 }), 2.5);

// 3. Correct but slow or helped stays in rotation, and every result stays inside 0.1 to 5
assert.ok(nextReviewWeight(0.1, 5, { is_correct: true, seconds: 30 }) >= 1);
assert.ok(nextReviewWeight(0.1, 5, { is_correct: true, seconds: 3, lookups: 1 }) >= 1);
assert.strictEqual(nextReviewWeight(5, 0, { is_correct: false, lookups: 3 }), 5);
assert.strictEqual(nextReviewWeight(0.1, 9, { is_correct: true, seconds: 2 }), 0.1);

// 4. Test session telemetry aggregation
const sampleDetails = [
  { ma_cau_hoi: 'q1', thoi_gian_giay: 6.0, la_dung: true, so_lan_tra_cuu: 0 },
  { ma_cau_hoi: 'q2', thoi_gian_giay: 14.0, la_dung: false, so_lan_tra_cuu: 1 },
  { ma_cau_hoi: 'q3', thoi_gian_giay: 10.0, la_dung: true, so_lan_tra_cuu: 0 }
];
const agg = aggregateSessionTelemetry(sampleDetails);
assert.strictEqual(agg.thoi_gian_tong_giay, 30.0);
assert.strictEqual(agg.ti_le_dung, 67); // 2/3 = 67%
assert.strictEqual(agg.toc_do_trung_binh_giay, 10.0);
assert.strictEqual(agg.tong_so_lan_tra_cuu, 1);
console.log('   ✓ Session aggregation computes accurate time, accuracy, speed and lookups:', agg);

// 5. Test adaptive question sampling
const candidateQuestions = [
  { ma_cau_hoi: 'q_hard_1' },
  { ma_cau_hoi: 'q_hard_2' },
  { ma_cau_hoi: 'q_easy_1' },
  { ma_cau_hoi: 'q_easy_2' },
  { ma_cau_hoi: 'q_new_1' },
  { ma_cau_hoi: 'q_new_2' },
  { ma_cau_hoi: 'q_new_3' },
  { ma_cau_hoi: 'q_new_4' }
];

const mockMemory = {
  q_hard_1: { weight: 3.0, streak: 0 },
  q_hard_2: { weight: 2.5, streak: 0 },
  q_easy_1: { weight: 0.1, streak: 4 },
  q_easy_2: { weight: 0.15, streak: 3 }
};

const picked = selectAdaptiveQuestions(candidateQuestions, mockMemory, 5);
assert.strictEqual(picked.length, 5);
const pickedIds = picked.map(q => q.ma_cau_hoi);
// High weight questions must be prioritized
assert.ok(pickedIds.includes('q_hard_1'), 'High priority question q_hard_1 must be picked');
assert.ok(pickedIds.includes('q_hard_2'), 'High priority question q_hard_2 must be picked');
console.log('   ✓ Adaptive selection picks high-priority questions:', pickedIds);

console.log('🎉 ALL ADAPTIVE LEARNING TESTS PASSED 100%!');
