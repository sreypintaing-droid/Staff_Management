const express = require('express');
const controller = require('../controllers/loanController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const validate = require('../middleware/validateMiddleware');
const { createLoanRules } = require('../validators/loanValidator');

const router = express.Router();
router.use(authenticate);
router.post('/calculate', authorize('admin', 'loan_officer', 'branch_manager'), controller.calculate);
router.get('/', authorize('admin', 'loan_officer', 'finance_staff', 'branch_manager'), controller.listLoans);
router.post('/', authorize('admin', 'loan_officer'), createLoanRules, validate, controller.createLoan);
router.get('/:id/schedule', authorize('admin', 'loan_officer', 'finance_staff', 'branch_manager'), controller.loanSchedule);
router.patch('/:id/status', authorize('admin', 'branch_manager'), controller.changeLoanStatus);
router.get('/:id', authorize('admin', 'loan_officer', 'finance_staff', 'branch_manager'), controller.getLoan);
router.put('/:id', authorize('admin', 'loan_officer'), controller.updateLoan);

module.exports = router;
