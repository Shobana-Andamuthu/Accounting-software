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
const phoneRegex = /^\+?[\d\s\-().]{7,20}$/;
const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const optionalObjectId = (field) =>
  body(field)
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage(`Invalid ${field} identifier`);

const companyValidator = (isUpdate = false) => [
  (isUpdate ? body('companyCode').optional() : body('companyCode').notEmpty().withMessage('Company code is required'))
    .trim()
    .toUpperCase()
    .isLength({ min: 2, max: 20 }).withMessage('Company code must be 2 to 20 characters'),
  (isUpdate ? body('name').optional() : body('name').notEmpty().withMessage('Company name is required'))
    .trim()
    .isLength({ min: 2, max: 150 }).withMessage('Company name must be 2 to 150 characters'),
  (isUpdate ? body('phone').optional() : body('phone').notEmpty().withMessage('Phone number is required'))
    .trim()
    .matches(phoneRegex).withMessage('Please provide a valid phone number'),
  body('email').optional({ values: 'falsy' }).trim().isEmail().withMessage('Please provide a valid email address'),
  body('gstin').optional({ values: 'falsy' }).trim().toUpperCase().matches(gstinRegex).withMessage('GSTIN must be 15 valid characters'),
  body('pan').optional({ values: 'falsy' }).trim().toUpperCase().matches(panRegex).withMessage('PAN must be 10 valid characters (e.g. ABCDE1234F)'),
  body('isDefault').optional().isBoolean(),
  body('isActive').optional().isBoolean(),
  handleValidationErrors,
];

const accountValidator = (isUpdate = false) => [
  (isUpdate ? body('code').optional() : body('code').notEmpty().withMessage('Account code is required'))
    .trim()
    .toUpperCase()
    .isLength({ min: 2, max: 20 }).withMessage('Account code must be 2 to 20 characters'),
  (isUpdate ? body('name').optional() : body('name').notEmpty().withMessage('Account name is required'))
    .trim()
    .isLength({ min: 2, max: 120 }).withMessage('Account name must be 2 to 120 characters'),
  (isUpdate ? body('accountType').optional() : body('accountType').notEmpty().withMessage('Account type is required'))
    .isIn(['Asset', 'Liability', 'Equity', 'Income', 'Revenue', 'Expense'])
    .withMessage('Account type must be Asset, Liability, Equity, Income, Revenue, or Expense'),
  body('openingBalance').optional().isFloat({ min: 0 }).withMessage('Opening balance must be 0 or greater'),
  body('balanceType').optional().isIn(['debit', 'credit']).withMessage('Balance type must be debit or credit'),
  optionalObjectId('company'),
  optionalObjectId('parentAccount'),
  body('isActive').optional().isBoolean(),
  handleValidationErrors,
];

const supplierValidator = (isUpdate = false) => [
  (isUpdate ? body('supplierCode').optional() : body('supplierCode').notEmpty().withMessage('Supplier code is required'))
    .trim()
    .toUpperCase()
    .isLength({ min: 2, max: 20 }).withMessage('Supplier code must be 2 to 20 characters'),
  (isUpdate ? body('name').optional() : body('name').notEmpty().withMessage('Supplier name is required'))
    .trim()
    .isLength({ min: 2, max: 150 }).withMessage('Supplier name must be 2 to 150 characters'),
  (isUpdate ? body('phone').optional() : body('phone').notEmpty().withMessage('Phone number is required'))
    .trim()
    .matches(phoneRegex).withMessage('Please provide a valid phone number'),
  body('email').optional({ values: 'falsy' }).trim().isEmail().withMessage('Please provide a valid email address'),
  body('gstin').optional({ values: 'falsy' }).trim().toUpperCase().matches(gstinRegex).withMessage('GSTIN must be 15 valid characters'),
  body('pan').optional({ values: 'falsy' }).trim().toUpperCase().matches(panRegex).withMessage('PAN must be 10 valid characters'),
  body('paymentTermsDays').optional().isInt({ min: 0 }).withMessage('Payment terms must be 0 or greater'),
  body('creditLimit').optional().isFloat({ min: 0 }).withMessage('Credit limit must be 0 or greater'),
  body('openingBalance').optional().isFloat({ min: 0 }).withMessage('Opening balance must be 0 or greater'),
  body('balanceType').optional().isIn(['payable', 'receivable']).withMessage('Balance type must be payable or receivable'),
  optionalObjectId('company'),
  optionalObjectId('ledgerAccount'),
  optionalObjectId('defaultTax'),
  body('isActive').optional().isBoolean(),
  handleValidationErrors,
];

