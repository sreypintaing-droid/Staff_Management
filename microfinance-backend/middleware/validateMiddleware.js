const { validationResult } = require('express-validator');

function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  return res.status(422).json({
    success: false,
    message: 'Validation failed.',
    errors: result.array().map(({ path, msg }) => ({ field: path, message: msg }))
  });
}

module.exports = validate;
