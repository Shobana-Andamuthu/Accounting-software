const { errorResponse } = require('../utils/response');

/**
 * Global Express error handler middleware (must have 4 parameters).
 * Catches errors passed via next(err).
 */
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  console.error('[ErrorHandler]', err);

  // Mongoose ValidationError
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return errorResponse(res, 400, 'Validation failed', errors);
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    const message =
      field === 'email' ? 'Email already registered.' : `Duplicate value for ${field}.`;
    return errorResponse(res, 409, message);
  }

  // Mongoose CastError (bad ObjectId)
  if (err.name === 'CastError') {
    return errorResponse(res, 400, `Invalid value for field: ${err.path}`);
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return errorResponse(res, 401, 'Invalid token. Please log in again.');
  }

  if (err.name === 'TokenExpiredError') {
    return errorResponse(res, 401, 'Token has expired. Please log in again.');
  }

  // Default 500
  const statusCode = err.statusCode || err.status || 500;
  const message =
    process.env.NODE_ENV === 'production' ? 'An unexpected error occurred.' : err.message;

  return errorResponse(res, statusCode, message);
};

module.exports = errorHandler;
