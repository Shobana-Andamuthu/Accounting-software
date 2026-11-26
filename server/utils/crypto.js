const crypto = require('crypto');

/**
 * Generate a cryptographically secure random token (32 bytes = 64 hex chars)
 * @returns {string} 64-character hex string
 */
const generateSecureToken = () => {
  return crypto.randomBytes(32).toString('hex');
};

/**
 * Hash a token using SHA-256
 * @param {string} token - The raw token to hash
 * @returns {string} SHA-256 hex digest
 */
const hashToken = (token) => {
  return crypto.createHash('sha256').update(token).digest('hex');
};

module.exports = {
  generateSecureToken,
  hashToken,
};
