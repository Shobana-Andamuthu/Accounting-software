const mongoose = require('mongoose');
const Company = require('../models/Company');
const FinancialYear = require('../models/FinancialYear');
const ErpSetting = require('../models/ErpSetting');
const JournalEntry = require('../models/JournalEntry');
const ChartAccount = require('../models/ChartAccount');
const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const SalesOrder = require('../models/SalesOrder');
const PurchaseOrder = require('../models/PurchaseOrder');
const AuditLog = require('../models/AuditLog');
const { withSession, runInTransaction, postToLedger, generateVoucherNumber } = require('./accountingService');
const { buildTrialBalance, buildProfitAndLoss, buildBalanceSheet } = require('./reportsFinancialService');
const { round2 } = require('./taxEngineService');

const ALLOWED_LOGO_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB

const logSettingsAudit = async ({
  action = 'settings_update',
  voucherType = 'settings',
  voucherId,
  voucherNumber,
  details = '',
  userId,
  session = null,
}) => {
  if (mongoose.connection?.readyState !== 1 || !userId || !voucherId) return;
  await AuditLog.create(
    [
      {
        module: 'settings',
        action,
        voucherType,
        voucherId,
        voucherNumber: String(voucherNumber || 'SETTINGS').slice(0, 80),
        details: String(details || '').slice(0, 480),
        performedBy: userId,
      },
    ],
    session ? { session } : undefined
  );
};

const getNotificationCapabilities = () => ({
  smtpConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
  inAppSupported: true,
});

const sanitizeAddress = (addr = {}, fallback = {}) => ({
  street: addr.street !== undefined ? String(addr.street).trim() : fallback.street || '',
  city: addr.city !== undefined ? String(addr.city).trim() : fallback.city || '',
  state: addr.state !== undefined ? String(addr.state).trim() : fallback.state || '',
  pincode: addr.pincode !== undefined ? String(addr.pincode).trim() : fallback.pincode || '',
  country: addr.country !== undefined ? String(addr.country).trim() || 'India' : fallback.country || 'India',
});

const resolveTargetCompany = async (companyId = null, session = null) => {
  if (mongoose.connection?.readyState !== 1) return { company: null, companies: [] };

  const allCompanies = await withSession(
    Company.find({ isActive: { $ne: false } })
      .sort({ isDefault: -1, createdAt: 1 })
      .lean(),
    session
  );

  let selected = null;
  if (companyId && mongoose.Types.ObjectId.isValid(String(companyId))) {
    selected = allCompanies.find((c) => String(c._id) === String(companyId)) || null;
  }
  if (!selected) {
    selected = allCompanies.find((c) => c.isDefault) || allCompanies[0] || null;
  }
  return { company: selected, companies: allCompanies };
};

/* ============================================================================
 * 1. COMPANY SETTINGS (reusing existing Company Master collection cleanly)
 * ==========================================================================*/
const getCompanySettings = async (companyId = null) => {
  const { company, companies } = await resolveTargetCompany(companyId);
  return {
    company: company || null,
    companies: companies.map((c) => ({
      _id: c._id,
      companyCode: c.companyCode,
      name: c.name,
      legalName: c.legalName,
      isDefault: c.isDefault,
      gstin: c.gstin,
      currency: c.currency || 'INR',
      logo: c.logo || {},
    })),
  };
};

const updateCompanySettings = async (companyId, payload = {}, actor) => {
  const { company } = await resolveTargetCompany(companyId);
  if (!company) {
    const err = new Error('No active Company Master record exists. Create a company in Masters first.');
    err.statusCode = 404;
    throw err;
  }

  const doc = await Company.findById(company._id);
  const oldSnapshot = {
    name: doc.name,
    gstin: doc.gstin,
    pan: doc.pan,
    currency: doc.currency,
  };

  if (payload.gstin !== undefined) {
    const cleanGstin = String(payload.gstin || '').trim().toUpperCase();
    if (cleanGstin) {
      const dupGstin = await Company.findOne({ gstin: cleanGstin, _id: { $ne: doc._id } }).lean();
      if (dupGstin) {
        const err = new Error(`GSTIN "${cleanGstin}" is already registered to ${dupGstin.name}.`);
        err.statusCode = 409;
        throw err;
      }
    }
    doc.gstin = cleanGstin;
  }

  const scalarFields = [
    'name',
    'legalName',
    'registrationNumber',
    'pan',
    'tan',
    'businessType',
    'industry',
    'email',
    'phone',
    'website',
    'financialYearStart',
    'currency',
    'notes',
  ];
  for (const field of scalarFields) {
    if (payload[field] !== undefined) {
      doc[field] = payload[field];
    }
  }

  if (payload.address || payload.registeredAddress) {
    doc.address = sanitizeAddress(payload.registeredAddress || payload.address, doc.address);
  }
  if (payload.billingAddress) {
    doc.billingAddress = sanitizeAddress(payload.billingAddress, doc.billingAddress);
  }
  if (payload.shippingAddress) {
    doc.shippingAddress = sanitizeAddress(payload.shippingAddress, doc.shippingAddress);
  }
  if (payload.taxConfig) {
    doc.taxConfig = {
      ...(doc.taxConfig?.toObject ? doc.taxConfig.toObject() : doc.taxConfig || {}),
      ...payload.taxConfig,
    };
  }
  if (payload.numberFormat) {
    doc.numberFormat = {
      ...(doc.numberFormat?.toObject ? doc.numberFormat.toObject() : doc.numberFormat || {}),
      ...payload.numberFormat,
    };
  }

  await doc.save();

  await logSettingsAudit({
    action: 'settings_update',
    voucherType: 'company_settings',
    voucherId: doc._id,
    voucherNumber: doc.companyCode || doc.name,
    details: `Updated company settings for ${doc.name} (prev: name="${oldSnapshot.name}", gstin="${oldSnapshot.gstin}", currency="${oldSnapshot.currency}" -> name="${doc.name}", gstin="${doc.gstin}", currency="${doc.currency}")`,
    userId: actor._id,
  });

  return doc.toObject();
};

