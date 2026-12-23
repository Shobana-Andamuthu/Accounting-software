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

const optionalMongoId = (field) =>
  body(field).optional({ values: 'falsy' }).isMongoId().withMessage(`Invalid ${field} identifier`);

const idParamValidator = [
  param('id').isMongoId().withMessage('Invalid resource identifier'),
  handleValidationErrors,
];

const costCentreCreateValidator = [
  body('name').trim().notEmpty().withMessage('Cost Centre name is required'),
  body('code').optional({ values: 'falsy' }).trim().isLength({ max: 24 }).withMessage('Code max 24 chars'),
  optionalMongoId('manager'),
  optionalMongoId('parentCostCentre'),
  optionalMongoId('company'),
  body('mappedAccounts').optional().isArray().withMessage('mappedAccounts must be an array'),
  body('mappedAccounts.*').optional().isMongoId().withMessage('Invalid mapped account identifier'),
  handleValidationErrors,
];

const costCentreUpdateValidator = [
  body('name').optional().trim().notEmpty().withMessage('Cost Centre name cannot be empty'),
  optionalMongoId('manager'),
  optionalMongoId('parentCostCentre'),
  optionalMongoId('company'),
  body('mappedAccounts').optional().isArray().withMessage('mappedAccounts must be an array'),
  handleValidationErrors,
];

const budgetCreateValidator = [
  body('name').trim().notEmpty().withMessage('Budget name is required'),
  body('periodType').optional().isIn(['monthly', 'quarterly', 'yearly']).withMessage('periodType must be monthly, quarterly, or yearly'),
  body('financialYear').optional().trim().matches(/^\d{4}-\d{2}$/).withMessage('Financial year must match YYYY-YY (e.g., 2026-27)'),
  optionalMongoId('company'),
  optionalMongoId('costCentre'),
  body('lines').isArray({ min: 1 }).withMessage('At least one budget line item is required'),
  body('lines.*.costCentre').isMongoId().withMessage('Valid Cost Centre is required on every budget line'),
  body('lines.*.account').isMongoId().withMessage('Valid Ledger Account is required on every budget line'),
  body('lines.*.plannedAmount').isFloat({ min: 0.01 }).withMessage('Planned amount on each line must be > 0'),
  handleValidationErrors,
];

const budgetUpdateValidator = [
  body('name').optional().trim().notEmpty().withMessage('Budget name cannot be empty'),
  body('periodType').optional().isIn(['monthly', 'quarterly', 'yearly']).withMessage('Invalid periodType'),
  body('lines').optional().isArray({ min: 1 }).withMessage('At least one budget line item is required'),
  body('lines.*.plannedAmount').if(body('lines').exists()).isFloat({ min: 0.01 }).withMessage('Planned amount must be > 0'),
  handleValidationErrors,
];

const rejectBudgetValidator = [
  body('rejectionReason').trim().notEmpty().withMessage('Rejection reason is required'),
  handleValidationErrors,
];

const reviseBudgetValidator = [
  body('revisionSummary').trim().notEmpty().withMessage('Revision summary is required'),
  body('lines').optional().isArray({ min: 1 }).withMessage('At least one line item is required'),
  handleValidationErrors,
];

module.exports = {
  idParamValidator,
  costCentreCreateValidator,
  costCentreUpdateValidator,
  budgetCreateValidator,
  budgetUpdateValidator,
  rejectBudgetValidator,
  reviseBudgetValidator,
};
