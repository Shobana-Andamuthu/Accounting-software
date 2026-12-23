const Company = require('../models/Company');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const JournalEntry = require('../models/JournalEntry');
const TaxConfigRule = require('../models/TaxConfigRule');
const GstTransaction = require('../models/GstTransaction');
const EinvoiceRecord = require('../models/EinvoiceRecord');
const EwayBillRecord = require('../models/EwayBillRecord');
const TdsTcsTransaction = require('../models/TdsTcsTransaction');
const AuditLog = require('../models/AuditLog');
const {
  withSession,
  runInTransaction,
  generateVoucherNumber,
  ensureControlAccount,
  postToLedger,
} = require('./accountingService');
const {
  round2,
  validateGstin,
  validatePan,
  extractPan,
  resolveStateCode,
  resolvePlaceOfSupply,
  getFinancialYear,
  getTaxQuarter,
  getTaxPeriodKey,
  computeTdsCalculation,
  computeTcsCalculation,
  ensureTaxControlAccount,
} = require('./taxEngineService');
const gstPortalService = require('./gstPortalService');

const NON_ACTIVE_STATUSES = ['draft', 'cancelled', 'reversed'];

const logTaxAudit = async ({
  action,
  voucherType = 'gst',
  voucherId,
  voucherNumber,
  details = '',
  amount = 0,
  userId,
  session = null,
}) => {
  await AuditLog.create(
    [
      {
        module: 'gst_tax',
        action,
        voucherType,
        voucherId,
        voucherNumber,
        details,
        amount: round2(amount),
        performedBy: userId,
      },
    ],
    session ? { session } : undefined
  );
};

// ── 1. GST Synchronization, Manual Adjustments & Reports ──────────────────────

