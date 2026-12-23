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

const gstinValidator = (field) =>
  body(field)
    .optional({ values: 'falsy' })
    .matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/)
    .withMessage(`Invalid 15-character ${field} format`);

const manualGstValidator = [
  body('direction').isIn(['output', 'input']).withMessage('Direction must be output or input'),
  body('taxableValue').notEmpty().isFloat({ min: 0 }).withMessage('Taxable value must be >= 0'),
  body('gstRate').optional().isFloat({ min: 0, max: 100 }).withMessage('GST rate must be between 0 and 100'),
  gstinValidator('partyGstin'),
  handleValidationErrors,
];

const itcClassifyValidator = [
  body('itcEligibility')
    .isIn(['eligible', 'ineligible', 'blocked_17_5', 'not_applicable'])
    .withMessage('Invalid ITC eligibility status'),
  handleValidationErrors,
];

const einvoicePrepareValidator = [
  body('saleId').notEmpty().withMessage('Sales Invoice is required').isMongoId().withMessage('Invalid Sales Invoice ID'),
  optionalMongoId('companyId'),
  handleValidationErrors,
];

const ewayPrepareValidator = [
  body('sourceType').optional().isIn(['sale', 'purchase', 'delivery', 'manual']).withMessage('Invalid sourceType'),
  optionalMongoId('sourceId'),
  body('transportMode').optional().isIn(['Road', 'Rail', 'Air', 'Ship']).withMessage('Invalid transport mode'),
  body('approxDistanceKm').optional().isFloat({ min: 1 }).withMessage('Approximate distance must be >= 1 km'),
  handleValidationErrors,
];

const taxConfigRuleValidator = (isUpdate = false) => [
  isUpdate
    ? body('ruleType').optional().isIn(['TDS', 'TCS']).withMessage('Rule type must be TDS or TCS')
    : body('ruleType').isIn(['TDS', 'TCS']).withMessage('Rule type must be TDS or TCS'),
  isUpdate
    ? body('sectionCode').optional().trim().notEmpty().withMessage('Section code cannot be empty')
    : body('sectionCode').trim().notEmpty().withMessage('Section code is required'),
  isUpdate
    ? body('name').optional().trim().notEmpty().withMessage('Rule name cannot be empty')
    : body('name').trim().notEmpty().withMessage('Rule name is required'),
  isUpdate
    ? body('rate').optional().isFloat({ min: 0, max: 100 }).withMessage('Rate must be between 0 and 100%')
    : body('rate').isFloat({ min: 0, max: 100 }).withMessage('Rate must be between 0 and 100%'),
  body('noPanRate').optional().isFloat({ min: 0, max: 100 }).withMessage('No-PAN rate must be between 0 and 100%'),
  body('singleThreshold').optional().isFloat({ min: 0 }).withMessage('Single threshold must be >= 0'),
  body('annualThreshold').optional().isFloat({ min: 0 }).withMessage('Annual threshold must be >= 0'),
  handleValidationErrors,
];

const tdsTcsCreateValidator = [
  body('taxCategory').isIn(['TDS', 'TCS']).withMessage('Tax category must be TDS or TCS'),
  body('ruleId').notEmpty().withMessage('Tax rule section is required').isMongoId().withMessage('Invalid rule ID'),
  body('partyId').notEmpty().withMessage('Party is required').isMongoId().withMessage('Invalid party ID'),
  body('taxableAmount').notEmpty().isFloat({ min: 0.01 }).withMessage('Taxable amount must be > 0'),
  optionalMongoId('sourceId'),
  gstinValidator('partyGstin'),
  body('partyPan')
    .optional({ values: 'falsy' })
    .matches(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/)
    .withMessage('Invalid 10-character PAN format'),
  handleValidationErrors,
];

module.exports = {
  manualGstValidator,
  itcClassifyValidator,
  einvoicePrepareValidator,
  ewayPrepareValidator,
  taxConfigRuleValidator,
  tdsTcsCreateValidator,
};
