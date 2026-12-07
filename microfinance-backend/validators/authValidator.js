const { body } = require('express-validator');

const loginRules = [
  body('identifier').optional().isString().trim(),
  body('email').optional().isEmail().normalizeEmail(),
  body('username').optional().isString().trim(),
  body('password').isString().notEmpty().withMessage('Password is required.')
];

const changePasswordRules = [
  body('currentPassword').isString().notEmpty(),
  body('newPassword').isString().isLength({ min: 12, max: 128 }).withMessage('New password must be at least 12 characters.')
    .matches(/[a-z]/).withMessage('New password must contain a lowercase letter.')
    .matches(/[A-Z]/).withMessage('New password must contain an uppercase letter.')
    .matches(/\d/).withMessage('New password must contain a number.')
];

const forgotPasswordRules = [
  body('email').isEmail().normalizeEmail()
];

const resetPasswordRules = [
  body('token').isHexadecimal().isLength({ min: 64, max: 64 }),
  body('newPassword').isString().isLength({ min: 12, max: 128 })
    .matches(/[a-z]/).matches(/[A-Z]/).matches(/\d/)
];

module.exports = { loginRules, changePasswordRules, forgotPasswordRules, resetPasswordRules };
