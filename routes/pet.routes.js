// API thú cưng: danh sách, mua, chọn đồng hành, chăm sóc, năng lượng.

const express = require('express');
const router = express.Router();
const petService = require('../services/pet.service');
const { authenticate, optionalAuthenticate } = require('../middlewares/auth.middleware');

router.post('/pets/care', authenticate, async (req, res) => {
  try {
    const result = await petService.carePet(req.user.id, req.body?.action);
    return res.apiSuccess(result);
  } catch (err) {
    return res.apiError(err, 'CARE_PET_FAILED', 400);
  }
});

router.get('/pets/energy', authenticate, async (req, res) => {
  try {
    return res.apiSuccess(await petService.getPetEnergy(req.user.id));
  } catch (err) {
    return res.apiError(err, 'PET_ENERGY_FAILED', 500);
  }
});

router.get('/pets', optionalAuthenticate, async (req, res) => {
  try {
    const userId = req.user ? req.user.id : null;
    const pets = await petService.listPets(userId);
    return res.apiSuccess(pets);
  } catch (err) {
    return res.apiError(err, 'FETCH_PETS_FAILED', 500);
  }
});

router.post('/pets/:id/buy', authenticate, async (req, res) => {
  try {
    const result = await petService.buyPet(req.params.id, req.user.id);
    return res.apiSuccess(result);
  } catch (err) {
    return res.apiError(err, 'BUY_PET_FAILED', 400);
  }
});

router.post('/pets/:id/equip', authenticate, async (req, res) => {
  try {
    const result = await petService.equipPet(req.params.id, req.user.id);
    return res.apiSuccess(result);
  } catch (err) {
    return res.apiError(err, 'EQUIP_PET_FAILED', 400);
  }
});

module.exports = router;
