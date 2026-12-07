const { body } = require('express-validator');

const createLoanRules = [
  body('customerId').isString().trim().notEmpty(),
  body('requestedAmount').isDecimal({ decimal_digits: '0,2' }).custom((value) => Number(value) > 0),
  body('interestRate').isDecimal({ decimal_digits: '0,2' }).custom((value) => Number(value) >= 0 && Number(value) <= 100),
  body('interestMethod').optional().isIn(['flat', 'reducing_balance']),
  body('loanTermMonths').isInt({ min: 1, max: 120 }),
  body('paymentFrequency').isIn(['weekly', 'bi_weekly', 'monthly']),
  body('loanPurpose').isString().trim().isLength({ min: 2, max: 500 }),
  body('notes').optional().isString().isLength({ max: 1000 })
];

module.exports = { createLoanRules };
