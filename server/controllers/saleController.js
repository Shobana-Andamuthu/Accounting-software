const Sale = require('../models/Sale');
const CustomerPayment = require('../models/CustomerPayment');
const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const Product = require('../models/Product');
const Company = require('../models/Company');
const { successResponse, errorResponse } = require('../utils/response');

/**
 * Generate sequential invoice / quotation / credit note numbers
 */
const generateVoucherNumber = async (type = 'invoice') => {
  let prefix = 'INV-2627-';
  if (type === 'quotation') prefix = 'QT-2627-';
  if (type === 'credit_note') prefix = 'CN-2627-';

  const count = await Sale.countDocuments({ saleType: type });
  const seq = (count + 1).toString().padStart(3, '0');
  return `${prefix}${seq}`;
};

/**
 * Seed initial sample sales invoices, quotations, payments, and credit notes
 */
const seedInitialSales = async (userId) => {
  const count = await Sale.countDocuments();
  if (count > 0) return;

  const customers = await Customer.find().limit(4);
  if (!customers.length) return;

  const products = await Product.find().limit(5);

  const sunrise = customers.find((c) => c.name.includes('Sunrise')) || customers[0];
  const apex = customers.find((c) => c.name.includes('Apex')) || customers[1] || customers[0];
  const kaveri = customers.find((c) => c.name.includes('Kaveri')) || customers[2] || customers[0];
  const madurai = customers.find((c) => c.name.includes('Madurai')) || customers[3] || customers[0];

  const prod1 = products[0] || { _id: null, name: 'Cotton Combed Yarn 40s', sku: 'YRN-40S', hsnSac: '5205', sellingPrice: 95 };
  const prod2 = products[1] || { _id: null, name: 'Corrugated Packaging Boxes', sku: 'PKG-BOX-5P', hsnSac: '4819', sellingPrice: 55 };
  const prod3 = products[2] || { _id: null, name: 'Reactive Blue Eco Dye', sku: 'DYE-BLU-01', hsnSac: '3204', sellingPrice: 280 };

  // 1. Credit Sales Invoice #1 (Partially Paid)
  const inv1 = await Sale.create({
    saleType: 'invoice',
    saleMode: 'credit',
    invoiceNumber: 'INV-2627-001',
    customer: sunrise._id,
    customerName: sunrise.name,
    customerPhone: sunrise.phone,
    customerEmail: sunrise.email,
    customerGstin: sunrise.gstin,
    billingAddress: sunrise.billingAddress,
    invoiceDate: new Date('2026-10-15'),
    dueDate: new Date('2026-11-14'),
    paymentTerms: 'Net 30 Days',
    isInterstate: false,
    items: [
      {
        product: prod1._id,
        name: 'Cotton Fabric Grade-A 50 rolls',
        sku: prod1.sku,
        hsnSac: '5208',
        quantity: 50,
        unit: 'rolls',
        rate: 900,
        discountPct: 0,
        discountAmount: 0,
        taxableAmount: 45000,
        gstRate: 5,
        cgstAmount: 1125,
        sgstAmount: 1125,
        igstAmount: 0,
        totalTax: 2250,
        total: 47250,
      },
    ],
    subtotal: 45000,
    totalDiscount: 0,
    totalTax: 2250,
    cgstTotal: 1125,
    sgstTotal: 1125,
    igstTotal: 0,
    roundOff: 0,
    grandTotal: 47250,
    paidAmount: 25000,
    balanceAmount: 22250,
    paymentStatus: 'partially_paid',
    status: 'issued',
    notes: 'Dispatched via National Logistics Lorry Receipt #LR-842',
    createdBy: userId,
  });

  // 2. Credit Sales Invoice #2 (Unpaid)
  const inv2 = await Sale.create({
    saleType: 'invoice',
    saleMode: 'credit',
    invoiceNumber: 'INV-2627-002',
    customer: apex._id,
    customerName: apex.name,
    customerPhone: apex.phone,
    customerEmail: apex.email,
    customerGstin: apex.gstin,
    billingAddress: apex.billingAddress,
    invoiceDate: new Date('2026-10-26'),
    dueDate: new Date('2026-11-25'),
    paymentTerms: 'Net 30 Days',
    isInterstate: false,
    items: [
      {
        product: prod3._id,
        name: 'Premium Textile Eco Dyes 120 kg',
        sku: prod3.sku,
        hsnSac: '3204',
        quantity: 120,
        unit: 'kg',
        rate: 320,
        discountPct: 2,
        discountAmount: 768,
        taxableAmount: 37632,
        gstRate: 18,
        cgstAmount: 3386.88,
        sgstAmount: 3386.88,
        igstAmount: 0,
        totalTax: 6773.76,
        total: 44405.76,
      },
    ],
    subtotal: 38400,
    totalDiscount: 768,
    totalTax: 6773.76,
    cgstTotal: 3386.88,
    sgstTotal: 3386.88,
    igstTotal: 0,
    roundOff: 0.24,
    grandTotal: 44406,
    paidAmount: 0,
    balanceAmount: 44406,
    paymentStatus: 'unpaid',
    status: 'issued',
    notes: 'Order confirmed against PO #ATX-904',
    createdBy: userId,
  });

  // 3. Cash Sale Invoice #3 (Immediate Settlement)
  await Sale.create({
    saleType: 'invoice',
    saleMode: 'cash',
    invoiceNumber: 'INV-2627-003',
    customer: madurai._id,
    customerName: madurai.name,
    customerPhone: madurai.phone,
    customerEmail: madurai.email,
    customerGstin: madurai.gstin,
    billingAddress: madurai.billingAddress,
    invoiceDate: new Date('2026-11-05'),
    dueDate: new Date('2026-11-05'),
    paymentTerms: 'Immediate / Cash',
    isInterstate: false,
    items: [
      {
        product: prod2._id,
        name: 'Corrugated Garment Packing Boxes 300 units',
        sku: prod2.sku,
        hsnSac: '4819',
        quantity: 300,
        unit: 'pcs',
        rate: 55,
        discountPct: 0,
        discountAmount: 0,
        taxableAmount: 16500,
        gstRate: 18,
        cgstAmount: 1485,
        sgstAmount: 1485,
        igstAmount: 0,
        totalTax: 2970,
        total: 19470,
      },
    ],
    subtotal: 16500,
    totalDiscount: 0,
    totalTax: 2970,
    cgstTotal: 1485,
    sgstTotal: 1485,
    igstTotal: 0,
    roundOff: 0,
    grandTotal: 19470,
    paidAmount: 19470,
    balanceAmount: 0,
    paymentStatus: 'paid',
    status: 'issued',
    notes: 'Direct counter cash sale with receipt voucher',
    createdBy: userId,
  });

  // 4. Quotation / Estimate
  await Sale.create({
    saleType: 'quotation',
    saleMode: 'credit',
    invoiceNumber: 'QT-2627-001',
    customer: kaveri._id,
    customerName: kaveri.name,
    customerPhone: kaveri.phone,
    customerEmail: kaveri.email,
    customerGstin: kaveri.gstin,
    billingAddress: kaveri.billingAddress,
    invoiceDate: new Date('2026-11-12'),
    validUntil: new Date('2026-11-27'),
    paymentTerms: 'Net 15 Days',
    isInterstate: true, // Bangalore, Karnataka vs Tamil Nadu
    quotationStatus: 'sent',
    items: [
      {
        product: prod1._id,
        name: 'Designer Cotton Fabric Rolls Grade-A',
        sku: prod1.sku,
        hsnSac: '5208',
        quantity: 150,
        unit: 'rolls',
        rate: 880,
        discountPct: 5,
        discountAmount: 6600,
        taxableAmount: 125400,
        gstRate: 5,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 6270,
        totalTax: 6270,
        total: 131670,
      },
    ],
    subtotal: 132000,
    totalDiscount: 6600,
    totalTax: 6270,
    cgstTotal: 0,
    sgstTotal: 0,
    igstTotal: 6270,
    roundOff: 0,
    grandTotal: 131670,
    paidAmount: 0,
    balanceAmount: 131670,
    paymentStatus: 'unpaid',
    status: 'draft',
    notes: 'Price valid for 15 days from quote date. Doorstep delivery included.',
    createdBy: userId,
  });

  // 5. Payment Receipt
  await CustomerPayment.create({
    receiptNumber: 'RCPT-2627-001',
    customer: sunrise._id,
    customerName: sunrise.name,
    paymentDate: new Date('2026-10-28'),
    amount: 25000,
    paymentMode: 'Bank Transfer (NEFT/RTGS)',
    reference: 'NEFT Ref: N3012984',
    depositAccount: 'HDFC Current Account',
    allocatedInvoices: [
      {
        invoice: inv1._id,
        invoiceNumber: inv1.invoiceNumber,
        amountAllocated: 25000,
      },
    ],
    notes: 'Partial payment against invoice #INV-2627-001',
    createdBy: userId,
  });

  // 6. Sales Return / Credit Note
  await Sale.create({
    saleType: 'credit_note',
    saleMode: 'credit',
    invoiceNumber: 'CN-2627-001',
    originalInvoice: inv1._id,
    originalInvoiceNumber: inv1.invoiceNumber,
    customer: sunrise._id,
    customerName: sunrise.name,
    customerPhone: sunrise.phone,
    customerEmail: sunrise.email,
    customerGstin: sunrise.gstin,
    billingAddress: sunrise.billingAddress,
    invoiceDate: new Date('2026-11-02'),
    returnReason: 'Defective Item',
    items: [
      {
        product: prod1._id,
        name: 'Cotton Fabric Grade-A (5 Rolls Defective Return)',
        sku: prod1.sku,
        hsnSac: '5208',
        quantity: 5,
        unit: 'rolls',
        rate: 900,
        discountPct: 0,
        discountAmount: 0,
        taxableAmount: 4500,
        gstRate: 5,
        cgstAmount: 112.5,
        sgstAmount: 112.5,
        igstAmount: 0,
        totalTax: 225,
        total: 4725,
      },
    ],
    subtotal: 4500,
    totalDiscount: 0,
    totalTax: 225,
    cgstTotal: 112.5,
    sgstTotal: 112.5,
    igstTotal: 0,
    roundOff: 0,
    grandTotal: 4725,
    paidAmount: 0,
    balanceAmount: 4725,
    paymentStatus: 'credited',
    status: 'returned',
    notes: '5 rolls returned due to minor weaving defects. Credit note issued.',
    createdBy: userId,
  });
};

