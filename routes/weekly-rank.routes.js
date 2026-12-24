const express = require('express');
const weeklyRank = require('../services/weekly-rank.service');
const { authenticate } = require('../middlewares/auth.middleware');

const router = express.Router();
router.use(authenticate);

function operation(work, status) {
  return async (req, res) => {
    try {
      return res.apiSuccess(await work(req));
    } catch (error) {
      return res.apiError(error.severity ? 'Không thể tải hạng tuần.' : error.message, 'WEEKLY_RANK_FAILED', status);
    }
  };
}

router.get('/', operation(req => weeklyRank.getBoard(req.user.id), 500));
router.get('/home', operation(req => weeklyRank.getHome(req.user.id), 500));
router.post('/seen', operation(req => weeklyRank.markSeen(req.user.id), 500));

module.exports = router;
