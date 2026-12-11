(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ArenaRules = factory();
})(globalThis, function () {
  const prizes = {
    ranked: { WIN: [50, 75], DRAW: [25, 35], LOSE: [20, 25] },
    other: { WIN: [25, 35], DRAW: [15, 20], LOSE: [10, 10] }
  };

  function rewards(mode, result) {
    const [coins, exp] = prizes[mode === 'RANKED' ? 'ranked' : 'other'][result];
    return { coins, exp };
  }

  // The +5 bonus needs at least half of the starting HP left (100 HP in a 10-round match).
  function delta(result, hp, maxHp = 100) {
    if (result === 'WIN') return hp * 2 >= maxHp ? 30 : 25;
    return result === 'LOSE' ? -15 : 0;
  }

  function progress(points) {
    const score = Math.max(0, Number(points) || 0);
    const tiers = [
      [0, 'Tân thủ'], [90, 'Tập sự', 40], [210, 'Chuyên cần', 50],
      [360, 'Thông thái', 60], [540, 'Uyên bác', 120], [900, 'Đại sư']
    ];
    const index = tiers.findLastIndex(([minimum]) => score >= minimum);
    const [minimum, name, divisionSize] = tiers[index];
    const division = divisionSize ? Math.min(2, Math.floor((score - minimum) / divisionSize)) : null;
    const label = division === null ? name : name + ' ' + ['III', 'II', 'I'][division];
    const floor = minimum + (division === null ? 0 : division * divisionSize);
    const next = division !== null && division < 2 ? floor + divisionSize : tiers[index + 1]?.[0];
    const badge = ['tan-thu', 'tap-su', 'chuyen-can', 'thong-thai', 'uyen-bac', 'dai-su'][index];
    return { label, badge, percent: next ? Math.floor(100 * (score - floor) / (next - floor)) : 100 };
  }

  return { progress, rewards, delta };
});
