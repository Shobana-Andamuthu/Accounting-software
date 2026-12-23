const { body, param, validationResult } = require('express-validator');
const { errorResponse } = require('../utils/response');

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return errorResponse(
      res,
      400,
      'Validation failed',
      errors.array().map((e) => ({ field: e.path, message: e.msg }))
    );
  }
  next();
};

const idParamValidator = [
  param('id').isMongoId().withMessage('Invalid identifier'),
  handleValidationErrors,
];

const createUserValidator = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Full name must be 2–100 characters'),
  body('email').trim().isEmail().withMessage('Valid email address is required'),
  body('phone').trim().matches(/^\+?[\d\s\-().]{7,20}$/).withMessage('Valid phone number is required'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d]).+$/)
    .withMessage('Password must include uppercase, lowercase, number, and special character'),
  handleValidationErrors,
];

const inviteUserValidator = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Full name must be 2–100 characters'),
  body('email').trim().isEmail().withMessage('Valid email address is required'),
  body('phone').trim().matches(/^\+?[\d\s\-().]{7,20}$/).withMessage('Valid phone number is required'),
  handleValidationErrors,
];

const updateUserValidator = [
  body('name').optional().trim().isLength({ min: 2, max: 100 }).withMessage('Full name must be 2–100 characters'),
  body('phone').optional().trim().matches(/^\+?[\d\s\-().]{7,20}$/).withMessage('Valid phone number is required'),
  handleValidationErrors,
];

const createRoleValidator = [
  body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Role name must be 2–80 characters'),
  body('baseTier').optional().isIn(['admin', 'accountant', 'staff']).withMessage('Base tier must be admin, accountant, or staff'),
  body('permissionKeys').optional().isArray().withMessage('permissionKeys must be an array'),
  handleValidationErrors,
];

const updatePermissionsValidator = [
  body('permissionKeys').isArray().withMessage('permissionKeys array is required'),
  handleValidationErrors,
];

module.exports = {
  idParamValidator,
  createUserValidator,
  inviteUserValidator,
  updateUserValidator,
  createRoleValidator,
  updatePermissionsValidator,
};
