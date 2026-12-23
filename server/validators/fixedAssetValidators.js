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

const categoryValidator = [
  body('code').trim().notEmpty().withMessage('Category code is required'),
  body('name').trim().notEmpty().withMessage('Category name is required'),
  body('defaultDepreciationMethod').optional().isIn(['SLM', 'WDV', 'None']).withMessage('Method must be SLM, WDV, or None'),
  body('defaultUsefulLifeYears').optional().isFloat({ min: 0, max: 100 }).withMessage('Useful life must be 0–100 years'),
  body('defaultDepreciationRatePct').optional().isFloat({ min: 0, max: 100 }).withMessage('Depreciation rate must be 0–100%'),
  optionalMongoId('assetAccount'),
  optionalMongoId('accumulatedDepAccount'),
  optionalMongoId('depExpenseAccount'),
  optionalMongoId('disposalGainLossAccount'),
  handleValidationErrors,
];

const assetCreateValidator = [
  body('name').trim().notEmpty().withMessage('Asset name is required'),
  body('category').notEmpty().withMessage('Asset category is required').isMongoId().withMessage('Invalid category identifier'),
  body('purchaseCost').notEmpty().withMessage('Purchase cost is required').isFloat({ min: 0.01 }).withMessage('Purchase cost must be > 0'),
  body('purchaseDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid purchase date'),
  body('residualValue').optional().isFloat({ min: 0 }).withMessage('Residual value cannot be negative'),
  body('usefulLifeYears').optional().isFloat({ min: 0, max: 100 }).withMessage('Useful life must be 0–100 years'),
  body('depreciationMethod').optional().isIn(['SLM', 'WDV', 'None']).withMessage('Method must be SLM, WDV, or None'),
  body('depreciationRatePct').optional().isFloat({ min: 0, max: 100 }).withMessage('Depreciation rate must be 0–100%'),
  body('proratePolicy').optional().isIn(['actual_days', 'full_month', 'full_year']).withMessage('Invalid prorate policy'),
  optionalMongoId('supplier'),
  optionalMongoId('assignedEmployee'),
  optionalMongoId('linkedPurchaseId'),
  optionalMongoId('assetAccount'),
  optionalMongoId('accumulatedDepAccount'),
  optionalMongoId('depExpenseAccount'),
  optionalMongoId('disposalGainLossAccount'),
  optionalMongoId('acquisitionBankAccount'),
  handleValidationErrors,
];

const assetUpdateValidator = [
  body('name').optional().trim().notEmpty().withMessage('Asset name cannot be empty'),
  body('purchaseCost').optional().isFloat({ min: 0.01 }).withMessage('Purchase cost must be > 0'),
  body('residualValue').optional().isFloat({ min: 0 }).withMessage('Residual value cannot be negative'),
  body('usefulLifeYears').optional().isFloat({ min: 0, max: 100 }).withMessage('Useful life must be 0–100 years'),
  body('depreciationMethod').optional().isIn(['SLM', 'WDV', 'None']).withMessage('Invalid depreciation method'),
  body('depreciationRatePct').optional().isFloat({ min: 0, max: 100 }).withMessage('Invalid depreciation rate'),
  body('status').optional().isIn(['Active', 'Under Maintenance', 'Inactive']).withMessage('Invalid status update'),
  optionalMongoId('supplier'),
  optionalMongoId('assignedEmployee'),
  handleValidationErrors,
];

const transferValidator = [
  optionalMongoId('toEmployee'),
  handleValidationErrors,
];

const maintenanceValidator = [
  body('description').trim().notEmpty().withMessage('Maintenance description is required'),
  body('cost').optional().isFloat({ min: 0 }).withMessage('Maintenance cost cannot be negative'),
  handleValidationErrors,
];

const attachmentUploadValidator = [
  body('originalName').trim().notEmpty().withMessage('File name is required'),
  body('mimeType').trim().notEmpty().withMessage('MIME type is required'),
  body('base64Data').trim().notEmpty().withMessage('Document content is required'),
  body('docType').optional().isIn(['invoice', 'warranty', 'image', 'disposal', 'other']).withMessage('Invalid document type'),
  handleValidationErrors,
];

const depreciationCalculateValidator = [
  body('periodType').optional().isIn(['monthly', 'yearly']).withMessage('periodType must be monthly or yearly'),
  optionalMongoId('assetId'),
  handleValidationErrors,
];

const disposalValidator = [
  body('disposalDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid disposal date'),
  body('disposalReason').trim().notEmpty().withMessage('Disposal reason is required'),
  body('disposalProceeds').optional().isFloat({ min: 0 }).withMessage('Disposal proceeds cannot be negative'),
  body('settlementMode').optional().isIn(['bank', 'cash', 'receivable', 'write_off']).withMessage('Invalid settlement mode'),
  optionalMongoId('bankAccount'),
  handleValidationErrors,
];

module.exports = {
  idParamValidator,
  categoryValidator,
  assetCreateValidator,
  assetUpdateValidator,
  transferValidator,
  maintenanceValidator,
  attachmentUploadValidator,
  depreciationCalculateValidator,
  disposalValidator,
};
