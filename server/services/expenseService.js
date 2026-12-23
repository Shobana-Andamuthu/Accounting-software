const fs = require('fs');
const path = require('path');
const ExpenseCategory = require('../models/ExpenseCategory');
const Expense = require('../models/Expense');
const User = require('../models/User');
const ChartAccount = require('../models/ChartAccount');
const BankMaster = require('../models/BankMaster');
const JournalEntry = require('../models/JournalEntry');
const BankingTransaction = require('../models/BankingTransaction');
const AuditLog = require('../models/AuditLog');
const { round2, getFinancialYear, getTaxPeriodKey } = require('./taxEngineService');
const {
  withSession,
  runInTransaction,
  generateVoucherNumber,
  ensureControlAccount,
  resolveBankAndLedger,
  postToLedger,
} = require('./accountingService');
const { generateBankingNumber } = require('./bankingService');

const UPLOAD_ROOT = path.resolve(__dirname, '../uploads/expenses');
const MAX_RECEIPT_BYTES = 3 * 1024 * 1024; // 3 MB
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'application/pdf']);

const DEFAULT_EXPENSE_CATEGORIES = [
  { code: 'RENT', name: 'Office Rent', description: 'Office & warehouse lease rent' },
  { code: 'ELECTRICITY', name: 'Electricity', description: 'Power & utility bills' },
  { code: 'INTERNET', name: 'Internet', description: 'Broadband & telecom charges' },
  { code: 'TRAVEL', name: 'Travel', description: 'Business travel, air/rail/cab fares' },
  { code: 'FOOD', name: 'Food', description: 'Client meals & team refreshments' },
  { code: 'STATIONERY', name: 'Stationery', description: 'Office supplies & printing' },
  { code: 'MAINTENANCE', name: 'Maintenance', description: 'Repairs & facility upkeep' },
  { code: 'MARKETING', name: 'Marketing', description: 'Promotions, ads & trade events' },
  { code: 'TRANSPORT', name: 'Transport', description: 'Local freight, courier & logistics' },
  { code: 'OTHER', name: 'Other Expenses', description: 'Miscellaneous operating expenses' },
];

const ensureDefaultExpenseCategories = async (userId) => {
  const count = await ExpenseCategory.countDocuments({});
  if (count > 0 || !userId) return;

  const docs = DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
    ...c,
    isSystem: true,
    isActive: true,
    createdBy: userId,
  }));
  try {
    await ExpenseCategory.insertMany(docs, { ordered: false });
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
};

