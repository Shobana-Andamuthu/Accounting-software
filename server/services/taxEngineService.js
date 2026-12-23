const ChartAccount = require('../models/ChartAccount');

const round2 = (val) => Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

const INDIA_STATE_CODES = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
};

const STATE_NAME_TO_CODE = Object.fromEntries(
  Object.entries(INDIA_STATE_CODES).map(([code, name]) => [name.toLowerCase(), code])
);

const TAX_CONTROL_ACCOUNTS = {
  OUTPUT_CGST: {
    code: '2101',
    name: 'Output CGST Payable',
    accountType: 'Liability',
    subType: 'Duties & Taxes',
    balanceType: 'credit',
  },
  OUTPUT_SGST: {
    code: '2102',
    name: 'Output SGST Payable',
    accountType: 'Liability',
    subType: 'Duties & Taxes',
    balanceType: 'credit',
  },
  OUTPUT_IGST: {
    code: '2103',
    name: 'Output IGST Payable',
    accountType: 'Liability',
    subType: 'Duties & Taxes',
    balanceType: 'credit',
  },
  INPUT_CGST: {
    code: '1301',
    name: 'Input CGST Receivable (ITC)',
    accountType: 'Asset',
    subType: 'Duties & Taxes (ITC)',
    balanceType: 'debit',
  },
  INPUT_SGST: {
    code: '1302',
    name: 'Input SGST Receivable (ITC)',
    accountType: 'Asset',
    subType: 'Duties & Taxes (ITC)',
    balanceType: 'debit',
  },
  INPUT_IGST: {
    code: '1303',
    name: 'Input IGST Receivable (ITC)',
    accountType: 'Asset',
    subType: 'Duties & Taxes (ITC)',
    balanceType: 'debit',
  },
  TDS_PAYABLE: {
    code: '2110',
    name: 'TDS Payable',
    accountType: 'Liability',
    subType: 'Duties & Taxes',
    balanceType: 'credit',
  },
  TCS_PAYABLE: {
    code: '2120',
    name: 'TCS Payable',
    accountType: 'Liability',
    subType: 'Duties & Taxes',
    balanceType: 'credit',
  },
  TAX_EXPENSE: {
    code: '5201',
    name: 'Tax Expense & RCM Liability',
    accountType: 'Expense',
    subType: 'Taxes & Levies',
    balanceType: 'debit',
  },
};

const validateGstin = (gstin = '') => {
  const clean = String(gstin || '').trim().toUpperCase();
  if (!clean) return { valid: false, gstin: '', stateCode: '', stateName: '', pan: '', reason: 'GSTIN is empty' };
  const valid = GSTIN_REGEX.test(clean);
  const stateCode = clean.slice(0, 2);
  const pan = clean.slice(2, 12);
  return {
    valid: valid && Boolean(INDIA_STATE_CODES[stateCode]),
    gstin: clean,
    stateCode,
    stateName: INDIA_STATE_CODES[stateCode] || '',
    pan: PAN_REGEX.test(pan) ? pan : '',
    reason: !valid ? 'Invalid 15-character GSTIN format' : !INDIA_STATE_CODES[stateCode] ? 'Unknown GST state code' : '',
  };
};

const validatePan = (pan = '') => {
  const clean = String(pan || '').trim().toUpperCase();
  if (!clean) return { valid: false, pan: '', reason: 'PAN is empty' };
  const valid = PAN_REGEX.test(clean);
  return {
    valid,
    pan: clean,
    reason: valid ? '' : 'Invalid 10-character PAN format (expected e.g. ABCDE1234F)',
  };
};

const extractPan = (explicitPan = '', gstin = '') => {
  const p = validatePan(explicitPan);
  if (p.valid) return p.pan;
  const g = validateGstin(gstin);
  return g.pan || '';
};

const resolveStateCode = (gstin = '', stateName = '') => {
  const g = validateGstin(gstin);
  if (g.stateCode && INDIA_STATE_CODES[g.stateCode]) {
    return { stateCode: g.stateCode, stateName: INDIA_STATE_CODES[g.stateCode] };
  }
  const cleanState = String(stateName || '').trim().toLowerCase();
  if (cleanState) {
    if (STATE_NAME_TO_CODE[cleanState]) {
      const code = STATE_NAME_TO_CODE[cleanState];
      return { stateCode: code, stateName: INDIA_STATE_CODES[code] };
    }
    for (const [nameKey, code] of Object.entries(STATE_NAME_TO_CODE)) {
      if (cleanState.includes(nameKey) || nameKey.includes(cleanState)) {
        return { stateCode: code, stateName: INDIA_STATE_CODES[code] };
      }
    }
  }
  return { stateCode: '', stateName: String(stateName || '').trim() };
};

