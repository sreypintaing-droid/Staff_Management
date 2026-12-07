const express = require('express');
const controller = require('../controllers/customerController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const validate = require('../middleware/validateMiddleware');
const { createCustomerRules, updateCustomerRules } = require('../validators/customerValidator');

const router = express.Router();
const staff = authorize('admin', 'loan_officer', 'finance_staff', 'branch_manager');
router.use(authenticate);
router.get('/', staff, controller.listCustomers);
router.post('/', authorize('admin', 'loan_officer'), createCustomerRules, validate, controller.createCustomer);
router.get('/:id/loans', staff, controller.customerLoans);
router.get('/:id/payments', authorize('admin', 'finance_staff', 'branch_manager'), controller.customerPayments);
router.get('/:id/credit-history', staff, controller.creditHistory);
router.get('/:id', staff, controller.getCustomer);
router.put('/:id', authorize('admin', 'loan_officer'), updateCustomerRules, validate, controller.updateCustomer);
router.patch('/:id/status', authorize('admin', 'loan_officer'), [
  require('express-validator').body('status').isIn(['active', 'inactive'])
], validate, controller.updateCustomerStatus);

module.exports = router;
