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

const warehouseValidator = (isUpdate = false) => [
  (isUpdate
    ? body('name').optional().trim().isLength({ min: 2, max: 120 }).withMessage('Warehouse name must be 2–120 chars')
    : body('name').trim().notEmpty().withMessage('Warehouse name is required').isLength({ min: 2, max: 120 })),
  (isUpdate
    ? body('code').optional().trim().isLength({ min: 2, max: 20 }).withMessage('Warehouse code must be 2–20 chars')
    : body('code').trim().notEmpty().withMessage('Warehouse code is required').isLength({ min: 2, max: 20 })),
  body('type').optional().isIn(['main', 'branch', 'transit', 'cold_storage', 'bonded']).withMessage('Invalid warehouse type'),
  body('email').optional({ values: 'falsy' }).isEmail().withMessage('Invalid email address'),
  optionalMongoId('company'),
  handleValidationErrors,
];

const stockEntryValidator = [
  body('product').notEmpty().withMessage('Product is required').isMongoId().withMessage('Invalid product identifier'),
  body('warehouse').notEmpty().withMessage('Warehouse is required').isMongoId().withMessage('Invalid warehouse identifier'),
  body('quantity').notEmpty().withMessage('Quantity is required').isFloat({ min: 0.01 }).withMessage('Quantity must be greater than 0'),
  body('movementType').optional().isIn(['inward', 'opening_stock']).withMessage('Invalid entry type'),
  body('minStockLevel').optional().isFloat({ min: 0 }).withMessage('Minimum stock cannot be negative'),
  body('maxStockLevel').optional().isFloat({ min: 0 }).withMessage('Maximum stock cannot be negative'),
  handleValidationErrors,
];

const transferValidator = (isUpdate = false) => [
  (isUpdate
    ? optionalMongoId('fromWarehouse')
    : body('fromWarehouse').notEmpty().withMessage('Source warehouse is required').isMongoId().withMessage('Invalid source warehouse')),
  (isUpdate
    ? optionalMongoId('toWarehouse')
    : body('toWarehouse').notEmpty().withMessage('Destination warehouse is required').isMongoId().withMessage('Invalid destination warehouse')),
  body('status')
    .optional()
    .isIn(['Draft', 'Pending', 'Approved', 'In Transit', 'Partially Received', 'Received', 'Cancelled'])
    .withMessage('Invalid transfer status'),
  ...(isUpdate
    ? [body('items').optional().isArray({ min: 1 }).withMessage('At least one product item is required')]
    : [body('items').isArray({ min: 1 }).withMessage('At least one product item is required')]),
  body('items.*.product').if(body('items').exists()).isMongoId().withMessage('Valid product is required on each item'),
  body('items.*.quantity').if(body('items').exists()).isFloat({ min: 0.01 }).withMessage('Transfer quantity must be greater than 0'),
  handleValidationErrors,
];

const transferReceiveValidator = [
  body('items').isArray({ min: 1 }).withMessage('Specify received items and quantities'),
  body('items.*.quantity').isFloat({ min: 0.01 }).withMessage('Received quantity must be greater than 0'),
  handleValidationErrors,
];

const adjustmentValidator = (isUpdate = false) => [
  (isUpdate
    ? optionalMongoId('warehouse')
    : body('warehouse').notEmpty().withMessage('Warehouse is required').isMongoId().withMessage('Invalid warehouse identifier')),
  body('adjustmentType')
    .optional()
    .isIn(['increase', 'decrease', 'damage_writeoff', 'opening_entry'])
    .withMessage('Invalid adjustment type'),
  body('reason')
    .optional()
    .isIn([
      'Damaged',
      'Lost / Theft',
      'Expired',
      'Stock Correction',
      'Opening Stock',
      'Found / Surplus',
      'Quality Rejection',
      'Other',
    ])
    .withMessage('Invalid adjustment reason'),
  body('status').optional().isIn(['Draft', 'Pending Approval', 'Approved', 'Posted', 'Rejected']).withMessage('Invalid status'),
  ...(isUpdate
    ? [body('items').optional().isArray({ min: 1 }).withMessage('At least one item is required')]
    : [body('items').isArray({ min: 1 }).withMessage('At least one product item is required')]),
  body('items.*.product').if(body('items').exists()).isMongoId().withMessage('Valid product is required on each line'),
  body('items.*.quantity').if(body('items').exists()).isFloat({ min: 0.01 }).withMessage('Adjustment quantity must be > 0'),
  handleValidationErrors,
];

module.exports = {
  warehouseValidator,
  stockEntryValidator,
  transferValidator,
  transferReceiveValidator,
  adjustmentValidator,
};

