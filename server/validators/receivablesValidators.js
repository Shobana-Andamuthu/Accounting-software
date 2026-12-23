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

const collectionValidator = [
  body('customer').notEmpty().withMessage('Customer is required').isMongoId().withMessage('Invalid customer identifier'),
  body('amount').notEmpty().withMessage('Amount is required').isFloat({ min: 0.01 }).withMessage('Amount must be > 0'),
  optionalMongoId('bankAccount'),
  body('allocatedInvoices').optional().isArray().withMessage('allocatedInvoices must be an array'),
  body('allocatedInvoices.*.invoice').if(body('allocatedInvoices').exists()).isMongoId().withMessage('Invalid invoice id'),
  body('allocatedInvoices.*.amountAllocated')
    .if(body('allocatedInvoices').exists())
    .isFloat({ min: 0.01 })
    .withMessage('Allocated amount must be > 0'),
  handleValidationErrors,
];

const followUpValidator = (isUpdate = false) => [
  (isUpdate
    ? optionalMongoId('customer')
    : body('customer').notEmpty().withMessage('Customer is required').isMongoId().withMessage('Invalid customer identifier')),
  optionalMongoId('invoice'),
  body('channel').optional().isIn(['Phone Call', 'Email', 'WhatsApp', 'SMS', 'In-Person', 'Notice']).withMessage('Invalid channel'),
  body('status')
    .optional()
    .isIn(['Scheduled', 'Reminded', 'Promised', 'Completed', 'Escalated', 'Cancelled'])
    .withMessage('Invalid follow-up status'),
  body('priority').optional().isIn(['Low', 'Medium', 'High', 'Urgent']).withMessage('Invalid priority'),
  body('promisedAmount').optional().isFloat({ min: 0 }).withMessage('Promised amount cannot be negative'),
  handleValidationErrors,
];

module.exports = {
  collectionValidator,
  followUpValidator,
};