const uploadCompanyLogo = async (companyId, { fileName = 'company-logo', mimeType = '', dataUrl = '' }, actor) => {
  const { company } = await resolveTargetCompany(companyId);
  if (!company) {
    const err = new Error('Company record not found.');
    err.statusCode = 404;
    throw err;
  }

  const m = String(dataUrl).match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!m) {
    const err = new Error('Logo must be a valid PNG, JPEG, or WEBP image file.');
    err.statusCode = 400;
    throw err;
  }

  const detectedMime = m[1].toLowerCase();
  if (!ALLOWED_LOGO_MIMES.has(detectedMime)) {
    const err = new Error('Unsupported logo file format. Allowed: PNG, JPG, WEBP.');
    err.statusCode = 400;
    throw err;
  }

  const byteSize = Buffer.byteLength(m[2], 'base64');
  if (byteSize > MAX_LOGO_BYTES) {
    const err = new Error('Logo image size cannot exceed 2 MB.');
    err.statusCode = 400;
    throw err;
  }

  const updated = await Company.findByIdAndUpdate(
    company._id,
    {
      logo: {
        fileName: String(fileName || 'company-logo').slice(0, 120),
        mimeType: mimeType || detectedMime,
        fileSize: byteSize,
        dataUrl,
        updatedAt: new Date(),
      },
    },
    { new: true }
  ).lean();

  await logSettingsAudit({
    action: 'logo_upload',
    voucherType: 'company_logo',
    voucherId: company._id,
    voucherNumber: company.companyCode || company.name,
    details: `Updated company logo (${byteSize} bytes, ${detectedMime})`,
    userId: actor._id,
  });

  return updated;
};

const removeCompanyLogo = async (companyId, actor) => {
  const { company } = await resolveTargetCompany(companyId);
  if (!company) {
    const err = new Error('Company record not found.');
    err.statusCode = 404;
    throw err;
  }

  const updated = await Company.findByIdAndUpdate(
    company._id,
    { logo: { fileName: '', mimeType: '', fileSize: 0, dataUrl: '', updatedAt: null } },
    { new: true }
  ).lean();

  await logSettingsAudit({
    action: 'logo_upload',
    voucherType: 'company_logo',
    voucherId: company._id,
    voucherNumber: company.companyCode || company.name,
    details: 'Removed company logo',
    userId: actor._id,
  });

  return updated;
};

/* ============================================================================
 * 2. FINANCIAL YEAR SETTINGS & CLOSING WORKFLOW
 * ==========================================================================*/
const MONTHS_MAP = {
  january: 0,
  february: 1,
  march: 2,
  april: 3,
  may: 4,
  june: 5,
  july: 6,
  august: 7,
  september: 8,
  october: 9,
  november: 10,
  december: 11,
};

