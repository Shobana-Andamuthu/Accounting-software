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

const itemsValidator = [
  body('items').isArray({ min: 1 }).withMessage('At least one product item is required'),
  body('items.*.quantity').optional().isFloat({ min: 0.01 }).withMessage('Item quantity must be greater than 0'),
  body('items.*.rate').optional().isFloat({ min: 0 }).withMessage('Rate must be 0 or greater'),
  body('items.*.discountPct').optional().isFloat({ min: 0, max: 100 }).withMessage('Discount % must be between 0 and 100'),
  body('items.*.gstRate').optional().isFloat({ min: 0, max: 100 }).withMessage('GST % must be between 0 and 100'),
];

const prValidator = (isUpdate = false) => [
  optionalMongoId('company'),
  optionalMongoId('preferredSupplier'),
  body('priority').optional().isIn(['Low', 'Medium', 'High', 'Urgent']).withMessage('Invalid priority'),
  body('status').optional().isIn(['Draft', 'Submitted', 'Approved', 'Rejected', 'Converted']).withMessage('Invalid status'),
  ...(isUpdate
    ? [body('items').optional().isArray({ min: 1 }).withMessage('At least one item is required')]
    : itemsValidator),
  handleValidationErrors,
];

const rfqValidator = (isUpdate = false) => [
  optionalMongoId('company'),
  body('invitedSuppliers').optional().isArray().withMessage('Invited suppliers must be an array'),
  body('status').optional().isIn(['Draft', 'Sent', 'Responses Received', 'Awarded', 'Closed']).withMessage('Invalid RFQ status'),
  ...(isUpdate
    ? [body('items').optional().isArray({ min: 1 }).withMessage('At least one item is required')]
    : itemsValidator),
  handleValidationErrors,
];

const rfqQuoteValidator = [
  body('supplier').notEmpty().withMessage('Supplier is required').isMongoId().withMessage('Invalid supplier identifier'),
  body('deliveryDays').optional().isInt({ min: 0 }).withMessage('Delivery days must be 0 or greater'),
  body('qualityRating').optional().isInt({ min: 1, max: 5 }).withMessage('Quality rating must be 1 to 5'),
  ...itemsValidator,
  handleValidationErrors,
];

const poValidator = (isUpdate = false) => [
  (isUpdate
    ? body('supplier').optional().isMongoId().withMessage('Invalid supplier identifier')
    : body('supplier').notEmpty().withMessage('Supplier is required').isMongoId().withMessage('Invalid supplier identifier')),
  optionalMongoId('company'),
  body('status')
    .optional()
    .isIn(['Draft', 'Pending Approval', 'Approved', 'Sent', 'Partially Received', 'Completed', 'Cancelled'])
    .withMessage('Invalid Purchase Order status'),
  ...(isUpdate
    ? [body('items').optional().isArray({ min: 1 }).withMessage('At least one item is required')]
    : itemsValidator),
  handleValidationErrors,
];

const grnValidator = [
  body('purchaseOrder').notEmpty().withMessage('Purchase Order is required').isMongoId().withMessage('Invalid PO identifier'),
  optionalMongoId('company'),
  ...itemsValidator,
  handleValidationErrors,
];

const billValidator = (isUpdate = false) => [
  (isUpdate
    ? body('supplier').optional().isMongoId().withMessage('Invalid supplier identifier')
    : body('supplier').notEmpty().withMessage('Supplier is required').isMongoId().withMessage('Invalid supplier identifier')),
  optionalMongoId('company'),
  optionalMongoId('linkedPoId'),
  optionalMongoId('linkedGrnId'),
  ...(isUpdate
    ? [body('items').optional().isArray({ min: 1 }).withMessage('At least one item is required')]
    : itemsValidator),
  handleValidationErrors,
];

const supplierPaymentValidator = [
  body('amount').notEmpty().withMessage('Payment amount is required').isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
  optionalMongoId('bankAccountId'),
  handleValidationErrors,
];

const purchaseReturnValidator = [
  body('originalPurchase').notEmpty().withMessage('Original Purchase Bill is required').isMongoId().withMessage('Invalid bill identifier'),
  body('returnReason').trim().notEmpty().withMessage('Return reason is required'),
  body('refundStatus').optional().isIn(['Pending', 'Credited', 'Refunded']).withMessage('Invalid refund status'),
  optionalMongoId('bankAccountId'),
  ...itemsValidator,
  handleValidationErrors,
];

module.exports = {
  prValidator,
  rfqValidator,
  rfqQuoteValidator,
  poValidator,
  grnValidator,
  billValidator,
  supplierPaymentValidator,
  purchaseReturnValidator,
};
