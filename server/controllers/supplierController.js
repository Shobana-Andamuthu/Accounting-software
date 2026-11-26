const Supplier = require('../models/Supplier');
const SupplierLedger = require('../models/SupplierLedger');
const { successResponse, errorResponse } = require('../utils/response');

/**
 * Seed initial sample suppliers and their ledger entries if collection is empty
 */
const seedInitialSuppliers = async (userId) => {
  const count = await Supplier.countDocuments();
  if (count > 0) return;

  const demoSuppliers = [
    {
      name: 'Bharat Yarn Mills Ltd',
      contactPerson: 'K. R. Natarajan',
      phone: '+91 98422 11223',
      email: 'sales@bharatyarn.com',
      gstin: '33AABCB1234M1Z2',
      pan: 'AABCB1234M',
      address: {
        street: '88 Textile Park Road, Tirupur Bypass',
        city: 'Coimbatore',
        state: 'Tamil Nadu',
        pincode: '641018',
      },
      bankDetails: {
        bankName: 'State Bank of India',
        accountNumber: '30129482910',
        ifscCode: 'SBIN0001234',
        branch: 'Avinashi Road Branch',
        upiId: 'bharatyarn@sbi',
      },
      paymentTerms: 'Net 30 Days',
      openingBalance: 125000,
      balanceType: 'payable',
      notes: 'Primary cotton yarn & combed thread supplier.',
      isActive: true,
      createdBy: userId,
    },
    {
      name: 'Metro Packaging Solutions',
      contactPerson: 'S. Mohanraj',
      phone: '+91 98402 33445',
      email: 'billing@metropack.in',
      gstin: '33AACCM8765N1Z5',
      pan: 'AACCM8765N',
      address: {
        street: '14 SIDCO Industrial Estate, Ambattur',
        city: 'Chennai',
        state: 'Tamil Nadu',
        pincode: '600058',
      },
      bankDetails: {
        bankName: 'HDFC Bank',
        accountNumber: '50200012839401',
        ifscCode: 'HDFC0000123',
        branch: 'Ambattur Industrial Area',
        upiId: 'metropack@hdfcbank',
      },
      paymentTerms: 'Net 15 Days',
      openingBalance: 48000,
      balanceType: 'payable',
      notes: 'Corrugated cartons, inner polybags, and barcode labels.',
      isActive: true,
      createdBy: userId,
    },
    {
      name: 'Rainbow Eco-Dyes & Chemicals',
      contactPerson: 'Dr. Venkatesh Kumar',
      phone: '+91 94432 55667',
      email: 'orders@rainbowdyes.com',
      gstin: '33AAACR4321P1Z9',
      pan: 'AAACR4321P',
      address: {
        street: '25 SIPCOT Chemical Zone, Perundurai',
        city: 'Erode',
        state: 'Tamil Nadu',
        pincode: '638052',
      },
      bankDetails: {
        bankName: 'Canara Bank',
        accountNumber: '110023456789',
        ifscCode: 'CNRB0001122',
        branch: 'Perundurai Main',
        upiId: 'rainbowdyes@cnrb',
      },
      paymentTerms: 'Net 45 Days',
      openingBalance: 92000,
      balanceType: 'payable',
      notes: 'OEKO-TEX certified reactive dyes and textile auxiliaries.',
      isActive: true,
      createdBy: userId,
    },
    {
      name: 'National Logistics & Express Cargo',
      contactPerson: 'Rajesh Sharma',
      phone: '+91 98801 77889',
      email: 'ops@nationallogistics.in',
      gstin: '29AAACN9876Q1Z3',
      pan: 'AAACN9876Q',
      address: {
        street: '42 Peenya Industrial Area, 3rd Phase',
        city: 'Bangalore',
        state: 'Karnataka',
        pincode: '560058',
      },
      bankDetails: {
        bankName: 'ICICI Bank',
        accountNumber: '001105012345',
        ifscCode: 'ICIC0000011',
        branch: 'Peenya Hub',
        upiId: 'nationallogistics@icici',
      },
      paymentTerms: 'Immediate / COD',
      openingBalance: 14500,
      balanceType: 'payable',
      notes: 'Interstate freight forwarding and delivery services.',
      isActive: true,
      createdBy: userId,
    },
  ];

  const created = await Supplier.insertMany(demoSuppliers);

  // Seed sample ledger entries for Bharat Yarn Mills
  const firstSupplier = created[0];
  if (firstSupplier) {
    const sampleLedgers = [
      {
        supplier: firstSupplier._id,
        date: new Date('2026-10-01'),
        voucherType: 'Opening Balance',
        voucherNo: 'OPB-VND-001',
        particulars: 'Opening Balance b/f as of 01-10-2026',
        debit: 0,
        credit: 125000,
        paymentMode: 'None',
        reference: 'Opening Ledger Entry',
        notes: 'Verified against supplier statement dated Sep 30, 2026',
        createdBy: userId,
      },
      {
        supplier: firstSupplier._id,
        date: new Date('2026-10-14'),
        voucherType: 'Purchase Bill',
        voucherNo: 'PB-2026-042',
        particulars: 'Purchased Cotton Yarn 40s Combed - 1,000 kg (Bill #BYM/0842)',
        debit: 0,
        credit: 85000,
        paymentMode: 'None',
        reference: 'BYM/0842',
        notes: 'Inward gate pass #GP-109',
        createdBy: userId,
      },
      {
        supplier: firstSupplier._id,
        date: new Date('2026-10-25'),
        voucherType: 'Payment Made',
        voucherNo: 'PMT-0091',
        particulars: 'Paid via SBI RTGS to vendor A/C (UTR: SBIN20261025091)',
        debit: 100000,
        credit: 0,
        paymentMode: 'Bank Transfer (NEFT/RTGS)',
        reference: 'UTR: SBIN20261025091',
        notes: 'Partial payment against Opening Balance and Bill #BYM/0842',
        createdBy: userId,
      },
      {
        supplier: firstSupplier._id,
        date: new Date('2026-11-08'),
        voucherType: 'Purchase Bill',
        voucherNo: 'PB-2026-089',
        particulars: 'Purchased Viscose Rayon Thread 30s - 400 kg (Bill #BYM/0912)',
        debit: 0,
        credit: 42000,
        paymentMode: 'None',
        reference: 'BYM/0912',
        notes: 'Inward gate pass #GP-144',
        createdBy: userId,
      },
      {
        supplier: firstSupplier._id,
        date: new Date('2026-11-20'),
        voucherType: 'Payment Made',
        voucherNo: 'PMT-0134',
        particulars: 'Paid via Corporate UPI Transfer',
        debit: 30000,
        credit: 0,
        paymentMode: 'UPI / QR',
        reference: 'UPI/6321948190',
        notes: 'Payment towards Bill #BYM/0842 balance',
        createdBy: userId,
      },
    ];

    await SupplierLedger.insertMany(sampleLedgers);
  }
};