const syncGstFromErpDocuments = async (userId) => {
  const [salesDocs, purchaseDocs, existingDocs] = await Promise.all([
    Sale.find({ saleType: { $in: ['invoice', 'credit_note'] }, status: { $nin: NON_ACTIVE_STATUSES } })
      .populate('customer', 'name gstin billingAddress')
      .lean(),
    Purchase.find({ purchaseType: { $in: ['bill', 'debit_note'] }, status: { $nin: NON_ACTIVE_STATUSES } })
      .populate('supplier', 'name gstin supplierState billingAddress')
      .lean(),
    GstTransaction.find({ sourceId: { $ne: null } }).select('sourceType sourceId').lean(),
  ]);

  const existingSet = new Set(existingDocs.map((d) => `${d.sourceType}:${String(d.sourceId)}`));
  const toInsert = [];

  for (const s of salesDocs) {
    const srcType = s.saleType === 'credit_note' ? 'credit_note' : 'sale';
    const key = `${srcType}:${String(s._id)}`;
    if (existingSet.has(key)) continue;

    const docDate = s.invoiceDate || s.createdAt || new Date();
    const gstin = String(s.customerGstin || s.customer?.gstin || '').toUpperCase();
    const state = s.billingAddress?.state || s.customer?.billingAddress?.state || '';
    const sign = srcType === 'credit_note' ? -1 : 1;
    const hsnList = [...new Set((s.items || []).map((i) => i.hsnSac).filter(Boolean))];
    const rateList = [...new Set((s.items || []).map((i) => Number(i.gstRate || 0)))];

    toInsert.push({
      sourceType: srcType,
      sourceId: s._id,
      documentNumber: s.invoiceNumber,
      documentDate: docDate,
      taxPeriod: getTaxPeriodKey(docDate),
      financialYear: getFinancialYear(docDate),
      direction: 'output',
      supplyCategory: srcType === 'credit_note' ? 'Credit/Debit Note' : validateGstin(gstin).valid ? 'B2B' : 'B2C',
      partyType: 'customer',
      partyId: s.customer?._id || s.customer,
      partyName: s.customerName || s.customer?.name || 'Customer',
      partyGstin: gstin,
      partyState: state,
      isInterstate: Boolean(s.isInterstate),
      isReverseCharge: false,
      isExempt: rateList.every((r) => r === 0) && Number(s.totalTax || 0) === 0,
      hsnSacSummary: hsnList.join(', '),
      taxSlabRates: rateList,
      taxableValue: round2(Number(s.subtotal || 0) * sign),
      cgstAmount: round2(Number(s.cgstTotal || 0) * sign),
      sgstAmount: round2(Number(s.sgstTotal || 0) * sign),
      igstAmount: round2(Number(s.igstTotal || 0) * sign),
      totalGst: round2(Number(s.totalTax || 0) * sign),
      grandTotal: round2(Number(s.grandTotal || 0) * sign),
      itcEligibility: 'not_applicable',
      itcReason: 'Output supply',
      status: 'Recorded',
      createdBy: s.createdBy || userId,
    });
  }

  for (const p of purchaseDocs) {
    const srcType = p.purchaseType === 'debit_note' ? 'debit_note' : 'purchase';
    const key = `${srcType}:${String(p._id)}`;
    if (existingSet.has(key)) continue;

    const docDate = p.billDate || p.createdAt || new Date();
    const gstin = String(p.supplierGstin || p.supplier?.gstin || '').toUpperCase();
    const state = p.supplierState || p.supplier?.billingAddress?.state || '';
    const sign = srcType === 'debit_note' ? -1 : 1;
    const hsnList = [...new Set((p.items || []).map((i) => i.hsnSac).filter(Boolean))];
    const rateList = [...new Set((p.items || []).map((i) => Number(i.gstRate || 0)))];
    const hasGst = Number(p.totalTax || 0) > 0;

    toInsert.push({
      sourceType: srcType,
      sourceId: p._id,
      documentNumber: p.billNumber,
      documentDate: docDate,
      taxPeriod: getTaxPeriodKey(docDate),
      financialYear: getFinancialYear(docDate),
      direction: 'input',
      supplyCategory: srcType === 'debit_note' ? 'Credit/Debit Note' : 'B2B',
      partyType: 'supplier',
      partyId: p.supplier?._id || p.supplier,
      partyName: p.supplierName || p.supplier?.name || 'Supplier',
      partyGstin: gstin,
      partyState: state,
      isInterstate: Boolean(p.isInterstate),
      isReverseCharge: false,
      isExempt: rateList.every((r) => r === 0) && !hasGst,
      hsnSacSummary: hsnList.join(', '),
      taxSlabRates: rateList,
      taxableValue: round2(Number(p.subtotal || 0) * sign),
      cgstAmount: round2(Number(p.cgstTotal || 0) * sign),
      sgstAmount: round2(Number(p.sgstTotal || 0) * sign),
      igstAmount: round2(Number(p.igstTotal || 0) * sign),
      totalGst: round2(Number(p.totalTax || 0) * sign),
      grandTotal: round2(Number(p.grandTotal || 0) * sign),
      itcEligibility: validateGstin(gstin).valid && hasGst ? 'eligible' : hasGst ? 'ineligible' : 'not_applicable',
      itcReason: validateGstin(gstin).valid && hasGst
        ? 'Valid supplier GSTIN & tax invoice'
        : hasGst
          ? 'Supplier GSTIN missing/invalid for ITC claim'
          : 'Zero GST / exempt purchase',
      status: 'Recorded',
      createdBy: p.createdBy || userId,
    });
  }

  let syncedCount = 0;
  if (toInsert.length > 0) {
    try {
      const inserted = await GstTransaction.insertMany(toInsert, { ordered: false });
      syncedCount = inserted.length;
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }

  return { syncedCount };
};

const classifyItcEligibility = async (id, { itcEligibility, itcReason }, userId) => {
  const doc = await GstTransaction.findById(id);
  if (!doc) {
    const err = new Error('GST transaction record not found.');
    err.statusCode = 404;
    throw err;
  }
  if (doc.direction !== 'input') {
    const err = new Error('ITC eligibility applies only to Purchase / Input GST records.');
    err.statusCode = 400;
    throw err;
  }
  doc.itcEligibility = itcEligibility;
  if (itcReason !== undefined) doc.itcReason = itcReason;
  await doc.save();

  await logTaxAudit({
    action: 'update',
    voucherType: 'gst',
    voucherId: doc._id,
    voucherNumber: doc.documentNumber,
    details: `Classified ITC on ${doc.documentNumber} as ${itcEligibility}${itcReason ? `: ${itcReason}` : ''}`,
    amount: doc.totalGst,
    userId,
  });

  return doc;
};

const recordManualGstEntry = async (payload, userId) =>
  runInTransaction(async (session) => {
    const docDate = payload.documentDate ? new Date(payload.documentDate) : new Date();
    const taxableValue = round2(payload.taxableValue || 0);
    const gstRate = Math.min(100, Math.max(0, Number(payload.gstRate || 0)));
    const isInterstate = Boolean(payload.isInterstate);
    const isExempt = Boolean(payload.isExempt);
    const totalGst = isExempt ? 0 : round2(payload.totalGst ?? taxableValue * (gstRate / 100));

    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;
    if (totalGst > 0) {
      if (isInterstate) igstAmount = totalGst;
      else {
        cgstAmount = round2(totalGst / 2);
        sgstAmount = round2(totalGst - cgstAmount);
      }
    }

    const direction = payload.direction === 'input' ? 'input' : 'output';
    const docNumber = (payload.documentNumber || `GST-${Date.now().toString().slice(-6)}`).toUpperCase();

    const [created] = await GstTransaction.create(
      [
        {
          sourceType: 'manual_adjustment',
          documentNumber: docNumber,
          documentDate: docDate,
          taxPeriod: getTaxPeriodKey(docDate),
          financialYear: getFinancialYear(docDate),
          direction,
          supplyCategory: payload.isReverseCharge ? 'RCM' : isExempt ? 'Exempt' : payload.supplyCategory || 'Adjustment',
          partyType: payload.partyType || 'none',
          partyId: payload.partyId || null,
          partyName: payload.partyName || 'GST Adjustment / Entry',
          partyGstin: String(payload.partyGstin || '').toUpperCase(),
          partyState: payload.partyState || '',
          isInterstate,
          isReverseCharge: Boolean(payload.isReverseCharge),
          isExempt,
          hsnSacSummary: payload.hsnSacSummary || '',
          taxSlabRates: [gstRate],
          taxableValue,
          cgstAmount,
          sgstAmount,
          igstAmount,
          totalGst,
          grandTotal: round2(taxableValue + totalGst),
          itcEligibility: direction === 'input' ? payload.itcEligibility || 'eligible' : 'not_applicable',
          itcReason: payload.itcReason || payload.notes || '',
          status: payload.postToLedger ? 'Posted' : 'Recorded',
          notes: payload.notes || '',
          createdBy: userId,
        },
      ],
      session ? { session } : undefined
    );

    if (payload.postToLedger && totalGst > 0) {
      const entryNumber = await generateVoucherNumber('JRN-2627-', session);
      const expenseOrClearing = await ensureTaxControlAccount('TAX_EXPENSE', userId, session);
      const lines = [];

      if (direction === 'output') {
        lines.push({
          account: expenseOrClearing._id,
          accountCode: expenseOrClearing.code,
          accountName: expenseOrClearing.name,
          debit: totalGst,
          credit: 0,
          lineNarration: `Output GST liability ${docNumber}`,
        });
        if (cgstAmount > 0) {
          const a = await ensureTaxControlAccount('OUTPUT_CGST', userId, session);
          lines.push({ account: a._id, accountCode: a.code, accountName: a.name, debit: 0, credit: cgstAmount, lineNarration: docNumber });
        }
        if (sgstAmount > 0) {
          const a = await ensureTaxControlAccount('OUTPUT_SGST', userId, session);
          lines.push({ account: a._id, accountCode: a.code, accountName: a.name, debit: 0, credit: sgstAmount, lineNarration: docNumber });
        }
        if (igstAmount > 0) {
          const a = await ensureTaxControlAccount('OUTPUT_IGST', userId, session);
          lines.push({ account: a._id, accountCode: a.code, accountName: a.name, debit: 0, credit: igstAmount, lineNarration: docNumber });
        }
      } else {
        if (cgstAmount > 0) {
          const a = await ensureTaxControlAccount('INPUT_CGST', userId, session);
          lines.push({ account: a._id, accountCode: a.code, accountName: a.name, debit: cgstAmount, credit: 0, lineNarration: docNumber });
        }
        if (sgstAmount > 0) {
          const a = await ensureTaxControlAccount('INPUT_SGST', userId, session);
          lines.push({ account: a._id, accountCode: a.code, accountName: a.name, debit: sgstAmount, credit: 0, lineNarration: docNumber });
        }
        if (igstAmount > 0) {
          const a = await ensureTaxControlAccount('INPUT_IGST', userId, session);
          lines.push({ account: a._id, accountCode: a.code, accountName: a.name, debit: igstAmount, credit: 0, lineNarration: docNumber });
        }
        lines.push({
          account: expenseOrClearing._id,
          accountCode: expenseOrClearing.code,
          accountName: expenseOrClearing.name,
          debit: 0,
          credit: totalGst,
          lineNarration: `Input GST ITC ${docNumber}`,
        });
      }

      const [jrnDoc] = await JournalEntry.create(
        [
          {
            entryNumber,
            voucherType: 'journal',
            entryDate: docDate,
            reference: docNumber,
            narration: payload.notes || `GST Ledger Entry (${docNumber})`,
            status: 'Posted',
            lines,
            totalDebit: totalGst,
            totalCredit: totalGst,
            amount: totalGst,
            postedAt: new Date(),
            postedBy: userId,
            createdBy: userId,
          },
        ],
        session ? { session } : undefined
      );
      await postToLedger(jrnDoc, userId, 'post', session);
      created.journalEntryId = jrnDoc._id;
      await created.save(session ? { session } : undefined);
    }

    await logTaxAudit({
      action: 'tax_post',
      voucherType: 'gst',
      voucherId: created._id,
      voucherNumber: created.documentNumber,
      details: `Recorded ${direction.toUpperCase()} GST entry (${docNumber})`,
      amount: totalGst,
      userId,
      session,
    });

    return created;
  });

const buildGstSummaryReports = (docs = []) => {
  const gstr1 = {
    b2b: { count: 0, taxableValue: 0, cgst: 0, sgst: 0, igst: 0, totalGst: 0, invoiceValue: 0 },
    b2c: { count: 0, taxableValue: 0, cgst: 0, sgst: 0, igst: 0, totalGst: 0, invoiceValue: 0 },
    creditDebitNotes: { count: 0, taxableValue: 0, cgst: 0, sgst: 0, igst: 0, totalGst: 0, invoiceValue: 0 },
    exempt: { count: 0, taxableValue: 0 },
    hsnSummary: [],
  };

  const hsnMap = new Map();
  let outputTaxable = 0;
  let outputCgst = 0;
  let outputSgst = 0;
  let outputIgst = 0;
  let outputTotal = 0;

  let inputTaxable = 0;
  let eligibleItcCgst = 0;
  let eligibleItcSgst = 0;
  let eligibleItcIgst = 0;
  let eligibleItcTotal = 0;
  let ineligibleItcTotal = 0;
  let rcmGstTotal = 0;

  for (const d of docs) {
    if (d.status === 'Cancelled') continue;
    const tax = Number(d.totalGst || 0);
    const cgst = Number(d.cgstAmount || 0);
    const sgst = Number(d.sgstAmount || 0);
    const igst = Number(d.igstAmount || 0);
    const taxable = Number(d.taxableValue || 0);
    const grand = Number(d.grandTotal || 0);

    if (d.isReverseCharge) {
      rcmGstTotal = round2(rcmGstTotal + Math.abs(tax));
    }

    if (d.direction === 'output') {
      outputTaxable = round2(outputTaxable + taxable);
      outputCgst = round2(outputCgst + cgst);
      outputSgst = round2(outputSgst + sgst);
      outputIgst = round2(outputIgst + igst);
      outputTotal = round2(outputTotal + tax);

      if (d.isExempt) {
        gstr1.exempt.count += 1;
        gstr1.exempt.taxableValue = round2(gstr1.exempt.taxableValue + taxable);
      } else if (d.sourceType === 'credit_note') {
        gstr1.creditDebitNotes.count += 1;
        gstr1.creditDebitNotes.taxableValue = round2(gstr1.creditDebitNotes.taxableValue + taxable);
        gstr1.creditDebitNotes.cgst = round2(gstr1.creditDebitNotes.cgst + cgst);
        gstr1.creditDebitNotes.sgst = round2(gstr1.creditDebitNotes.sgst + sgst);
        gstr1.creditDebitNotes.igst = round2(gstr1.creditDebitNotes.igst + igst);
        gstr1.creditDebitNotes.totalGst = round2(gstr1.creditDebitNotes.totalGst + tax);
        gstr1.creditDebitNotes.invoiceValue = round2(gstr1.creditDebitNotes.invoiceValue + grand);
      } else if (validateGstin(d.partyGstin).valid) {
        gstr1.b2b.count += 1;
        gstr1.b2b.taxableValue = round2(gstr1.b2b.taxableValue + taxable);
        gstr1.b2b.cgst = round2(gstr1.b2b.cgst + cgst);
        gstr1.b2b.sgst = round2(gstr1.b2b.sgst + sgst);
        gstr1.b2b.igst = round2(gstr1.b2b.igst + igst);
        gstr1.b2b.totalGst = round2(gstr1.b2b.totalGst + tax);
        gstr1.b2b.invoiceValue = round2(gstr1.b2b.invoiceValue + grand);
      } else {
        gstr1.b2c.count += 1;
        gstr1.b2c.taxableValue = round2(gstr1.b2c.taxableValue + taxable);
        gstr1.b2c.cgst = round2(gstr1.b2c.cgst + cgst);
        gstr1.b2c.sgst = round2(gstr1.b2c.sgst + sgst);
        gstr1.b2c.igst = round2(gstr1.b2c.igst + igst);
        gstr1.b2c.totalGst = round2(gstr1.b2c.totalGst + tax);
        gstr1.b2c.invoiceValue = round2(gstr1.b2c.invoiceValue + grand);
      }

      const hsnKey = d.hsnSacSummary || 'UNCLASSIFIED';
      if (!hsnMap.has(hsnKey)) {
        hsnMap.set(hsnKey, { hsnSac: hsnKey, count: 0, taxableValue: 0, totalGst: 0 });
      }
      const h = hsnMap.get(hsnKey);
      h.count += 1;
      h.taxableValue = round2(h.taxableValue + taxable);
      h.totalGst = round2(h.totalGst + tax);
    } else {
      inputTaxable = round2(inputTaxable + taxable);
      if (d.itcEligibility === 'eligible') {
        eligibleItcCgst = round2(eligibleItcCgst + cgst);
        eligibleItcSgst = round2(eligibleItcSgst + sgst);
        eligibleItcIgst = round2(eligibleItcIgst + igst);
        eligibleItcTotal = round2(eligibleItcTotal + tax);
      } else if (d.itcEligibility === 'ineligible' || d.itcEligibility === 'blocked_17_5') {
        ineligibleItcTotal = round2(ineligibleItcTotal + Math.abs(tax));
      }
    }
  }

  gstr1.hsnSummary = Array.from(hsnMap.values());

  const netPosition = round2(outputTotal - eligibleItcTotal + rcmGstTotal);
  const netGstPayable = Math.max(0, netPosition);
  const netGstReceivable = netPosition < 0 ? round2(Math.abs(netPosition)) : 0;

  return {
    disclaimer: 'Internal ERP Summary — Based on recorded ERP transactions. Not an officially filed GST Portal return.',
    outputSummary: {
      taxableValue: outputTaxable,
      cgst: outputCgst,
      sgst: outputSgst,
      igst: outputIgst,
      totalOutputGst: outputTotal,
    },
    itcSummary: {
      taxableValue: inputTaxable,
      eligibleCgst: eligibleItcCgst,
      eligibleSgst: eligibleItcSgst,
      eligibleIgst: eligibleItcIgst,
      eligibleItcTotal,
      ineligibleItcTotal,
    },
    liability: {
      rcmGstTotal,
      netGstPayable,
      netGstReceivable,
    },
    gstr1,
    gstr3b: {
      table3_1Outward: {
        taxableValue: outputTaxable,
        igst: outputIgst,
        cgst: outputCgst,
        sgst: outputSgst,
        totalTax: outputTotal,
      },
      table4Itc: {
        eligibleItc: eligibleItcTotal,
        ineligibleItc: ineligibleItcTotal,
        netItcClaimable: eligibleItcTotal,
      },
      table6Payment: {
        outputTaxPayable: outputTotal,
        itcUtilized: Math.min(Math.max(0, outputTotal), Math.max(0, eligibleItcTotal)),
        cashPayableEstimate: netGstPayable,
        excessCreditCarryForward: netGstReceivable,
      },
    },
  };
};

// ── 2. E-Invoice Preparation & IRP Portal Workflow ──────────────────────────

const prepareEinvoiceFromSale = async (saleId, companyId, userId) => {
  const sale = await Sale.findOne({ _id: saleId, saleType: 'invoice' })
    .populate('customer', 'name phone email gstin billingAddress')
    .lean();
  if (!sale) {
    const err = new Error('Eligible Sales Invoice not found.');
    err.statusCode = 404;
    throw err;
  }

  let existing = await EinvoiceRecord.findOne({ sale: sale._id });
  if (existing && existing.irn && existing.status === 'Generated') {
    const err = new Error(`E-Invoice already generated for ${sale.invoiceNumber} (IRN: ${existing.irn}). Duplicate IRN generation blocked.`);
    err.statusCode = 409;
    throw err;
  }

  const company = companyId
    ? await Company.findById(companyId).lean()
    : (await Company.findOne({ isDefault: true }).lean()) || (await Company.findOne({ isActive: true }).lean());

  const sellerGstin = String(company?.gstin || '').toUpperCase();
  const buyerGstin = String(sale.customerGstin || sale.customer?.gstin || '').toUpperCase();
  const sellerCheck = validateGstin(sellerGstin);
  const buyerCheck = validateGstin(buyerGstin);

  const validationErrors = [];
  if (!company) validationErrors.push('Seller Company profile is not configured in Masters.');
  if (!sellerCheck.valid) validationErrors.push(`Seller GSTIN invalid/missing: ${sellerGstin || 'None'}.`);
  if (!buyerCheck.valid) validationErrors.push(`Buyer GSTIN invalid/missing (B2B GSTIN required for IRN): ${buyerGstin || 'None'}.`);
  if (!sale.invoiceNumber) validationErrors.push('Invoice number is required.');
  if (!Array.isArray(sale.items) || sale.items.length === 0) validationErrors.push('Invoice has no line items.');
  else {
    for (const [idx, item] of sale.items.entries()) {
      if (!item.hsnSac) validationErrors.push(`Item #${idx + 1} (${item.name}) is missing HSN/SAC code.`);
    }
  }

  const pos = resolvePlaceOfSupply({
    sellerGstin,
    sellerState: company?.address?.state || '',
    buyerGstin,
    buyerState: sale.billingAddress?.state || sale.customer?.billingAddress?.state || '',
    explicitIsInterstate: Boolean(sale.isInterstate),
  });

  const dt = new Date(sale.invoiceDate || new Date());
  const ddmmyyyy = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;

  const irpPayload = {
    Version: '1.1',
    TranDtls: { TaxSch: 'GST', SupTyp: buyerCheck.valid ? 'B2B' : 'B2C', RegRev: 'N', IgstOnIntra: 'N' },
    DocDtls: { Typ: 'INV', No: sale.invoiceNumber, Dt: ddmmyyyy },
    SellerDtls: {
      Gstin: sellerGstin,
      LglNm: company?.legalName || company?.name || '',
      Addr1: company?.address?.street || company?.address?.city || '',
      Loc: company?.address?.city || '',
      Pin: Number(company?.address?.pincode || 0) || '',
      Stcd: sellerCheck.stateCode || '',
    },
    BuyerDtls: {
      Gstin: buyerGstin,
      LglNm: sale.customerName || sale.customer?.name || '',
      Pos: pos.posStateCode || buyerCheck.stateCode || sellerCheck.stateCode || '',
      Addr1: sale.billingAddress?.street || sale.customer?.billingAddress?.street || '',
      Loc: sale.billingAddress?.city || sale.customer?.billingAddress?.city || '',
      Pin: Number(sale.billingAddress?.pincode || sale.customer?.billingAddress?.pincode || 0) || '',
      Stcd: buyerCheck.stateCode || '',
    },
    ItemList: (sale.items || []).map((item, idx) => ({
      SlNo: String(idx + 1),
      PrdDesc: item.name,
      IsServc: 'N',
      HsnCd: item.hsnSac || '',
      Qty: Number(item.quantity || 1),
      Unit: String(item.unit || 'NOS').toUpperCase(),
      UnitPrice: Number(item.rate || 0),
      TotAmt: round2(Number(item.quantity || 1) * Number(item.rate || 0)),
      Discount: Number(item.discountAmount || 0),
      AssAmt: Number(item.taxableAmount || 0),
      GstRt: Number(item.gstRate || 0),
      CgstAmt: Number(item.cgstAmount || 0),
      SgstAmt: Number(item.sgstAmount || 0),
      IgstAmt: Number(item.igstAmount || 0),
      TotItemVal: Number(item.total || 0),
    })),
    ValDtls: {
      AssVal: Number(sale.subtotal || 0),
      CgstVal: Number(sale.cgstTotal || 0),
      SgstVal: Number(sale.sgstTotal || 0),
      IgstVal: Number(sale.igstTotal || 0),
      RndOffAmt: Number(sale.roundOff || 0),
      TotInvVal: Number(sale.grandTotal || 0),
    },
  };

  const docFields = {
    sale: sale._id,
    invoiceNumber: sale.invoiceNumber,
    invoiceDate: sale.invoiceDate || new Date(),
    company: company?._id || null,
    sellerName: company?.legalName || company?.name || '',
    sellerGstin,
    buyerName: sale.customerName || sale.customer?.name || '',
    buyerGstin,
    placeOfSupply: pos.posStateName || pos.posStateCode,
    taxableValue: round2(sale.subtotal),
    cgstAmount: round2(sale.cgstTotal),
    sgstAmount: round2(sale.sgstTotal),
    igstAmount: round2(sale.igstTotal),
    totalInvoiceValue: round2(sale.grandTotal),
    irpPayload,
    validationErrors,
    status: validationErrors.length === 0 ? 'Ready' : 'Draft',
  };

  if (existing) {
    Object.assign(existing, docFields);
    await existing.save();
  } else {
    existing = await EinvoiceRecord.create({ ...docFields, createdBy: userId });
  }

  await logTaxAudit({
    action: 'einvoice',
    voucherType: 'einvoice',
    voucherId: existing._id,
    voucherNumber: sale.invoiceNumber,
    details: `Prepared E-Invoice IRP payload (${existing.status}${validationErrors.length ? `, ${validationErrors.length} validation warning(s)` : ''})`,
    amount: existing.totalInvoiceValue,
    userId,
  });

  return existing;
};

const submitEinvoiceToPortal = async (einvoiceId, userId) => {
  const rec = await EinvoiceRecord.findById(einvoiceId);
  if (!rec) {
    const err = new Error('E-Invoice record not found.');
    err.statusCode = 404;
    throw err;
  }
  if (rec.irn && rec.status === 'Generated') {
    const err = new Error(`Duplicate IRN prevented: ${rec.invoiceNumber} already has IRN ${rec.irn}.`);
    err.statusCode = 409;
    throw err;
  }
  if (rec.status === 'Cancelled') {
    const err = new Error('Cancelled E-Invoice cannot be submitted.');
    err.statusCode = 409;
    throw err;
  }
  if (Array.isArray(rec.validationErrors) && rec.validationErrors.length > 0) {
    const err = new Error(`Cannot submit E-Invoice due to validation issues: ${rec.validationErrors.join(' ')}`);
    err.statusCode = 400;
    throw err;
  }

  rec.retryCount = Number(rec.retryCount || 0) + 1;
  rec.lastAttemptAt = new Date();

  const portalRes = await gstPortalService.submitIrpEinvoice(rec.irpPayload);
  if (portalRes.submitted) {
    rec.irn = portalRes.irn;
    rec.ackNo = portalRes.ackNo;
    rec.ackDate = portalRes.ackDate;
    rec.signedQrCode = portalRes.signedQrCode;
    rec.status = 'Generated';
    rec.lastError = '';
  } else {
    rec.status = portalRes.reasonCode === 'CREDENTIALS_MISSING' ? 'Pending Portal Integration' : 'Failed';
    rec.lastError = portalRes.message;
  }
  await rec.save();

  await logTaxAudit({
    action: 'einvoice',
    voucherType: 'einvoice',
    voucherId: rec._id,
    voucherNumber: rec.invoiceNumber,
    details: portalRes.submitted
      ? `Generated live IRN ${rec.irn} via IRP`
      : `IRP submission attempt #${rec.retryCount}: ${rec.status} (${portalRes.reasonCode})`,
    amount: rec.totalInvoiceValue,
    userId,
  });

  return { record: rec, portalResponse: portalRes };
};

const cancelEinvoice = async (einvoiceId, { cancelReason, cancelRemarks }, userId) => {
  const rec = await EinvoiceRecord.findById(einvoiceId);
  if (!rec) {
    const err = new Error('E-Invoice record not found.');
    err.statusCode = 404;
    throw err;
  }
  if (rec.status === 'Cancelled') {
    const err = new Error('E-Invoice is already cancelled.');
    err.statusCode = 409;
    throw err;
  }

  if (rec.irn && rec.ackDate) {
    const hoursElapsed = (Date.now() - new Date(rec.ackDate).getTime()) / 3600000;
    if (hoursElapsed > 24) {
      const err = new Error('GST rules permit IRN cancellation on IRP only within 24 hours of generation.');
      err.statusCode = 409;
      throw err;
    }
    const remoteRes = await gstPortalService.cancelIrpEinvoice({ irn: rec.irn, cancelReason, cancelRemarks });
    if (!remoteRes.cancelledRemotely) {
      const err = new Error(remoteRes.message || 'Remote IRP cancellation failed.');
      err.statusCode = 422;
      throw err;
    }
  }

  rec.status = 'Cancelled';
  rec.cancelReason = cancelReason || 'Cancelled in ERP';
  rec.cancelRemarks = cancelRemarks || '';
  rec.cancelledAt = new Date();
  await rec.save();

  await logTaxAudit({
    action: 'cancel',
    voucherType: 'einvoice',
    voucherId: rec._id,
    voucherNumber: rec.invoiceNumber,
    details: `Cancelled E-Invoice ${rec.invoiceNumber}`,
    amount: rec.totalInvoiceValue,
    userId,
  });

  return rec;
};

// ── 3. E-Way Bill Preparation & Portal Workflow ─────────────────────────────

const prepareEwayBillFromSource = async (payload, userId) => {
  const sourceType = payload.sourceType || 'sale';
  let sourceDoc = null;

  if (payload.sourceId) {
    const existingEwb = await EwayBillRecord.findOne({
      sourceType,
      sourceId: payload.sourceId,
      status: { $ne: 'Cancelled' },
    });
    if (existingEwb && existingEwb.ewayBillNumber) {
      const err = new Error(
        `E-Way Bill ${existingEwb.ewayBillNumber} already exists for document ${existingEwb.documentNumber}.`
      );
      err.statusCode = 409;
      throw err;
    }

    if (sourceType === 'sale') {
      sourceDoc = await Sale.findById(payload.sourceId).populate('customer').lean();
    } else if (sourceType === 'purchase') {
      sourceDoc = await Purchase.findById(payload.sourceId).populate('supplier').lean();
    }
    if (!sourceDoc && sourceType !== 'manual') {
      const err = new Error('Selected source document was not found.');
      err.statusCode = 404;
      throw err;
    }
  }

  let company = await Company.findOne({ isDefault: true }).lean();
  if (!company) company = await Company.findOne({ isActive: true }).lean();

  const isInward = payload.supplyDirection === 'Inward' || sourceType === 'purchase';
  const companyCons = {
    name: company?.legalName || company?.name || '',
    gstin: String(company?.gstin || '').toUpperCase(),
    address: company?.address?.street || '',
    state: company?.address?.state || '',
    pincode: company?.address?.pincode || '',
  };

  let partyCons = { name: '', gstin: '', address: '', state: '', pincode: '' };
  if (sourceDoc?.customer) {
    partyCons = {
      name: sourceDoc.customerName || sourceDoc.customer.name,
      gstin: String(sourceDoc.customerGstin || sourceDoc.customer.gstin || '').toUpperCase(),
      address: sourceDoc.billingAddress?.street || sourceDoc.customer.billingAddress?.street || '',
      state: sourceDoc.billingAddress?.state || sourceDoc.customer.billingAddress?.state || '',
      pincode: sourceDoc.billingAddress?.pincode || sourceDoc.customer.billingAddress?.pincode || '',
    };
  } else if (sourceDoc?.supplier) {
    partyCons = {
      name: sourceDoc.supplierName || sourceDoc.supplier.name,
      gstin: String(sourceDoc.supplierGstin || sourceDoc.supplier.gstin || '').toUpperCase(),
      address: sourceDoc.supplier.billingAddress?.street || '',
      state: sourceDoc.supplierState || sourceDoc.supplier.billingAddress?.state || '',
      pincode: sourceDoc.supplier.billingAddress?.pincode || '',
    };
  }

  const consignor = payload.consignor?.name ? payload.consignor : isInward ? partyCons : companyCons;
  const consignee = payload.consignee?.name ? payload.consignee : isInward ? companyCons : partyCons;

  const docNumber = payload.documentNumber || sourceDoc?.invoiceNumber || sourceDoc?.billNumber || `DEL-${Date.now().toString().slice(-6)}`;
  const docDate = payload.documentDate || sourceDoc?.invoiceDate || sourceDoc?.billDate || new Date();
  const totalTaxableValue = round2(payload.totalTaxableValue ?? sourceDoc?.subtotal ?? 0);
  const cgstAmount = round2(payload.cgstAmount ?? sourceDoc?.cgstTotal ?? 0);
  const sgstAmount = round2(payload.sgstAmount ?? sourceDoc?.sgstTotal ?? 0);
  const igstAmount = round2(payload.igstAmount ?? sourceDoc?.igstTotal ?? 0);
  const totalValue = round2(payload.totalValue ?? sourceDoc?.grandTotal ?? totalTaxableValue + cgstAmount + sgstAmount + igstAmount);
  const approxDistanceKm = Math.max(1, Number(payload.approxDistanceKm || 100));
  const transportMode = payload.transportMode || 'Road';
  const itemList = payload.itemList?.length ? payload.itemList : sourceDoc?.items || [];

  const validationErrors = [];
  if (!consignor.name) validationErrors.push('Consignor name is required.');
  if (!consignee.name) validationErrors.push('Consignee name is required.');
  if (consignor.gstin && !validateGstin(consignor.gstin).valid) validationErrors.push('Invalid Consignor GSTIN format.');
  if (consignee.gstin && !validateGstin(consignee.gstin).valid) validationErrors.push('Invalid Consignee GSTIN format.');
  if (!consignor.gstin && !consignee.gstin) validationErrors.push('At least one valid GSTIN (Consignor or Consignee) is required for E-Way Bill.');
  if (transportMode === 'Road' && !payload.vehicleNumber && !payload.transporterId) {
    validationErrors.push('Vehicle number or Transporter ID is required for Road transport.');
  }
  if (!itemList.some((i) => i.hsnSac || i.hsnCode)) {
    validationErrors.push('HSN/SAC code is required on at least one item.');
  }

  const dt = new Date(docDate);
  const ddmmyyyy = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
  const modeCode = { Road: '1', Rail: '2', Air: '3', Ship: '4' }[transportMode] || '1';

  const ewbPayload = {
    supplyType: isInward ? 'I' : 'O',
    subSupplyType: payload.subSupplyType || '1',
    docType: 'INV',
    docNo: docNumber,
    docDate: ddmmyyyy,
    fromGstin: consignor.gstin || 'URP',
    fromTrdName: consignor.name,
    fromAddr1: consignor.address,
    fromPlace: consignor.state,
    fromPincode: Number(consignor.pincode || 0) || '',
    actFromStateCode: Number(resolveStateCode(consignor.gstin, consignor.state).stateCode || 0) || '',
    toGstin: consignee.gstin || 'URP',
    toTrdName: consignee.name,
    toAddr1: consignee.address,
    toPlace: consignee.state,
    toPincode: Number(consignee.pincode || 0) || '',
    actToStateCode: Number(resolveStateCode(consignee.gstin, consignee.state).stateCode || 0) || '',
    totalValue: totalTaxableValue,
    cgstValue: cgstAmount,
    sgstValue: sgstAmount,
    igstValue: igstAmount,
    totInvValue: totalValue,
    transMode: modeCode,
    transDistance: String(approxDistanceKm),
    transporterName: payload.transporterName || '',
    transporterId: payload.transporterId || '',
    vehicleNo: String(payload.vehicleNumber || '').toUpperCase(),
    vehicleType: payload.vehicleType === 'ODC' ? 'O' : 'R',
    itemList: itemList.map((i) => ({
      productName: i.name || i.productName || 'Goods',
      hsnCode: Number(i.hsnSac || i.hsnCode || 0) || '',
      quantity: Number(i.quantity || 1),
      qtyUnit: String(i.unit || 'NOS').toUpperCase(),
      taxableAmount: Number(i.taxableAmount || 0),
      cgstRate: Number(i.gstRate ? (sourceDoc?.isInterstate ? 0 : i.gstRate / 2) : 0),
      sgstRate: Number(i.gstRate ? (sourceDoc?.isInterstate ? 0 : i.gstRate / 2) : 0),
      igstRate: Number(i.gstRate ? (sourceDoc?.isInterstate ? i.gstRate : 0) : 0),
    })),
  };

  let existing = payload.sourceId
    ? await EwayBillRecord.findOne({ sourceType, sourceId: payload.sourceId, status: { $ne: 'Cancelled' } })
    : null;

  const fields = {
    sourceType,
    sourceId: payload.sourceId || null,
    documentNumber: docNumber,
    documentDate: docDate,
    supplyDirection: isInward ? 'Inward' : 'Outward',
    subSupplyType: payload.subSupplyType || 'Supply',
    consignor,
    consignee,
    transporterId: String(payload.transporterId || '').toUpperCase(),
    transporterName: payload.transporterName || '',
    transportMode,
    vehicleNumber: String(payload.vehicleNumber || '').toUpperCase(),
    vehicleType: payload.vehicleType || 'Regular',
    transportDocNo: payload.transportDocNo || '',
    approxDistanceKm,
    itemList,
    totalTaxableValue,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalValue,
    ewbPayload,
    validationErrors,
    status: validationErrors.length === 0 ? 'Ready' : 'Draft',
  };

  if (existing) {
    Object.assign(existing, fields);
    await existing.save();
  } else {
    existing = await EwayBillRecord.create({ ...fields, createdBy: userId });
  }

  await logTaxAudit({
    action: 'ewaybill',
    voucherType: 'ewaybill',
    voucherId: existing._id,
    voucherNumber: existing.documentNumber,
    details: `Prepared E-Way Bill payload for ${existing.documentNumber} (${existing.status})`,
    amount: existing.totalValue,
    userId,
  });

  return existing;
};

const submitEwayBillToPortal = async (ewbId, userId) => {
  const rec = await EwayBillRecord.findById(ewbId);
  if (!rec) {
    const err = new Error('E-Way Bill record not found.');
    err.statusCode = 404;
    throw err;
  }
  if (rec.ewayBillNumber && ['Generated', 'Extended'].includes(rec.status)) {
    const err = new Error(`E-Way Bill ${rec.ewayBillNumber} already exists for ${rec.documentNumber}.`);
    err.statusCode = 409;
    throw err;
  }
  if (rec.validationErrors?.length > 0) {
    const err = new Error(`Validation issues must be resolved first: ${rec.validationErrors.join(' ')}`);
    err.statusCode = 400;
    throw err;
  }

  rec.retryCount = Number(rec.retryCount || 0) + 1;
  rec.lastAttemptAt = new Date();
  const portalRes = await gstPortalService.submitEwbGeneration(rec.ewbPayload);

  if (portalRes.submitted) {
    rec.ewayBillNumber = portalRes.ewayBillNumber;
    rec.ewayBillDate = portalRes.ewayBillDate;
    rec.validUntil = portalRes.validUntil;
    rec.status = 'Generated';
    rec.lastError = '';
  } else {
    rec.status = portalRes.reasonCode === 'CREDENTIALS_MISSING' ? 'Pending Portal Integration' : 'Failed';
    rec.lastError = portalRes.message;
  }
  await rec.save();

  await logTaxAudit({
    action: 'ewaybill',
    voucherType: 'ewaybill',
    voucherId: rec._id,
    voucherNumber: rec.documentNumber,
    details: portalRes.submitted ? `Generated E-Way Bill ${rec.ewayBillNumber}` : `EWB submission (${rec.status})`,
    amount: rec.totalValue,
    userId,
  });

  return { record: rec, portalResponse: portalRes };
};

const extendEwayBill = async (ewbId, { remainingDistanceKm, reason, vehicleNumber }, userId) => {
  const rec = await EwayBillRecord.findById(ewbId);
  if (!rec) {
    const err = new Error('E-Way Bill record not found.');
    err.statusCode = 404;
    throw err;
  }
  if (rec.status === 'Cancelled') {
    const err = new Error('Cannot extend a cancelled E-Way Bill.');
    err.statusCode = 409;
    throw err;
  }

  const dist = Math.max(1, Number(remainingDistanceKm || rec.approxDistanceKm || 100));
  const extraDays = Math.max(1, Math.ceil(dist / 200));
  const baseDate = rec.validUntil ? new Date(rec.validUntil) : new Date();
  const newValidUntil = new Date(baseDate.getTime() + extraDays * 86400000);

  if (vehicleNumber) rec.vehicleNumber = String(vehicleNumber).toUpperCase();
  rec.validUntil = newValidUntil;
  if (rec.ewayBillNumber) rec.status = 'Extended';
  rec.extensionHistory.push({
    remainingDistanceKm: dist,
    reason: reason || 'Transit extension',
    newValidUntil,
    vehicleNumber: rec.vehicleNumber,
  });
  await rec.save();

  await logTaxAudit({
    action: 'ewaybill',
    voucherType: 'ewaybill',
    voucherId: rec._id,
    voucherNumber: rec.documentNumber,
    details: `Extended E-Way Bill validity (+${extraDays} day(s)) for ${rec.documentNumber}`,
    amount: rec.totalValue,
    userId,
  });

  return rec;
};

const cancelEwayBill = async (ewbId, { cancelReason }, userId) => {
  const rec = await EwayBillRecord.findById(ewbId);
  if (!rec) {
    const err = new Error('E-Way Bill record not found.');
    err.statusCode = 404;
    throw err;
  }
  if (rec.status === 'Cancelled') {
    const err = new Error('E-Way Bill is already cancelled.');
    err.statusCode = 409;
    throw err;
  }
  rec.status = 'Cancelled';
  rec.cancelReason = cancelReason || 'Cancelled in ERP';
  rec.cancelledAt = new Date();
  await rec.save();

  await logTaxAudit({
    action: 'cancel',
    voucherType: 'ewaybill',
    voucherId: rec._id,
    voucherNumber: rec.documentNumber,
    details: `Cancelled E-Way Bill ${rec.documentNumber}: ${rec.cancelReason}`,
    amount: rec.totalValue,
    userId,
  });

  return rec;
};

// ── 4. Configurable TDS & TCS Rules & Transactions ──────────────────────────

const generateTdsTcsNumber = async (taxCategory, session = null) => {
  const prefix = taxCategory === 'TCS' ? 'TCS-2627-' : 'TDS-2627-';
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  const docs = await withSession(
    TdsTcsTransaction.find({ transactionNumber: regex }).select('transactionNumber').lean(),
    session
  );
  let maxNum = 0;
  for (const d of docs) {
    const m = String(d.transactionNumber || '').match(regex);
    if (m?.[1]) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
};

const getPriorCumulativePartyAmount = async ({ taxCategory, partyId, sectionCode, financialYear, session = null }) => {
  const prior = await withSession(
    TdsTcsTransaction.find({
      taxCategory,
      partyId,
      sectionCode,
      financialYear,
      status: { $ne: 'Reversed' },
    })
      .select('taxableAmount')
      .lean(),
    session
  );
  return round2(prior.reduce((s, t) => s + Number(t.taxableAmount || 0), 0));
};

const previewTdsOrTcs = async (payload) => {
  const taxCategory = payload.taxCategory === 'TCS' ? 'TCS' : 'TDS';
  const rule = await TaxConfigRule.findById(payload.ruleId).lean();
  if (!rule || rule.ruleType !== taxCategory) {
    const err = new Error(`Selected ${taxCategory} configuration rule was not found.`);
    err.statusCode = 404;
    throw err;
  }

  let partyDoc = null;
  if (payload.partyId) {
    partyDoc =
      taxCategory === 'TDS'
        ? await Supplier.findById(payload.partyId).select('name pan gstin').lean()
        : await Customer.findById(payload.partyId).select('name gstin').lean();
  }

  const txDate = payload.transactionDate ? new Date(payload.transactionDate) : new Date();
  const financialYear = getFinancialYear(txDate);
  const prior = payload.partyId
    ? await getPriorCumulativePartyAmount({
        taxCategory,
        partyId: payload.partyId,
        sectionCode: rule.sectionCode,
        financialYear,
      })
    : 0;

  const pan = payload.partyPan || partyDoc?.pan || '';
  const gstin = payload.partyGstin || partyDoc?.gstin || '';

  const calc =
    taxCategory === 'TDS'
      ? computeTdsCalculation({
          grossAmount: payload.taxableAmount,
          sectionRule: rule,
          cumulativePriorAmount: prior,
          pan,
          gstin,
          isExempt: Boolean(payload.isExempt),
          transactionDate: txDate,
          overrideRate: payload.overrideRate,
        })
      : computeTcsCalculation({
          grossAmount: payload.taxableAmount,
          sectionRule: rule,
          cumulativePriorAmount: prior,
          pan,
          gstin,
          buyerExempt: Boolean(payload.isExempt),
          transactionDate: txDate,
          overrideRate: payload.overrideRate,
        });

  return {
    rule,
    priorCumulativeAmount: prior,
    financialYear,
    quarter: getTaxQuarter(txDate),
    calculation: calc,
  };
};

const recordTdsTcsTransaction = async (payload, userId) =>
  runInTransaction(async (session) => {
    const taxCategory = payload.taxCategory === 'TCS' ? 'TCS' : 'TDS';
    const rule = await withSession(TaxConfigRule.findById(payload.ruleId).lean(), session);
    if (!rule || rule.ruleType !== taxCategory) {
      const err = new Error(`Selected ${taxCategory} configuration rule was not found.`);
      err.statusCode = 404;
      throw err;
    }

    const partyDoc =
      taxCategory === 'TDS'
        ? await withSession(Supplier.findById(payload.partyId).select('name pan gstin ledgerAccount').lean(), session)
        : await withSession(Customer.findById(payload.partyId).select('name gstin ledgerAccount').lean(), session);

    if (!partyDoc) {
      const err = new Error(`${taxCategory === 'TDS' ? 'Supplier' : 'Customer'} not found in Masters.`);
      err.statusCode = 404;
      throw err;
    }

    const sourceModel = payload.sourceModel || 'Manual';
    const sourceId = payload.sourceId || null;
    if (sourceId) {
      const existingDup = await withSession(
        TdsTcsTransaction.findOne({
          taxCategory,
          sourceModel,
          sourceId,
          ruleId: rule._id,
          status: { $ne: 'Reversed' },
        }).lean(),
        session
      );
      if (existingDup) {
        const err = new Error(
          `Duplicate ${taxCategory} prevented: ${existingDup.transactionNumber} already recorded for this document & section ${rule.sectionCode}.`
        );
        err.statusCode = 409;
        throw err;
      }
    }

    const txDate = payload.transactionDate ? new Date(payload.transactionDate) : new Date();
    const financialYear = getFinancialYear(txDate);
    const quarter = getTaxQuarter(txDate);
    const prior = await getPriorCumulativePartyAmount({
      taxCategory,
      partyId: partyDoc._id,
      sectionCode: rule.sectionCode,
      financialYear,
      session,
    });

    const partyPan = extractPan(payload.partyPan || partyDoc.pan || '', payload.partyGstin || partyDoc.gstin || '');
    const partyGstin = String(payload.partyGstin || partyDoc.gstin || '').toUpperCase();
    const grossAmount = round2(payload.taxableAmount);

    const calc =
      taxCategory === 'TDS'
        ? computeTdsCalculation({
            grossAmount,
            sectionRule: rule,
            cumulativePriorAmount: prior,
            pan: partyPan,
            gstin: partyGstin,
            isExempt: Boolean(payload.isExempt),
            transactionDate: txDate,
            overrideRate: payload.overrideRate,
          })
        : computeTcsCalculation({
            grossAmount,
            sectionRule: rule,
            cumulativePriorAmount: prior,
            pan: partyPan,
            gstin: partyGstin,
            buyerExempt: Boolean(payload.isExempt),
            transactionDate: txDate,
            overrideRate: payload.overrideRate,
          });

    if (!calc.applicable) {
      const err = new Error(`${taxCategory} not applicable: ${calc.reason}`);
      err.statusCode = 400;
      throw err;
    }

    const txNumber = await generateTdsTcsNumber(taxCategory, session);
    const taxAmount = taxCategory === 'TDS' ? calc.tdsAmount : calc.tcsAmount;
    const netAmount = taxCategory === 'TDS' ? calc.netPayable : calc.totalWithTcs;

    const [created] = await TdsTcsTransaction.create(
      [
        {
          taxCategory,
          transactionNumber: txNumber,
          ruleId: rule._id,
          sectionCode: rule.sectionCode,
          rate: calc.appliedRate,
          noPanApplied: Boolean(calc.noPanApplied),
          partyType: taxCategory === 'TDS' ? 'supplier' : 'customer',
          partyId: partyDoc._id,
          partyName: partyDoc.name,
          partyPan,
          partyGstin,
          sourceModel,
          sourceId,
          sourceNumber: payload.sourceNumber || '',
          transactionDate: txDate,
          financialYear,
          quarter,
          taxableAmount: grossAmount,
          taxAmount,
          netAmount,
          paymentReference: payload.paymentReference || '',
          status: taxCategory === 'TDS' ? 'Deducted' : 'Collected',
          notes: payload.notes || '',
          createdBy: userId,
        },
      ],
      session ? { session } : undefined
    );

    // Accounting double-entry integration
    if (taxAmount > 0) {
      const taxCtrlKey = taxCategory === 'TDS' ? 'TDS_PAYABLE' : 'TCS_PAYABLE';
      const partyCtrlKey = taxCategory === 'TDS' ? 'PAYABLE' : 'RECEIVABLE';
      const taxAccount = await ensureTaxControlAccount(taxCtrlKey, userId, session);
      const partyAccount = await ensureControlAccount(partyCtrlKey, userId, session);

      const entryNumber = await generateVoucherNumber('JRN-2627-', session);
      const [jrnDoc] = await JournalEntry.create(
        [
          {
            entryNumber,
            voucherType: 'journal',
            entryDate: txDate,
            reference: txNumber,
            narration: `${taxCategory} Sec ${rule.sectionCode} (${calc.appliedRate}%) — ${partyDoc.name}`,
            status: 'Posted',
            lines: [
              {
                account: partyAccount._id,
                accountCode: partyAccount.code,
                accountName: partyAccount.name,
                partyType: taxCategory === 'TDS' ? 'supplier' : 'customer',
                partyId: partyDoc._id,
                partyName: partyDoc.name,
                debit: taxAmount,
                credit: 0,
                lineNarration: `${taxCategory} adjustment ${txNumber}`,
              },
              {
                account: taxAccount._id,
                accountCode: taxAccount.code,
                accountName: taxAccount.name,
                partyType: 'none',
                partyName: taxAccount.name,
                debit: 0,
                credit: taxAmount,
                lineNarration: `${taxCategory} Sec ${rule.sectionCode} payable`,
              },
            ],
            totalDebit: taxAmount,
            totalCredit: taxAmount,
            amount: taxAmount,
            postedAt: new Date(),
            postedBy: userId,
            createdBy: userId,
          },
        ],
        session ? { session } : undefined
      );
      await postToLedger(jrnDoc, userId, 'post', session);
      created.journalEntryId = jrnDoc._id;
      await created.save(session ? { session } : undefined);
    }

    await logTaxAudit({
      action: taxCategory === 'TDS' ? 'tds' : 'tcs',
      voucherType: taxCategory.toLowerCase(),
      voucherId: created._id,
      voucherNumber: txNumber,
      details: `${taxCategory} ${rule.sectionCode} @ ${calc.appliedRate}% on ₹${grossAmount} -> ₹${taxAmount} (${partyDoc.name})`,
      amount: taxAmount,
      userId,
      session,
    });

    return created;
  });

const reverseTdsTcsTransaction = async (id, reason, userId) =>
  runInTransaction(async (session) => {
    const doc = await withSession(TdsTcsTransaction.findById(id), session);
    if (!doc) {
      const err = new Error('TDS/TCS transaction not found.');
      err.statusCode = 404;
      throw err;
    }
    if (doc.status === 'Reversed') {
      const err = new Error('Transaction is already reversed.');
      err.statusCode = 409;
      throw err;
    }
    if (doc.status === 'Deposited') {
      const err = new Error('Deposited challan tax entry cannot be reversed directly.');
      err.statusCode = 409;
      throw err;
    }

    if (doc.journalEntryId) {
      const origJrn = await withSession(JournalEntry.findById(doc.journalEntryId), session);
      if (origJrn && origJrn.status === 'Posted') {
        const revNumber = await generateVoucherNumber('REV-2627-', session);
        const revLines = origJrn.lines.map((l) => ({
          account: l.account,
          accountCode: l.accountCode,
          accountName: l.accountName,
          partyType: l.partyType || 'none',
          partyId: l.partyId || null,
          partyName: l.partyName || '',
          debit: round2(l.credit),
          credit: round2(l.debit),
          lineNarration: `Reversal of ${doc.transactionNumber}`,
        }));
        const [revDoc] = await JournalEntry.create(
          [
            {
              entryNumber: revNumber,
              voucherType: 'reversal',
              entryDate: new Date(),
              reference: doc.transactionNumber,
              narration: reason || `Reversal of ${doc.transactionNumber}`,
              status: 'Posted',
              lines: revLines,
              totalDebit: origJrn.totalCredit,
              totalCredit: origJrn.totalDebit,
              amount: origJrn.totalDebit,
              reversedEntryId: origJrn._id,
              reversedEntryNumber: origJrn.entryNumber,
              postedAt: new Date(),
              postedBy: userId,
              createdBy: userId,
            },
          ],
          session ? { session } : undefined
        );
        await postToLedger(revDoc, userId, 'reverse', session);
        origJrn.status = 'Reversed';
        origJrn.reversedByEntryId = revDoc._id;
        origJrn.reversedByEntryNumber = revDoc.entryNumber;
        await origJrn.save(session ? { session } : undefined);
      }
    }

    doc.status = 'Reversed';
    await doc.save(session ? { session } : undefined);

    await logTaxAudit({
      action: 'reverse',
      voucherType: doc.taxCategory.toLowerCase(),
      voucherId: doc._id,
      voucherNumber: doc.transactionNumber,
      details: reason || `Reversed ${doc.transactionNumber}`,
      amount: doc.taxAmount,
      userId,
      session,
    });

    return doc;
  });

module.exports = {
  NON_ACTIVE_STATUSES,
  logTaxAudit,
  syncGstFromErpDocuments,
  classifyItcEligibility,
  recordManualGstEntry,
  buildGstSummaryReports,
  prepareEinvoiceFromSale,
  submitEinvoiceToPortal,
  cancelEinvoice,
  prepareEwayBillFromSource,
  submitEwayBillToPortal,
  extendEwayBill,
  cancelEwayBill,
  previewTdsOrTcs,
  recordTdsTcsTransaction,
  reverseTdsTcsTransaction,
};
