const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const { successResponse, errorResponse } = require('../utils/response');

/**
 * Seed initial sample customers and their ledger entries if database is empty
 */
const seedInitialCustomers = async (userId) => {
  const count = await Customer.countDocuments();
  if (count > 0) return;

  const demoCustomers = [
    {
      name: 'Sunrise Garments Pvt Ltd',
      email: 'accounts@sunrisegarments.com',
      phone: '+91 98401 23456',
      gstin: '33AAACS1234E1Z8',
      billingAddress: {
        street: '45, Industrial Estate, Guindy',
        city: 'Chennai',
        state: 'Tamil Nadu',
        pincode: '600032',
      },
      creditLimit: 500000,
      openingBalance: 65000,
      balanceType: 'receivable',
      isActive: true,
      notes: 'Leading textile export client. 30 days payment terms.',
      createdBy: userId,
    },
    {
      name: 'Apex Textile Exports',
      email: 'finance@apextextiles.in',
      phone: '+91 98422 34567',
      gstin: '33AABCA5678F1ZQ',
      billingAddress: {
        street: '12 Avinashi Road, Peelamedu',
        city: 'Coimbatore',
        state: 'Tamil Nadu',
        pincode: '641004',
      },
      creditLimit: 350000,
      openingBalance: 42000,
      balanceType: 'receivable',
      isActive: true,
      notes: 'Cotton fabric buyer. Prompt payer via NEFT.',
      createdBy: userId,
    },
    {
      name: 'Kaveri Fashion Boutique',
      email: 'orders@kaverifashions.com',
      phone: '+91 98800 45678',
      gstin: '29AACCK9012G1Z2',
      billingAddress: {
        street: '88 Commercial Street',
        city: 'Bangalore',
        state: 'Karnataka',
        pincode: '560001',
      },
      creditLimit: 200000,
      openingBalance: 28500,
      balanceType: 'receivable',
      isActive: true,
      notes: 'Retail designer outlet. Weekly delivery cycle.',
      createdBy: userId,
    },
    {
      name: 'Madurai Handlooms & Silks',
      email: 'maduraihandlooms@gmail.com',
      phone: '+91 94433 56789',
      gstin: '33AADCM3456H1Z1',
      billingAddress: {
        street: '102 South Masi Street',
        city: 'Madurai',
        state: 'Tamil Nadu',
        pincode: '625001',
      },
      creditLimit: 150000,
      openingBalance: 15000,
      balanceType: 'receivable',
      isActive: true,
      notes: 'Traditional saree showroom. Bi-weekly settlement.',
      createdBy: userId,
    },
  ];

  const created = await Customer.insertMany(demoCustomers);

  // Seed sample ledger entries for the first customer (Sunrise Garments)
  const firstCustomer = created[0];
  if (firstCustomer) {
    const sampleLedgers = [
      {
        customer: firstCustomer._id,
        date: new Date('2026-10-01'),
        voucherType: 'Opening Balance',
        voucherNo: 'OP-BAL-001',
        particulars: 'Opening Balance b/f as of 01-10-2026',
        debit: 65000,
        credit: 0,
        paymentMode: 'None',
        createdBy: userId,
      },
      {
        customer: firstCustomer._id,
        date: new Date('2026-10-15'),
        voucherType: 'Sales Invoice',
        voucherNo: 'INV/26-27/0045',
        particulars: 'Sold Cotton Fabric Grade-A 50 rolls',
        debit: 45000,
        credit: 0,
        paymentMode: 'None',
        createdBy: userId,
      },
      {
        customer: firstCustomer._id,
        date: new Date('2026-10-28'),
        voucherType: 'Payment Received',
        voucherNo: 'RCPT-102',
        particulars: 'Payment received via HDFC NEFT Ref: N3012984',
        debit: 0,
        credit: 50000,
        paymentMode: 'Bank Transfer (NEFT/RTGS)',
        createdBy: userId,
      },
      {
        customer: firstCustomer._id,
        date: new Date('2026-11-10'),
        voucherType: 'Sales Invoice',
        voucherNo: 'INV/26-27/0089',
        particulars: 'Sold Packaging Boxes & Brass Zippers',
        debit: 28500,
        credit: 0,
        paymentMode: 'None',
        createdBy: userId,
      },
      {
        customer: firstCustomer._id,
        date: new Date('2026-11-20'),
        voucherType: 'Payment Received',
        voucherNo: 'RCPT-144',
        particulars: 'Payment received via Corporate UPI / QR',
        debit: 0,
        credit: 25000,
        paymentMode: 'UPI / QR',
        createdBy: userId,
      },
    ];

    await CustomerLedger.insertMany(sampleLedgers);
  }
};

/**
 * GET /api/customers
 * List customers with search, status filter, pagination, and summary stats.
 */
