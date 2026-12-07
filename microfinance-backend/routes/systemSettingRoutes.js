const express = require('express');
const { body } = require('express-validator');
const controller = require('../controllers/systemSettingController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const validate = require('../middleware/validateMiddleware');

const router = express.Router();
router.use(authenticate);
router.get('/', controller.getSettings);
router.patch('/', authorize('admin'), [
  body('institutionName').isString().trim().isLength({ min: 2, max: 120 }),
  body('currency').isIn(['USD', 'KHR']),
  body('notifications').isBoolean()
], validate, controller.updateSettings);

module.exports = router;
