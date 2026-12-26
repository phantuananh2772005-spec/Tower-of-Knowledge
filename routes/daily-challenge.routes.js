// API thử thách hằng ngày.

const express = require('express');
const daily = require('../services/daily-challenge.service');
const worldBoss = require('../services/world-boss.service');
const { authenticate } = require('../middlewares/auth.middleware');

const router = express.Router();
router.use(authenticate);

// Khung chung: kiểm đủ trường bắt buộc, không có trường lạ, rồi gọi nghiệp vụ và đổi lỗi thành thông báo.
function dailyOperation(errorCode, required, optional, operation) {
  return async (req, res) => {
    try {
      const body = req.body === undefined ? {} : req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)
        || required.some(key => !Object.hasOwn(body, key))
        || Object.keys(body).some(key => !required.includes(key) && !optional.includes(key))) {
        return res.apiError('Dữ liệu thử thách không hợp lệ hoặc có trường không được hỗ trợ.', errorCode, 400);
      }
      return res.apiSuccess(await operation(req.user.id, body));
    } catch (error) {
      const message = error.severity ? 'Không thể xử lý thử thách hằng ngày.' : error;
      return res.apiError(message, errorCode, error.status ?? 400);
    }
  };
}

router.get('/today', dailyOperation('DAILY_TODAY_FAILED', [], [], userId => daily.getToday(userId)));

router.get('/leaderboard', async (req, res) => {
  try {
    return res.apiSuccess(await daily.getLeaderboard(req.user.id, req.query.date ?? null));
  } catch (error) {
    return res.apiError(error.severity ? 'Không thể tải bảng xếp hạng.' : error, 'DAILY_LEADERBOARD_FAILED', 400);
  }
});

router.post('/start', dailyOperation('DAILY_START_FAILED', ['pack_size'], [],
  (userId, body) => daily.startRun(userId, body.pack_size)));

router.post('/answer', dailyOperation('DAILY_ANSWER_FAILED', ['position'],
  ['selected_option_position', 'submitted_text', 'response'], (userId, body) => daily.answerQuestion(userId, body).then(worldBoss.afterAnswer)));

router.post('/finish', dailyOperation('DAILY_FINISH_FAILED', [], [], userId => daily.finishRun(userId)));

module.exports = router;
