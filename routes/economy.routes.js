// API Xu và EXP: hạn mức tuần, lịch sử giao dịch, nhiệm vụ ngày, quà tân thủ, quà xem hướng dẫn.

const express = require('express');
const router = express.Router();
const economy = require('../services/economy.service');
const quests = require('../services/quest.service');
const { authenticate } = require('../middlewares/auth.middleware');

router.get('/repeat-exp-quota', authenticate, async (req, res) => {
  try {
    return res.apiSuccess(await economy.getRepeatExperienceQuota(req.user.id));
  } catch (error) {
    return res.apiError(error, 'FETCH_EXP_QUOTA_FAILED', 500);
  }
});

router.get('/transactions', authenticate, async (req, res) => {
  try {
    return res.apiSuccess(await economy.getTransactionHistory(req.user.id, req.query.limit));
  } catch (error) {
    return res.apiError(error, 'FETCH_TRANSACTIONS_FAILED', 500);
  }
});

router.get('/quests-status', authenticate, async (req, res) => {
  try {
    return res.apiSuccess(await quests.getStatus(req.user.id));
  } catch (error) {
    return res.apiError(error, 'FETCH_QUESTS_STATUS_FAILED', 500);
  }
});

router.post('/claim-quest', authenticate, async (req, res) => {
  try {
    return res.apiSuccess(await quests.award(req.user.id, req.body?.quest_code));
  } catch (error) {
    return res.apiError(error, 'CLAIM_QUEST_FAILED', 400);
  }
});

router.post('/onboarding-gift', authenticate, async (req, res) => {
  try {
    return res.apiSuccess(await quests.awardOnboarding(req.user.id));
  } catch (error) {
    return res.apiError(error, 'ONBOARDING_GIFT_FAILED', 400);
  }
});

router.post('/tour-reward', authenticate, async (req, res) => {
  try {
    return res.apiSuccess(await quests.awardTour(req.user.id));
  } catch (error) {
    return res.apiError(error, 'TOUR_REWARD_FAILED', 400);
  }
});

module.exports = router;
