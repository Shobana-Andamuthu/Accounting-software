const { body, validationResult } = require('express-validator');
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

const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const createCustomerValidator = [
  body('name')
    .trim()
    .notEmpty().withMessage('Customer name is required')
    .isLength({ min: 2, max: 150 }).withMessage('Customer name must be 2 to 150 characters'),

  body('phone')
    .trim()
    .notEmpty().withMessage('Phone number is required')
    .matches(/^\+?[\d\s\-().]{7,20}$/).withMessage('Please provide a valid phone number'),

  body('email')
    .optional({ values: 'falsy' })
    .trim()
    .isEmail().withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('gstin')
    .optional({ values: 'falsy' })
    .trim()
    .toUpperCase()
    .matches(gstinRegex).withMessage('Please provide a valid 15-character GSTIN (e.g. 29ABCDE1234F1Z5)'),

  body('creditLimit')
    .optional()
    .isFloat({ min: 0 }).withMessage('Credit limit must be 0 or greater'),

  body('openingBalance')
    .optional()
    .isFloat({ min: 0 }).withMessage('Opening balance must be 0 or greater'),

  body('balanceType')
    .optional()
    .isIn(['receivable', 'payable']).withMessage('Balance type must be receivable or payable'),

  body('paymentTermsDays')
    .optional()
    .isInt({ min: 0 }).withMessage('Payment terms must be 0 or greater'),

  body('company').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid company identifier'),
  body('ledgerAccount').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid ledger account identifier'),
  body('defaultTax').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid tax identifier'),

  handleValidationErrors,
];

const updateCustomerValidator = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 150 }).withMessage('Customer name must be 2 to 150 characters'),

  body('phone')
    .optional()
    .trim()
    .matches(/^\+?[\d\s\-().]{7,20}$/).withMessage('Please provide a valid phone number'),

  body('email')
    .optional({ values: 'falsy' })
    .trim()
    .isEmail().withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('gstin')
    .optional({ values: 'falsy' })
    .trim()
    .toUpperCase()
    .matches(gstinRegex).withMessage('Please provide a valid 15-character GSTIN'),

  body('creditLimit')
    .optional()
    .isFloat({ min: 0 }).withMessage('Credit limit must be 0 or greater'),

  body('openingBalance')
    .optional()
    .isFloat({ min: 0 }).withMessage('Opening balance must be 0 or greater'),

  body('balanceType')
    .optional()
    .isIn(['receivable', 'payable']).withMessage('Balance type must be receivable or payable'),

  body('paymentTermsDays')
    .optional()
    .isInt({ min: 0 }).withMessage('Payment terms must be 0 or greater'),

  body('company').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid company identifier'),
  body('ledgerAccount').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid ledger account identifier'),
  body('defaultTax').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid tax identifier'),

  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be a boolean'),

  handleValidationErrors,
];

module.exports = {
  createCustomerValidator,
  updateCustomerValidator,
};

