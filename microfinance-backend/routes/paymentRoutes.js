const express = require('express');
const { body } = require('express-validator');
const controller = require('../controllers/paymentController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const validate = require('../middleware/validateMiddleware');

const router = express.Router();
router.use(authenticate);
router.get('/loan/:loanId', authorize('admin', 'finance_staff', 'branch_manager'), controller.getLoanPayments);
router.get('/', authorize('admin', 'finance_staff', 'branch_manager'), controller.listPayments);
router.post('/', authorize('admin', 'finance_staff'), [
  body('loanId').isString().trim().notEmpty(),
  body('amountPaid').isDecimal({ decimal_digits: '0,2' }).custom((value) => Number(value) > 0),
  body('paymentDate').isISO8601({ strict: true }),
  body('paymentMethod').isIn(['cash', 'bank_transfer', 'other']),
  body('transactionReference').isString().trim().isLength({ min: 1, max: 120 }),
  body('notes').optional().isString().isLength({ max: 500 })
], validate, controller.createPayment);
router.get('/:id', authorize('admin', 'finance_staff', 'branch_manager'), controller.getPayment);

module.exports = router;
