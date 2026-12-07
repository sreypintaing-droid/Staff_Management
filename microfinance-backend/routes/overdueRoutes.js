const express = require('express');
const { body } = require('express-validator');
const controller = require('../controllers/overdueController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const validate = require('../middleware/validateMiddleware');

const router = express.Router();
router.use(authenticate, authorize('admin', 'loan_officer', 'finance_staff', 'branch_manager'));
router.get('/summary', controller.overdueSummary);
router.get('/:loanId', controller.getOverdueLoan);
router.post('/:loanId/follow-ups', authorize('admin', 'loan_officer', 'branch_manager'), [
  body('note').isString().trim().isLength({ min: 2, max: 500 })
], validate, controller.addFollowUp);
router.get('/', controller.listOverdue);

module.exports = router;
