const router = require('express').Router();
const { authenticate } = require('../middlewares/auth.middleware');
const collection = require('../services/collection.service');

router.get('/', authenticate, async (req, res) => {
  try {
    return res.apiSuccess(await collection.getCollection(req.user.id));
  } catch (error) {
    return res.apiError(error.message, 'FETCH_COLLECTION_FAILED', 500);
  }
});

module.exports = router;
