const express = require('express');
const controller = require('../controllers/reportController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();
router.use(authenticate, authorize('admin', 'finance_staff', 'branch_manager'));
router.get('/customers', controller.customers);
router.get('/loans', controller.loans);
router.get('/disbursements', controller.disbursements);
router.get('/payments', controller.payments);
router.get('/outstanding', controller.outstanding);
router.get('/overdue', controller.overdue);

module.exports = router;
