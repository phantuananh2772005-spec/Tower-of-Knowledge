const assert = require('node:assert/strict');
const { test } = require('node:test');
const pets = require('../config/pets.json');
const { comboMultiplier, readStreak, rewardWithStrength, strikeDamage } = require('../core/rules/study-power.rules');

const strengthOf = id => pets.find(pet => pet.serverId === id).strength;
const run = (text, id) => readStreak([...text].map(mark => mark === 'D'), id ? strengthOf(id) : null);

test('every pet has its own strength and none of them hints at an answer', () => {
  const kinds = pets.map(pet => pet.strength.type + pet.strength.value);
  assert.equal(new Set(kinds).size, pets.length);
  assert.ok(pets.every(pet => pet.strength.name && pet.strength.text));
});

test('a longer run of correct answers hits harder', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 7, 8, 20].map(comboMultiplier), [1, 1, 1.25, 1.25, 1.5, 1.5, 2, 2]);
  assert.equal(strikeDamage('REMEMBER', { streak: 1 }).damage, 6);
  assert.equal(strikeDamage('APPLY', { streak: 8 }).damage, 24);
  assert.equal(run('DDDSD').streak, 1);
  assert.equal(run('DDDS').streak, 0);
});

test('streak pets keep the run in their own way', () => {
  assert.deepEqual([run('DDDS', 'pet_kim_quy_turtle').streak, run('DDDS', 'pet_kim_quy_turtle').kept], [3, true]);
  assert.equal(run('DDDSDS', 'pet_kim_quy_turtle').streak, 0, 'the shield works once');
  assert.equal(run('SDDS', 'pet_kim_quy_turtle').streak, 2, 'a wrong first answer does not use the shield');
  assert.equal(run('DDDDS', 'pet_golem').streak, 2);
  assert.equal(run('DS', 'pet_golem').kept, false);
  assert.equal(run('D', 'pet_bambo_panda').streak, 2);
  assert.equal(run('DDSD', 'pet_bambo_panda').streak, 1);
});

test('damage pets add their bonus only on their own kind of hit', () => {
  const hit = (bloom, text, id) => strikeDamage(bloom, { ...run(text, id), strength: strengthOf(id) });
  assert.deepEqual(hit('REMEMBER', 'D', 'pet_sparky'), { damage: 7, combo: 1, pet_bonus: 1 });
  assert.equal(hit('REMEMBER', 'SD', 'pet_kitsune').pet_bonus, 6);
  assert.equal(hit('REMEMBER', 'DD', 'pet_kitsune').pet_bonus, 0);
  assert.equal(hit('APPLY', 'DSD', 'pet_pyra_phoenix').damage, 24);
  assert.equal(hit('APPLY', 'DD', 'pet_pyra_phoenix').damage, 12);
  assert.equal(hit('UNDERSTAND', 'D', 'pet_inky_octopus').damage, 14);
  assert.equal(hit('APPLY', 'D', 'pet_inky_octopus').damage, 12);
  assert.equal(hit('APPLY', 'D', 'pet_byte_robot').damage, 18);
  assert.equal(hit('REMEMBER', 'D', 'pet_spike_hedgehog').damage, 9);
});

test('reward pets add EXP or coins', () => {
  const base = { xp: 10, coins: 5 };
  assert.deepEqual(rewardWithStrength(base, strengthOf('pet_astra_stag'), false), { xp: 12, coins: 5, pet_bonus: { xp: 2, coins: 0 } });
  assert.deepEqual(rewardWithStrength(base, strengthOf('pet_maneki_neko'), false), { xp: 10, coins: 6, pet_bonus: { xp: 0, coins: 1 } });
  assert.deepEqual(rewardWithStrength(base, strengthOf('pet_kylin_qilin'), true), { xp: 15, coins: 10, pet_bonus: { xp: 5, coins: 5 } });
  assert.equal(rewardWithStrength(base, strengthOf('pet_kylin_qilin'), false).pet_bonus, null);
  assert.deepEqual(rewardWithStrength(base, null, true), { ...base, pet_bonus: null });
});
