// API Boss mùa: trạng thái Boss và phần của người chơi.

const express = require('express');
const boss = require('../services/world-boss.service');
const { authenticate } = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    return res.apiSuccess(await boss.getBossState(req.user.id));
  } catch (error) {
    return res.apiError(error.severity ? 'Không thể tải thông tin Boss.' : error, 'WORLD_BOSS_FAILED', 400);
  }
});

module.exports = router;
