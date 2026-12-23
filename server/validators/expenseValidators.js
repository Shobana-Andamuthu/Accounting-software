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

const optionalMongoId = (field) =>
  body(field).optional({ values: 'falsy' }).isMongoId().withMessage(`Invalid ${field} identifier`);

const categoryValidator = [
  body('code').trim().notEmpty().withMessage('Category code is required'),
  body('name').trim().notEmpty().withMessage('Category name is required'),
  optionalMongoId('defaultLedgerAccount'),
  handleValidationErrors,
];

const expenseCreateValidator = [
  body('recordType').optional().isIn(['expense', 'reimbursement']).withMessage('Invalid record type'),
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('category').trim().notEmpty().withMessage('Category is required'),
  optionalMongoId('categoryId'),
  optionalMongoId('expenseAccount'),
  optionalMongoId('employee'),
  optionalMongoId('preferredBankAccountId'),
  body('items').optional().isArray().withMessage('items must be an array'),
  body('items.*.amount').if(body('items').exists()).isFloat({ min: 0.01 }).withMessage('Each item amount must be > 0'),
  handleValidationErrors,
];

const expenseUpdateValidator = [
  body('title').optional().trim().notEmpty().withMessage('Title cannot be empty'),
  body('amount').optional().isFloat({ min: 0.01 }).withMessage('Amount must be > 0'),
  optionalMongoId('categoryId'),
  optionalMongoId('expenseAccount'),
  optionalMongoId('preferredBankAccountId'),
  handleValidationErrors,
];

const rejectValidator = [
  body('rejectionReason').trim().notEmpty().withMessage('Rejection reason is required'),
  handleValidationErrors,
];

const paymentValidator = [
  body('amount').notEmpty().withMessage('Payment amount is required').isFloat({ min: 0.01 }).withMessage('Payment amount must be > 0'),
  optionalMongoId('bankAccountId'),
  handleValidationErrors,
];

const receiptUploadValidator = [
  body('originalName').trim().notEmpty().withMessage('Filename is required'),
  body('mimeType').trim().notEmpty().withMessage('MIME type is required'),
  body('base64Data').notEmpty().withMessage('File content is required'),
  handleValidationErrors,
];

module.exports = {
  categoryValidator,
  expenseCreateValidator,
  expenseUpdateValidator,
  rejectValidator,
  paymentValidator,
  receiptUploadValidator,
};
