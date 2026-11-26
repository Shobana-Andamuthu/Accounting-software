const Purchase = require('../models/Purchase');
const SupplierPayment = require('../models/SupplierPayment');
const Supplier = require('../models/Supplier');
const SupplierLedger = require('../models/SupplierLedger');
const Product = require('../models/Product');
const Company = require('../models/Company');
const { successResponse, errorResponse } = require('../utils/response');

/**
 * Helper to generate sequential bill numbers
 */
const generateVoucherNumber = async (type = 'bill') => {
  const prefix = type === 'debit_note' ? 'DN-2627-' : 'BILL-2627-';
  const count = await Purchase.countDocuments({ purchaseType: type });
  const seq = (count + 1).toString().padStart(3, '0');
  return `${prefix}${seq}`;
};

/**
 * Seed initial sample purchases, payments, and debit notes
 */
const seedInitialPurchases = async (userId) => {
  const count = await Purchase.countDocuments();
  if (count > 0) return;

  const suppliers = await Supplier.find().limit(4);
  if (!suppliers.length) return;

  const products = await Product.find().limit(5);

  const bharatYarn = suppliers.find((s) => s.name.includes('Bharat')) || suppliers[0];
  const metroPack = suppliers.find((s) => s.name.includes('Metro')) || suppliers[1] || suppliers[0];
  const rainbowDyes = suppliers.find((s) => s.name.includes('Rainbow')) || suppliers[2] || suppliers[0];

  const yarnProduct = products[0] || { _id: null, name: 'Cotton Combed Yarn 40s', sku: 'YRN-40S', hsnSac: '5205' };
  const packProduct = products[1] || { _id: null, name: 'Corrugated Packaging Boxes 5-Ply', sku: 'PKG-BOX-5P', hsnSac: '4819' };
  const dyeProduct = products[2] || { _id: null, name: 'Reactive Blue Eco Dye', sku: 'DYE-BLU-01', hsnSac: '3204' };

  // 1. Purchase Bill #1
  const bill1 = await Purchase.create({
    purchaseType: 'bill',
    billNumber: 'BILL-2627-001',
    vendorInvoiceNo: 'BYM/0842',
    supplier: bharatYarn._id,
    supplierName: bharatYarn.name,
    supplierGstin: bharatYarn.gstin,
    supplierState: bharatYarn.address?.state || 'Tamil Nadu',
    billDate: new Date('2026-10-14'),
    dueDate: new Date('2026-11-13'),
    paymentTerms: 'Net 30 Days',
    isInterstate: false,
    items: [
      {
        product: yarnProduct._id,
        name: yarnProduct.name,
        sku: yarnProduct.sku,
        hsnSac: yarnProduct.hsnSac || '5205',
        quantity: 1000,
        unit: 'kg',
        rate: 85,
        discountPct: 0,
        discountAmount: 0,
        taxableAmount: 85000,
        gstRate: 5,
        cgstAmount: 2125,
        sgstAmount: 2125,
        igstAmount: 0,
        totalTax: 4250,
        total: 89250,
      },
    ],
    subtotal: 85000,
    totalDiscount: 0,
    totalTax: 4250,
    cgstTotal: 2125,
    sgstTotal: 2125,
    igstTotal: 0,
    roundOff: 0,
    grandTotal: 89250,
    paidAmount: 50000,
    balanceAmount: 39250,
    paymentStatus: 'partially_paid',
    status: 'received',
    notes: 'Gate entry #GE-109 verified and stock inwarded.',
    createdBy: userId,
  });

  // 2. Purchase Bill #2
  const bill2 = await Purchase.create({
    purchaseType: 'bill',
    billNumber: 'BILL-2627-002',
    vendorInvoiceNo: 'MPS/2026/194',
    supplier: metroPack._id,
    supplierName: metroPack.name,
    supplierGstin: metroPack.gstin,
    supplierState: metroPack.address?.state || 'Tamil Nadu',
    billDate: new Date('2026-10-28'),
    dueDate: new Date('2026-11-12'),
    paymentTerms: 'Net 15 Days',
    isInterstate: false,
    items: [
      {
        product: packProduct._id,
        name: packProduct.name,
        sku: packProduct.sku,
        hsnSac: packProduct.hsnSac || '4819',
        quantity: 500,
        unit: 'pcs',
        rate: 45,
        discountPct: 2,
        discountAmount: 450,
        taxableAmount: 22050,
        gstRate: 18,
        cgstAmount: 1984.5,
        sgstAmount: 1984.5,
        igstAmount: 0,
        totalTax: 3969,
        total: 26019,
      },
    ],
    subtotal: 22500,
    totalDiscount: 450,
    totalTax: 3969,
    cgstTotal: 1984.5,
    sgstTotal: 1984.5,
    igstTotal: 0,
    roundOff: 0,
    grandTotal: 26019,
    paidAmount: 0,
    balanceAmount: 26019,
    paymentStatus: 'unpaid',
    status: 'received',
    notes: 'Packing material for export shipment batches.',
    createdBy: userId,
  });

  // 3. Purchase Bill #3 (Interstate or full paid)
  const bill3 = await Purchase.create({
    purchaseType: 'bill',
    billNumber: 'BILL-2627-003',
    vendorInvoiceNo: 'RED/431',
    supplier: rainbowDyes._id,
    supplierName: rainbowDyes.name,
    supplierGstin: rainbowDyes.gstin,
    supplierState: rainbowDyes.address?.state || 'Tamil Nadu',
    billDate: new Date('2026-11-04'),
    dueDate: new Date('2026-12-19'),
    paymentTerms: 'Net 45 Days',
    isInterstate: false,
    items: [
      {
        product: dyeProduct._id,
        name: dyeProduct.name,
        sku: dyeProduct.sku,
        hsnSac: dyeProduct.hsnSac || '3204',
        quantity: 150,
        unit: 'kg',
        rate: 240,
        discountPct: 0,
        discountAmount: 0,
        taxableAmount: 36000,
        gstRate: 18,
        cgstAmount: 3240,
        sgstAmount: 3240,
        igstAmount: 0,
        totalTax: 6480,
        total: 42480,
      },
    ],
    subtotal: 36000,
    totalDiscount: 0,
    totalTax: 6480,
    cgstTotal: 3240,
    sgstTotal: 3240,
    igstTotal: 0,
    roundOff: 0,
    grandTotal: 42480,
    paidAmount: 42480,
    balanceAmount: 0,
    paymentStatus: 'paid',
    status: 'received',
    notes: 'High-fastness reactive dyes lot #RD-99.',
    createdBy: userId,
  });

  // 4. Seed Supplier Payments
  await SupplierPayment.create([
    {
      paymentNumber: 'PMT-2627-001',
      supplier: bharatYarn._id,
      supplierName: bharatYarn.name,
      paymentDate: new Date('2026-10-25'),
      amount: 50000,
      paymentMode: 'Bank Transfer (NEFT/RTGS)',
      reference: 'UTR: SBIN20261025091',
      bankAccount: 'HDFC Corporate Bank',
      allocatedInvoices: [
        {
          purchase: bill1._id,
          billNumber: bill1.billNumber,
          amountAllocated: 50000,
        },
      ],
      notes: 'Partial payment towards yarn bill #BILL-2627-001',
      createdBy: userId,
    },
    {
      paymentNumber: 'PMT-2627-002',
      supplier: rainbowDyes._id,
      supplierName: rainbowDyes.name,
      paymentDate: new Date('2026-11-10'),
      amount: 42480,
      paymentMode: 'UPI / QR',
      reference: 'UPI/70192841920',
      bankAccount: 'SBI Current Account',
      allocatedInvoices: [
        {
          purchase: bill3._id,
          billNumber: bill3.billNumber,
          amountAllocated: 42480,
        },
      ],
      notes: 'Full settlement for dye invoice #BILL-2627-003',
      createdBy: userId,
    },
  ]);

  // 5. Seed Purchase Return / Debit Note
  await Purchase.create({
    purchaseType: 'debit_note',
    billNumber: 'DN-2627-001',
    originalPurchase: bill1._id,
    originalBillNumber: bill1.billNumber,
    vendorInvoiceNo: 'BYM/0842',
    supplier: bharatYarn._id,
    supplierName: bharatYarn.name,
    supplierGstin: bharatYarn.gstin,
    supplierState: bharatYarn.address?.state || 'Tamil Nadu',
    billDate: new Date('2026-11-02'),
    returnReason: 'Defective Material',
    items: [
      {
        product: yarnProduct._id,
        name: 'Cotton Combed Yarn 40s (Defective Lots)',
        sku: yarnProduct.sku,
        hsnSac: '5205',
        quantity: 50,
        unit: 'kg',
        rate: 85,
        discountPct: 0,
        discountAmount: 0,
        taxableAmount: 4250,
        gstRate: 5,
        cgstAmount: 106.25,
        sgstAmount: 106.25,
        igstAmount: 0,
        totalTax: 212.5,
        total: 4462.5,
      },
    ],
    subtotal: 4250,
    totalDiscount: 0,
    totalTax: 212.5,
    cgstTotal: 106.25,
    sgstTotal: 106.25,
    igstTotal: 0,
    roundOff: 0.5,
    grandTotal: 4463,
    paidAmount: 0,
    balanceAmount: 4463,
    paymentStatus: 'credited',
    status: 'returned',
    notes: '50 kg returned due to yarn count deviation. Debit note issued.',
    createdBy: userId,
  });
};

