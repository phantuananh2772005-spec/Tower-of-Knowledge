/**
 * PURE BUSINESS RULES: NĂNG LƯỢNG CỦA PET
 * Mỗi linh thú người chơi sở hữu có một thanh năng lượng 0..100, lưu riêng theo từng con.
 *  - Dùng kỹ năng ở Đấu trường tốn ENERGY_SKILL_COST. Không đủ thì không dùng được kỹ năng.
 *  - Tự hồi 1 điểm mỗi REGEN_MINUTES_PER_POINT phút (5 điểm/giờ, từ 0 lên đầy mất 20 giờ).
 *  - Cho ăn (10 Xu) +ENERGY_FEED_GAIN; không cho ăn khi Pet đã đầy.
 *  - Vuốt ve +ENERGY_STROKE_GAIN, tối đa STROKES_PER_DAY lần mỗi ngày (giờ Việt Nam).
 * Không lưu cột riêng: mức hiện tại được tính lại từ các lần dùng kỹ năng, cho ăn, vuốt ve
 * (replayEnergy) và giờ của database, nên không có tiến trình chạy nền.
 */

const ENERGY_MAX = 100;
const ENERGY_SKILL_COST = 25;
const ENERGY_FEED_GAIN = 40;
const ENERGY_STROKE_GAIN = 10;
const FEED_COST_COINS = 10;
const STROKES_PER_DAY = 3;
const REGEN_MINUTES_PER_POINT = 12;
const REGEN_MS_PER_POINT = REGEN_MINUTES_PER_POINT * 60 * 1000;

/**
 * Năng lượng hiện tại.
 * @returns {{ value: number, anchor: Date }} anchor: mốc mới để lưu cùng value mà không mất phần hồi dở.
 */
function currentEnergy(stored, storedAt, now) {
  const start = new Date(storedAt).getTime();
  const at = new Date(now).getTime();
  const base = Math.max(0, Math.min(ENERGY_MAX, Number(stored) || 0));
  if (base >= ENERGY_MAX) return { value: ENERGY_MAX, anchor: new Date(at) };
  const gained = Math.max(0, Math.floor((at - start) / REGEN_MS_PER_POINT));
  const value = Math.min(ENERGY_MAX, base + gained);
  if (value >= ENERGY_MAX) return { value, anchor: new Date(at) };
  return { value, anchor: new Date(start + gained * REGEN_MS_PER_POINT) };
}

/** Cộng/trừ năng lượng, trả về giá trị mới (đã kẹp 0..100) và mốc để lưu. */
function changeEnergy(stored, storedAt, now, delta) {
  const before = currentEnergy(stored, storedAt, now);
  const value = Math.max(0, Math.min(ENERGY_MAX, before.value + delta));
  // Đang đầy thì chưa hồi gì; khi tụt xuống, việc hồi bắt đầu tính từ bây giờ.
  const anchor = before.value >= ENERGY_MAX ? new Date(now) : before.anchor;
  return { before: before.value, value, anchor };
}

/**
 * Tính năng lượng từ lịch sử của Pet: bắt đầu đầy, rồi áp dụng từng việc theo thứ tự thời gian.
 * @param {{ at: string|Date, action: 'skill'|'feed'|'stroke' }[]} events
 */
function replayEnergy(events, now) {
  const deltas = { skill: -ENERGY_SKILL_COST, feed: ENERGY_FEED_GAIN, stroke: ENERGY_STROKE_GAIN };
  let energy = ENERGY_MAX;
  let energy_at = events.length ? events[0].at : now;
  for (const { at, action } of events) {
    const change = changeEnergy(energy, energy_at, at, deltas[action]);
    energy = change.value;
    energy_at = change.anchor;
  }
  return { energy, energy_at };
}

/** Số phút đến khi đầy lại (0 nếu đã đầy). */
function minutesUntilFull(value, anchor, now) {
  if (value >= ENERGY_MAX) return 0;
  const sinceAnchor = Math.max(0, new Date(now).getTime() - new Date(anchor).getTime());
  return Math.ceil(((ENERGY_MAX - value) * REGEN_MS_PER_POINT - sinceAnchor) / 60000);
}

function energyLabel(value) {
  if (value >= 70) return 'Sung sức';
  if (value >= 40) return 'Bình thường';
  if (value >= ENERGY_SKILL_COST) return 'Hơi mệt';
  return 'Kiệt sức';
}

/** Dữ liệu gửi cho giao diện. */
function describeEnergy(stored, storedAt, now, strokesToday = 0) {
  const { value, anchor } = currentEnergy(stored, storedAt, now);
  return {
    value,
    max: ENERGY_MAX,
    label: energyLabel(value),
    skill_cost: ENERGY_SKILL_COST,
    can_use_skill: value >= ENERGY_SKILL_COST,
    regen_per_hour: 60 / REGEN_MINUTES_PER_POINT,
    minutes_until_full: minutesUntilFull(value, anchor, now),
    feed_gain: ENERGY_FEED_GAIN,
    feed_cost: FEED_COST_COINS,
    stroke_gain: ENERGY_STROKE_GAIN,
    strokes_left: Math.max(0, STROKES_PER_DAY - strokesToday)
  };
}

module.exports = {
  ENERGY_MAX,
  ENERGY_SKILL_COST,
  ENERGY_FEED_GAIN,
  ENERGY_STROKE_GAIN,
  FEED_COST_COINS,
  STROKES_PER_DAY,
  REGEN_MINUTES_PER_POINT,
  currentEnergy,
  changeEnergy,
  replayEnergy,
  minutesUntilFull,
  energyLabel,
  describeEnergy
};
