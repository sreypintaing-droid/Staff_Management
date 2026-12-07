const express = require('express');
const controller = require('../controllers/receiptController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();
router.use(authenticate, authorize('admin', 'finance_staff', 'branch_manager'));
router.get('/:receiptNumber/pdf', controller.getReceiptPdf);
router.get('/:receiptNumber', controller.getReceipt);

module.exports = router;