/**
 * GET /api/suppliers
 * List suppliers with search, status filter, payment terms filter, pagination, and KPI summary stats.
 */
const getSuppliers = async (req, res, next) => {
  try {
    await seedInitialSuppliers(req.user._id);

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;
    const search = (req.query.search || '').trim();
    const status = req.query.status;
    const terms = req.query.terms;

    const filter = {};
    if (status === 'active') filter.isActive = true;
    if (status === 'inactive') filter.isActive = false;
    if (terms) filter.paymentTerms = terms;

    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { name: regex },
        { phone: regex },
        { email: regex },
        { gstin: regex },
        { contactPerson: regex },
        { 'address.city': regex },
        { 'address.state': regex },
        { 'bankDetails.bankName': regex },
      ];
    }

    const [suppliers, total] = await Promise.all([
      Supplier.find(filter)
        .sort({ name: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Supplier.countDocuments(filter),
    ]);

    // Calculate current net balance for each supplier
    const supplierIds = suppliers.map((s) => s._id);
    const ledgerTotals = await SupplierLedger.aggregate([
      { $match: { supplier: { $in: supplierIds } } },
      {
        $group: {
          _id: '$supplier',
          totalDebit: { $sum: '$debit' },
          totalCredit: { $sum: '$credit' },
        },
      },
    ]);

    const ledgerMap = {};
    ledgerTotals.forEach((item) => {
      ledgerMap[item._id.toString()] = {
        totalDebit: item.totalDebit,
        totalCredit: item.totalCredit,
      };
    });

    const enrichedSuppliers = suppliers.map((s) => {
      const lm = ledgerMap[s._id.toString()];
      let currentBalance = 0;
      let currentBalanceType = 'payable';

      if (lm) {
        // In supplier accounting: Credit increases liability (bills), Debit reduces liability (payments)
        // If there are explicit ledger entries, net balance = totalCredit - totalDebit
        const net = lm.totalCredit - lm.totalDebit;
        if (net >= 0) {
          currentBalance = net;
          currentBalanceType = 'payable'; // Cr
        } else {
          currentBalance = Math.abs(net);
          currentBalanceType = 'advance'; // Dr
        }
      } else {
        // Fallback to opening balance if no ledger entries found
        currentBalance = s.openingBalance || 0;
        currentBalanceType = s.balanceType || 'payable';
      }

      return {
        ...s,
        currentBalance,
        currentBalanceType,
      };
    });

    // Summary statistics across entire supplier base
    const allSuppliers = await Supplier.find({}).lean();
    const allLedgers = await SupplierLedger.aggregate([
      {
        $group: {
          _id: '$supplier',
          totalDebit: { $sum: '$debit' },
          totalCredit: { $sum: '$credit' },
        },
      },
    ]);

    const allLedgerMap = {};
    allLedgers.forEach((item) => {
      allLedgerMap[item._id.toString()] = item.totalCredit - item.totalDebit;
    });

    let totalPayable = 0;
    let totalAdvance = 0;
    let activeCount = 0;
    let gstCount = 0;

    allSuppliers.forEach((s) => {
      if (s.isActive) activeCount++;
      if (s.gstin && s.gstin.trim().length === 15) gstCount++;

      const net = allLedgerMap[s._id.toString()];
      if (net !== undefined) {
        if (net > 0) totalPayable += net;
        else if (net < 0) totalAdvance += Math.abs(net);
      } else {
        if (s.balanceType === 'payable') totalPayable += s.openingBalance || 0;
        else totalAdvance += s.openingBalance || 0;
      }
    });

    return successResponse(res, 200, 'Suppliers retrieved successfully.', {
      suppliers: enrichedSuppliers,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit) || 1,
      },
      stats: {
        totalSuppliers: allSuppliers.length,
        activeSuppliers: activeCount,
        totalPayable: Math.round(totalPayable),
        totalAdvance: Math.round(totalAdvance),
        gstRegistered: gstCount,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/suppliers/:id
 * Get single supplier details
 */
const getSupplierById = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      return errorResponse(res, 404, 'Supplier not found.');
    }

    return successResponse(res, 200, 'Supplier retrieved successfully.', { supplier });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/suppliers/:id/ledger
 * Party statement / Supplier Ledger with Running Balance
 * Cr = Credit (Bills received, liability increased)
 * Dr = Debit (Payments made to vendor, liability decreased)
 */
const getSupplierLedger = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      return errorResponse(res, 404, 'Supplier not found.');
    }

    const { startDate, endDate } = req.query;
    const filter = { supplier: supplier._id };

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    const entries = await SupplierLedger.find(filter)
      .sort({ date: 1, createdAt: 1 })
      .lean();

    // Check if Opening Balance entry exists. If not and supplier has openingBalance, prepend virtual/actual
    const hasOpBal = entries.some((e) => e.voucherType === 'Opening Balance');
    if (!hasOpBal && supplier.openingBalance > 0) {
      const opEntry = {
        _id: 'op-bal-virtual',
        supplier: supplier._id,
        date: supplier.createdAt || new Date('2026-10-01'),
        voucherType: 'Opening Balance',
        voucherNo: 'OPB-001',
        particulars: 'Opening Balance b/f',
        debit: supplier.balanceType === 'advance' ? supplier.openingBalance : 0,
        credit: supplier.balanceType === 'payable' ? supplier.openingBalance : 0,
        paymentMode: 'None',
        reference: 'Initial Balance',
      };
      entries.unshift(opEntry);
    }

    // Calculate chronological running balance
    // For a supplier:
    // Credit (+) = increases what we owe (liability)
    // Debit (-)  = decreases what we owe (payment made to supplier)
    let runningBalance = 0; // Positive = Payable (Cr), Negative = Advance (Dr)
    let totalDebit = 0; // Payments made
    let totalCredit = 0; // Bills received

    const calculatedEntries = entries.map((entry) => {
      const debit = Number(entry.debit || 0);
      const credit = Number(entry.credit || 0);

      totalDebit += debit;
      totalCredit += credit;

      // Net change for this voucher: +Credit -Debit
      runningBalance += (credit - debit);

      const balAmount = Math.abs(runningBalance);
      const balType = runningBalance >= 0 ? 'Cr' : 'Dr';

      return {
        ...entry,
        debit,
        credit,
        runningBalance: balAmount,
        runningBalanceType: balType,
        runningBalanceDisplay: `₹${balAmount.toLocaleString('en-IN')} ${balType}`,
      };
    });

    const netClosingBalance = Math.abs(runningBalance);
    const closingBalanceType = runningBalance >= 0 ? 'payable' : 'advance';

    return successResponse(res, 200, 'Supplier ledger statement retrieved successfully.', {
      supplier: {
        _id: supplier._id,
        name: supplier.name,
        contactPerson: supplier.contactPerson,
        phone: supplier.phone,
        email: supplier.email,
        gstin: supplier.gstin,
        pan: supplier.pan,
        address: supplier.address,
        bankDetails: supplier.bankDetails,
        paymentTerms: supplier.paymentTerms,
        openingBalance: supplier.openingBalance,
        balanceType: supplier.balanceType,
      },
      summary: {
        totalDebit, // Total payments made to supplier
        totalCredit, // Total bills received from supplier
        netClosingBalance,
        closingBalanceType, // 'payable' (Cr) or 'advance' (Dr)
        balanceDisplay: `₹${netClosingBalance.toLocaleString('en-IN')} ${closingBalanceType === 'payable' ? 'Cr (Payable)' : 'Dr (Advance)'}`,
      },
      ledger: calculatedEntries,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/suppliers/:id/ledger
 * Record a new voucher entry (Purchase Bill, Payment Made, Debit Note, Credit Note)
 */
const addSupplierLedgerEntry = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      return errorResponse(res, 404, 'Supplier not found.');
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

    const entry = await SupplierLedger.create({
      supplier: supplier._id,
      date: date || new Date(),
      voucherType: voucherType || 'Payment Made',
      voucherNo: voucherNo || `VCH-VND-${Date.now().toString().slice(-4)}`,
      particulars: particulars || '',
      debit: Number(debit || 0),
      credit: Number(credit || 0),
      paymentMode: paymentMode || 'None',
      reference: reference || '',
      notes: notes || '',
      createdBy: req.user._id,
    });

    return successResponse(res, 201, 'Supplier ledger entry posted successfully.', { entry });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/suppliers
 * Create a new supplier
 */
const createSupplier = async (req, res, next) => {
  try {
    const {
      name,
      contactPerson,
      phone,
      email,
      gstin,
      pan,
      address,
      bankDetails,
      paymentTerms,
      openingBalance,
      balanceType,
      notes,
    } = req.body;

    const supplier = await Supplier.create({
      name,
      contactPerson: contactPerson || '',
      phone,
      email: email || '',
      gstin: gstin || '',
      pan: pan || (gstin && gstin.length >= 12 ? gstin.substring(2, 12) : ''),
      address: address || {},
      bankDetails: bankDetails || {},
      paymentTerms: paymentTerms || 'Net 30 Days',
      openingBalance: Number(openingBalance || 0),
      balanceType: balanceType || 'payable',
      notes: notes || '',
      createdBy: req.user._id,
    });

    // If opening balance > 0, post initial Opening Balance ledger entry
    if (supplier.openingBalance > 0) {
      await SupplierLedger.create({
        supplier: supplier._id,
        date: new Date(),
        voucherType: 'Opening Balance',
        voucherNo: `OPB-${Date.now().toString().slice(-4)}`,
        particulars: `Opening Balance b/f (${supplier.balanceType === 'payable' ? 'Payable Cr' : 'Advance Dr'})`,
        debit: supplier.balanceType === 'advance' ? supplier.openingBalance : 0,
        credit: supplier.balanceType === 'payable' ? supplier.openingBalance : 0,
        paymentMode: 'None',
        reference: 'Initial Balance on Creation',
        createdBy: req.user._id,
      });
    }

    return successResponse(res, 201, 'Supplier created successfully.', { supplier });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/suppliers/:id
 * Update supplier
 */
const updateSupplier = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      return errorResponse(res, 404, 'Supplier not found.');
    }

    const {
      name,
      contactPerson,
      phone,
      email,
      gstin,
      pan,
      address,
      bankDetails,
      paymentTerms,
      openingBalance,
      balanceType,
      isActive,
      notes,
    } = req.body;

    if (name !== undefined) supplier.name = name;
    if (contactPerson !== undefined) supplier.contactPerson = contactPerson;
    if (phone !== undefined) supplier.phone = phone;
    if (email !== undefined) supplier.email = email;
    if (gstin !== undefined) {
      supplier.gstin = gstin;
      if (gstin && gstin.length >= 12 && !pan) {
        supplier.pan = gstin.substring(2, 12);
      }
    }
    if (pan !== undefined) supplier.pan = pan;
    if (address !== undefined) supplier.address = { ...supplier.address.toObject(), ...address };
    if (bankDetails !== undefined) supplier.bankDetails = { ...supplier.bankDetails.toObject(), ...bankDetails };
    if (paymentTerms !== undefined) supplier.paymentTerms = paymentTerms;
    if (openingBalance !== undefined) supplier.openingBalance = Number(openingBalance);
    if (balanceType !== undefined) supplier.balanceType = balanceType;
    if (isActive !== undefined) supplier.isActive = isActive;
    if (notes !== undefined) supplier.notes = notes;

    await supplier.save();

    return successResponse(res, 200, 'Supplier updated successfully.', { supplier });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/suppliers/:id
 * Soft delete or remove supplier and related ledger
 */
const deleteSupplier = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      return errorResponse(res, 404, 'Supplier not found.');
    }

    // Delete associated ledger entries and supplier record
    await SupplierLedger.deleteMany({ supplier: supplier._id });
    await Supplier.findByIdAndDelete(supplier._id);

    return successResponse(res, 200, 'Supplier and associated ledger records deleted successfully.');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  seedInitialSuppliers,
  getSuppliers,
  getSupplierById,
  getSupplierLedger,
  addSupplierLedgerEntry,
  createSupplier,
  updateSupplier,
  deleteSupplier,
};