/**
 * GET /api/purchases
 * List purchase invoices / bills or debit notes with rich KPI statistics and filters
 */
const getPurchases = async (req, res, next) => {
  try {
    await seedInitialPurchases(req.user._id);

    const type = req.query.type || 'bill'; // 'bill' | 'debit_note'
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const { status, paymentStatus, supplier, search, startDate, endDate } = req.query;

    const filter = { purchaseType: type };

    if (status && status !== 'all') filter.status = status;
    if (paymentStatus && paymentStatus !== 'all') filter.paymentStatus = paymentStatus;
    if (supplier && supplier !== 'all') filter.supplier = supplier;

    if (startDate || endDate) {
      filter.billDate = {};
      if (startDate) filter.billDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.billDate.$lte = end;
      }
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { billNumber: regex },
        { vendorInvoiceNo: regex },
        { supplierName: regex },
        { supplierGstin: regex },
        { 'items.name': regex },
      ];
    }

    const [purchases, total] = await Promise.all([
      Purchase.find(filter)
        .populate('supplier', 'name phone email gstin address bankDetails paymentTerms')
        .sort({ billDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Purchase.countDocuments(filter),
    ]);

    // Calculate system-wide Purchase KPIs
    const allBills = await Purchase.find({ purchaseType: 'bill' }).lean();
    const allDebitNotes = await Purchase.find({ purchaseType: 'debit_note' }).lean();
    const allPayments = await SupplierPayment.find().lean();

    let totalPurchases = 0;
    let totalPaid = 0;
    let totalUnpaid = 0;
    let unpaidBillsCount = 0;

    allBills.forEach((b) => {
      totalPurchases += b.grandTotal || 0;
      totalPaid += b.paidAmount || 0;
      totalUnpaid += b.balanceAmount || 0;
      if (b.paymentStatus === 'unpaid' || b.paymentStatus === 'partially_paid') {
        unpaidBillsCount++;
      }
    });

    let totalDebitNotesAmount = 0;
    allDebitNotes.forEach((dn) => {
      totalDebitNotesAmount += dn.grandTotal || 0;
    });

    let totalPaymentsMade = 0;
    allPayments.forEach((p) => {
      totalPaymentsMade += p.amount || 0;
    });

    return successResponse(res, 200, 'Purchases retrieved successfully.', {
      purchases,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit) || 1,
      },
      stats: {
        totalPurchases: Math.round(totalPurchases),
        totalPaid: Math.round(totalPaid),
        totalUnpaid: Math.round(totalUnpaid),
        unpaidBillsCount,
        totalBillsCount: allBills.length,
        totalDebitNotesAmount: Math.round(totalDebitNotesAmount),
        debitNotesCount: allDebitNotes.length,
        totalPaymentsMade: Math.round(totalPaymentsMade),
        paymentsCount: allPayments.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/purchases/:id
 * Retrieve single purchase bill or debit note
 */
const getPurchaseById = async (req, res, next) => {
  try {
    const purchase = await Purchase.findById(req.params.id)
      .populate('supplier')
      .populate('items.product')
      .populate('originalPurchase');

    if (!purchase) {
      return errorResponse(res, 404, 'Purchase record not found.');
    }

    return successResponse(res, 200, 'Purchase details retrieved.', { purchase });
  } catch (error) {
    next(error);
  }
};

/**
 * Helper to compute tax and totals for line items
 */
const calculatePurchaseTotals = (items, isInterstate = false) => {
  let subtotal = 0;
  let totalDiscount = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  let totalTax = 0;

  const processedItems = items.map((item) => {
    const qty = Number(item.quantity || 1);
    const rate = Number(item.rate || 0);
    const gross = qty * rate;

    const discPct = Number(item.discountPct || 0);
    const discAmt = Number(item.discountAmount || (gross * discPct) / 100);
    const taxable = Math.max(0, gross - discAmt);

    const gstRate = Number(item.gstRate || 0);
    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    if (isInterstate) {
      igst = (taxable * gstRate) / 100;
    } else {
      cgst = (taxable * (gstRate / 2)) / 100;
      sgst = (taxable * (gstRate / 2)) / 100;
    }

    const itemTax = cgst + sgst + igst;
    const itemTotal = taxable + itemTax;

    subtotal += gross;
    totalDiscount += discAmt;
    cgstTotal += cgst;
    sgstTotal += sgst;
    igstTotal += igst;
    totalTax += itemTax;

    return {
      product: item.product || null,
      name: item.name,
      sku: item.sku || '',
      hsnSac: item.hsnSac || '',
      quantity: qty,
      unit: item.unit || 'pcs',
      rate,
      discountPct: discPct,
      discountAmount: Math.round(discAmt * 100) / 100,
      taxableAmount: Math.round(taxable * 100) / 100,
      gstRate,
      cgstAmount: Math.round(cgst * 100) / 100,
      sgstAmount: Math.round(sgst * 100) / 100,
      igstAmount: Math.round(igst * 100) / 100,
      totalTax: Math.round(itemTax * 100) / 100,
      total: Math.round(itemTotal * 100) / 100,
    };
  });

  const rawTotal = subtotal - totalDiscount + totalTax;
  const grandTotal = Math.round(rawTotal);
  const roundOff = Math.round((grandTotal - rawTotal) * 100) / 100;

  return {
    items: processedItems,
    subtotal: Math.round(subtotal * 100) / 100,
    totalDiscount: Math.round(totalDiscount * 100) / 100,
    cgstTotal: Math.round(cgstTotal * 100) / 100,
    sgstTotal: Math.round(sgstTotal * 100) / 100,
    igstTotal: Math.round(igstTotal * 100) / 100,
    totalTax: Math.round(totalTax * 100) / 100,
    roundOff,
    grandTotal,
  };
};

/**
 * POST /api/purchases
 * Create a new Purchase Invoice / Bill
 */
const createPurchase = async (req, res, next) => {
  try {
    const {
      supplierId,
      vendorInvoiceNo,
      billNumber,
      billDate,
      dueDate,
      paymentTerms,
      isInterstate,
      items,
      notes,
      termsConditions,
      status,
    } = req.body;

    if (!supplierId) {
      return errorResponse(res, 400, 'Supplier is required.');
    }

    if (!items || !items.length) {
      return errorResponse(res, 400, 'At least one line item is required.');
    }

    const supplier = await Supplier.findById(supplierId);
    if (!supplier) {
      return errorResponse(res, 404, 'Supplier not found.');
    }

    // Auto-detect interstate if not specified (compare supplier state with company state)
    let interstateFlag = isInterstate;
    if (interstateFlag === undefined) {
      const company = await Company.findOne();
      const compState = company?.address?.state || 'Tamil Nadu';
      interstateFlag = Boolean(supplier.address?.state && supplier.address.state.toLowerCase() !== compState.toLowerCase());
    }

    const computed = calculatePurchaseTotals(items, interstateFlag);
    const finalBillNo = billNumber || (await generateVoucherNumber('bill'));

    const purchase = await Purchase.create({
      purchaseType: 'bill',
      billNumber: finalBillNo,
      vendorInvoiceNo: vendorInvoiceNo || '',
      supplier: supplier._id,
      supplierName: supplier.name,
      supplierGstin: supplier.gstin || '',
      supplierState: supplier.address?.state || 'Tamil Nadu',
      billDate: billDate || new Date(),
      dueDate: dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      paymentTerms: paymentTerms || supplier.paymentTerms || 'Net 30 Days',
      isInterstate: Boolean(interstateFlag),
      items: computed.items,
      subtotal: computed.subtotal,
      totalDiscount: computed.totalDiscount,
      totalTax: computed.totalTax,
      cgstTotal: computed.cgstTotal,
      sgstTotal: computed.sgstTotal,
      igstTotal: computed.igstTotal,
      roundOff: computed.roundOff,
      grandTotal: computed.grandTotal,
      paidAmount: 0,
      balanceAmount: computed.grandTotal,
      paymentStatus: 'unpaid',
      status: status || 'received',
      notes: notes || '',
      termsConditions: termsConditions || '',
      createdBy: req.user._id,
    });

    // If purchase is received:
    // 1. Post to SupplierLedger (Credit = liability increases)
    await SupplierLedger.create({
      supplier: supplier._id,
      date: purchase.billDate,
      voucherType: 'Purchase Bill',
      voucherNo: purchase.billNumber,
      particulars: `Purchase Bill received (Ref: ${purchase.vendorInvoiceNo || purchase.billNumber})`,
      debit: 0,
      credit: purchase.grandTotal,
      paymentMode: 'None',
      reference: purchase.vendorInvoiceNo || purchase.billNumber,
      notes: purchase.notes || 'Inward purchase invoice',
      createdBy: req.user._id,
    });

    // 2. Increase stock in Product collection for inventory items
    for (const item of computed.items) {
      if (item.product) {
        await Product.findByIdAndUpdate(item.product, {
          $inc: { currentStock: item.quantity },
          buyingPrice: item.rate,
        });
      }
    }

    return successResponse(res, 201, 'Purchase invoice created and posted successfully.', {
      purchase,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/purchases/debit-note
 * Create a Purchase Return & Debit Note against a vendor or bill
 */
const createDebitNote = async (req, res, next) => {
  try {
    const {
      supplierId,
      originalPurchaseId,
      originalBillNumber,
      vendorInvoiceNo,
      billNumber,
      billDate,
      returnReason,
      isInterstate,
      items,
      notes,
    } = req.body;

    if (!supplierId) {
      return errorResponse(res, 400, 'Supplier is required.');
    }

    if (!items || !items.length) {
      return errorResponse(res, 400, 'At least one return item is required.');
    }

    const supplier = await Supplier.findById(supplierId);
    if (!supplier) {
      return errorResponse(res, 404, 'Supplier not found.');
    }

    const computed = calculatePurchaseTotals(items, Boolean(isInterstate));
    const finalDebitNo = billNumber || (await generateVoucherNumber('debit_note'));

    const debitNote = await Purchase.create({
      purchaseType: 'debit_note',
      billNumber: finalDebitNo,
      originalPurchase: originalPurchaseId || null,
      originalBillNumber: originalBillNumber || '',
      vendorInvoiceNo: vendorInvoiceNo || '',
      supplier: supplier._id,
      supplierName: supplier.name,
      supplierGstin: supplier.gstin || '',
      supplierState: supplier.address?.state || 'Tamil Nadu',
      billDate: billDate || new Date(),
      returnReason: returnReason || 'Defective Material',
      isInterstate: Boolean(isInterstate),
      items: computed.items,
      subtotal: computed.subtotal,
      totalDiscount: computed.totalDiscount,
      totalTax: computed.totalTax,
      cgstTotal: computed.cgstTotal,
      sgstTotal: computed.sgstTotal,
      igstTotal: computed.igstTotal,
      roundOff: computed.roundOff,
      grandTotal: computed.grandTotal,
      paidAmount: 0,
      balanceAmount: computed.grandTotal,
      paymentStatus: 'credited',
      status: 'returned',
      notes: notes || `Goods return against ${originalBillNumber || 'Purchase Bill'}.`,
      createdBy: req.user._id,
    });

    // 1. Post to SupplierLedger (Debit = liability decreases)
    await SupplierLedger.create({
      supplier: supplier._id,
      date: debitNote.billDate,
      voucherType: 'Debit Note',
      voucherNo: debitNote.billNumber,
      particulars: `Debit Note issued: ${debitNote.returnReason || 'Purchase Return'} (Ref: ${debitNote.originalBillNumber || debitNote.billNumber})`,
      debit: debitNote.grandTotal,
      credit: 0,
      paymentMode: 'None',
      reference: debitNote.originalBillNumber || debitNote.billNumber,
      notes: debitNote.notes,
      createdBy: req.user._id,
    });

    // 2. Reduce stock in Product collection for returned inventory items
    for (const item of computed.items) {
      if (item.product) {
        await Product.findByIdAndUpdate(item.product, {
          $inc: { currentStock: -item.quantity },
        });
      }
    }

    return successResponse(res, 201, 'Debit Note and Purchase Return posted successfully.', {
      debitNote,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/purchases/payment
 * Record a payment made to a supplier (Payment Out Voucher)
 */
const recordSupplierPayment = async (req, res, next) => {
  try {
    const {
      supplierId,
      amount,
      paymentDate,
      paymentMode,
      reference,
      bankAccount,
      allocatedInvoices,
      notes,
    } = req.body;

    if (!supplierId) {
      return errorResponse(res, 400, 'Supplier is required.');
    }

    const payAmt = Number(amount);
    if (!payAmt || payAmt <= 0) {
      return errorResponse(res, 400, 'Payment amount must be greater than zero.');
    }

    const supplier = await Supplier.findById(supplierId);
    if (!supplier) {
      return errorResponse(res, 404, 'Supplier not found.');
    }

    const pmtCount = await SupplierPayment.countDocuments();
    const paymentNumber = `PMT-2627-${(pmtCount + 1).toString().padStart(3, '0')}`;

    const payment = await SupplierPayment.create({
      paymentNumber,
      supplier: supplier._id,
      supplierName: supplier.name,
      paymentDate: paymentDate || new Date(),
      amount: payAmt,
      paymentMode: paymentMode || 'Bank Transfer (NEFT/RTGS)',
      reference: reference || '',
      bankAccount: bankAccount || 'Corporate Bank Account',
      allocatedInvoices: allocatedInvoices || [],
      notes: notes || '',
      createdBy: req.user._id,
    });

    // 1. Post to SupplierLedger (Debit = reduces amount owed to supplier)
    await SupplierLedger.create({
      supplier: supplier._id,
      date: payment.paymentDate,
      voucherType: 'Payment Made',
      voucherNo: payment.paymentNumber,
      particulars: `Supplier payment made via ${payment.paymentMode} (Ref: ${payment.reference || 'N/A'})`,
      debit: payAmt,
      credit: 0,
      paymentMode: payment.paymentMode,
      reference: payment.reference,
      notes: payment.notes,
      createdBy: req.user._id,
    });

    // 2. If invoices were allocated, update their paidAmount, balanceAmount and paymentStatus
    if (allocatedInvoices && allocatedInvoices.length > 0) {
      for (const alloc of allocatedInvoices) {
        if (alloc.purchase && alloc.amountAllocated > 0) {
          const bill = await Purchase.findById(alloc.purchase);
          if (bill) {
            bill.paidAmount = Math.min(bill.grandTotal, (bill.paidAmount || 0) + Number(alloc.amountAllocated));
            bill.balanceAmount = Math.max(0, bill.grandTotal - bill.paidAmount);
            bill.paymentStatus = bill.balanceAmount === 0 ? 'paid' : 'partially_paid';
            await bill.save();
          }
        }
      }
    }

    return successResponse(res, 201, 'Supplier payment recorded and ledger updated.', { payment });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/purchases/payments
 * List all supplier payment records
 */
const getSupplierPayments = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const { supplier, search } = req.query;
    const filter = {};

    if (supplier && supplier !== 'all') filter.supplier = supplier;
    if (search && search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { paymentNumber: regex },
        { supplierName: regex },
        { reference: regex },
        { notes: regex },
      ];
    }

    const [payments, total] = await Promise.all([
      SupplierPayment.find(filter)
        .populate('supplier', 'name phone email gstin bankDetails')
        .sort({ paymentDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SupplierPayment.countDocuments(filter),
    ]);

    return successResponse(res, 200, 'Supplier payments retrieved.', {
      payments,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/purchases/:id
 * Delete or cancel a purchase bill or debit note
 */
const deletePurchase = async (req, res, next) => {
  try {
    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) {
      return errorResponse(res, 404, 'Purchase record not found.');
    }

    // Remove matching ledger entries
    await SupplierLedger.deleteMany({ voucherNo: purchase.billNumber });

    // Revert stock adjustments
    if (purchase.status === 'received' && purchase.purchaseType === 'bill') {
      for (const item of purchase.items) {
        if (item.product) {
          await Product.findByIdAndUpdate(item.product, {
            $inc: { currentStock: -item.quantity },
          });
        }
      }
    } else if (purchase.purchaseType === 'debit_note') {
      for (const item of purchase.items) {
        if (item.product) {
          await Product.findByIdAndUpdate(item.product, {
            $inc: { currentStock: item.quantity },
          });
        }
      }
    }

    await Purchase.findByIdAndDelete(purchase._id);

    return successResponse(res, 200, 'Purchase record deleted and adjustments reversed.');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  seedInitialPurchases,
  getPurchases,
  getPurchaseById,
  createPurchase,
  createDebitNote,
  recordSupplierPayment,
  getSupplierPayments,
  deletePurchase,
};