const getCustomers = async (req, res, next) => {
  try {
    // Seed initial demo customers if empty
    await seedInitialCustomers(req.user._id);

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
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
        { 'billingAddress.state': regex },
      ];
    }

    const [customers, total, activeCount, receivableAgg] = await Promise.all([
      Customer.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('createdBy', 'name email'),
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
 * GET /api/customers/:id/ledger
 * Returns complete statement of accounts and ledger entries with running balance
 */
const getCustomerLedger = async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      return errorResponse(res, 404, 'Customer not found.');
    }

    // Retrieve ledger entries ordered chronologically
    let entries = await CustomerLedger.find({ customer: customer._id }).sort({
      date: 1,
      createdAt: 1,
    });

    // If no ledger entries exist, initialize with Opening Balance entry
    if (entries.length === 0 && customer.openingBalance > 0) {
      const isRec = customer.balanceType === 'receivable';
      const initialEntry = await CustomerLedger.create({
        customer: customer._id,
        date: customer.createdAt || new Date(),
        voucherType: 'Opening Balance',
        voucherNo: 'OP-BAL',
        particulars: `Opening balance b/f (${isRec ? 'Receivable' : 'Payable'})`,
        debit: isRec ? customer.openingBalance : 0,
        credit: isRec ? 0 : customer.openingBalance,
        paymentMode: 'None',
        createdBy: req.user._id,
      });
      entries = [initialEntry];
    }

    // Calculate cumulative running balance
    let runningBalance = 0;
    let totalDebit = 0;
    let totalCredit = 0;

    const calculatedEntries = entries.map((entry) => {
      totalDebit += entry.debit || 0;
      totalCredit += entry.credit || 0;

      // For customer (debtor): Debit increases receivable (+), Credit decreases receivable (-)
      runningBalance += (entry.debit || 0) - (entry.credit || 0);

      return {
        _id: entry._id,
        date: entry.date,
        voucherType: entry.voucherType,
        voucherNo: entry.voucherNo,
        particulars: entry.particulars,
        debit: entry.debit,
        credit: entry.credit,
        paymentMode: entry.paymentMode,
        reference: entry.reference,
        notes: entry.notes,
        runningBalance: Math.abs(runningBalance),
        balanceType: runningBalance >= 0 ? 'Dr' : 'Cr',
      };
    });

    const netClosingBalance = Math.abs(runningBalance);
    const closingBalanceType = runningBalance >= 0 ? 'Dr' : 'Cr';
    const creditLimit = customer.creditLimit || 0;
    const availableCredit = Math.max(0, creditLimit - (runningBalance > 0 ? runningBalance : 0));

    return successResponse(res, 200, 'Customer ledger statement retrieved successfully.', {
      customer: {
        _id: customer._id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        gstin: customer.gstin,
        billingAddress: customer.billingAddress,
        creditLimit: customer.creditLimit,
        openingBalance: customer.openingBalance,
        balanceType: customer.balanceType,
      },
      summary: {
        totalDebit,
        totalCredit,
        netClosingBalance,
        closingBalanceType,
        creditLimit,
        availableCredit,
        creditUsagePct:
          creditLimit > 0
            ? Math.min(100, Math.round(((runningBalance > 0 ? runningBalance : 0) / creditLimit) * 100))
            : 0,
      },
      ledger: calculatedEntries,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/customers/:id/ledger
 * Record a new voucher entry (Sales Invoice, Payment Received, Credit Note) into customer ledger
 */
const addCustomerLedgerEntry = async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      return errorResponse(res, 404, 'Customer not found.');
    }

    const {
      date,
      voucherType,
      voucherNo,
      particulars,
      debit,
      credit,
      paymentMode,
      reference,
      notes,
    } = req.body;

    const entry = await CustomerLedger.create({
      customer: customer._id,
      date: date || new Date(),
      voucherType: voucherType || 'Payment Received',
      voucherNo: voucherNo || `VCH-${Date.now().toString().slice(-4)}`,
      particulars: particulars || '',
      debit: Number(debit || 0),
      credit: Number(credit || 0),
      paymentMode: paymentMode || 'None',
      reference: reference || '',
      notes: notes || '',
      createdBy: req.user._id,
    });

    return successResponse(res, 201, 'Ledger entry posted successfully.', { entry });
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
      isActive,
      notes,
    } = req.body;

    const customer = await Customer.create({
      name,
      email: email || '',
      phone,
      gstin: gstin ? gstin.toUpperCase() : '',
      billingAddress: billingAddress || {},
      creditLimit: creditLimit ? Number(creditLimit) : 0,
      openingBalance: openingBalance ? Number(openingBalance) : 0,
      balanceType: balanceType || 'receivable',
      isActive: isActive !== undefined ? isActive : true,
      notes: notes || '',
      createdBy: req.user._id,
    });

    // Create initial ledger opening balance if openingBalance > 0
    if (customer.openingBalance > 0) {
      const isRec = customer.balanceType === 'receivable';
      await CustomerLedger.create({
        customer: customer._id,
        date: new Date(),
        voucherType: 'Opening Balance',
        voucherNo: 'OP-BAL',
        particulars: `Opening balance b/f (${isRec ? 'Receivable' : 'Payable'})`,
        debit: isRec ? customer.openingBalance : 0,
        credit: isRec ? 0 : customer.openingBalance,
        paymentMode: 'None',
        createdBy: req.user._id,
      });
    }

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
      'isActive',
      'notes',
    ];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (updates.gstin) {
      updates.gstin = updates.gstin.toUpperCase();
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

    // Clean up associated ledger entries
    await CustomerLedger.deleteMany({ customer: req.params.id });

    return successResponse(res, 200, 'Customer deleted successfully.');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCustomers,
  getCustomerById,
  getCustomerLedger,
  addCustomerLedgerEntry,
  createCustomer,
  updateCustomer,
  deleteCustomer,
};