const productValidator = (isUpdate = false) => [
  (isUpdate ? body('sku').optional() : body('sku').notEmpty().withMessage('SKU code is required'))
    .trim()
    .toUpperCase()
    .isLength({ min: 2, max: 30 }).withMessage('SKU must be 2 to 30 characters'),
  (isUpdate ? body('name').optional() : body('name').notEmpty().withMessage('Product/Service name is required'))
    .trim()
    .isLength({ min: 2, max: 150 }).withMessage('Name must be 2 to 150 characters'),
  body('itemType').optional().isIn(['goods', 'service']).withMessage('Item type must be goods or service'),
  body('purchasePrice').optional().isFloat({ min: 0 }).withMessage('Purchase price must be 0 or greater'),
  body('sellingPrice').optional().isFloat({ min: 0 }).withMessage('Selling price must be 0 or greater'),
  body('mrp').optional().isFloat({ min: 0 }).withMessage('MRP must be 0 or greater'),
  body('openingStock').optional().isFloat({ min: 0 }).withMessage('Opening stock must be 0 or greater'),
  body('currentStock').optional().isFloat({ min: 0 }).withMessage('Current stock must be 0 or greater'),
  body('reorderLevel').optional().isFloat({ min: 0 }).withMessage('Reorder level must be 0 or greater'),
  body('gstRate').optional().isFloat({ min: 0, max: 100 }).withMessage('GST rate must be between 0 and 100'),
  optionalObjectId('company'),
  optionalObjectId('preferredSupplier'),
  optionalObjectId('tax'),
  optionalObjectId('incomeAccount'),
  optionalObjectId('expenseAccount'),
  body('isActive').optional().isBoolean(),
  handleValidationErrors,
];

const taxValidator = (isUpdate = false) => [
  (isUpdate ? body('code').optional() : body('code').notEmpty().withMessage('Tax code is required'))
    .trim()
    .toUpperCase()
    .isLength({ min: 2, max: 20 }).withMessage('Tax code must be 2 to 20 characters'),
  (isUpdate ? body('name').optional() : body('name').notEmpty().withMessage('Tax name is required'))
    .trim()
    .isLength({ min: 2, max: 100 }).withMessage('Tax name must be 2 to 100 characters'),
  body('taxType').optional().isIn(['GST', 'IGST', 'CESS', 'TDS', 'EXEMPT']).withMessage('Invalid tax type'),
  (isUpdate ? body('rate').optional() : body('rate').notEmpty().withMessage('Tax rate is required'))
    .isFloat({ min: 0, max: 100 }).withMessage('Tax rate must be between 0 and 100'),
  body('scope').optional().isIn(['both', 'sales', 'purchase']).withMessage('Invalid tax scope'),
  optionalObjectId('company'),
  optionalObjectId('outputAccount'),
  optionalObjectId('inputAccount'),
  body('isDefault').optional().isBoolean(),
  body('isActive').optional().isBoolean(),
  handleValidationErrors,
];

const bankValidator = (isUpdate = false) => [
  (isUpdate ? body('accountName').optional() : body('accountName').notEmpty().withMessage('Account name is required'))
    .trim()
    .isLength({ min: 2, max: 120 }).withMessage('Account name must be 2 to 120 characters'),
  body('accountKind').optional().isIn(['bank', 'cash', 'overdraft']).withMessage('Account kind must be bank, cash, or overdraft'),
  body('ifscCode').optional({ values: 'falsy' }).trim().toUpperCase().matches(ifscRegex).withMessage('IFSC code must be 11 valid characters (e.g. HDFC0001234)'),
  body('openingBalance').optional().isFloat().withMessage('Opening balance must be a valid number'),
  body('currentBalance').optional().isFloat().withMessage('Current balance must be a valid number'),
  optionalObjectId('company'),
  optionalObjectId('ledgerAccount'),
  body('isDefault').optional().isBoolean(),
  body('isActive').optional().isBoolean(),
  handleValidationErrors,
];

module.exports = {
  companyValidator,
  accountValidator,
  supplierValidator,
  productValidator,
  taxValidator,
  bankValidator,
};
