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

const journalValidator = (isUpdate = false) => [
  optionalMongoId('company'),
  body('status').optional().isIn(['Draft', 'Posted']).withMessage('Status must be Draft or Posted'),
  ...(isUpdate
    ? [body('lines').optional().isArray({ min: 2 }).withMessage('At least two journal lines are required')]
    : [body('lines').isArray({ min: 2 }).withMessage('At least two journal lines (debit and credit) are required')]),
  body('lines.*.account').if(body('lines').exists()).isMongoId().withMessage('Valid ledger account is required on each line'),
  body('lines.*.debit').optional().isFloat({ min: 0 }).withMessage('Debit must be 0 or greater'),
  body('lines.*.credit').optional().isFloat({ min: 0 }).withMessage('Credit must be 0 or greater'),
  handleValidationErrors,
];

const voucherValidator = (voucherKind, isUpdate = false) => [
  optionalMongoId('company'),
  body('status').optional().isIn(['Draft', 'Posted']).withMessage('Status must be Draft or Posted'),
  (isUpdate
    ? body('amount').optional().isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0')
    : body('amount').notEmpty().withMessage('Amount is required').isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0')),
  (isUpdate
    ? optionalMongoId('bankAccount')
    : body('bankAccount').notEmpty().withMessage('Cash/Bank account is required').isMongoId().withMessage('Invalid bank/cash account identifier')),
  ...(voucherKind === 'contra'
    ? [
        isUpdate
          ? optionalMongoId('toBankAccount')
          : body('toBankAccount').notEmpty().withMessage('Destination Cash/Bank account is required').isMongoId().withMessage('Invalid destination bank/cash identifier'),
        body('contraType').optional().isIn(['cash_to_bank', 'bank_to_cash', 'bank_to_bank']).withMessage('Invalid contra transfer type'),
      ]
    : [
        body('partyType').optional().isIn(['customer', 'supplier', 'other']).withMessage('Invalid party type'),
        optionalMongoId('customer'),
        optionalMongoId('supplier'),
        optionalMongoId('counterAccount'),
      ]),
  handleValidationErrors,
];

const reverseValidator = [
  body('reason').optional().trim().isLength({ max: 400 }).withMessage('Reason must be at most 400 characters'),
  handleValidationErrors,
];

module.exports = {
  journalValidator,
  voucherValidator,
  reverseValidator,
};
