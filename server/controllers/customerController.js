const Customer = require('../models/Customer');
const { successResponse, errorResponse } = require('../utils/response');

/**
 * GET /api/customers
 * List customers with search, status filter, pagination, and summary stats.
 */
const getCustomers = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;
    const search = (req.query.search || '').trim();
    const status = req.query.status;

    const filter = {};
    if (status === 'active') filter.isActive = true;
    if (status === 'inactive') filter.isActive = false;

    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { name: regex },
        { phone: regex },
        { email: regex },
        { gstin: regex },
        { 'billingAddress.city': regex },
      ];
    }

    const [customers, total, activeCount, receivableAgg] = await Promise.all([
      Customer.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'createdBy', select: 'name email' },
          { path: 'company', select: 'name companyCode' },
          { path: 'ledgerAccount', select: 'code name' },
          { path: 'defaultTax', select: 'code name rate' },
        ]),
      Customer.countDocuments(filter),
      Customer.countDocuments({ isActive: true }),
      Customer.aggregate([
        { $match: { isActive: true, balanceType: 'receivable' } },
        { $group: { _id: null, total: { $sum: '$openingBalance' } } },
      ]),
    ]);

    const totalCustomers = await Customer.countDocuments({});
    const totalOpeningReceivable = receivableAgg[0]?.total || 0;

    return successResponse(res, 200, 'Customers retrieved successfully.', {
      customers,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
      summary: {
        totalCustomers,
        activeCustomers: activeCount,
        totalOpeningReceivable,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/customers/:id
 */
const getCustomerById = async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.params.id).populate('createdBy', 'name email');
    if (!customer) {
      return errorResponse(res, 404, 'Customer not found.');
    }
    return successResponse(res, 200, 'Customer retrieved successfully.', { customer });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/customers
 */
const createCustomer = async (req, res, next) => {
  try {
    const {
      name,
      email,
      phone,
      gstin,
      billingAddress,
      creditLimit,
      openingBalance,
      balanceType,
      paymentTermsDays,
      company,
      ledgerAccount,
      defaultTax,
      isActive,
      notes,
    } = req.body;

    const createDoc = {
      name,
      email: email || '',
      phone,
      gstin: gstin || '',
      billingAddress: billingAddress || {},
      creditLimit: creditLimit ?? 0,
      openingBalance: openingBalance ?? 0,
      balanceType: balanceType || 'receivable',
      isActive: isActive !== undefined ? isActive : true,
      notes: notes || '',
      createdBy: req.user._id,
    };
    if (paymentTermsDays !== undefined) createDoc.paymentTermsDays = paymentTermsDays;
    if (company) createDoc.company = company;
    if (ledgerAccount) createDoc.ledgerAccount = ledgerAccount;
    if (defaultTax) createDoc.defaultTax = defaultTax;

    const customer = await Customer.create(createDoc);

    return successResponse(res, 201, 'Customer created successfully.', { customer });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/customers/:id
 */
const updateCustomer = async (req, res, next) => {
  try {
    const allowedFields = [
      'name',
      'email',
      'phone',
      'gstin',
      'billingAddress',
      'creditLimit',
      'openingBalance',
      'balanceType',
      'paymentTermsDays',
      'company',
      'ledgerAccount',
      'defaultTax',
      'isActive',
      'notes',
    ];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        if (['company', 'ledgerAccount', 'defaultTax'].includes(field) && req.body[field] === '') {
          updates[field] = null;
        } else {
          updates[field] = req.body[field];
        }
      }
    }

    const customer = await Customer.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!customer) {
      return errorResponse(res, 404, 'Customer not found.');
    }

    return successResponse(res, 200, 'Customer updated successfully.', { customer });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/customers/:id
 */
const deleteCustomer = async (req, res, next) => {
  try {
    const customer = await Customer.findByIdAndDelete(req.params.id);
    if (!customer) {
      return errorResponse(res, 404, 'Customer not found.');
    }
    return successResponse(res, 200, 'Customer deleted successfully.');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
};

