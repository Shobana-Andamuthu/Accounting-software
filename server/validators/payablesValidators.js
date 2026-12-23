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

const supplierPaymentValidator = [
  body('supplier').notEmpty().withMessage('Supplier is required').isMongoId().withMessage('Invalid supplier identifier'),
  body('amount').notEmpty().withMessage('Payment amount is required').isFloat({ min: 0.01 }).withMessage('Payment amount must be > 0'),
  optionalMongoId('bankAccountId'),
  optionalMongoId('bankAccount'),
  body('allocatedBills').optional().isArray().withMessage('allocatedBills must be an array'),
  body('allocatedBills.*.purchase').if(body('allocatedBills').exists()).isMongoId().withMessage('Invalid purchase bill id'),
  body('allocatedBills.*.amountAllocated')
    .if(body('allocatedBills').exists())
    .isFloat({ min: 0.01 })
    .withMessage('Allocated bill amount must be > 0'),
  handleValidationErrors,
];

const payableFollowUpValidator = (isUpdate = false) => [
  (isUpdate
    ? optionalMongoId('supplier')
    : body('supplier').notEmpty().withMessage('Supplier is required').isMongoId().withMessage('Invalid supplier identifier')),
  optionalMongoId('purchase'),
  body('channel')
    .optional()
    .isIn(['Phone Call', 'Email', 'WhatsApp', 'SMS', 'Bank Advice', 'Internal Note'])
    .withMessage('Invalid channel'),
  body('status')
    .optional()
    .isIn(['Scheduled', 'Reminded', 'Promised', 'Completed', 'Escalated', 'Cancelled'])
    .withMessage('Invalid follow-up status'),
  body('priority').optional().isIn(['Low', 'Medium', 'High', 'Urgent']).withMessage('Invalid priority'),
  body('plannedAmount').optional().isFloat({ min: 0 }).withMessage('Planned amount cannot be negative'),
  handleValidationErrors,
];

module.exports = {
  supplierPaymentValidator,
  payableFollowUpValidator,
};
