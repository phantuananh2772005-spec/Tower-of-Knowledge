// Which shared hats each pet may wear. Keep in step with PETS in public/js/pet-gear.js, which measures
// every pet's head and draws the hats: each pet wears every hat except the ones listed here (its own
// ears doubled by bear ears, a topper lost in antlers, or one that would float off a box head). Pets not listed wear no shared hat.
const HATS = [
  'head_sprout', 'head_beanie', 'head_gradcap', 'head_headband', 'head_helmet', 'head_bear_ears', 'head_tiara',
  'head_season_cap', 'head_laurel', 'head_santa', 'head_mai', 'head_pumpkin',
  'head_circlet_bronze', 'head_circlet_silver', 'head_circlet_gold'
];
const HATS_THAT_DO_NOT_SUIT = {
  pet_sparky: ['head_bear_ears'],
  pet_kitsune: ['head_bear_ears'],
  pet_maneki_neko: ['head_bear_ears'],
  pet_bambo_panda: ['head_bear_ears'],
  pet_byte_robot: ['head_headband', 'head_bear_ears', 'head_laurel'],
  pet_spike_hedgehog: ['head_bear_ears'],
  pet_pyra_phoenix: ['head_bear_ears'],
  pet_astra_stag: ['head_sprout', 'head_bear_ears'],
  pet_kim_quy_turtle: ['head_bear_ears', 'head_laurel'],
  pet_golem: ['head_bear_ears'],
  pet_kylin_qilin: ['head_bear_ears'],
  pet_inky_octopus: [],
  pet_admin_aurum: ['head_bear_ears'],
  pet_admin_nguyet: ['head_bear_ears'],
  bot_glitchy: [],
  bot_tickbot: ['head_bear_ears']
};

const hatFits = (petId, accessoryId) =>
  Object.hasOwn(HATS_THAT_DO_NOT_SUIT, petId) && HATS.includes(accessoryId) && !HATS_THAT_DO_NOT_SUIT[petId].includes(accessoryId);

module.exports = { HATS, HATS_THAT_DO_NOT_SUIT, hatFits };