const ensureInitialFinancialYear = async (company, actorId = null) => {
  if (mongoose.connection?.readyState !== 1) return;
  const companyId = company?._id || null;
  const count = await FinancialYear.countDocuments({ company: companyId });
  if (count > 0) return;

  const startMonthName = String(company?.financialYearStart || 'April').toLowerCase();
  const startMonthIdx = MONTHS_MAP[startMonthName] !== undefined ? MONTHS_MAP[startMonthName] : 3;

  const now = new Date();
  const yr = now.getUTCMonth() >= startMonthIdx ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const startDate = new Date(Date.UTC(yr, startMonthIdx, 1, 0, 0, 0, 0));
  const endDate = new Date(Date.UTC(yr + 1, startMonthIdx, 0, 23, 59, 59, 999));
  const endShort = String(endDate.getUTCFullYear()).slice(-2);
  const code = startMonthIdx === 0 ? `FY-${yr}` : `FY-${yr}-${endShort}`;

  try {
    await FinancialYear.create({
      company: companyId,
      name: startMonthIdx === 0 ? `Financial Year ${yr}` : `Financial Year ${yr}-${endShort}`,
      code,
      startDate,
      endDate,
      status: 'Active',
      isCurrent: true,
      history: [
        {
          action: 'created',
          details: 'Initial active financial year configured from company default start period.',
          performedBy: actorId || null,
          performedByName: 'System',
        },
      ],
      createdBy: actorId || null,
      updatedBy: actorId || null,
    });
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
};

const validateFyBoundsAndOverlap = async ({ companyId, code, startDate, endDate, excludeId = null, session = null }) => {
  const s = new Date(startDate);
  const e = new Date(endDate);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) {
    const err = new Error('Invalid start date or end date.');
    err.statusCode = 400;
    throw err;
  }
  const startUtc = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate(), 0, 0, 0, 0));
  const endUtc = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate(), 23, 59, 59, 999));

  if (endUtc <= startUtc) {
    const err = new Error('Financial year end date must be after start date.');
    err.statusCode = 400;
    throw err;
  }

  if (mongoose.connection?.readyState === 1) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const dupFilter = { company: companyId || null, code: cleanCode };
    if (excludeId) dupFilter._id = { $ne: excludeId };
    const dup = await withSession(FinancialYear.findOne(dupFilter).lean(), session);
    if (dup) {
      const err = new Error(`Financial year code "${cleanCode}" already exists for this company.`);
      err.statusCode = 409;
      throw err;
    }

    const overlapFilter = {
      company: companyId || null,
      startDate: { $lte: endUtc },
      endDate: { $gte: startUtc },
    };
    if (excludeId) overlapFilter._id = { $ne: excludeId };
    const overlap = await withSession(FinancialYear.findOne(overlapFilter).lean(), session);
    if (overlap) {
      const err = new Error(
        `Date range overlaps with existing financial year "${overlap.name}" (${overlap.startDate.toISOString().slice(0, 10)} to ${overlap.endDate.toISOString().slice(0, 10)}).`
      );
      err.statusCode = 409;
      throw err;
    }
  }

  return { startUtc, endUtc };
};

const listFinancialYears = async (companyId = null, actor = null) => {
  const { company } = await resolveTargetCompany(companyId);
  await ensureInitialFinancialYear(company, actor?._id);

  const filter = { company: company?._id || null };
  const items = await FinancialYear.find(filter)
    .populate('closedBy', 'name email')
    .populate('createdBy', 'name email')
    .sort({ startDate: -1 })
    .lean();

  const currentFy = items.find((f) => f.isCurrent) || items.find((f) => f.status === 'Active') || items[0] || null;
  return { financialYears: items, currentFinancialYear: currentFy, companyId: company?._id || null };
};

const getCurrentFinancialYear = async (companyId = null, actor = null) => {
  const { currentFinancialYear, companyId: cid } = await listFinancialYears(companyId, actor);
  return { currentFinancialYear, companyId: cid };
};

const createFinancialYear = async (companyId, payload = {}, actor) => {
  const { company } = await resolveTargetCompany(companyId);
  const targetCompanyId = company?._id || null;
  const cleanCode = String(payload.code || '').trim().toUpperCase();

  const { startUtc, endUtc } = await validateFyBoundsAndOverlap({
    companyId: targetCompanyId,
    code: cleanCode,
    startDate: payload.startDate,
    endDate: payload.endDate,
  });

  const now = new Date();
  const initialStatus = payload.isCurrent
    ? 'Active'
    : payload.status || (startUtc > now ? 'Upcoming' : 'Active');

  return runInTransaction(async (session) => {
    if (payload.isCurrent) {
      await withSession(
        FinancialYear.updateMany({ company: targetCompanyId, isCurrent: true }, { isCurrent: false }),
        session
      );
    }

    const [created] = await FinancialYear.create(
      [
        {
          company: targetCompanyId,
          name: String(payload.name || '').trim(),
          code: cleanCode,
          startDate: startUtc,
          endDate: endUtc,
          status: initialStatus,
          isCurrent: Boolean(payload.isCurrent),
          history: [
            {
              action: 'created',
              details: `Created financial year ${cleanCode} (${startUtc.toISOString().slice(0, 10)} to ${endUtc.toISOString().slice(0, 10)})`,
              performedBy: actor._id,
              performedByName: actor.name,
            },
          ],
          createdBy: actor._id,
          updatedBy: actor._id,
        },
      ],
      session ? { session } : undefined
    );

    if (created.isCurrent) {
      await withSession(
        ErpSetting.findOneAndUpdate(
          { company: targetCompanyId },
          { $set: { 'financial.defaultFinancialYearId': created._id, updatedBy: actor._id } },
          { upsert: true }
        ),
        session
      );
    }

    await logSettingsAudit({
      action: 'create',
      voucherType: 'financial_year',
      voucherId: created._id,
      voucherNumber: created.code,
      details: `Created financial year ${created.name} (${created.code})`,
      userId: actor._id,
      session,
    });

    return created.toObject();
  });
};

