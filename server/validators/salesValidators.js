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

const itemsArrayValidator = (required = true) => [
  required
    ? body('items').isArray({ min: 1 }).withMessage('At least one line item is required')
    : body('items').optional().isArray().withMessage('Items must be an array'),
  body('items.*.quantity').optional().isFloat({ min: 0.01 }).withMessage('Item quantity must be greater than 0'),
  body('items.*.rate').optional().isFloat({ min: 0 }).withMessage('Item rate must be 0 or greater'),
  body('items.*.discountPct').optional().isFloat({ min: 0, max: 100 }).withMessage('Discount % must be between 0 and 100'),
  body('items.*.gstRate').optional().isFloat({ min: 0, max: 100 }).withMessage('GST % must be between 0 and 100'),
];

const enquiryValidator = (isUpdate = false) => [
  (isUpdate
    ? body('customer').optional().isMongoId().withMessage('Valid customer is required')
    : body('customer').notEmpty().withMessage('Customer is required').isMongoId().withMessage('Invalid customer identifier')),
  optionalMongoId('company'),
  body('status').optional().isIn(['New', 'In Progress', 'Quoted', 'Won', 'Lost']).withMessage('Invalid enquiry status'),
  body('priority').optional().isIn(['Low', 'Medium', 'High']).withMessage('Invalid priority'),
  body('source').optional().isIn(['Phone', 'Email', 'Website', 'Walk-in', 'Referral', 'Other']).withMessage('Invalid source'),
  ...itemsArrayValidator(false),
  handleValidationErrors,
];

const quotationValidator = (isUpdate = false) => [
  (isUpdate
    ? body('customer').optional().isMongoId().withMessage('Invalid customer identifier')
    : body('customer').notEmpty().withMessage('Customer is required').isMongoId().withMessage('Invalid customer identifier')),
  optionalMongoId('company'),
  body('quotationStatus')
    .optional()
    .isIn(['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired', 'draft', 'sent', 'accepted', 'rejected', 'expired'])
    .withMessage('Invalid quotation status'),
  ...itemsArrayValidator(!isUpdate),
  handleValidationErrors,
];

const orderValidator = (isUpdate = false) => [
  (isUpdate
    ? body('customer').optional().isMongoId().withMessage('Invalid customer identifier')
    : body('customer').notEmpty().withMessage('Customer is required').isMongoId().withMessage('Invalid customer identifier')),
  optionalMongoId('company'),
  body('status')
    .optional()
    .isIn(['Draft', 'Confirmed', 'Processing', 'Dispatched', 'Invoiced', 'Cancelled'])
    .withMessage('Invalid sales order status'),
  ...itemsArrayValidator(!isUpdate),
  handleValidationErrors,
];

const invoiceValidator = (isUpdate = false) => [
  (isUpdate
    ? body('customer').optional().isMongoId().withMessage('Invalid customer identifier')
    : body('customer').notEmpty().withMessage('Customer is required').isMongoId().withMessage('Invalid customer identifier')),
  optionalMongoId('company'),
  body('status').optional().isIn(['draft', 'issued', 'Draft', 'Issued']).withMessage('Invalid invoice state'),
  ...itemsArrayValidator(!isUpdate),
  handleValidationErrors,
];

const paymentValidator = [
  body('amount').notEmpty().withMessage('Payment amount is required').isFloat({ min: 0.01 }).withMessage('Payment amount must be greater than 0'),
  body('paymentMode').optional().trim().notEmpty().withMessage('Payment mode cannot be empty'),
  optionalMongoId('bankAccount'),
  handleValidationErrors,
];

const salesReturnValidator = [
  body('originalInvoice').notEmpty().withMessage('Original invoice is required').isMongoId().withMessage('Invalid invoice identifier'),
  body('returnReason').trim().notEmpty().withMessage('Return reason is required'),
  body('refundStatus').optional().isIn(['Pending', 'Credited', 'Refunded']).withMessage('Invalid refund status'),
  optionalMongoId('bankAccount'),
  ...itemsArrayValidator(true),
  handleValidationErrors,
];

module.exports = {
  enquiryValidator,
  quotationValidator,
  orderValidator,
  invoiceValidator,
  paymentValidator,
  salesReturnValidator,
};
