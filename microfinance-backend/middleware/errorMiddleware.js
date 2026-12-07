function notFound(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.status = 404;
  next(error);
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  let status = error.status || error.statusCode || 500;
  let message = error.message || 'Internal server error.';
  let errors;

  if (error.name === 'ValidationError') {
    status = 422;
    errors = Object.values(error.errors).map((item) => ({ field: item.path, message: item.message }));
    message = 'Validation failed.';
  } else if (error.name === 'CastError') {
    status = 400;
    message = 'Invalid resource identifier.';
  } else if (error.code === 11000) {
    status = 409;
    message = 'A record with the supplied unique value already exists.';
  } else if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
    status = 401;
    message = 'Authentication token is invalid or expired.';
  } else if (status >= 500) {
    message = 'Internal server error.';
  }

  if (process.env.NODE_ENV !== 'production' && status >= 500) {
    console.error(error);
  }
  const body = { success: false, message };
  if (errors) body.errors = errors;
  if (error.details) body.errors = error.details;
  return res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