const updateFinancialYear = async (id, payload = {}, actor) => {
  const fy = await FinancialYear.findById(id);
  if (!fy) {
    const err = new Error('Financial year not found.');
    err.statusCode = 404;
    throw err;
  }
  if (fy.status === 'Closed') {
    const err = new Error('Closed financial years cannot be edited directly. Reopen with an audit reason first.');
    err.statusCode = 409;
    throw err;
  }

  const nextCode = payload.code ? String(payload.code).trim().toUpperCase() : fy.code;
  const nextStart = payload.startDate || fy.startDate;
  const nextEnd = payload.endDate || fy.endDate;

  const { startUtc, endUtc } = await validateFyBoundsAndOverlap({
    companyId: fy.company,
    code: nextCode,
    startDate: nextStart,
    endDate: nextEnd,
    excludeId: fy._id,
  });

  if (payload.name) fy.name = String(payload.name).trim();
  fy.code = nextCode;
  fy.startDate = startUtc;
  fy.endDate = endUtc;
  if (payload.status && ['Upcoming', 'Active'].includes(payload.status)) {
    fy.status = payload.status;
  }
  fy.updatedBy = actor._id;
  fy.history.push({
    action: 'updated',
    details: `Updated details to ${fy.name} (${fy.code}: ${startUtc.toISOString().slice(0, 10)} – ${endUtc.toISOString().slice(0, 10)})`,
    performedBy: actor._id,
    performedByName: actor.name,
  });

  await fy.save();

  await logSettingsAudit({
    action: 'update',
    voucherType: 'financial_year',
    voucherId: fy._id,
    voucherNumber: fy.code,
    details: `Updated financial year ${fy.code}`,
    userId: actor._id,
  });

  return fy.toObject();
};

const setCurrentFinancialYear = async (id, actor) => {
  const fy = await FinancialYear.findById(id);
  if (!fy) {
    const err = new Error('Financial year not found.');
    err.statusCode = 404;
    throw err;
  }
  if (fy.status === 'Closed') {
    const err = new Error('Cannot set a Closed financial year as current. Reopen it first.');
    err.statusCode = 409;
    throw err;
  }

  return runInTransaction(async (session) => {
    await withSession(
      FinancialYear.updateMany({ company: fy.company, _id: { $ne: fy._id } }, { isCurrent: false }),
      session
    );

    const target = await withSession(FinancialYear.findById(fy._id), session);
    target.isCurrent = true;
    target.status = 'Active';
    target.updatedBy = actor._id;
    target.history.push({
      action: 'set_current',
      details: `Marked ${target.code} as current active financial year.`,
      performedBy: actor._id,
      performedByName: actor.name,
    });
    await target.save(session ? { session } : undefined);

    await withSession(
      ErpSetting.findOneAndUpdate(
        { company: fy.company },
        { $set: { 'financial.defaultFinancialYearId': target._id, updatedBy: actor._id } },
        { upsert: true }
      ),
      session
    );

    await logSettingsAudit({
      action: 'settings_update',
      voucherType: 'financial_year',
      voucherId: target._id,
      voucherNumber: target.code,
      details: `Set ${target.code} as current financial year`,
      userId: actor._id,
      session,
    });

    return target.toObject();
  });
};

