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
const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

const validPaymentTerms = [
  'Net 15 Days',
  'Net 30 Days',
  'Net 45 Days',
  'Net 60 Days',
  'Immediate / COD',
  'Advance 100%',
];

const createSupplierValidator = [
  body('name')
    .trim()
    .notEmpty().withMessage('Supplier/Vendor name is required')
    .isLength({ min: 2, max: 150 }).withMessage('Supplier name must be 2 to 150 characters'),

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
    .matches(gstinRegex).withMessage('Please provide a valid 15-character GSTIN (e.g. 33AABCB1234M1Z2)'),

  body('pan')
    .optional({ values: 'falsy' })
    .trim()
    .toUpperCase()
    .matches(panRegex).withMessage('Please provide a valid 10-character PAN (e.g. ABCDE1234F)'),

  body('paymentTerms')
    .optional()
    .isIn(validPaymentTerms).withMessage(`Payment terms must be one of: ${validPaymentTerms.join(', ')}`),

  body('openingBalance')
    .optional()
    .isFloat({ min: 0 }).withMessage('Opening balance must be 0 or greater'),

  body('balanceType')
    .optional()
    .isIn(['payable', 'advance']).withMessage('Balance type must be payable (Cr) or advance (Dr)'),

  handleValidationErrors,
];

const updateSupplierValidator = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 150 }).withMessage('Supplier name must be 2 to 150 characters'),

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

  body('paymentTerms')
    .optional()
    .isIn(validPaymentTerms).withMessage(`Payment terms must be one of: ${validPaymentTerms.join(', ')}`),

  body('openingBalance')
    .optional()
    .isFloat({ min: 0 }).withMessage('Opening balance must be 0 or greater'),

  body('balanceType')
    .optional()
    .isIn(['payable', 'advance']).withMessage('Balance type must be payable (Cr) or advance (Dr)'),

  handleValidationErrors,
];

module.exports = {
  createSupplierValidator,
  updateSupplierValidator,
};