const resolvePlaceOfSupply = ({
  sellerGstin = '',
  sellerState = '',
  buyerGstin = '',
  buyerState = '',
  explicitIsInterstate,
}) => {
  const seller = resolveStateCode(sellerGstin, sellerState);
  const buyer = resolveStateCode(buyerGstin, buyerState);
  if (typeof explicitIsInterstate === 'boolean') {
    return {
      isInterstate: explicitIsInterstate,
      supplyType: explicitIsInterstate ? 'inter_state' : 'intra_state',
      sellerStateCode: seller.stateCode,
      posStateCode: buyer.stateCode || seller.stateCode,
      posStateName: buyer.stateName || seller.stateName,
    };
  }
  const isInterstate = Boolean(seller.stateCode && buyer.stateCode && seller.stateCode !== buyer.stateCode);
  return {
    isInterstate,
    supplyType: isInterstate ? 'inter_state' : 'intra_state',
    sellerStateCode: seller.stateCode,
    posStateCode: buyer.stateCode || seller.stateCode,
    posStateName: buyer.stateName || seller.stateName,
  };
};

/**
 * Shared single-source-of-truth GST line-item & document calculator for Sales, Purchase, and GST & Tax.
 */
const computeGstBreakdown = ({
  rawItems = [],
  isInterstate = false,
  isReverseCharge = false,
  isExempt = false,
  productMap = new Map(),
  priceField = 'sellingPrice',
  includePurchaseFields = false,
}) => {
  let subtotal = 0;
  let totalDiscount = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  let totalTax = 0;

  const items = rawItems.map((raw) => {
    const prod = raw.product ? productMap.get(String(raw.product)) : null;
    if (raw.product && !prod) {
      const err = new Error('Selected product does not exist in Masters.');
      err.statusCode = 400;
      throw err;
    }

    const quantity = Math.max(0.01, Number(raw.quantity || 1));
    const defaultRate =
      priceField === 'purchasePrice'
        ? Number(prod?.purchasePrice ?? prod?.buyingPrice ?? 0)
        : Number(prod?.sellingPrice || 0);
    const rate =
      raw.rate !== undefined && raw.rate !== '' ? Math.max(0, Number(raw.rate)) : defaultRate;
    const discountPct = Math.min(100, Math.max(0, Number(raw.discountPct || 0)));
    const rawGst =
      raw.gstRate !== undefined && raw.gstRate !== '' ? Math.min(100, Math.max(0, Number(raw.gstRate))) : Number(prod?.gstRate ?? 18);
    const gstRate = isExempt ? 0 : rawGst;

    const gross = round2(quantity * rate);
    const discountAmount = round2(gross * (discountPct / 100));
    const taxableAmount = round2(gross - discountAmount);
    const lineTax = isExempt ? 0 : round2(taxableAmount * (gstRate / 100));

    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;
    if (lineTax > 0) {
      if (isInterstate) {
        igstAmount = lineTax;
      } else {
        cgstAmount = round2(lineTax / 2);
        sgstAmount = round2(lineTax - cgstAmount);
      }
    }

    // For invoice payable total: if Reverse Charge applies and caller explicitly flags excludeTaxFromPartyTotal, party is paid ex-tax while RCM liability tracks lineTax. Standard flow adds lineTax.
    const total = round2(taxableAmount + lineTax);

    subtotal = round2(subtotal + taxableAmount);
    totalDiscount = round2(totalDiscount + discountAmount);
    cgstTotal = round2(cgstTotal + cgstAmount);
    sgstTotal = round2(sgstTotal + sgstAmount);
    igstTotal = round2(igstTotal + igstAmount);
    totalTax = round2(totalTax + lineTax);

    const baseLine = {
      product: prod?._id || raw.product || null,
      name: (raw.name || prod?.name || 'Line Item').trim(),
      sku: (raw.sku || prod?.sku || '').trim(),
      hsnSac: (raw.hsnSac || prod?.hsnSacCode || prod?.hsnSac || '').trim(),
      quantity,
      unit: (raw.unit || prod?.unit || 'pcs').trim(),
      rate,
      discountPct,
      discountAmount,
      taxableAmount,
      gstRate,
      cgstAmount,
      sgstAmount,
      igstAmount,
      totalTax: lineTax,
      total,
    };

    if (includePurchaseFields) {
      return {
        ...baseLine,
        poItemId: raw.poItemId || null,
        orderedQuantity: raw.orderedQuantity !== undefined ? Number(raw.orderedQuantity) : quantity,
        previouslyReceivedQty: raw.previouslyReceivedQty !== undefined ? Number(raw.previouslyReceivedQty) : 0,
        rejectedQuantity: Number(raw.rejectedQuantity || 0),
        specifications: raw.specifications || '',
      };
    }
    return baseLine;
  });

  const exactTotal = round2(subtotal + totalTax);
  const grandTotal = Math.round(exactTotal);
  const roundOff = round2(grandTotal - exactTotal);

  return {
    items,
    subtotal,
    totalDiscount,
    cgstTotal,
    sgstTotal,
    igstTotal,
    totalTax,
    roundOff,
    grandTotal,
    isReverseCharge: Boolean(isReverseCharge),
    isExempt: Boolean(isExempt),
  };
};

