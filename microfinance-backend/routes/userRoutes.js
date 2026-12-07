const express = require('express');
const { body } = require('express-validator');
const controller = require('../controllers/userController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const validate = require('../middleware/validateMiddleware');

const router = express.Router();
router.use(authenticate, authorize('admin'));
router.get('/activity-logs', controller.listActivity);
router.get('/', controller.listUsers);
router.post('/', [
  body('fullName').isString().trim().isLength({ min: 2, max: 120 }),
  body('username').isString().trim().isLength({ min: 3, max: 50 }),
  body('email').isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 12, max: 128 }),
  body('role').isIn(['admin', 'loan_officer', 'finance_staff', 'branch_manager']),
  body('branchId').optional({ values: 'falsy' }).isString().trim().isLength({ min: 2, max: 40 }),
  body('phone').optional().isString().isLength({ max: 30 })
], validate, controller.createUser);
router.patch('/:id/status', [body('isActive').isBoolean()], validate, controller.updateStatus);
router.patch('/:id/role', [body('role').isIn(['admin', 'loan_officer', 'finance_staff', 'branch_manager'])], validate, controller.updateRole);
router.patch('/:id/password', [
  body('newPassword').isString().isLength({ min: 12, max: 128 })
    .matches(/[a-z]/).matches(/[A-Z]/).matches(/\d/)
], validate, controller.resetPassword);
router.get('/:id', controller.getUser);
router.put('/:id', [
  body('fullName').optional().isString().trim().isLength({ min: 2, max: 120 }),
  body('username').optional().isString().trim().isLength({ min: 3, max: 50 }),
  body('email').optional().isEmail().normalizeEmail(),
  body('phone').optional().isString().isLength({ max: 30 }),
  body('branchId').optional({ values: 'falsy' }).isString().trim().isLength({ min: 2, max: 40 })
], validate, controller.updateUser);

module.exports = router;
