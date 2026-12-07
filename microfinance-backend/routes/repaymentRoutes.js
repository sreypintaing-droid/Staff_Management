const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const controller = require('../controllers/repaymentController');

const router = express.Router();
router.use(authenticate, authorize('admin', 'loan_officer', 'finance_staff', 'branch_manager'));
router.get('/overdue', controller.overdue);
router.get('/upcoming', controller.upcoming);
router.get('/', controller.listRepayments);
router.get('/:id', controller.getRepayment);

module.exports = router;
