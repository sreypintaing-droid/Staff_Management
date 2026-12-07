const express = require('express');
const controller = require('../controllers/dashboardController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();
router.use(authenticate, authorize('admin', 'loan_officer', 'finance_staff', 'branch_manager'));
router.get('/summary', controller.summary);
router.get('/loan-statistics', controller.loanStatistics);
router.get('/payment-statistics', authorize('admin', 'finance_staff', 'branch_manager'), controller.paymentStatistics);
router.get('/monthly-statistics', authorize('admin', 'finance_staff', 'branch_manager'), controller.monthlyStatistics);
router.get('/recent-activities', controller.recentActivities);

module.exports = router;
