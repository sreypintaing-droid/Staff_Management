const express = require('express');
const { body } = require('express-validator');
const controller = require('../controllers/branchController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const validate = require('../middleware/validateMiddleware');

const router = express.Router();
router.use(authenticate);
router.get('/', authorize('admin', 'branch_manager'), controller.listBranches);
router.post('/', authorize('admin'), [
  body('branchId').isString().trim().matches(/^[a-z0-9][a-z0-9-]{1,39}$/),
  body('name').isString().trim().isLength({ min: 2, max: 120 }),
  body('address').optional().isString().isLength({ max: 500 }),
  body('managerId').optional({ values: 'falsy' }).isString()
], validate, controller.createBranch);
router.put('/:branchId', authorize('admin'), [
  body('name').optional().isString().trim().isLength({ min: 2, max: 120 }),
  body('address').optional().isString().isLength({ max: 500 }),
  body('status').optional().isIn(['active', 'inactive']),
  body('managerId').optional({ values: 'null' }).isString()
], validate, controller.updateBranch);

module.exports = router;