/**
 * Indian Financial Year (Apr-Mar), Quarter (Q1-Q4), and YYYY-MM tax period helpers.
 */
const getFinancialYear = (d = new Date()) => {
  const dt = new Date(d);
  const yr = dt.getUTCFullYear();
  const mon = dt.getUTCMonth() + 1;
  const startYr = mon >= 4 ? yr : yr - 1;
  return `${startYr}-${String(startYr + 1).slice(-2)}`;
};

const getTaxQuarter = (d = new Date()) => {
  const mon = new Date(d).getUTCMonth() + 1;
  if (mon >= 4 && mon <= 6) return 'Q1';
  if (mon >= 7 && mon <= 9) return 'Q2';
  if (mon >= 10 && mon <= 12) return 'Q3';
  return 'Q4';
};

const getTaxPeriodKey = (d = new Date()) => {
  const dt = new Date(d);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
};

const isRuleEffectiveOnDate = (rule, dt = new Date()) => {
  if (!rule || rule.isActive === false) return false;
  const target = new Date(dt).getTime();
  if (rule.effectiveFrom && target < new Date(rule.effectiveFrom).getTime()) return false;
  if (rule.effectiveTo) {
    const end = new Date(rule.effectiveTo);
    end.setHours(23, 59, 59, 999);
    if (target > end.getTime()) return false;
  }
  return true;
};

/**
 * Configurable rule-driven TDS calculator (validates effective date, thresholds, exemptions & PAN status).
 */
