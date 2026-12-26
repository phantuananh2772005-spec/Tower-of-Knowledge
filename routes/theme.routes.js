// API chủ đề giao diện: danh sách, mua, đổi chủ đề.

const router = require('express').Router();
const { authenticate } = require('../middlewares/auth.middleware');
const themes = require('../services/theme.service');

router.use(authenticate);

router.get('/', async (req, res) => {
  try {
    return res.apiSuccess(await themes.listThemes(req.user.id));
  } catch (error) {
    return res.apiError(error, 'FETCH_THEMES_FAILED', 500);
  }
});

router.post('/:id/buy', async (req, res) => {
  try {
    return res.apiSuccess(await themes.buyTheme(req.user.id, req.params.id));
  } catch (error) {
    return res.apiError(error, 'BUY_THEME_FAILED', 400);
  }
});

router.put('/equipped', async (req, res) => {
  try {
    return res.apiSuccess(await themes.equipTheme(req.user.id, req.body?.theme_id ?? null));
  } catch (error) {
    return res.apiError(error, 'EQUIP_THEME_FAILED', 400);
  }
});

module.exports = router;
