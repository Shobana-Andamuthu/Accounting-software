const { query, validationResult } = require('express-validator');
const { errorResponse } = require('../utils/response');

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return errorResponse(
      res,
      400,
      'Invalid report filter parameters',
      errors.array().map((e) => ({ field: e.path, message: e.msg }))
    );
  }
  next();
};

const reportFilterValidator = [
  query('fromDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid fromDate format'),
  query('toDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid toDate format'),
  query('asOfDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid asOfDate format'),
  query('financialYear').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}$/).withMessage('financialYear must match YYYY-YY'),
  query('accountId').optional({ values: 'falsy' }).custom((v) => v === 'all' || /^[0-9a-fA-F]{24}$/.test(v)).withMessage('Invalid accountId'),
  query('customerId').optional({ values: 'falsy' }).custom((v) => v === 'all' || /^[0-9a-fA-F]{24}$/.test(v)).withMessage('Invalid customerId'),
  query('supplierId').optional({ values: 'falsy' }).custom((v) => v === 'all' || /^[0-9a-fA-F]{24}$/.test(v)).withMessage('Invalid supplierId'),
  handleValidationErrors,
];

const exportValidator = [
  query('reportType')
    .notEmpty()
    .isIn([
      'profit-loss',
      'balance-sheet',
      'cash-flow',
      'trial-balance',
      'general-ledger',
      'day-book',
      'sales-register',
      'customer-sales',
      'product-sales',
      'purchase-register',
      'supplier-purchase',
      'product-purchase',
    ])
    .withMessage('Invalid reportType for export'),
  query('format').optional().isIn(['csv', 'excel', 'xls']).withMessage('Export format must be csv or excel'),
  ...reportFilterValidator,
];

module.exports = {
  reportFilterValidator,
  exportValidator,
};
