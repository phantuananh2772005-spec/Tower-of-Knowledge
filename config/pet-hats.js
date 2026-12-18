// Which shared hats each pet may wear. Keep in step with FITS in public/js/pet-gear.js, which draws them.
// Only pairs checked frame by frame (idle and attack) are listed; other pets wear no shared hat.
const CIRCLETS = ['head_circlet_bronze', 'head_circlet_silver', 'head_circlet_gold'];
const HAT_FITS = {
  pet_maneki_neko: ['head_beanie', 'head_gradcap', 'head_tiara', ...CIRCLETS, 'head_season_cap'],
  pet_bambo_panda: ['head_sprout', 'head_beanie', 'head_gradcap', 'head_santa', 'head_tiara', ...CIRCLETS, 'head_season_cap', 'head_mai'],
  pet_byte_robot: ['head_beanie', 'head_gradcap', 'head_santa', 'head_season_cap'],
  pet_kitsune: ['head_tiara', ...CIRCLETS],
  bot_glitchy: ['head_sprout', 'head_beanie', 'head_gradcap', 'head_santa', 'head_tiara', ...CIRCLETS, 'head_season_cap'],
  bot_tickbot: ['head_beanie', 'head_gradcap', 'head_santa', 'head_tiara', ...CIRCLETS, 'head_season_cap']
};

// Hats that sat badly on every pet. They are no longer shown, sold, granted or worn.
const RETIRED_HATS = ['head_headband', 'head_helmet', 'head_bear_ears', 'head_pumpkin', 'head_laurel'];

const hatFits = (petId, accessoryId) => (HAT_FITS[petId] || []).includes(accessoryId);
const isRetired = accessoryId => RETIRED_HATS.includes(accessoryId);

module.exports = { HAT_FITS, RETIRED_HATS, hatFits, isRetired };
