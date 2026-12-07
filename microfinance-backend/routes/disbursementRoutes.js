const express = require('express');
const { body } = require('express-validator');
const controller = require('../controllers/disbursementController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const validate = require('../middleware/validateMiddleware');

const router = express.Router();
router.use(authenticate);
router.get('/loan/:loanId', authorize('admin', 'finance_staff', 'branch_manager'), controller.getLoanDisbursement);
router.get('/', authorize('admin', 'finance_staff', 'branch_manager'), controller.listDisbursements);
router.post('/', authorize('admin', 'finance_staff'), [
  body('loanId').isString().trim().notEmpty(),
  body('amount').isDecimal({ decimal_digits: '0,2' }).custom((value) => Number(value) > 0),
  body('disbursementDate').isISO8601({ strict: true }),
  body('disbursementMethod').isIn(['cash', 'bank_transfer', 'other']),
  body('transactionReference').isString().trim().isLength({ min: 1, max: 120 }),
  body('notes').optional().isString().isLength({ max: 500 })
], validate, controller.createDisbursement);
router.get('/:id', authorize('admin', 'finance_staff', 'branch_manager'), controller.getDisbursement);

module.exports = router;