const computeTdsCalculation = ({
  grossAmount = 0,
  sectionRule,
  cumulativePriorAmount = 0,
  pan = '',
  gstin = '',
  isExempt = false,
  transactionDate = new Date(),
  overrideRate,
}) => {
  const taxableBase = round2(Math.max(0, Number(grossAmount || 0)));
  if (!sectionRule) {
    return {
      applicable: false,
      reason: 'No TDS rule selected.',
      sectionCode: '',
      appliedRate: 0,
      taxableBase,
      tdsAmount: 0,
      netPayable: taxableBase,
      hasValidPan: false,
      thresholdApplied: 0,
    };
  }

  if (!isRuleEffectiveOnDate(sectionRule, transactionDate)) {
    return {
      applicable: false,
      reason: `TDS section ${sectionRule.sectionCode} is inactive or not effective on selected date.`,
      sectionCode: sectionRule.sectionCode,
      appliedRate: 0,
      taxableBase,
      tdsAmount: 0,
      netPayable: taxableBase,
      hasValidPan: validatePan(extractPan(pan, gstin)).valid,
      thresholdApplied: Number(sectionRule.annualThreshold || 0),
    };
  }

  if (isExempt && sectionRule.exemptionsAllowed !== false) {
    return {
      applicable: false,
      reason: 'Party / transaction marked exempt under valid declaration or certificate.',
      sectionCode: sectionRule.sectionCode,
      appliedRate: 0,
      taxableBase,
      tdsAmount: 0,
      netPayable: taxableBase,
      hasValidPan: validatePan(extractPan(pan, gstin)).valid,
      thresholdApplied: Number(sectionRule.annualThreshold || 0),
    };
  }

  const singleLimit = Number(sectionRule.singleThreshold || 0);
  const annualLimit = Number(sectionRule.annualThreshold || 0);
  const projectedTotal = round2(Number(cumulativePriorAmount || 0) + taxableBase);

  const passesSingle = singleLimit > 0 && taxableBase >= singleLimit;
  const passesAnnual = annualLimit > 0 && projectedTotal >= annualLimit;
  const hasAnyLimit = singleLimit > 0 || annualLimit > 0;

  if (hasAnyLimit && !passesSingle && !passesAnnual) {
    return {
      applicable: false,
      reason: `Below configurable threshold (Single: ₹${singleLimit.toLocaleString('en-IN')}, Cumulative: ₹${projectedTotal.toLocaleString('en-IN')} / ₹${annualLimit.toLocaleString('en-IN')}).`,
      sectionCode: sectionRule.sectionCode,
      appliedRate: 0,
      taxableBase,
      tdsAmount: 0,
      netPayable: taxableBase,
      hasValidPan: validatePan(extractPan(pan, gstin)).valid,
      thresholdApplied: annualLimit || singleLimit,
    };
  }

  const extracted = extractPan(pan, gstin);
  const hasValidPan = validatePan(extracted).valid;
  let appliedRate = Number(sectionRule.rate || 0);
  if (!hasValidPan && Number(sectionRule.noPanRate || 0) > appliedRate) {
    appliedRate = Number(sectionRule.noPanRate);
  }
  if (overrideRate !== undefined && overrideRate !== '' && overrideRate !== null) {
    appliedRate = Math.min(100, Math.max(0, Number(overrideRate)));
  }

  const tdsAmount = round2(taxableBase * (appliedRate / 100));
  const netPayable = round2(Math.max(0, taxableBase - tdsAmount));

  return {
    applicable: tdsAmount > 0,
    reason: !hasValidPan && Number(sectionRule.noPanRate || 0) > Number(sectionRule.rate || 0)
      ? `Higher no-PAN rate (${appliedRate}%) applied cleanly.`
      : 'Applicable under configured TDS rule & threshold.',
    sectionCode: sectionRule.sectionCode,
    appliedRate,
    taxableBase,
    tdsAmount,
    netPayable,
    hasValidPan,
    pan: extracted,
    noPanApplied: !hasValidPan && Number(sectionRule.noPanRate || 0) > Number(sectionRule.rate || 0),
    thresholdApplied: passesAnnual ? annualLimit : singleLimit,
  };
};

/**
 * Configurable rule-driven TCS calculator (validates effective date, thresholds, exemptions & PAN).
 */
