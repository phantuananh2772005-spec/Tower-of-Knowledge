/**
 * PURE BUSINESS RULES: SỨC MẠNH KHI HỌC
 * Chuỗi câu đúng liên tiếp trong một chặng làm đòn đánh Boss mạnh hơn, và mỗi linh thú có một thế mạnh
 * riêng (khai báo ở config/pets.json). Không thế mạnh nào gợi ý đáp án, nên kết quả học tập không đổi.
 */

const DAMAGE_BY_BLOOM = { REMEMBER: 6, UNDERSTAND: 9, APPLY: 12 };
const COMBO_TIERS = [
  { streak: 8, multiplier: 2 },
  { streak: 5, multiplier: 1.5 },
  { streak: 3, multiplier: 1.25 }
];

const comboMultiplier = streak => COMBO_TIERS.find(tier => streak >= tier.streak)?.multiplier ?? 1;

/**
 * Chuỗi đúng sau lượt trả lời cuối cùng của phiên.
 * @param {boolean[]} results - Đúng/sai của mọi lượt trong phiên, theo thứ tự
 * @param {{type: string, value: number}|null} strength - Thế mạnh của linh thú đang đồng hành
 * @returns {{streak: number, kept: boolean, first_correct: boolean, after_wrong: boolean}}
 *   kept: linh thú vừa giữ lại (một phần) chuỗi ở lượt cuối.
 */
function readStreak(results, strength = null) {
  let streak = 0;
  let correct = 0;
  let shields = strength?.type === 'STREAK_SHIELD' ? strength.value : 0;
  let kept = false;
  for (const isCorrect of results) {
    kept = false;
    if (isCorrect) {
      correct += 1;
      streak = correct === 1 && strength?.type === 'HEAD_START' ? Math.max(streak + 1, strength.value) : streak + 1;
      continue;
    }
    // Câu sai khi chưa có chuỗi thì không tốn lần bảo vệ.
    if (streak > 0 && shields > 0) {
      shields -= 1;
      kept = true;
    } else if (strength?.type === 'SOFT_FALL') {
      streak = Math.floor(streak * strength.value / 100);
      kept = streak > 0;
    } else {
      streak = 0;
    }
  }
  return {
    streak, kept,
    first_correct: correct === 1 && results.at(-1) === true,
    after_wrong: results.at(-1) === true && results.at(-2) === false
  };
}

function damageBonusPercent(bloomLevel, { streak = 1, first_correct = false, after_wrong = false, strength = null }) {
  const applies = {
    BOSS_DAMAGE: true,
    FIRST_STRIKE: first_correct,
    COMEBACK: after_wrong,
    MAX_COMBO: streak >= COMBO_TIERS[0].streak,
    BLOOM_REMEMBER: bloomLevel === 'REMEMBER',
    BLOOM_UNDERSTAND: bloomLevel === 'UNDERSTAND',
    BLOOM_APPLY: bloomLevel === 'APPLY'
  };
  return applies[strength?.type] ? strength.value : 0;
}

/**
 * Sát thương một câu đúng gây cho Boss, trước khi áp trần mỗi ngày.
 * @returns {{damage: number, combo: number, pet_bonus: number}} combo: hệ số nhân của chuỗi;
 *   pet_bonus: phần sát thương nhờ linh thú, đã nằm trong damage.
 */
function strikeDamage(bloomLevel, power = {}) {
  const combo = comboMultiplier(power.streak ?? 1);
  const withoutPet = Math.round((DAMAGE_BY_BLOOM[bloomLevel] ?? DAMAGE_BY_BLOOM.REMEMBER) * combo);
  const bonus = Math.ceil(withoutPet * damageBonusPercent(bloomLevel, power) / 100);
  return { damage: withoutPet + bonus, combo, pet_bonus: bonus };
}

/**
 * Thưởng khi hoàn thành một chặng mới, đã tính thế mạnh của linh thú.
 * @returns {{xp: number, coins: number, pet_bonus: {xp: number, coins: number}|null}}
 */
function rewardWithStrength({ xp, coins }, strength, isPerfect) {
  const bonus = { xp: 0, coins: 0 };
  if (strength?.type === 'XP_BONUS') bonus.xp = Math.ceil(xp * strength.value / 100);
  if (strength?.type === 'COIN_BONUS') bonus.coins = Math.ceil(coins * strength.value / 100);
  if (strength?.type === 'PERFECT' && isPerfect) Object.assign(bonus, { xp: strength.value, coins: strength.value });
  return { xp: xp + bonus.xp, coins: coins + bonus.coins, pet_bonus: bonus.xp || bonus.coins ? bonus : null };
}

module.exports = { DAMAGE_BY_BLOOM, COMBO_TIERS, comboMultiplier, readStreak, strikeDamage, rewardWithStrength };
