const router = require('express').Router();
const { authenticate } = require('../middlewares/auth.middleware');
const collection = require('../services/collection.service');

router.use(authenticate);

router.get('/', async (req, res) => {
  try {
    return res.apiSuccess(await collection.getCollection(req.user.id));
  } catch (error) {
    return res.apiError(error.message, 'FETCH_COLLECTION_FAILED', 500);
  }
});

router.post('/events/:ref/claim', async (req, res) => {
  try {
    return res.apiSuccess(await collection.claimEvent(req.user.id, req.params.ref));
  } catch (error) {
    return res.apiError(error.message, 'CLAIM_EVENT_FAILED', 400);
  }
});

module.exports = router;
