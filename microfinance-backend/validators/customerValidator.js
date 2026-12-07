const { body } = require('express-validator');

const createCustomerRules = [
  body('fullName').isString().trim().isLength({ min: 2, max: 120 }),
  body('gender').isIn(['Female', 'Male', 'Other']),
  body('dateOfBirth').isISO8601({ strict: true }),
  body('phone').isString().trim().isLength({ min: 5, max: 30 }),
  body('email').optional({ values: 'falsy' }).isEmail().normalizeEmail(),
  body('address').isString().trim().isLength({ min: 3, max: 500 }),
  body('identityNumber').isString().trim().isLength({ min: 3, max: 80 }),
  body('occupation').isString().trim().isLength({ min: 2, max: 120 })
];

const updateCustomerRules = createCustomerRules.map((rule) => rule.optional());

module.exports = { createCustomerRules, updateCustomerRules };