const previewFinancialYearClose = async (id) => {
  const fy = await FinancialYear.findById(id).lean();
  if (!fy) {
    const err = new Error('Financial year not found.');
    err.statusCode = 404;
    throw err;
  }

  const fromIso = fy.startDate.toISOString().slice(0, 10);
  const toIso = fy.endDate.toISOString().slice(0, 10);

  const [draftJournalsCount, trialBalance, profitAndLoss, balanceSheet, nextOpenFys] = await Promise.all([
    JournalEntry.countDocuments({
      status: 'Draft',
      entryDate: { $gte: fy.startDate, $lte: fy.endDate },
    }),
    buildTrialBalance({ fromDate: fromIso, toDate: toIso }),
    buildProfitAndLoss({ fromDate: fromIso, toDate: toIso }),
    buildBalanceSheet({ asOfDate: toIso }),
    FinancialYear.find({
      company: fy.company,
      startDate: { $gt: fy.endDate },
      status: { $in: ['Upcoming', 'Active', 'Reopened'] },
    })
      .select('name code startDate endDate status')
      .sort({ startDate: 1 })
      .lean(),
  ]);

  const tbTotals = trialBalance?.totals || { totalDebit: 0, totalCredit: 0, difference: 0, isBalanced: true };
  const tbRows = trialBalance?.rows || [];
  const periodDebitTurnover = round2(tbRows.reduce((s, r) => s + Number(r.debitTurnover || 0), 0));
  const periodCreditTurnover = round2(tbRows.reduce((s, r) => s + Number(r.creditTurnover || 0), 0));
  const periodDifference = round2(periodDebitTurnover - periodCreditTurnover);
  const isPeriodBalanced = Math.abs(periodDifference) < 0.01;

  const netProfitLoss = round2(profitAndLoss?.summary?.netProfitLoss || 0);
  const totalAssets = round2(balanceSheet?.totals?.totalAssets || 0);
  const totalLiabilitiesAndEquity = round2(balanceSheet?.totals?.totalLiabilitiesAndEquity || 0);
  const carryForwardAccounts = (balanceSheet?.sections?.assets || []).length + (balanceSheet?.sections?.liabilities || []).length + (balanceSheet?.sections?.equity || []).length;

  const blockers = [];
  const warnings = [];
  if (fy.status === 'Closed') blockers.push('This financial year is already closed.');
  if (draftJournalsCount > 0) blockers.push(`${draftJournalsCount} draft journal entry/entries exist within this financial year. Post or delete drafts before closing.`);
  if (!isPeriodBalanced) {
    blockers.push(`Period Trial Balance turnover within ${fy.code} is out of balance by ₹${Math.abs(periodDifference).toFixed(2)}.`);
  } else if (!tbTotals.isBalanced) {
    warnings.push(
      `Period transactions are balanced, though cumulative Trial Balance carries an un-offset Masters opening balance variance of ₹${Math.abs(tbTotals.difference || 0).toFixed(2)}.`
    );
  }

  return {
    financialYear: fy,
    eligibleToClose: blockers.length === 0,
    blockers,
    warnings,
    checklist: {
      draftJournalsCount,
      periodBalanced: isPeriodBalanced,
      periodTotals: {
        totalDebit: periodDebitTurnover,
        totalCredit: periodCreditTurnover,
        difference: periodDifference,
      },
      trialBalanceBalanced: Boolean(tbTotals.isBalanced),
      trialBalanceTotals: tbTotals,
      netProfitLoss,
      totalAssets,
      totalLiabilitiesAndEquity,
      carryForwardAccountsCount: carryForwardAccounts,
      alreadyHasClosingEntry: Boolean(fy.closingJournalEntryId),
    },
    eligibleNextYears: nextOpenFys,
  };
};

