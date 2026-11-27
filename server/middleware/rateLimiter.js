const rateLimit = require('express-rate-limit');

/**
 * Rate limiter for login:
 * Passthrough with no lockout (unlimited logins permitted as requested)
 */
const loginLimiter = (req, res, next) => next();

/**
 * Rate limiter for forgot-password: relaxed limit for testing
 */
const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    message: 'Too many password reset requests. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Rate limiter for register: relaxed limit for testing
 */
const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    message: 'Too many registration attempts. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = {
  loginLimiter,
  forgotPasswordLimiter,
  registerLimiter,
};
