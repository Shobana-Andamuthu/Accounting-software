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

const idParamValidator = [
  param('id').isMongoId().withMessage('Invalid identifier'),
  handleValidationErrors,
];

const gstinRegex = /^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const panRegex = /^$|^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const tanRegex = /^$|^[A-Z]{4}[0-9]{5}[A-Z]{1}$/;

const companySettingsValidator = [
  body('name').optional().trim().isLength({ min: 2, max: 150 }).withMessage('Company name must be 2–150 characters'),
  body('legalName').optional().trim().isLength({ max: 150 }).withMessage('Legal name max 150 characters'),
  body('gstin')
    .optional({ nullable: true })
    .customSanitizer((v) => String(v || '').trim().toUpperCase())
    .matches(gstinRegex)
    .withMessage('Invalid 15-character GSTIN format'),
  body('pan')
    .optional({ nullable: true })
    .customSanitizer((v) => String(v || '').trim().toUpperCase())
    .matches(panRegex)
    .withMessage('Invalid 10-character PAN format (e.g., ABCDE1234F)'),
  body('tan')
    .optional({ nullable: true })
    .customSanitizer((v) => String(v || '').trim().toUpperCase())
    .matches(tanRegex)
    .withMessage('Invalid 10-character TAN format (e.g., CHEA12345B)'),
  body('email')
    .optional({ nullable: true })
    .custom((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim()))
    .withMessage('Invalid email address'),
  body('phone')
    .optional()
    .trim()
    .matches(/^\+?[\d\s\-().]{7,20}$/)
    .withMessage('Invalid phone number'),
  body('website').optional({ nullable: true }).trim().isLength({ max: 200 }).withMessage('Website URL too long'),
  handleValidationErrors,
];

const logoUploadValidator = [
  body('dataUrl').isString().notEmpty().withMessage('Logo image data is required'),
  body('fileName').optional().isString().isLength({ max: 160 }),
  body('mimeType').optional().isString(),
  handleValidationErrors,
];

const createFinancialYearValidator = [
  body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Financial year name is required (2–80 characters)'),
  body('code').trim().isLength({ min: 2, max: 30 }).withMessage('Financial year code is required (2–30 characters)'),
  body('startDate').isISO8601().withMessage('Valid start date is required'),
  body('endDate').isISO8601().withMessage('Valid end date is required'),
  handleValidationErrors,
];

const updateFinancialYearValidator = [
  body('name').optional().trim().isLength({ min: 2, max: 80 }).withMessage('Financial year name must be 2–80 characters'),
  body('code').optional().trim().isLength({ min: 2, max: 30 }).withMessage('Code must be 2–30 characters'),
  body('startDate').optional().isISO8601().withMessage('Valid start date is required'),
  body('endDate').optional().isISO8601().withMessage('Valid end date is required'),
  handleValidationErrors,
];

const reopenFinancialYearValidator = [
  body('reason').trim().isLength({ min: 5, max: 500 }).withMessage('A clear reopening reason (min 5 characters) is required'),
  handleValidationErrors,
];

module.exports = {
  idParamValidator,
  companySettingsValidator,
  logoUploadValidator,
  createFinancialYearValidator,
  updateFinancialYearValidator,
  reopenFinancialYearValidator,
};