const closeFinancialYear = async (id, { nextFinancialYearId = null, carryForwardBalances = true, notes = '' } = {}, actor) => {
  const preview = await previewFinancialYearClose(id);
  const fy = await FinancialYear.findById(id);

  if (fy.status === 'Closed') {
    const err = new Error('Financial year is already closed. Duplicate closing is blocked.');
    err.statusCode = 409;
    throw err;
  }

  if (!preview.eligibleToClose) {
    const err = new Error(preview.blockers.join(' '));
    err.statusCode = 409;
    throw err;
  }

  const netPL = round2(preview.checklist.netProfitLoss || 0);

  return runInTransaction(async (session) => {
    let closingJournalId = fy.closingJournalEntryId || null;
    let closingJournalNo = fy.closingJournalNumber || '';

    // Post balanced Year-End Closing Journal Entry only once if net P&L is non-zero and not yet posted
    if (!closingJournalId && Math.abs(netPL) > 0.009) {
      let equityAcc = await withSession(
        ChartAccount.findOne({ accountType: 'Equity', isActive: { $ne: false } }).sort({ code: 1 }).lean(),
        session
      );
      if (!equityAcc) {
        const [createdEq] = await ChartAccount.create(
          [{ code: '3001', name: "Owner's Retained Earnings", accountType: 'Equity', subType: 'Retained Earnings', balanceType: 'credit', createdBy: actor._id }],
          session ? { session } : undefined
        );
        equityAcc = createdEq.toObject();
      }

      let plAppAcc = await withSession(
        ChartAccount.findOne({ code: '3099', isActive: { $ne: false } }).lean(),
        session
      );
      if (!plAppAcc) {
        const [createdPl] = await ChartAccount.create(
          [{ code: '3099', name: 'P&L Year-End Appropriation', accountType: 'Equity', subType: 'Current Year Earnings', balanceType: 'credit', createdBy: actor._id }],
          session ? { session } : undefined
        );
        plAppAcc = createdPl.toObject();
      }

      const absAmt = Math.abs(netPL);
      const entryNumber = await generateVoucherNumber('JRN-2627-', session);
      const lines =
        netPL > 0
          ? [
              { account: plAppAcc._id, accountCode: plAppAcc.code, accountName: plAppAcc.name, debit: absAmt, credit: 0, lineNarration: `Transfer FY ${fy.code} Net Profit to Retained Earnings` },
              { account: equityAcc._id, accountCode: equityAcc.code, accountName: equityAcc.name, debit: 0, credit: absAmt, lineNarration: `Retained Earnings carry forward for ${fy.code}` },
            ]
          : [
              { account: equityAcc._id, accountCode: equityAcc.code, accountName: equityAcc.name, debit: absAmt, credit: 0, lineNarration: `Absorb FY ${fy.code} Net Loss into Equity` },
              { account: plAppAcc._id, accountCode: plAppAcc.code, accountName: plAppAcc.name, debit: 0, credit: absAmt, lineNarration: `P&L Appropriation offset for ${fy.code}` },
            ];

      const [jrn] = await JournalEntry.create(
        [
          {
            entryNumber,
            voucherType: 'journal',
            entryDate: fy.endDate,
            reference: `FY-CLOSE-${fy.code}`,
            narration: `Year-end closing entry for ${fy.name} (${fy.code})`,
            status: 'Posted',
            lines,
            totalDebit: absAmt,
            totalCredit: absAmt,
            amount: absAmt,
            postedAt: new Date(),
            postedBy: actor._id,
            createdBy: actor._id,
          },
        ],
        session ? { session } : undefined
      );

      await postToLedger(jrn, actor._id, 'post', session);
      closingJournalId = jrn._id;
      closingJournalNo = jrn.entryNumber;
    }

    // Activate / carry forward into selected next Financial Year without altering historical entries
    let targetNextId = null;
    if (carryForwardBalances && nextFinancialYearId && mongoose.Types.ObjectId.isValid(String(nextFinancialYearId))) {
      const nextFy = await withSession(FinancialYear.findById(nextFinancialYearId), session);
      if (nextFy && nextFy.status !== 'Closed') {
        targetNextId = nextFy._id;
        await withSession(
          FinancialYear.updateMany({ company: fy.company, _id: { $ne: nextFy._id } }, { isCurrent: false }),
          session
        );
        nextFy.isCurrent = true;
        nextFy.status = 'Active';
        nextFy.updatedBy = actor._id;
        nextFy.history.push({
          action: 'opening_carry_forward',
          details: `Carried forward closing balances from ${fy.code} (${preview.checklist.carryForwardAccountsCount} Balance Sheet accounts verified).`,
          performedBy: actor._id,
          performedByName: actor.name,
        });
        await nextFy.save(session ? { session } : undefined);
      }
    }

    fy.status = 'Closed';
    fy.isCurrent = false;
    fy.closedAt = new Date();
    fy.closedBy = actor._id;
    fy.carryForwardCompleted = Boolean(carryForwardBalances);
    fy.closingJournalEntryId = closingJournalId;
    fy.closingJournalNumber = closingJournalNo;
    fy.closingSummary = {
      totalDebit: round2(preview.checklist.trialBalanceTotals.totalDebit || 0),
      totalCredit: round2(preview.checklist.trialBalanceTotals.totalCredit || 0),
      isBalanced: Boolean(preview.checklist.trialBalanceBalanced),
      netProfitLoss: netPL,
      totalAssets: round2(preview.checklist.totalAssets || 0),
      totalLiabilitiesAndEquity: round2(preview.checklist.totalLiabilitiesAndEquity || 0),
      carriedForwardAccountsCount: preview.checklist.carryForwardAccountsCount || 0,
      targetNextFinancialYearId: targetNextId,
      notes: String(notes || '').trim(),
    };
    fy.updatedBy = actor._id;
    fy.history.push({
      action: 'closed',
      details: `Closed ${fy.code}. Net P&L: ₹${netPL.toFixed(2)}. Closing Journal: ${closingJournalNo || 'N/A (Zero P&L)'}`,
      performedBy: actor._id,
      performedByName: actor.name,
    });

    await fy.save(session ? { session } : undefined);

    await logSettingsAudit({
      action: 'fy_close',
      voucherType: 'financial_year',
      voucherId: fy._id,
      voucherNumber: fy.code,
      details: `Closed ${fy.name} (${fy.code}), Net P&L ₹${netPL.toFixed(2)}, Closing JV: ${closingJournalNo || 'None'}`,
      userId: actor._id,
      session,
    });

    return fy.toObject();
  });
};

const reopenFinancialYear = async (id, reason, actor) => {
  const cleanReason = String(reason || '').trim();
  if (cleanReason.length < 5) {
    const err = new Error('Reopening a closed financial year requires a reason (minimum 5 characters).');
    err.statusCode = 400;
    throw err;
  }

  const fy = await FinancialYear.findById(id);
  if (!fy) {
    const err = new Error('Financial year not found.');
    err.statusCode = 404;
    throw err;
  }
  if (fy.status !== 'Closed') {
    const err = new Error(`Only Closed financial years can be reopened. Current status: ${fy.status}.`);
    err.statusCode = 409;
    throw err;
  }

  fy.status = 'Reopened';
  fy.reopenCount = (fy.reopenCount || 0) + 1;
  fy.updatedBy = actor._id;
  fy.history.push({
    action: 'reopened',
    details: `Reopened previously closed financial year ${fy.code}`,
    reason: cleanReason,
    performedBy: actor._id,
    performedByName: actor.name,
  });

  await fy.save();

  await logSettingsAudit({
    action: 'fy_reopen',
    voucherType: 'financial_year',
    voucherId: fy._id,
    voucherNumber: fy.code,
    details: `Reopened financial year ${fy.code}. Reason: ${cleanReason}`,
    userId: actor._id,
  });

  return fy.toObject();
};