/**
 * Calculate totals and GST for line items
 */
const calculateSaleTotals = (items, isInterstate = false) => {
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
 * GET /api/sales
 * List invoices, quotations, or credit notes with search, filters, pagination, and KPI stats
 */
const getSales = async (req, res, next) => {
  try {
    await seedInitialSales(req.user._id);

    const type = req.query.type || 'invoice'; // 'invoice' | 'quotation' | 'credit_note'
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const { status, paymentStatus, saleMode, customer, search, startDate, endDate } = req.query;

    const filter = { saleType: type };

    if (status && status !== 'all') filter.status = status;
    if (paymentStatus && paymentStatus !== 'all') filter.paymentStatus = paymentStatus;
    if (saleMode && saleMode !== 'all') filter.saleMode = saleMode;
    if (customer && customer !== 'all') filter.customer = customer;

    if (startDate || endDate) {
      filter.invoiceDate = {};
      if (startDate) filter.invoiceDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.invoiceDate.$lte = end;
      }
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { invoiceNumber: regex },
        { customerName: regex },
        { customerPhone: regex },
        { customerGstin: regex },
        { 'items.name': regex },
      ];
    }

    const [sales, total] = await Promise.all([
      Sale.find(filter)
        .populate('customer', 'name phone email gstin billingAddress creditLimit')
        .sort({ invoiceDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Sale.countDocuments(filter),
    ]);

    // KPI Aggregation across Sales module
    const allInvoices = await Sale.find({ saleType: 'invoice' }).lean();
    const allQuotations = await Sale.find({ saleType: 'quotation' }).lean();
    const allCreditNotes = await Sale.find({ saleType: 'credit_note' }).lean();
    const allReceipts = await CustomerPayment.find().lean();

    let totalSales = 0;
    let totalReceived = 0;
    let totalReceivables = 0;
    let unpaidInvoicesCount = 0;
    let cashSalesCount = 0;
    let creditSalesCount = 0;

    allInvoices.forEach((inv) => {
      totalSales += inv.grandTotal || 0;
      totalReceived += inv.paidAmount || 0;
      totalReceivables += inv.balanceAmount || 0;
      if (inv.paymentStatus === 'unpaid' || inv.paymentStatus === 'partially_paid') {
        unpaidInvoicesCount++;
      }
      if (inv.saleMode === 'cash') cashSalesCount++;
      else creditSalesCount++;
    });

    let totalQuotationsAmount = 0;
    allQuotations.forEach((q) => {
      totalQuotationsAmount += q.grandTotal || 0;
    });

    let totalCreditNotesAmount = 0;
    allCreditNotes.forEach((cn) => {
      totalCreditNotesAmount += cn.grandTotal || 0;
    });

    let totalReceiptsCollected = 0;
    allReceipts.forEach((r) => {
      totalReceiptsCollected += r.amount || 0;
    });

    return successResponse(res, 200, 'Sales records retrieved successfully.', {
      sales,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit) || 1,
      },
      stats: {
        totalSales: Math.round(totalSales),
        totalReceived: Math.round(totalReceived),
        totalReceivables: Math.round(totalReceivables),
        unpaidInvoicesCount,
        totalInvoicesCount: allInvoices.length,
        cashSalesCount,
        creditSalesCount,
        totalQuotationsAmount: Math.round(totalQuotationsAmount),
        quotationsCount: allQuotations.length,
        totalCreditNotesAmount: Math.round(totalCreditNotesAmount),
        creditNotesCount: allCreditNotes.length,
        totalReceiptsCollected: Math.round(totalReceiptsCollected),
        receiptsCount: allReceipts.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/sales/:id
 * Retrieve single sales invoice, quotation, or credit note
 */
const getSaleById = async (req, res, next) => {
  try {
    const sale = await Sale.findById(req.params.id)
      .populate('customer')
      .populate('items.product')
      .populate('originalInvoice')
      .populate('convertedInvoiceId');

    if (!sale) {
      return errorResponse(res, 404, 'Sales record not found.');
    }

    return successResponse(res, 200, 'Sale details retrieved.', { sale });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/sales
 * Create a new Sales Invoice or Quotation
 */
const createSale = async (req, res, next) => {
  try {
    const {
      saleType,
      saleMode,
      customerId,
      invoiceNumber,
      invoiceDate,
      dueDate,
      validUntil,
      paymentTerms,
      isInterstate,
      items,
      notes,
      termsConditions,
    } = req.body;

    const actualType = saleType || 'invoice';
    const actualMode = saleMode || 'credit';

    if (!customerId) {
      return errorResponse(res, 400, 'Customer is required.');
    }

    if (!items || !items.length) {
      return errorResponse(res, 400, 'At least one line item is required.');
    }

    const customer = await Customer.findById(customerId);
    if (!customer) {
      return errorResponse(res, 404, 'Customer not found.');
    }

    // Auto-detect interstate if not explicitly passed
    let interstateFlag = isInterstate;
    if (interstateFlag === undefined) {
      const company = await Company.findOne();
      const compState = company?.address?.state || 'Tamil Nadu';
      interstateFlag = Boolean(
        customer.billingAddress?.state &&
          customer.billingAddress.state.toLowerCase() !== compState.toLowerCase()
      );
    }

    const computed = calculateSaleTotals(items, interstateFlag);
    const finalInvoiceNo = invoiceNumber || (await generateVoucherNumber(actualType));

    // For cash sale, it is immediately paid
    const isCashSale = actualType === 'invoice' && actualMode === 'cash';
    const paidAmount = isCashSale ? computed.grandTotal : 0;
    const balanceAmount = isCashSale ? 0 : computed.grandTotal;
    const paymentStatus = isCashSale ? 'paid' : 'unpaid';

    const sale = await Sale.create({
      saleType: actualType,
      saleMode: actualMode,
      invoiceNumber: finalInvoiceNo,
      customer: customer._id,
      customerName: customer.name,
      customerPhone: customer.phone || '',
      customerEmail: customer.email || '',
      customerGstin: customer.gstin || '',
      billingAddress: customer.billingAddress || {},
      invoiceDate: invoiceDate || new Date(),
      dueDate: dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      validUntil: validUntil || new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
      paymentTerms: paymentTerms || (isCashSale ? 'Immediate / Cash' : 'Net 30 Days'),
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
      paidAmount,
      balanceAmount,
      paymentStatus,
      status: actualType === 'quotation' ? 'draft' : 'issued',
      quotationStatus: actualType === 'quotation' ? 'sent' : 'sent',
      notes: notes || '',
      termsConditions: termsConditions || '',
      createdBy: req.user._id,
    });

    // If it's a confirmed sales invoice:
    if (actualType === 'invoice') {
      // 1. Post to CustomerLedger (Debit = receivables increase)
      await CustomerLedger.create({
        customer: customer._id,
        date: sale.invoiceDate,
        voucherType: 'Sales Invoice',
        voucherNo: sale.invoiceNumber,
        particulars: `Tax Invoice generated (${actualMode === 'cash' ? 'Cash Sale' : 'Credit Sale'})`,
        debit: sale.grandTotal,
        credit: 0,
        paymentMode: isCashSale ? 'Cash' : 'None',
        reference: sale.invoiceNumber,
        notes: sale.notes,
        createdBy: req.user._id,
      });

      // If cash sale, immediately post Payment Received receipt
      if (isCashSale) {
        await CustomerLedger.create({
          customer: customer._id,
          date: sale.invoiceDate,
          voucherType: 'Payment Received',
          voucherNo: `RCPT-${sale.invoiceNumber}`,
          particulars: `Immediate counter cash settlement for ${sale.invoiceNumber}`,
          debit: 0,
          credit: sale.grandTotal,
          paymentMode: 'Cash',
          reference: sale.invoiceNumber,
          notes: 'Counter Cash Receipt',
          createdBy: req.user._id,
        });

        // Also record CustomerPayment document
        await CustomerPayment.create({
          receiptNumber: `RCPT-${sale.invoiceNumber}`,
          customer: customer._id,
          customerName: customer.name,
          paymentDate: sale.invoiceDate,
          amount: sale.grandTotal,
          paymentMode: 'Cash',
          reference: sale.invoiceNumber,
          depositAccount: 'Cash in Hand',
          allocatedInvoices: [
            {
              invoice: sale._id,
              invoiceNumber: sale.invoiceNumber,
              amountAllocated: sale.grandTotal,
            },
          ],
          notes: 'Immediate counter cash sale',
          createdBy: req.user._id,
        });
      }

      // 2. Reduce stock in Product collection for inventory items
      for (const item of computed.items) {
        if (item.product) {
          await Product.findByIdAndUpdate(item.product, {
            $inc: { currentStock: -item.quantity },
          });
        }
      }
    }

    return successResponse(
      res,
      201,
      `${actualType === 'quotation' ? 'Quotation' : 'Sales invoice'} created successfully.`,
      { sale }
    );
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/sales/convert-quotation/:id
 * Convert an existing quotation to a Sales Invoice with one click
 */
const convertQuotationToInvoice = async (req, res, next) => {
  try {
    const quotation = await Sale.findById(req.params.id);
    if (!quotation || quotation.saleType !== 'quotation') {
      return errorResponse(res, 404, 'Valid quotation record not found.');
    }

    const newInvoiceNo = await generateVoucherNumber('invoice');

    const invoice = await Sale.create({
      saleType: 'invoice',
      saleMode: 'credit',
      invoiceNumber: newInvoiceNo,
      customer: quotation.customer,
      customerName: quotation.customerName,
      customerPhone: quotation.customerPhone,
      customerEmail: quotation.customerEmail,
      customerGstin: quotation.customerGstin,
      billingAddress: quotation.billingAddress,
      invoiceDate: new Date(),
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      paymentTerms: quotation.paymentTerms || 'Net 30 Days',
      isInterstate: quotation.isInterstate,
      items: quotation.items,
      subtotal: quotation.subtotal,
      totalDiscount: quotation.totalDiscount,
      totalTax: quotation.totalTax,
      cgstTotal: quotation.cgstTotal,
      sgstTotal: quotation.sgstTotal,
      igstTotal: quotation.igstTotal,
      roundOff: quotation.roundOff,
      grandTotal: quotation.grandTotal,
      paidAmount: 0,
      balanceAmount: quotation.grandTotal,
      paymentStatus: 'unpaid',
      status: 'issued',
      notes: `Converted from Quotation #${quotation.invoiceNumber}. ${quotation.notes || ''}`,
      termsConditions: quotation.termsConditions,
      createdBy: req.user._id,
    });

    // Update quotation status
    quotation.quotationStatus = 'converted';
    quotation.convertedInvoiceId = invoice._id;
    await quotation.save();

    // 1. Post to CustomerLedger (Debit = receivables increase)
    await CustomerLedger.create({
      customer: invoice.customer,
      date: invoice.invoiceDate,
      voucherType: 'Sales Invoice',
      voucherNo: invoice.invoiceNumber,
      particulars: `Tax Invoice generated (Converted from Quote ${quotation.invoiceNumber})`,
      debit: invoice.grandTotal,
      credit: 0,
      paymentMode: 'None',
      reference: invoice.invoiceNumber,
      notes: invoice.notes,
      createdBy: req.user._id,
    });

    // 2. Reduce stock in Product collection
    for (const item of invoice.items) {
      if (item.product) {
        await Product.findByIdAndUpdate(item.product, {
          $inc: { currentStock: -item.quantity },
        });
      }
    }

    return successResponse(res, 201, 'Quotation successfully converted to Sales Invoice.', {
      invoice,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/sales/credit-note
 * Issue a Sales Return & Credit Note
 */
const createCreditNote = async (req, res, next) => {
  try {
    const {
      customerId,
      originalInvoiceId,
      originalInvoiceNumber,
      invoiceNumber,
      invoiceDate,
      returnReason,
      isInterstate,
      items,
      notes,
    } = req.body;

    if (!customerId) {
      return errorResponse(res, 400, 'Customer is required.');
    }

    if (!items || !items.length) {
      return errorResponse(res, 400, 'At least one return item is required.');
    }

    const customer = await Customer.findById(customerId);
    if (!customer) {
      return errorResponse(res, 404, 'Customer not found.');
    }

    const computed = calculateSaleTotals(items, Boolean(isInterstate));
    const finalCreditNo = invoiceNumber || (await generateVoucherNumber('credit_note'));

    const creditNote = await Sale.create({
      saleType: 'credit_note',
      saleMode: 'credit',
      invoiceNumber: finalCreditNo,
      originalInvoice: originalInvoiceId || null,
      originalInvoiceNumber: originalInvoiceNumber || '',
      customer: customer._id,
      customerName: customer.name,
      customerPhone: customer.phone || '',
      customerEmail: customer.email || '',
      customerGstin: customer.gstin || '',
      billingAddress: customer.billingAddress || {},
      invoiceDate: invoiceDate || new Date(),
      returnReason: returnReason || 'Defective Item',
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
      notes: notes || `Sales return against ${originalInvoiceNumber || 'Tax Invoice'}.`,
      createdBy: req.user._id,
    });

    // 1. Post to CustomerLedger (Credit = reduces amount owed by customer)
    await CustomerLedger.create({
      customer: customer._id,
      date: creditNote.invoiceDate,
      voucherType: 'Credit Note',
      voucherNo: creditNote.invoiceNumber,
      particulars: `Credit Note issued: ${creditNote.returnReason || 'Sales Return'} (Ref: ${creditNote.originalInvoiceNumber || creditNote.invoiceNumber})`,
      debit: 0,
      credit: creditNote.grandTotal,
      paymentMode: 'None',
      reference: creditNote.originalInvoiceNumber || creditNote.invoiceNumber,
      notes: creditNote.notes,
      createdBy: req.user._id,
    });

    // 2. Restore stock in Product collection for returned inventory items
    for (const item of computed.items) {
      if (item.product) {
        await Product.findByIdAndUpdate(item.product, {
          $inc: { currentStock: item.quantity },
        });
      }
    }

    return successResponse(res, 201, 'Credit Note and Sales Return issued successfully.', {
      creditNote,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/sales/payment
 * Record a payment receipt from a customer (Payment In Voucher)
 */
const recordCustomerPayment = async (req, res, next) => {
  try {
    const {
      customerId,
      amount,
      paymentDate,
      paymentMode,
      reference,
      depositAccount,
      allocatedInvoices,
      notes,
    } = req.body;

    if (!customerId) {
      return errorResponse(res, 400, 'Customer is required.');
    }

    const payAmt = Number(amount);
    if (!payAmt || payAmt <= 0) {
      return errorResponse(res, 400, 'Payment amount must be greater than zero.');
    }

    const customer = await Customer.findById(customerId);
    if (!customer) {
      return errorResponse(res, 404, 'Customer not found.');
    }

    const rcptCount = await CustomerPayment.countDocuments();
    const receiptNumber = `RCPT-2627-${(rcptCount + 1).toString().padStart(3, '0')}`;

    const payment = await CustomerPayment.create({
      receiptNumber,
      customer: customer._id,
      customerName: customer.name,
      paymentDate: paymentDate || new Date(),
      amount: payAmt,
      paymentMode: paymentMode || 'UPI / QR',
      reference: reference || '',
      depositAccount: depositAccount || 'HDFC Current Account',
      allocatedInvoices: allocatedInvoices || [],
      notes: notes || '',
      createdBy: req.user._id,
    });

    // 1. Post to CustomerLedger (Credit = customer receivables decrease)
    await CustomerLedger.create({
      customer: customer._id,
      date: payment.paymentDate,
      voucherType: 'Payment Received',
      voucherNo: payment.receiptNumber,
      particulars: `Payment received via ${payment.paymentMode} (Ref: ${payment.reference || 'N/A'})`,
      debit: 0,
      credit: payAmt,
      paymentMode: payment.paymentMode,
      reference: payment.reference,
      notes: payment.notes,
      createdBy: req.user._id,
    });

    // 2. If invoices were allocated, update their paidAmount, balanceAmount and paymentStatus
    if (allocatedInvoices && allocatedInvoices.length > 0) {
      for (const alloc of allocatedInvoices) {
        if (alloc.invoice && alloc.amountAllocated > 0) {
          const inv = await Sale.findById(alloc.invoice);
          if (inv) {
            inv.paidAmount = Math.min(inv.grandTotal, (inv.paidAmount || 0) + Number(alloc.amountAllocated));
            inv.balanceAmount = Math.max(0, inv.grandTotal - inv.paidAmount);
            inv.paymentStatus = inv.balanceAmount === 0 ? 'paid' : 'partially_paid';
            await inv.save();
          }
        }
      }
    }

    return successResponse(res, 201, 'Payment receipt recorded and customer ledger updated.', {
      payment,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/sales/payments
 * List customer payment receipts
 */
const getCustomerPayments = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const { customer, search } = req.query;
    const filter = {};

    if (customer && customer !== 'all') filter.customer = customer;
    if (search && search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { receiptNumber: regex },
        { customerName: regex },
        { reference: regex },
        { notes: regex },
      ];
    }

    const [payments, total] = await Promise.all([
      CustomerPayment.find(filter)
        .populate('customer', 'name phone email gstin')
        .sort({ paymentDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      CustomerPayment.countDocuments(filter),
    ]);

    return successResponse(res, 200, 'Customer payment receipts retrieved.', {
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
 * DELETE /api/sales/:id
 * Delete or void a sales invoice, quotation, or credit note
 */
const deleteSale = async (req, res, next) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) {
      return errorResponse(res, 404, 'Sale record not found.');
    }

    // Remove matching ledger entries
    await CustomerLedger.deleteMany({ voucherNo: sale.invoiceNumber });

    // Revert inventory adjustments
    if (sale.saleType === 'invoice') {
      for (const item of sale.items) {
        if (item.product) {
          await Product.findByIdAndUpdate(item.product, {
            $inc: { currentStock: item.quantity },
          });
        }
      }
    } else if (sale.saleType === 'credit_note') {
      for (const item of sale.items) {
        if (item.product) {
          await Product.findByIdAndUpdate(item.product, {
            $inc: { currentStock: -item.quantity },
          });
        }
      }
    }

    await Sale.findByIdAndDelete(sale._id);

    return successResponse(res, 200, 'Sale record deleted and adjustments reversed.');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  seedInitialSales,
  getSales,
  getSaleById,
  createSale,
  convertQuotationToInvoice,
  createCreditNote,
  recordCustomerPayment,
  getCustomerPayments,
  deleteSale,
};
