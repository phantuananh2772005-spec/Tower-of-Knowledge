// API phụ kiện của thú cưng: danh sách, mua, đeo hoặc tháo.

const router = require('express').Router();
const { authenticate } = require('../middlewares/auth.middleware');
const inventory = require('../services/inventory.service');

router.use(authenticate);

router.get('/', async (req, res) => {
  try {
    return res.apiSuccess(await inventory.listItems(req.user.id));
  } catch (error) {
    return res.apiError(error, 'FETCH_ITEMS_FAILED', 500);
  }
});

router.post('/:id/buy', async (req, res) => {
  try {
    return res.apiSuccess(await inventory.purchaseItem(req.user.id, req.params.id));
  } catch (error) {
    return res.apiError(error, 'BUY_ITEM_FAILED', 400);
  }
});

router.put('/equipped', async (req, res) => {
  try {
    return res.apiSuccess(await inventory.equipItem(req.user.id, req.body?.accessory_id ?? null, {
      petId: req.body?.pet_id ?? null,
      slot: req.body?.slot ?? null
    }));
  } catch (error) {
    return res.apiError(error, 'EQUIP_ITEM_FAILED', 400);
  }
});

module.exports = router;