const getFinancialYearHistory = async (companyId = null) => {
  const { company } = await resolveTargetCompany(companyId);
  const [years, auditLogs] = await Promise.all([
    FinancialYear.find({ company: company?._id || null })
      .populate('closedBy', 'name email')
      .sort({ startDate: -1 })
      .lean(),
    AuditLog.find({ module: 'settings', voucherType: 'financial_year' })
      .populate('performedBy', 'name email role')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
  ]);
  return { years, auditLogs };
};

/* ============================================================================
 * 3. APPLICATION PREFERENCES & DOCUMENT NUMBERING
 * ==========================================================================*/
const ensureSettingsDoc = async (companyId = null, actorId = null) => {
  const { company } = await resolveTargetCompany(companyId);
  const cid = company?._id || null;
  let doc = await ErpSetting.findOne({ company: cid });
  if (!doc) {
    try {
      doc = await ErpSetting.create({ company: cid, updatedBy: actorId || null });
    } catch (err) {
      if (err.code === 11000) {
        doc = await ErpSetting.findOne({ company: cid });
      } else {
        throw err;
      }
    }
  }
  return { doc, company };
};

const getPreferences = async (companyId = null, actor = null) => {
  const { doc, company } = await ensureSettingsDoc(companyId, actor?._id);
  const fyList = await listFinancialYears(company?._id || companyId, actor);
  return {
    preferences: doc.toObject(),
    companyId: company?._id || null,
    capabilities: getNotificationCapabilities(),
    financialYears: fyList.financialYears,
  };
};

const SEQ_COLLISION_MODEL_MAP = {
  salesInvoice: { Model: Sale, field: 'invoiceNumber', filter: { saleType: 'invoice' } },
  quotation: { Model: Sale, field: 'invoiceNumber', filter: { saleType: 'quotation' } },
  salesOrder: { Model: SalesOrder, field: 'orderNumber', filter: {} },
  purchaseBill: { Model: Purchase, field: 'billNumber', filter: { purchaseType: 'bill' } },
  purchaseOrder: { Model: PurchaseOrder, field: 'poNumber', filter: {} },
  receiptVoucher: { Model: JournalEntry, field: 'entryNumber', filter: {} },
  paymentVoucher: { Model: JournalEntry, field: 'entryNumber', filter: {} },
};

const validateDocumentSequences = async (sequences = {}) => {
  if (mongoose.connection?.readyState !== 1) return;
  for (const [key, cfg] of Object.entries(sequences)) {
    const checker = SEQ_COLLISION_MODEL_MAP[key];
    if (!checker || !cfg) continue;
    const prefix = String(cfg.prefix || '').trim().toUpperCase();
    const nextNum = Math.max(1, parseInt(cfg.nextNumber, 10) || 1);
    const pad = Math.min(6, Math.max(2, parseInt(cfg.padding, 10) || 3));
    if (!prefix) {
      const err = new Error(`Prefix cannot be empty for ${key}.`);
      err.statusCode = 400;
      throw err;
    }
    const candidate = `${prefix}${String(nextNum).padStart(pad, '0')}`;
    const exists = await checker.Model.findOne({ ...checker.filter, [checker.field]: candidate }).lean();
    if (exists) {
      const err = new Error(
        `Document numbering conflict for ${key}: "${candidate}" already exists in database. Increment Next Number or adjust Prefix.`
      );
      err.statusCode = 409;
      throw err;
    }
  }
};

