const { getCookieConfig } = require('../config/constants');
const { generateAccessToken, generateRefreshToken } = require('../utils/jwt');
const { hashToken } = require('../utils/crypto');

/**
 * Returns cookie options with the specified maxAge
 * @param {number} maxAgeMs - Max age in milliseconds
 * @returns {Object} Cookie options
 */
const getCookieOptions = (maxAgeMs) => {
  return {
    ...getCookieConfig(),
    maxAge: maxAgeMs,
  };
};

/**
 * Set both access and refresh token cookies on the response
 * @param {Object} res - Express response object
 * @param {string} accessToken - Signed access token
 * @param {string} refreshToken - Signed refresh token
 */
const setAuthCookies = (res, accessToken, refreshToken) => {
  // Access token: 15 minutes
  res.cookie('accessToken', accessToken, getCookieOptions(15 * 60 * 1000));
  // Refresh token: 7 days
  res.cookie('refreshToken', refreshToken, getCookieOptions(7 * 24 * 60 * 60 * 1000));
};

/**
 * Clear both auth cookies from the response
 * @param {Object} res - Express response object
 */
const clearAuthCookies = (res) => {
  const baseOpts = getCookieConfig();
  res.clearCookie('accessToken', baseOpts);
  res.clearCookie('refreshToken', baseOpts);
};

module.exports = {
  getCookieOptions,
  setAuthCookies,
  clearAuthCookies,
};
