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

const bankAccountValidator = (isUpdate = false) => [
  (isUpdate
    ? body('accountName').optional().trim().isLength({ min: 2, max: 120 }).withMessage('Account name must be 2–120 chars')
    : body('accountName').trim().notEmpty().withMessage('Account name is required').isLength({ min: 2, max: 120 })),
  body('accountKind').optional().isIn(['bank', 'cash', 'overdraft']).withMessage('Invalid account kind'),
  body('ifscCode')
    .optional({ values: 'falsy' })
    .trim()
    .toUpperCase()
    .matches(/^$|^[A-Z]{4}0[A-Z0-9]{6}$/)
    .withMessage('Invalid 11-character IFSC code'),
  optionalMongoId('company'),
  optionalMongoId('ledgerAccount'),
  handleValidationErrors,
];

const bankingTxnValidator = [
  body('type')
    .notEmpty()
    .withMessage('Transaction type is required')
    .isIn(['deposit', 'withdrawal', 'transfer', 'receipt', 'payment', 'bank_charge', 'interest'])
    .withMessage('Invalid banking transaction type'),
  body('account').notEmpty().withMessage('Bank account is required').isMongoId().withMessage('Invalid bank account identifier'),
  body('amount').notEmpty().withMessage('Amount is required').isFloat({ min: 0.01 }).withMessage('Amount must be > 0'),
  optionalMongoId('toAccount'),
  optionalMongoId('customer'),
  optionalMongoId('supplier'),
  optionalMongoId('counterAccount'),
  handleValidationErrors,
];

const csvImportValidator = [
  body('bankAccount').notEmpty().withMessage('Bank account is required').isMongoId().withMessage('Invalid bank account identifier'),
  body('csvContent').trim().notEmpty().withMessage('CSV statement content is required'),
  handleValidationErrors,
];

const manualMatchValidator = [
  body('lineId').notEmpty().withMessage('Statement line identifier is required').isMongoId().withMessage('Invalid lineId'),
  body('transactionIds').isArray({ min: 1 }).withMessage('Select at least one ERP transaction to match'),
  body('transactionIds.*').isMongoId().withMessage('Invalid transaction identifier'),
  handleValidationErrors,
];

module.exports = {
  bankAccountValidator,
  bankingTxnValidator,
  csvImportValidator,
  manualMatchValidator,
};