const computeTcsCalculation = ({
  grossAmount = 0,
  sectionRule,
  cumulativePriorAmount = 0,
  pan = '',
  gstin = '',
  buyerExempt = false,
  transactionDate = new Date(),
  overrideRate,
}) => {
  const gross = round2(Math.max(0, Number(grossAmount || 0)));
  if (!sectionRule) {
    return {
      applicable: false,
      reason: 'No TCS rule selected.',
      sectionCode: '',
      appliedRate: 0,
      taxableBase: gross,
      tcsAmount: 0,
      totalWithTcs: gross,
      hasValidPan: false,
      thresholdApplied: 0,
    };
  }

  if (!isRuleEffectiveOnDate(sectionRule, transactionDate)) {
    return {
      applicable: false,
      reason: `TCS section ${sectionRule.sectionCode} is inactive or not effective on selected date.`,
      sectionCode: sectionRule.sectionCode,
      appliedRate: 0,
      taxableBase: gross,
      tcsAmount: 0,
      totalWithTcs: gross,
      hasValidPan: validatePan(extractPan(pan, gstin)).valid,
      thresholdApplied: Number(sectionRule.annualThreshold || 0),
    };
  }

  if (buyerExempt && sectionRule.exemptionsAllowed !== false) {
    return {
      applicable: false,
      reason: 'Buyer / transaction qualifies for configured TCS exemption.',
      sectionCode: sectionRule.sectionCode,
      appliedRate: 0,
      taxableBase: gross,
      tcsAmount: 0,
      totalWithTcs: gross,
      hasValidPan: validatePan(extractPan(pan, gstin)).valid,
      thresholdApplied: Number(sectionRule.annualThreshold || 0),
    };
  }

  const singleLimit = Number(sectionRule.singleThreshold || 0);
  const annualLimit = Number(sectionRule.annualThreshold || 0);
  const prior = Number(cumulativePriorAmount || 0);
  const projectedTotal = round2(prior + gross);

  let taxableBase = gross;
  if (annualLimit > 0) {
    if (projectedTotal <= annualLimit && (singleLimit <= 0 || gross < singleLimit)) {
      return {
        applicable: false,
        reason: `Below configurable TCS annual threshold (₹${projectedTotal.toLocaleString('en-IN')} / ₹${annualLimit.toLocaleString('en-IN')}).`,
        sectionCode: sectionRule.sectionCode,
        appliedRate: 0,
        taxableBase: 0,
        tcsAmount: 0,
        totalWithTcs: gross,
        hasValidPan: validatePan(extractPan(pan, gstin)).valid,
        thresholdApplied: annualLimit,
      };
    }
    // Tax applies only on the amount exceeding the annual threshold once crossed
    taxableBase = prior >= annualLimit ? gross : round2(Math.max(0, projectedTotal - annualLimit));
  } else if (singleLimit > 0 && gross < singleLimit) {
    return {
      applicable: false,
      reason: `Below configurable single-transaction TCS threshold (₹${singleLimit.toLocaleString('en-IN')}).`,
      sectionCode: sectionRule.sectionCode,
      appliedRate: 0,
      taxableBase: 0,
      tcsAmount: 0,
      totalWithTcs: gross,
      hasValidPan: validatePan(extractPan(pan, gstin)).valid,
      thresholdApplied: singleLimit,
    };
  }

  const extracted = extractPan(pan, gstin);
  const hasValidPan = validatePan(extracted).valid;
  let appliedRate = Number(sectionRule.rate || 0);
  if (!hasValidPan && Number(sectionRule.noPanRate || 0) > appliedRate) {
    appliedRate = Number(sectionRule.noPanRate);
  }
  if (overrideRate !== undefined && overrideRate !== '' && overrideRate !== null) {
    appliedRate = Math.min(100, Math.max(0, Number(overrideRate)));
  }

  const tcsAmount = round2(taxableBase * (appliedRate / 100));
  return {
    applicable: tcsAmount > 0,
    reason: 'Applicable under configured TCS rule & threshold.',
    sectionCode: sectionRule.sectionCode,
    appliedRate,
    taxableBase,
    tcsAmount,
    totalWithTcs: round2(gross + tcsAmount),
    hasValidPan,
    pan: extracted,
    noPanApplied: !hasValidPan && Number(sectionRule.noPanRate || 0) > Number(sectionRule.rate || 0),
    thresholdApplied: annualLimit || singleLimit,
  };
};

const ensureTaxControlAccount = async (key, userId, session = null) => {
  const cfg = TAX_CONTROL_ACCOUNTS[key];
  if (!cfg) throw new Error(`Unknown tax control account key: ${key}`);

  const q = ChartAccount.findOne({ $or: [{ code: cfg.code }, { name: cfg.name }] }).lean();
  const existing = session && typeof q?.session === 'function' ? await q.session(session) : await q;
  if (existing) return existing;

  const [created] = await ChartAccount.create(
    [
      {
        code: cfg.code,
        name: cfg.name,
        accountType: cfg.accountType,
        type: cfg.accountType,
        subType: cfg.subType,
        openingBalance: 0,
        balanceType: cfg.balanceType,
        isSystem: true,
        isActive: true,
        description: `System tax control account: ${cfg.name}`,
        createdBy: userId,
      },
    ],
    session ? { session } : undefined
  );
  return created.toObject ? created.toObject() : created;
};

module.exports = {
  round2,
  GSTIN_REGEX,
  PAN_REGEX,
  INDIA_STATE_CODES,
  TAX_CONTROL_ACCOUNTS,
  validateGstin,
  validatePan,
  extractPan,
  resolveStateCode,
  resolvePlaceOfSupply,
  computeGstBreakdown,
  getFinancialYear,
  getTaxQuarter,
  getTaxPeriodKey,
  isRuleEffectiveOnDate,
  computeTdsCalculation,
  computeTcsCalculation,
  ensureTaxControlAccount,
};
