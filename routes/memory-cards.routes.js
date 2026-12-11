const express = require('express');
const memory = require('../services/memory-cards.service');
const { authenticate } = require('../middlewares/auth.middleware');

const router = express.Router();
router.use(authenticate);

function memoryOperation(errorCode, required, optional, operation) {
  return async (req, res) => {
    try {
      const body = req.body === undefined ? {} : req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)
        || required.some(key => !Object.hasOwn(body, key))
        || Object.keys(body).some(key => !required.includes(key) && !optional.includes(key))) {
        return res.apiError('Dữ liệu Lật Thẻ không hợp lệ hoặc có trường không được hỗ trợ.', errorCode, 400);
      }
      return res.apiSuccess(await operation(req.user.id, body));
    } catch (error) {
      const message = error.severity ? 'Không thể xử lý ván Lật Thẻ.' : error.message;
      return res.apiError(message, errorCode, error.status ?? 400);
    }
  };
}

router.get('/options', memoryOperation('MEMORY_OPTIONS_FAILED', [], [], userId => memory.getOptions(userId)));
router.post('/start', memoryOperation('MEMORY_START_FAILED', ['pair_count'], ['subject_id'],
  (userId, body) => memory.startGame(userId, body)));
router.post('/flip', memoryOperation('MEMORY_FLIP_FAILED', ['game_id', 'first', 'second'], [],
  (userId, body) => memory.flipPair(userId, body)));
router.post('/finish', memoryOperation('MEMORY_FINISH_FAILED', ['game_id'], [],
  (userId, body) => memory.finishGame(userId, body)));

module.exports = router;