const generateExpenseNumber = async (recordType = 'expense', session = null) => {
  const prefix = recordType === 'reimbursement' ? 'RMB-2627-' : 'EXP-2627-';
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  const docs = await withSession(Expense.find({ expenseNumber: regex }).select('expenseNumber').lean(), session);
  let maxNum = 0;
  for (const d of docs) {
    const m = String(d.expenseNumber || '').match(regex);
    if (m?.[1]) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
};

const logExpenseAudit = async ({
  action,
  voucherType = 'expense',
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
        module: 'expenses',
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

// ── Receipt Upload Security & File Validation ─────────────────────────────────

const hasValidFileSignature = (buf, mime) => {
  if (!buf || buf.length < 4) return false;
  if (mime === 'application/pdf') return buf.slice(0, 4).toString('ascii') === '%PDF';
  if (mime === 'image/png') return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === 'image/jpeg' || mime === 'image/jpg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === 'image/webp') {
    return buf.length >= 12 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
};

const saveReceiptAttachment = async (expenseId, { originalName, mimeType, base64Data }, user) => {
  const expense = await Expense.findById(expenseId);
  if (!expense) {
    const err = new Error('Expense record not found.');
    err.statusCode = 404;
    throw err;
  }
  if (user.role === 'staff' && String(expense.employee) !== String(user._id)) {
    const err = new Error('You do not have permission to upload receipts to another user record.');
    err.statusCode = 403;
    throw err;
  }

  const normalizedMime = String(mimeType || '').toLowerCase().trim();
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    const err = new Error('Unsupported receipt file type. Allowed formats: PNG, JPEG, WEBP, or PDF.');
    err.statusCode = 400;
    throw err;
  }

  const cleanB64 = String(base64Data || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanB64) {
    const err = new Error('Receipt file content is required.');
    err.statusCode = 400;
    throw err;
  }

  const buffer = Buffer.from(cleanB64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_RECEIPT_BYTES) {
    const err = new Error('Receipt size must be between 1 byte and 3 MB.');
    err.statusCode = 400;
    throw err;
  }

  if (!hasValidFileSignature(buffer, normalizedMime)) {
    const err = new Error('Invalid or corrupted receipt file signature for the declared MIME type.');
    err.statusCode = 400;
    throw err;
  }

  const baseName = path.basename(String(originalName || 'receipt')).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const storedName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${baseName}`;

  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  const fullPath = path.join(UPLOAD_ROOT, storedName);
  if (!fullPath.startsWith(UPLOAD_ROOT)) {
    const err = new Error('Invalid file storage path.');
    err.statusCode = 400;
    throw err;
  }
  fs.writeFileSync(fullPath, buffer);

  expense.attachments.push({
    originalName: baseName,
    storedName,
    mimeType: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
    sizeBytes: buffer.length,
    uploadedAt: new Date(),
    uploadedBy: user._id,
  });
  await expense.save();

  await logExpenseAudit({
    action: 'update',
    voucherType: expense.recordType,
    voucherId: expense._id,
    voucherNumber: expense.expenseNumber,
    details: `Uploaded receipt "${baseName}" (${Math.round(buffer.length / 1024)} KB)`,
    amount: expense.amount,
    userId: user._id,
  });

  return expense;
};

const resolveAttachmentFile = (expense, fileId) => {
  const att = (expense.attachments || []).find((a) => String(a._id) === String(fileId));
  if (!att) {
    const err = new Error('Receipt attachment not found.');
    err.statusCode = 404;
    throw err;
  }
  const safeName = path.basename(att.storedName);
  const fullPath = path.resolve(UPLOAD_ROOT, safeName);
  if (!fullPath.startsWith(UPLOAD_ROOT) || !fs.existsSync(fullPath)) {
    const err = new Error('Receipt file missing on server storage.');
    err.statusCode = 404;
    throw err;
  }
  return { fullPath, mimeType: att.mimeType, originalName: att.originalName };
};

// ── Core CRUD & Approval Pipeline ─────────────────────────────────────────────

const checkDuplicateExpense = async ({ recordType, employeeId, title, amount, expenseDate, excludeId = null }) => {
  const dt = new Date(expenseDate || new Date());
  const dayStart = new Date(dt);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dt);
  dayEnd.setHours(23, 59, 59, 999);

  const rxTitle = new RegExp(`^${String(title || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  const query = {
    recordType,
    employee: employeeId,
    title: rxTitle,
    amount: round2(amount),
    expenseDate: { $gte: dayStart, $lte: dayEnd },
    status: { $nin: ['Cancelled'] },
  };
  if (excludeId) query._id = { $ne: excludeId };

  const dup = await Expense.findOne(query).select('expenseNumber title amount').lean();
  if (dup) {
    const err = new Error(
      `Duplicate ${recordType} blocked: ${dup.expenseNumber} ("${dup.title}", ₹${dup.amount}) already exists for this employee on that date.`
    );
    err.statusCode = 409;
    throw err;
  }
};

const computeExpenseLines = (payload) => {
  if (Array.isArray(payload.items) && payload.items.length > 0) {
    const cleanItems = payload.items.map((item) => ({
      title: String(item.title || payload.title || 'Item').trim(),
      category: String(item.category || payload.category || 'Other Expenses').trim(),
      description: String(item.description || '').trim(),
      expenseDate: item.expenseDate ? new Date(item.expenseDate) : new Date(payload.expenseDate || new Date()),
      amount: round2(item.amount || 0),
    }));
    const total = round2(cleanItems.reduce((s, i) => s + Number(i.amount || 0), 0));
    return { items: cleanItems, amount: total };
  }
  return { items: [], amount: round2(payload.amount || 0) };
};

const createExpenseRecord = async (payload, user) => {
  const recordType = payload.recordType === 'reimbursement' ? 'reimbursement' : 'expense';
  const { items, amount } = computeExpenseLines(payload);
  if (!amount || amount <= 0) {
    const err = new Error('Expense amount must be greater than 0.');
    err.statusCode = 400;
    throw err;
  }

  let empDoc = user;
  if (payload.employee && String(payload.employee) !== String(user._id)) {
    if (user.role === 'staff') {
      const err = new Error('Staff members can submit expenses/reimbursements only for themselves.');
      err.statusCode = 403;
      throw err;
    }
    const foundEmp = await User.findById(payload.employee).select('name email role isActive').lean();
    if (!foundEmp) {
      const err = new Error('Selected employee was not found.');
      err.statusCode = 404;
      throw err;
    }
    empDoc = foundEmp;
  }

  const expDate = payload.expenseDate ? new Date(payload.expenseDate) : new Date();
  await checkDuplicateExpense({
    recordType,
    employeeId: empDoc._id,
    title: payload.title,
    amount,
    expenseDate: expDate,
  });

  let categoryDoc = null;
  if (payload.categoryId) {
    categoryDoc = await ExpenseCategory.findById(payload.categoryId).lean();
  } else if (payload.category) {
    categoryDoc = await ExpenseCategory.findOne({ name: payload.category }).lean();
  }

  const targetAccId = payload.expenseAccount || categoryDoc?.defaultLedgerAccount || null;
  let ledgerAcc = null;
  if (targetAccId) {
    ledgerAcc = await ChartAccount.findById(targetAccId).lean();
  }
  if (!ledgerAcc) {
    ledgerAcc = await ensureControlAccount('OTHER_EXPENSE', user._id);
  }

  const expenseNumber = await generateExpenseNumber(recordType);
  const submitNow = Boolean(payload.submitNow);

  const created = await Expense.create({
    recordType,
    expenseNumber,
    title: String(payload.title).trim(),
    category: categoryDoc?.name || String(payload.category || 'Other Expenses').trim(),
    categoryId: categoryDoc?._id || null,
    description: payload.description || '',
    expenseDate: expDate,
    taxPeriod: getTaxPeriodKey(expDate),
    financialYear: getFinancialYear(expDate),
    items,
    amount,
    paidAmount: 0,
    balanceAmount: amount,
    paymentStatus: 'unpaid',
    expenseAccount: ledgerAcc._id,
    expenseAccountName: `${ledgerAcc.code} - ${ledgerAcc.name}`,
    employee: empDoc._id,
    employeeName: empDoc.name,
    employeeEmail: empDoc.email || '',
    preferredPaymentMode: payload.preferredPaymentMode || 'Bank Transfer (NEFT/RTGS)',
    preferredBankAccountId: payload.preferredBankAccountId || null,
    status: submitNow ? 'Pending Approval' : 'Draft',
    submittedAt: submitNow ? new Date() : null,
    createdBy: user._id,
  });

  await logExpenseAudit({
    action: submitNow ? 'submit' : 'create_draft',
    voucherType: recordType,
    voucherId: created._id,
    voucherNumber: created.expenseNumber,
    details: `${submitNow ? 'Submitted' : 'Created draft'} ${recordType} "${created.title}" (₹${created.amount})`,
    amount: created.amount,
    userId: user._id,
  });

  return created;
};

const updateExpenseRecord = async (id, payload, user) => {
  const existing = await Expense.findById(id);
  if (!existing) {
    const err = new Error('Expense record not found.');
    err.statusCode = 404;
    throw err;
  }
  if (user.role === 'staff' && String(existing.employee) !== String(user._id)) {
    const err = new Error('Permission denied.');
    err.statusCode = 403;
    throw err;
  }
  if (!['Draft', 'Rejected'].includes(existing.status)) {
    const err = new Error(`Cannot edit ${existing.expenseNumber} in "${existing.status}" status.`);
    err.statusCode = 409;
    throw err;
  }

  const { items, amount } = computeExpenseLines({
    ...existing.toObject(),
    ...payload,
  });
  if (!amount || amount <= 0) {
    const err = new Error('Expense amount must be greater than 0.');
    err.statusCode = 400;
    throw err;
  }

  const newDate = payload.expenseDate ? new Date(payload.expenseDate) : existing.expenseDate;
  await checkDuplicateExpense({
    recordType: existing.recordType,
    employeeId: existing.employee,
    title: payload.title || existing.title,
    amount,
    expenseDate: newDate,
    excludeId: existing._id,
  });

  if (payload.title !== undefined) existing.title = String(payload.title).trim();
  if (payload.category !== undefined) existing.category = String(payload.category).trim();
  if (payload.categoryId !== undefined) existing.categoryId = payload.categoryId || null;
  if (payload.description !== undefined) existing.description = payload.description;
  if (payload.preferredPaymentMode !== undefined) existing.preferredPaymentMode = payload.preferredPaymentMode;
  if (payload.preferredBankAccountId !== undefined) existing.preferredBankAccountId = payload.preferredBankAccountId || null;
  if (payload.expenseAccount) {
    const acc = await ChartAccount.findById(payload.expenseAccount).lean();
    if (acc) {
      existing.expenseAccount = acc._id;
      existing.expenseAccountName = `${acc.code} - ${acc.name}`;
    }
  }

  existing.expenseDate = newDate;
  existing.taxPeriod = getTaxPeriodKey(newDate);
  existing.financialYear = getFinancialYear(newDate);
  existing.items = items;
  existing.amount = amount;
  existing.balanceAmount = round2(Math.max(0, amount - existing.paidAmount));
  await existing.save();

  await logExpenseAudit({
    action: 'update',
    voucherType: existing.recordType,
    voucherId: existing._id,
    voucherNumber: existing.expenseNumber,
    details: `Updated ${existing.expenseNumber}`,
    amount: existing.amount,
    userId: user._id,
  });

  return existing;
};

const submitForApproval = async (id, user) => {
  const existing = await Expense.findById(id);
  if (!existing) {
    const err = new Error('Expense record not found.');
    err.statusCode = 404;
    throw err;
  }
  if (user.role === 'staff' && String(existing.employee) !== String(user._id)) {
    const err = new Error('Permission denied.');
    err.statusCode = 403;
    throw err;
  }
  if (!['Draft', 'Rejected'].includes(existing.status)) {
    const err = new Error(`Only Draft or Rejected requests can be submitted (current: ${existing.status}).`);
    err.statusCode = 409;
    throw err;
  }

  const wasRejected = existing.status === 'Rejected';
  existing.status = 'Pending Approval';
  existing.submittedAt = new Date();
  existing.rejectionReason = '';
  existing.rejectedAt = null;
  existing.rejectedBy = null;
  existing.rejectedByName = '';
  await existing.save();

  await logExpenseAudit({
    action: wasRejected ? 'resubmit' : 'submit',
    voucherType: existing.recordType,
    voucherId: existing._id,
    voucherNumber: existing.expenseNumber,
    details: `${wasRejected ? 'Resubmitted' : 'Submitted'} ${existing.expenseNumber} for approval`,
    amount: existing.amount,
    userId: user._id,
  });

  return existing;
};

const approveExpenseRecord = async (id, { approvalNotes = '', postAccrual = false }, approver) =>
  runInTransaction(async (session) => {
    const existing = await withSession(Expense.findById(id), session);
    if (!existing) {
      const err = new Error('Expense record not found.');
      err.statusCode = 404;
      throw err;
    }
    if (!['Submitted', 'Pending Approval'].includes(existing.status)) {
      const err = new Error(`Only Submitted / Pending Approval requests can be approved (current: ${existing.status}).`);
      err.statusCode = 409;
      throw err;
    }

    existing.status = 'Approved';
    existing.approvedBy = approver._id;
    existing.approvedByName = approver.name;
    existing.approvedAt = new Date();
    existing.approvalNotes = approvalNotes;
    existing.employeeNotified = true;
    existing.lastNotificationMessage = `${existing.expenseNumber} approved by ${approver.name} (₹${existing.amount}).`;

    // Optional unpaid expense accrual posting in Accounting Ledger (without duplicating on payment)
    if (postAccrual && !existing.accrualJournalEntryId) {
      let expAcc = existing.expenseAccount
        ? await withSession(ChartAccount.findById(existing.expenseAccount).lean(), session)
        : null;
      if (!expAcc) expAcc = await ensureControlAccount('OTHER_EXPENSE', approver._id, session);
      const payableAcc = await ensureControlAccount('PAYABLE', approver._id, session);

      const entryNumber = await generateVoucherNumber('JRN-2627-', session);
      const [jrnDoc] = await JournalEntry.create(
        [
          {
            entryNumber,
            voucherType: 'journal',
            entryDate: existing.expenseDate || new Date(),
            reference: existing.expenseNumber,
            narration: `Approved unpaid ${existing.recordType} ${existing.expenseNumber}: ${existing.title}`,
            status: 'Posted',
            lines: [
              {
                account: expAcc._id,
                accountCode: expAcc.code,
                accountName: expAcc.name,
                partyType: 'other',
                partyName: existing.employeeName,
                debit: existing.amount,
                credit: 0,
                lineNarration: existing.title,
              },
              {
                account: payableAcc._id,
                accountCode: payableAcc.code,
                accountName: payableAcc.name,
                partyType: 'other',
                partyName: existing.employeeName,
                debit: 0,
                credit: existing.amount,
                lineNarration: `Accrued payable for ${existing.expenseNumber}`,
              },
            ],
            totalDebit: existing.amount,
            totalCredit: existing.amount,
            amount: existing.amount,
            postedAt: new Date(),
            postedBy: approver._id,
            createdBy: approver._id,
          },
        ],
        session ? { session } : undefined
      );
      await postToLedger(jrnDoc, approver._id, 'post', session);
      existing.accrualJournalEntryId = jrnDoc._id;
    }

    await existing.save(session ? { session } : undefined);

    await logExpenseAudit({
      action: 'approve',
      voucherType: existing.recordType,
      voucherId: existing._id,
      voucherNumber: existing.expenseNumber,
      details: `Approved ${existing.expenseNumber} by ${approver.name}${postAccrual ? ' (Accrual Posted)' : ''}`,
      amount: existing.amount,
      userId: approver._id,
      session,
    });

    return existing;
  });

const rejectExpenseRecord = async (id, { rejectionReason }, approver) => {
  const reasonTrim = String(rejectionReason || '').trim();
  if (!reasonTrim) {
    const err = new Error('Rejection reason is required when rejecting an expense or reimbursement.');
    err.statusCode = 400;
    throw err;
  }

  const existing = await Expense.findById(id);
  if (!existing) {
    const err = new Error('Expense record not found.');
    err.statusCode = 404;
    throw err;
  }
  if (!['Submitted', 'Pending Approval'].includes(existing.status)) {
    const err = new Error(`Only Pending requests can be rejected (current: ${existing.status}).`);
    err.statusCode = 409;
    throw err;
  }

  existing.status = 'Rejected';
  existing.rejectedBy = approver._id;
  existing.rejectedByName = approver.name;
  existing.rejectedAt = new Date();
  existing.rejectionReason = reasonTrim;
  existing.employeeNotified = true;
  existing.lastNotificationMessage = `${existing.expenseNumber} rejected by ${approver.name}: ${reasonTrim}`;
  await existing.save();

  await logExpenseAudit({
    action: 'reject',
    voucherType: existing.recordType,
    voucherId: existing._id,
    voucherNumber: existing.expenseNumber,
    details: `Rejected ${existing.expenseNumber}: ${reasonTrim}`,
    amount: existing.amount,
    userId: approver._id,
  });

  return existing;
};

/**
 * Process partial or full Expense / Reimbursement Payment -> updates Accounting Ledger + Banking.
 * Strictly requires status === 'Approved' to prevent bypassing approvals.
 */
const recordExpensePayment = async (id, payload, payer) =>
  runInTransaction(async (session) => {
    const expense = await withSession(Expense.findById(id), session);
    if (!expense) {
      const err = new Error('Expense record not found.');
      err.statusCode = 404;
      throw err;
    }

    if (expense.status !== 'Approved') {
      const err = new Error(
        `Only Approved requests can proceed to payment. Current status is "${expense.status}".`
      );
      err.statusCode = 409;
      throw err;
    }

    const pending = round2(expense.balanceAmount ?? Number(expense.amount || 0) - Number(expense.paidAmount || 0));
    if (pending <= 0) {
      const err = new Error(`${expense.expenseNumber} is already completely paid.`);
      err.statusCode = 409;
      throw err;
    }

    const payAmount = round2(payload.amount || pending);
    if (!payAmount || payAmount <= 0) {
      const err = new Error('Payment amount must be greater than 0.');
      err.statusCode = 400;
      throw err;
    }
    if (payAmount > pending + 0.01) {
      const err = new Error(`Payment amount (₹${payAmount}) exceeds pending balance (₹${pending}).`);
      err.statusCode = 400;
      throw err;
    }

    const paymentDate = payload.paymentDate ? new Date(payload.paymentDate) : new Date();
    const refTrim = String(payload.reference || '').trim();
    if (refTrim) {
      const dupPmt = (expense.payments || []).find(
        (p) => !p.isReversed && String(p.reference || '').trim().toLowerCase() === refTrim.toLowerCase()
      );
      if (dupPmt) {
        const err = new Error(`Duplicate payment prevented: reference "${refTrim}" already exists on ${expense.expenseNumber}.`);
        err.statusCode = 409;
        throw err;
      }
    }

    // Resolve BankMaster or Cash Ledger
    let bankDoc = null;
    let creditLedger = null;
    let bankLabel = payload.bankAccountName || 'Cash in Hand';

    const chosenBankId = payload.bankAccountId || expense.preferredBankAccountId || null;
    if (chosenBankId && /^[0-9a-fA-F]{24}$/.test(String(chosenBankId))) {
      const resolved = await resolveBankAndLedger(chosenBankId, payer._id, session);
      bankDoc = resolved.bank;
      creditLedger = resolved.ledgerAcc;
      bankLabel = bankDoc.accountName;
      await BankMaster.findByIdAndUpdate(
        bankDoc._id,
        { $inc: { currentBalance: -payAmount } },
        session ? { session } : undefined
      );
    } else {
      creditLedger = await ensureControlAccount('CASH', payer._id, session);
    }

    // Debit either PAYABLE (if accrual already debited expenseAccount) OR expenseAccount directly (never double-counted!)
    let debitLedger = null;
    if (expense.accrualJournalEntryId) {
      debitLedger = await ensureControlAccount('PAYABLE', payer._id, session);
    } else if (expense.expenseAccount) {
      debitLedger = await withSession(ChartAccount.findById(expense.expenseAccount).lean(), session);
    }
    if (!debitLedger) {
      debitLedger = await ensureControlAccount('OTHER_EXPENSE', payer._id, session);
    }

    const paymentNumber = await generateVoucherNumber('PMT-2627-', session);
    const paymentMode = payload.paymentMode || expense.preferredPaymentMode || (bankDoc?.accountKind === 'cash' ? 'Cash' : 'Bank Transfer (NEFT/RTGS)');

    const [jrnDoc] = await JournalEntry.create(
      [
        {
          entryNumber: paymentNumber,
          voucherType: 'payment',
          entryDate: paymentDate,
          reference: refTrim || expense.expenseNumber,
          narration: payload.notes || `${expense.recordType === 'reimbursement' ? 'Reimbursement' : 'Expense'} payment for ${expense.expenseNumber} (${expense.title})`,
          status: 'Posted',
          lines: [
            {
              account: debitLedger._id,
              accountCode: debitLedger.code,
              accountName: debitLedger.name,
              partyType: 'other',
              partyName: expense.employeeName,
              debit: payAmount,
              credit: 0,
              lineNarration: `${expense.expenseNumber}: ${expense.title}`,
            },
            {
              account: creditLedger._id,
              accountCode: creditLedger.code,
              accountName: creditLedger.name,
              bankAccount: bankDoc?._id || null,
              partyType: 'none',
              partyName: bankLabel,
              debit: 0,
              credit: payAmount,
              lineNarration: `${paymentMode} from ${bankLabel}`,
            },
          ],
          totalDebit: payAmount,
          totalCredit: payAmount,
          amount: payAmount,
          partyType: 'other',
          partyName: expense.employeeName,
          paymentMode,
          bankAccount: bankDoc?._id || null,
          bankAccountName: bankLabel,
          counterAccount: debitLedger._id,
          postedAt: new Date(),
          postedBy: payer._id,
          createdBy: payer._id,
        },
      ],
      session ? { session } : undefined
    );
    await postToLedger(jrnDoc, payer._id, 'post', session);

    let bankingTxn = null;
    if (bankDoc) {
      const bnkNumber = await generateBankingNumber(BankingTransaction, 'transactionNumber', 'BNK-2627-', session);
      const [createdBnk] = await BankingTransaction.create(
        [
          {
            transactionNumber: bnkNumber,
            transactionDate: paymentDate,
            type: 'expense',
            account: bankDoc._id,
            accountName: bankDoc.accountName,
            amount: payAmount,
            partyType: 'other',
            partyName: expense.employeeName,
            counterAccount: debitLedger._id,
            paymentMode,
            referenceNumber: refTrim || paymentNumber,
            category: expense.category,
            description: payload.notes || `${expense.expenseNumber} — ${expense.title}`,
            status: 'Posted',
            reconciliationStatus: 'unreconciled',
            linkedJournalEntryId: jrnDoc._id,
            linkedJournalEntryNumber: jrnDoc.entryNumber,
            linkedExpenseId: expense._id,
            createdBy: payer._id,
          },
        ],
        session ? { session } : undefined
      );
      bankingTxn = createdBnk;
    }

    expense.payments.push({
      paymentNumber,
      paymentDate,
      amount: payAmount,
      paymentMode,
      bankAccountId: bankDoc?._id || null,
      bankAccountName: bankLabel,
      reference: refTrim,
      notes: payload.notes || '',
      journalEntryId: jrnDoc._id,
      bankingTransactionId: bankingTxn?._id || null,
      paidBy: payer._id,
    });

    expense.paidAmount = round2(Number(expense.paidAmount || 0) + payAmount);
    expense.balanceAmount = Math.max(0, round2(Number(expense.amount || 0) - expense.paidAmount));
    expense.paymentStatus = expense.balanceAmount <= 0 ? 'paid' : 'partially_paid';
    if (expense.balanceAmount <= 0) {
      expense.status = 'Paid';
    }
    expense.employeeNotified = true;
    expense.lastNotificationMessage = `Payment ${paymentNumber} of ₹${payAmount} recorded for ${expense.expenseNumber}.`;
    await expense.save(session ? { session } : undefined);

    await logExpenseAudit({
      action: 'expense_pay',
      voucherType: expense.recordType,
      voucherId: expense._id,
      voucherNumber: paymentNumber,
      details: `Paid ₹${payAmount} for ${expense.expenseNumber} via ${bankLabel}`,
      amount: payAmount,
      userId: payer._id,
      session,
    });

    return { expense, journal: jrnDoc, bankingTransaction: bankingTxn };
  });

const reverseExpensePayment = async (expenseId, paymentSubId, reason, user) =>
  runInTransaction(async (session) => {
    const expense = await withSession(Expense.findById(expenseId), session);
    if (!expense) {
      const err = new Error('Expense record not found.');
      err.statusCode = 404;
      throw err;
    }

    const targetPmt = expense.payments.id(paymentSubId);
    if (!targetPmt || targetPmt.isReversed) {
      const err = new Error('Active payment record not found.');
      err.statusCode = 404;
      throw err;
    }

    if (targetPmt.bankingTransactionId) {
      const bnk = await withSession(BankingTransaction.findById(targetPmt.bankingTransactionId), session);
      if (bnk && bnk.reconciliationStatus === 'reconciled') {
        const err = new Error('Cannot reverse a payment that is already Bank Reconciled.');
        err.statusCode = 409;
        throw err;
      }
      if (bnk && bnk.status !== 'Reversed') {
        bnk.status = 'Reversed';
        await bnk.save(session ? { session } : undefined);
      }
    }

    if (targetPmt.bankAccountId) {
      await BankMaster.findByIdAndUpdate(
        targetPmt.bankAccountId,
        { $inc: { currentBalance: round2(targetPmt.amount) } },
        session ? { session } : undefined
      );
    }

    if (targetPmt.journalEntryId) {
      const origJrn = await withSession(JournalEntry.findById(targetPmt.journalEntryId), session);
      if (origJrn && origJrn.status === 'Posted') {
        const revNumber = await generateVoucherNumber('REV-2627-', session);
        const revLines = origJrn.lines.map((l) => ({
          account: l.account,
          accountCode: l.accountCode,
          accountName: l.accountName,
          bankAccount: l.bankAccount || null,
          partyType: l.partyType || 'none',
          partyName: l.partyName || '',
          debit: round2(l.credit),
          credit: round2(l.debit),
          lineNarration: `Reversal of ${targetPmt.paymentNumber}`,
        }));
        const [revDoc] = await JournalEntry.create(
          [
            {
              entryNumber: revNumber,
              voucherType: 'reversal',
              entryDate: new Date(),
              reference: targetPmt.paymentNumber,
              narration: reason || `Reversal of ${targetPmt.paymentNumber}`,
              status: 'Posted',
              lines: revLines,
              totalDebit: origJrn.totalCredit,
              totalCredit: origJrn.totalDebit,
              amount: origJrn.totalDebit,
              reversedEntryId: origJrn._id,
              reversedEntryNumber: origJrn.entryNumber,
              postedAt: new Date(),
              postedBy: user._id,
              createdBy: user._id,
            },
          ],
          session ? { session } : undefined
        );
        await postToLedger(revDoc, user._id, 'reverse', session);
        origJrn.status = 'Reversed';
        origJrn.reversedByEntryId = revDoc._id;
        origJrn.reversedByEntryNumber = revDoc.entryNumber;
        await origJrn.save(session ? { session } : undefined);
      }
    }

    targetPmt.isReversed = true;
    const activePaid = round2(
      expense.payments.filter((p) => !p.isReversed).reduce((s, p) => s + Number(p.amount || 0), 0)
    );
    expense.paidAmount = activePaid;
    expense.balanceAmount = Math.max(0, round2(Number(expense.amount || 0) - activePaid));
    expense.paymentStatus = expense.balanceAmount <= 0 ? 'paid' : activePaid > 0 ? 'partially_paid' : 'unpaid';
    if (expense.status === 'Paid' && expense.balanceAmount > 0) {
      expense.status = 'Approved';
    }
    await expense.save(session ? { session } : undefined);

    await logExpenseAudit({
      action: 'reverse',
      voucherType: expense.recordType,
      voucherId: expense._id,
      voucherNumber: targetPmt.paymentNumber,
      details: reason || `Reversed payment ${targetPmt.paymentNumber} on ${expense.expenseNumber}`,
      amount: targetPmt.amount,
      userId: user._id,
      session,
    });

    return expense;
  });

const cancelExpenseRecord = async (id, reason, user) => {
  const existing = await Expense.findById(id);
  if (!existing) {
    const err = new Error('Expense record not found.');
    err.statusCode = 404;
    throw err;
  }
  if (user.role === 'staff' && String(existing.employee) !== String(user._id)) {
    const err = new Error('Permission denied.');
    err.statusCode = 403;
    throw err;
  }
  if (Number(existing.paidAmount || 0) > 0) {
    const err = new Error('Reverse recorded payments before cancelling this expense.');
    err.statusCode = 409;
    throw err;
  }

  existing.status = 'Cancelled';
  existing.lastNotificationMessage = `${existing.expenseNumber} cancelled${reason ? `: ${reason}` : ''}.`;
  await existing.save();

  await logExpenseAudit({
    action: 'cancel',
    voucherType: existing.recordType,
    voucherId: existing._id,
    voucherNumber: existing.expenseNumber,
    details: reason || `Cancelled ${existing.expenseNumber}`,
    amount: existing.amount,
    userId: user._id,
  });

  return existing;
};

const buildExpenseReports = (docs = []) => {
  const active = docs.filter((d) => ['Approved', 'Paid'].includes(d.status));
  const byCategory = new Map();
  const byEmployee = new Map();
  const byMonth = new Map();
  const byYear = new Map();

  for (const d of active) {
    const amt = round2(d.amount);
    const paid = round2(d.paidAmount);
    const cat = d.category || 'Other Expenses';
    const empKey = String(d.employee);
    const month = d.taxPeriod || getTaxPeriodKey(d.expenseDate);
    const fy = d.financialYear || getFinancialYear(d.expenseDate);

    if (!byCategory.has(cat)) byCategory.set(cat, { category: cat, count: 0, totalAmount: 0, paidAmount: 0 });
    const c = byCategory.get(cat);
    c.count += 1;
    c.totalAmount = round2(c.totalAmount + amt);
    c.paidAmount = round2(c.paidAmount + paid);

    if (!byEmployee.has(empKey)) {
      byEmployee.set(empKey, { employeeName: d.employeeName, count: 0, totalAmount: 0, paidAmount: 0 });
    }
    const e = byEmployee.get(empKey);
    e.count += 1;
    e.totalAmount = round2(e.totalAmount + amt);
    e.paidAmount = round2(e.paidAmount + paid);

    if (!byMonth.has(month)) byMonth.set(month, { period: month, count: 0, totalAmount: 0, paidAmount: 0 });
    const m = byMonth.get(month);
    m.count += 1;
    m.totalAmount = round2(m.totalAmount + amt);
    m.paidAmount = round2(m.paidAmount + paid);

    if (!byYear.has(fy)) byYear.set(fy, { financialYear: fy, count: 0, totalAmount: 0, paidAmount: 0 });
    const y = byYear.get(fy);
    y.count += 1;
    y.totalAmount = round2(y.totalAmount + amt);
    y.paidAmount = round2(y.paidAmount + paid);
  }

  return {
    byCategory: Array.from(byCategory.values()).sort((a, b) => b.totalAmount - a.totalAmount),
    byEmployee: Array.from(byEmployee.values()).sort((a, b) => b.totalAmount - a.totalAmount),
    byMonth: Array.from(byMonth.values()).sort((a, b) => b.period.localeCompare(a.period)),
    byYear: Array.from(byYear.values()).sort((a, b) => b.financialYear.localeCompare(a.financialYear)),
  };
};

module.exports = {
  UPLOAD_ROOT,
  MAX_RECEIPT_BYTES,
  DEFAULT_EXPENSE_CATEGORIES,
  ensureDefaultExpenseCategories,
  logExpenseAudit,
  saveReceiptAttachment,
  resolveAttachmentFile,
  createExpenseRecord,
  updateExpenseRecord,
  submitForApproval,
  approveExpenseRecord,
  rejectExpenseRecord,
  recordExpensePayment,
  reverseExpensePayment,
  cancelExpenseRecord,
  buildExpenseReports,
};