const updatePreferenceSection = async (section, companyId, payload = {}, actor) => {
  const validSections = ['general', 'financial', 'notifications', 'display', 'documents'];
  if (!validSections.includes(section)) {
    const err = new Error(`Unsupported preferences section "${section}".`);
    err.statusCode = 400;
    throw err;
  }

  const { doc, company } = await ensureSettingsDoc(companyId, actor._id);

  if (section === 'documents' && payload.sequences) {
    await validateDocumentSequences(payload.sequences);
    const currentSeqs = doc.documents?.sequences?.toObject ? doc.documents.sequences.toObject() : doc.documents?.sequences || {};
    const mergedSeqs = { ...currentSeqs };
    for (const [k, v] of Object.entries(payload.sequences)) {
      if (mergedSeqs[k] || SEQ_COLLISION_MODEL_MAP[k]) {
        mergedSeqs[k] = {
          prefix: String(v.prefix || mergedSeqs[k]?.prefix || '').trim().toUpperCase(),
          nextNumber: Math.max(1, parseInt(v.nextNumber ?? mergedSeqs[k]?.nextNumber ?? 1, 10) || 1),
          padding: Math.min(6, Math.max(2, parseInt(v.padding ?? mergedSeqs[k]?.padding ?? 3, 10) || 3)),
          effectiveFrom: v.effectiveFrom ? new Date(v.effectiveFrom) : new Date(),
        };
      }
    }
    payload = { ...payload, sequences: mergedSeqs };
  }

  if (section === 'notifications' && payload.emailEnabled && !getNotificationCapabilities().smtpConfigured) {
    // Allow saving the toggle cleanly while informing caller via capabilities, never claiming SMTP sent an email
  }

  const currentSection = doc[section]?.toObject ? doc[section].toObject() : doc[section] || {};
  doc[section] = { ...currentSection, ...payload };
  doc.updatedBy = actor._id;
  await doc.save();

  // Keep Company default currency/formatting synchronized if financial/general updated
  if (company && (section === 'financial' || section === 'general')) {
    const companySync = {};
    if (section === 'financial' && payload.defaultCurrency) companySync.currency = payload.defaultCurrency;
    if (section === 'financial' && payload.currencySymbol) companySync['numberFormat.currencySymbol'] = payload.currencySymbol;
    if (payload.decimalPlaces !== undefined) companySync['numberFormat.decimalPlaces'] = payload.decimalPlaces;
    if (payload.dateFormat) companySync['numberFormat.dateFormat'] = payload.dateFormat;
    if (payload.numberFormat) companySync['numberFormat.numberSystem'] = payload.numberFormat;
    if (Object.keys(companySync).length > 0) {
      await Company.findByIdAndUpdate(company._id, { $set: companySync });
    }
  }

  await logSettingsAudit({
    action: 'settings_update',
    voucherType: `preferences_${section}`,
    voucherId: doc._id,
    voucherNumber: `${company?.companyCode || 'ERP'}-${section.toUpperCase()}`,
    details: `Updated ${section} preferences`,
    userId: actor._id,
  });

  return {
    preferences: doc.toObject(),
    capabilities: getNotificationCapabilities(),
  };
};

const getSettingsAuditLogs = async ({ action, limit = 40 } = {}) => {
  const filter = { module: 'settings' };
  if (action) filter.action = action;
  const logs = await AuditLog.find(filter)
    .populate('performedBy', 'name email role')
    .sort({ createdAt: -1 })
    .limit(Math.min(100, Math.max(1, parseInt(limit, 10) || 40)))
    .lean();
  return logs;
};

/* ============================================================================
 * 4. SHARED ERP INTEGRATION HELPERS (guarded for unit tests)
 * ==========================================================================*/
const getErpSettingsContext = async (companyId = null, actor = null) => {
  if (mongoose.connection?.readyState !== 1) {
    return {
      activeCompany: null,
      companies: [],
      currentFinancialYear: null,
      financialYears: [],
      preferences: null,
      capabilities: getNotificationCapabilities(),
    };
  }
  const { company, companies } = await resolveTargetCompany(companyId);
  await ensureInitialFinancialYear(company, actor?._id);
  const { doc } = await ensureSettingsDoc(company?._id, actor?._id);
  const fys = await FinancialYear.find({ company: company?._id || null }).sort({ startDate: -1 }).lean();
  const currentFy = fys.find((f) => f.isCurrent) || fys.find((f) => f.status === 'Active') || fys[0] || null;

  return {
    activeCompany: company || null,
    companies: companies.map((c) => ({
      _id: c._id,
      companyCode: c.companyCode,
      name: c.name,
      gstin: c.gstin,
      currency: c.currency || 'INR',
      isDefault: c.isDefault,
    })),
    currentFinancialYear: currentFy,
    financialYears: fys,
    preferences: doc ? doc.toObject() : null,
    capabilities: getNotificationCapabilities(),
  };
};

const getEffectiveDocPrefix = async (companyId, seqKey, fallbackPrefix) => {
  if (mongoose.connection?.readyState !== 1) return fallbackPrefix;
  try {
    const { company } = await resolveTargetCompany(companyId);
    const settings = await ErpSetting.findOne({ company: company?._id || null }).select('documents.sequences').lean();
    const seq = settings?.documents?.sequences?.[seqKey];
    if (seq?.prefix) return String(seq.prefix).trim().toUpperCase();
  } catch {
    // Graceful fallback
  }
  return fallbackPrefix;
};

module.exports = {
  getCompanySettings,
  updateCompanySettings,
  uploadCompanyLogo,
  removeCompanyLogo,
  listFinancialYears,
  getCurrentFinancialYear,
  createFinancialYear,
  updateFinancialYear,
  setCurrentFinancialYear,
  previewFinancialYearClose,
  closeFinancialYear,
  reopenFinancialYear,
  getFinancialYearHistory,
  getPreferences,
  updatePreferenceSection,
  getSettingsAuditLogs,
  getErpSettingsContext,
  getEffectiveDocPrefix,
};
