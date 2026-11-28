const BankAccount = require('../models/BankAccount');
const BankingTransaction = require('../models/BankingTransaction');

const DEFAULT_ACCOUNTS = [
  {
    accountName: 'HDFC Bank - Primary Current A/C',
    accountType: 'bank',
    bankName: 'HDFC Bank Ltd',
    accountNumber: '50200054218890',
    ifscCode: 'HDFC0000240',
    branch: 'R.S. Puram, Coimbatore',
    openingBalance: 400000,
    currentBalance: 418500,
    statementBalance: 418500,
    isDefault: true,
    description: 'Main operational bank account for sales receipts and vendor payouts',
  },
  {
    accountName: 'State Bank of India - Operating A/C',
    accountType: 'bank',
    bankName: 'State Bank of India',
    accountNumber: '33091244182901',
    ifscCode: 'SBIN0004182',
    branch: 'Gandhipuram Commercial, Coimbatore',
    openingBalance: 250000,
    currentBalance: 284300,
    statementBalance: 284300,
    isDefault: false,
    description: 'Statutory payments, tax deposits, utility and salary disbursements',
  },
  {
    accountName: 'ICICI Bank - CC / Overdraft Facility',
    accountType: 'overdraft',
    bankName: 'ICICI Bank',
    accountNumber: '00840500334012',
    ifscCode: 'ICIC0000084',
    branch: 'Avinashi Road, Coimbatore',
    openingBalance: 100000,
    currentBalance: 125000,
    statementBalance: 125000,
    isDefault: false,
    description: 'Working capital cash credit and commercial overdraft limit',
  },
  {
    accountName: 'Main Office Cash Drawer',
    accountType: 'cash',
    bankName: 'Cash in Hand',
    accountNumber: 'CASH-HQ-01',
    ifscCode: '',
    branch: 'Head Office Counter',
    openingBalance: 50000,
    currentBalance: 48200,
    statementBalance: 48200,
    isDefault: false,
    description: 'Primary cash counter for OTC collections and day-to-day liquidity',
  },
  {
    accountName: 'Petty Cash Box - Admin',
    accountType: 'cash',
    bankName: 'Cash in Hand',
    accountNumber: 'PETTY-01',
    ifscCode: '',
    branch: 'Accounts Desk',
    openingBalance: 20000,
    currentBalance: 16400,
    statementBalance: 16400,
    isDefault: false,
    description: 'Minor daily office expenditures, postage, refreshments and conveyance',
  },
];

let seedPromise = null;

/**
 * Seed initial bank accounts and transactions safely without race conditions
 */
const ensureSeedData = async (userId) => {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      // 1. Upsert default accounts safely (idempotent, no duplicates)
      for (const def of DEFAULT_ACCOUNTS) {
        await BankAccount.findOneAndUpdate(
          { accountNumber: def.accountNumber },
          { $setOnInsert: { ...def, createdBy: userId } },
          { upsert: true, new: true }
        );
      }

      // 2. Safeguard: Clean up any accidental duplicate accounts if they exist
      const allAccs = await BankAccount.find();
      const seen = new Set();
      for (const a of allAccs) {
        if (seen.has(a.accountNumber)) {
          await BankAccount.findByIdAndDelete(a._id);
        } else {
          seen.add(a.accountNumber);
        }
      }

      const accounts = await BankAccount.find();

      const txnCount = await BankingTransaction.countDocuments();
      if (txnCount === 0 && accounts.length > 0) {
        const hdfc = accounts.find((a) => a.accountName.includes('HDFC')) || accounts[0];
        const sbi = accounts.find((a) => a.accountName.includes('State Bank')) || accounts[1];
        const mainCash = accounts.find((a) => a.accountName.includes('Cash Drawer')) || accounts[3];
        const pettyCash = accounts.find((a) => a.accountName.includes('Petty')) || accounts[4];

        const now = new Date();

        const sampleTxns = [
          // 1. Receipt: Inward customer collection
          {
            transactionNumber: 'BNK-2026-001',
            transactionDate: new Date(now.getFullYear(), now.getMonth(), 3),
            type: 'receipt',
            account: hdfc._id,
            amount: 590012,
            partyName: 'Apex Textile Exports',
            partyType: 'customer',
            paymentMode: 'NEFT/RTGS',
            referenceNumber: 'CMS-HDFC-991204',
            category: 'Customer Collection',
            description: 'Payment against Tax Invoice INV-2627-004 full settlement',
            reconciliationStatus: 'reconciled',
            clearedDate: new Date(now.getFullYear(), now.getMonth(), 3),
            createdBy: userId,
          },
          // 2. Payment: Outward vendor payment
          {
            transactionNumber: 'BNK-2026-002',
            transactionDate: new Date(now.getFullYear(), now.getMonth(), 6),
            type: 'payment',
            account: hdfc._id,
            amount: 89250,
            partyName: 'Bharat Yarn Mills Ltd',
            partyType: 'supplier',
            paymentMode: 'NEFT/RTGS',
            referenceNumber: 'NEFT-88391024',
            category: 'Vendor Payment',
            description: 'Part payment settlement for Purchase Bill BILL-2627-001',
            reconciliationStatus: 'reconciled',
            clearedDate: new Date(now.getFullYear(), now.getMonth(), 6),
            createdBy: userId,
          },
          // 3. Transfer: Cash withdrawal from HDFC to Petty Cash
          {
            transactionNumber: 'BNK-2026-003',
            transactionDate: new Date(now.getFullYear(), now.getMonth(), 10),
            type: 'transfer',
            account: hdfc._id,
            toAccount: pettyCash._id,
            amount: 15000,
            partyName: 'Internal Transfer (Self)',
            partyType: 'internal',
            paymentMode: 'Cheque',
            referenceNumber: 'CHQ-SELF-4401',
            category: 'Cash Withdrawal',
            description: 'Cash withdrawal by self cheque to replenish admin petty cash drawer',
            reconciliationStatus: 'reconciled',
            clearedDate: new Date(now.getFullYear(), now.getMonth(), 10),
            createdBy: userId,
          },
          // 4. Receipt: Cash sale customer receipt
          {
            transactionNumber: 'BNK-2026-004',
            transactionDate: new Date(now.getFullYear(), now.getMonth(), 15),
            type: 'receipt',
            account: mainCash._id,
            amount: 19470,
            partyName: 'Madurai Handlooms & Silks',
            partyType: 'customer',
            paymentMode: 'Cash',
            referenceNumber: 'CASH-REC-008',
            category: 'Customer Collection',
            description: 'Direct cash collection for Invoice INV-2627-003',
            reconciliationStatus: 'reconciled',
            clearedDate: new Date(now.getFullYear(), now.getMonth(), 15),
            createdBy: userId,
          },
          // 5. Transfer: Cash deposit from Main Cash into SBI
          {
            transactionNumber: 'BNK-2026-005',
            transactionDate: new Date(now.getFullYear(), now.getMonth(), 18),
            type: 'transfer',
            account: mainCash._id,
            toAccount: sbi._id,
            amount: 25000,
            partyName: 'Internal Transfer (SBI)',
            partyType: 'internal',
            paymentMode: 'Cash',
            referenceNumber: 'CHALLAN-SBI-092',
            category: 'Cash Deposit',
            description: 'Counter cash deposit into SBI Operating Account',
            reconciliationStatus: 'reconciled',
            clearedDate: new Date(now.getFullYear(), now.getMonth(), 18),
            createdBy: userId,
          },
          // 6. Payment: Cheque issued to vendor (Uncleared - for BRS demo)
          {
            transactionNumber: 'BNK-2026-006',
            transactionDate: new Date(now.getFullYear(), now.getMonth(), 24),
            type: 'payment',
            account: hdfc._id,
            amount: 42480,
            partyName: 'Rainbow Eco-Dyes & Chemicals',
            partyType: 'supplier',
            paymentMode: 'Cheque',
            referenceNumber: 'CHQ-004128',
            category: 'Vendor Payment',
            description: 'Payment against Purchase Bill BILL-2627-003, cheque handed over',
            reconciliationStatus: 'uncleared',
            clearedDate: null,
            createdBy: userId,
          },
          // 7. Receipt: Customer cheque deposit (Uncleared / in-transit - for BRS demo)
          {
            transactionNumber: 'BNK-2026-007',
            transactionDate: new Date(now.getFullYear(), now.getMonth(), 26),
            type: 'receipt',
            account: sbi._id,
            amount: 44406,
            partyName: 'Apex Textile Exports',
            partyType: 'customer',
            paymentMode: 'Cheque',
            referenceNumber: 'CHQ-INW-7749',
            category: 'Customer Collection',
            description: 'Cheque deposited for clearance towards invoice INV-2627-002',
            reconciliationStatus: 'uncleared',
            clearedDate: null,
            createdBy: userId,
          },
        ];

        for (const txn of sampleTxns) {
          await BankingTransaction.findOneAndUpdate(
            { transactionNumber: txn.transactionNumber },
            { $setOnInsert: txn },
            { upsert: true }
          );
        }
      }
    } catch (err) {
      console.warn('Banking seed warning:', err.message);
    }
  })();

  try {
    await seedPromise;
  } finally {
    seedPromise = null;
  }
};

/**
 * GET /api/banking/overview
 * Real-time liquid fund KPI metrics, cash vs bank breakdown, uncleared cheques & recent ledger
 */
exports.getBankingOverview = async (req, res) => {
  try {
    await ensureSeedData(req.user?._id);

    const accounts = await BankAccount.find({ isActive: true }).sort({ accountType: 1, accountName: 1 });
    const transactions = await BankingTransaction.find().populate('account', 'accountName accountNumber').populate('toAccount', 'accountName accountNumber');

    let totalLiquidBalance = 0;
    let totalBankBalance = 0;
    let totalCashBalance = 0;

    accounts.forEach((acc) => {
      const bal = acc.currentBalance || 0;
      totalLiquidBalance += bal;
      if (acc.accountType === 'cash') {
        totalCashBalance += bal;
      } else {
        totalBankBalance += bal;
      }
    });

    let totalReceipts = 0;
    let totalPayments = 0;
    let totalTransfers = 0;
    let unclearedCount = 0;
    let unclearedAmount = 0;

    transactions.forEach((t) => {
      if (t.type === 'receipt') {
        totalReceipts += t.amount || 0;
      } else if (t.type === 'payment') {
        totalPayments += t.amount || 0;
      } else if (t.type === 'transfer') {
        totalTransfers += t.amount || 0;
      }

      if (t.reconciliationStatus === 'uncleared') {
        unclearedCount += 1;
        unclearedAmount += t.amount || 0;
      }
    });

    const recentTransactions = await BankingTransaction.find()
      .populate('account', 'accountName accountNumber accountType')
      .populate('toAccount', 'accountName accountNumber accountType')
      .sort({ transactionDate: -1, createdAt: -1 })
      .limit(8);

    res.json({
      success: true,
      data: {
        totalLiquidBalance,
        totalBankBalance,
        totalCashBalance,
        totalReceipts,
        totalPayments,
        totalTransfers,
        unclearedCount,
        unclearedAmount,
        accountCount: accounts.length,
        accounts,
        recentTransactions,
      },
    });
  } catch (error) {
    console.error('getBankingOverview error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch banking overview', error: error.message });
  }
};

/**
 * GET /api/banking/accounts
 * List cash & bank accounts
 */
exports.getAccounts = async (req, res) => {
  try {
    await ensureSeedData(req.user?._id);

    const { type, search } = req.query;
    const filter = { isActive: true };

    if (type && type !== 'all') {
      filter.accountType = type;
    }

    if (search) {
      const q = new RegExp(search.trim(), 'i');
      filter.$or = [{ accountName: q }, { bankName: q }, { accountNumber: q }, { ifscCode: q }];
    }

    const accounts = await BankAccount.find(filter).sort({ accountType: 1, accountName: 1 });

    res.json({
      success: true,
      count: accounts.length,
      data: accounts,
    });
  } catch (error) {
    console.error('getAccounts error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch accounts', error: error.message });
  }
};

/**
 * POST /api/banking/accounts
 * Create new bank or cash account
 */
exports.createAccount = async (req, res) => {
  try {
    const {
      accountName,
      accountType,
      bankName,
      accountNumber,
      ifscCode,
      branch,
      openingBalance,
      isDefault,
      description,
    } = req.body;

    if (!accountName || !accountName.trim()) {
      return res.status(400).json({ success: false, message: 'Account name is required' });
    }

    const opening = Number(openingBalance) || 0;

    const account = new BankAccount({
      accountName: accountName.trim(),
      accountType: accountType || 'bank',
      bankName: bankName || '',
      accountNumber: accountNumber || '',
      ifscCode: ifscCode ? ifscCode.toUpperCase().trim() : '',
      branch: branch || '',
      openingBalance: opening,
      currentBalance: opening,
      statementBalance: opening,
      isDefault: Boolean(isDefault),
      description: description || '',
      createdBy: req.user?._id,
    });

    await account.save();

    res.status(201).json({
      success: true,
      message: `Account "${account.accountName}" created successfully`,
      data: account,
    });
  } catch (error) {
    console.error('createAccount error:', error);
    res.status(500).json({ success: false, message: 'Failed to create account', error: error.message });
  }
};

/**
 * PUT /api/banking/accounts/:id
 * Update account details
 */
exports.updateAccount = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      accountName,
      accountType,
      bankName,
      accountNumber,
      ifscCode,
      branch,
      isDefault,
      description,
      statementBalance,
    } = req.body;

    const account = await BankAccount.findById(id);
    if (!account) {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }

    if (accountName) account.accountName = accountName.trim();
    if (accountType) account.accountType = accountType;
    if (bankName !== undefined) account.bankName = bankName;
    if (accountNumber !== undefined) account.accountNumber = accountNumber;
    if (ifscCode !== undefined) account.ifscCode = ifscCode.toUpperCase().trim();
    if (branch !== undefined) account.branch = branch;
    if (isDefault !== undefined) account.isDefault = Boolean(isDefault);
    if (description !== undefined) account.description = description;
    if (statementBalance !== undefined) account.statementBalance = Number(statementBalance);

    await account.save();

    res.json({
      success: true,
      message: `Account "${account.accountName}" updated successfully`,
      data: account,
    });
  } catch (error) {
    console.error('updateAccount error:', error);
    res.status(500).json({ success: false, message: 'Failed to update account', error: error.message });
  }
};

/**
 * DELETE /api/banking/accounts/:id
 * Delete account if no active transactions reference it
 */
exports.deleteAccount = async (req, res) => {
  try {
    const { id } = req.params;
    const account = await BankAccount.findById(id);
    if (!account) {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }

    const linkedTxns = await BankingTransaction.countDocuments({
      $or: [{ account: id }, { toAccount: id }],
    });

    if (linkedTxns > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete account. There are ${linkedTxns} transactions linked to this account.`,
      });
    }

    await BankAccount.findByIdAndDelete(id);

    res.json({
      success: true,
      message: `Account "${account.accountName}" deleted successfully`,
    });
  } catch (error) {
    console.error('deleteAccount error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete account', error: error.message });
  }
};

/**
 * Helper to generate next unique transaction number
 */
const generateTransactionNumber = async () => {
  const currentYear = new Date().getFullYear();
  const prefix = `BNK-${currentYear}-`;

  const last = await BankingTransaction.findOne({ transactionNumber: new RegExp(`^${prefix}`) })
    .sort({ createdAt: -1 })
    .lean();

  if (!last || !last.transactionNumber) {
    return `${prefix}001`;
  }

  const parts = last.transactionNumber.split('-');
  const seq = parseInt(parts[parts.length - 1], 10) || 0;
  return `${prefix}${String(seq + 1).padStart(3, '0')}`;
};

/**
 * GET /api/banking/transactions
 * List transactions with filtering, search, pagination
 */
exports.getTransactions = async (req, res) => {
  try {
    await ensureSeedData(req.user?._id);

    const {
      type,
      accountId,
      reconciliationStatus,
      paymentMode,
      search,
      startDate,
      endDate,
      sortBy = 'transactionDate',
      sortOrder = 'desc',
    } = req.query;

    const filter = {};

    if (type && type !== 'all') {
      filter.type = type;
    }

    if (accountId && accountId !== 'all') {
      filter.$or = [{ account: accountId }, { toAccount: accountId }];
    }

    if (reconciliationStatus && reconciliationStatus !== 'all') {
      filter.reconciliationStatus = reconciliationStatus;
    }

    if (paymentMode && paymentMode !== 'all') {
      filter.paymentMode = paymentMode;
    }

    if (search) {
      const q = new RegExp(search.trim(), 'i');
      filter.$or = [
        { transactionNumber: q },
        { partyName: q },
        { referenceNumber: q },
        { category: q },
        { description: q },
      ];
    }

    if (startDate || endDate) {
      filter.transactionDate = {};
      if (startDate) filter.transactionDate.$gte = new Date(startDate);
      if (endDate) filter.transactionDate.$lte = new Date(endDate);
    }

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

    const transactions = await BankingTransaction.find(filter)
      .populate('account', 'accountName accountNumber accountType bankName')
      .populate('toAccount', 'accountName accountNumber accountType bankName')
      .sort(sortOptions);

    res.json({
      success: true,
      count: transactions.length,
      data: transactions,
    });
  } catch (error) {
    console.error('getTransactions error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch transactions', error: error.message });
  }
};

/**
 * POST /api/banking/transactions
 * Create a new receipt, payment, or transfer & update balances
 */
exports.createTransaction = async (req, res) => {
  try {
    const {
      transactionDate,
      type,
      accountId,
      toAccountId,
      amount,
      partyName,
      partyType,
      paymentMode,
      referenceNumber,
      category,
      description,
      reconciliationStatus,
      attachments,
    } = req.body;

    const amt = Number(amount);
    if (!amt || amt <= 0) {
      return res.status(400).json({ success: false, message: 'Valid positive amount is required' });
    }

    if (!type || !['receipt', 'payment', 'transfer'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Valid transaction type (receipt, payment, transfer) is required' });
    }

    const primaryAccount = await BankAccount.findById(accountId);
    if (!primaryAccount) {
      return res.status(400).json({ success: false, message: 'Primary account not found' });
    }

    let destAccount = null;
    if (type === 'transfer') {
      if (!toAccountId || toAccountId === accountId) {
        return res.status(400).json({ success: false, message: 'Valid distinct destination account is required for transfer' });
      }
      destAccount = await BankAccount.findById(toAccountId);
      if (!destAccount) {
        return res.status(400).json({ success: false, message: 'Destination account not found' });
      }
    }

    const transactionNumber = await generateExpenseNumber ? await generateTransactionNumber() : `BNK-${Date.now()}`;

    const isCleared = reconciliationStatus === 'cleared' || reconciliationStatus === 'reconciled';

    const txn = new BankingTransaction({
      transactionNumber,
      transactionDate: transactionDate ? new Date(transactionDate) : new Date(),
      type,
      account: accountId,
      toAccount: type === 'transfer' ? toAccountId : null,
      amount: amt,
      partyName: partyName ? partyName.trim() : (type === 'transfer' ? `Transfer to ${destAccount?.accountName}` : 'Self / General'),
      partyType: partyType || (type === 'transfer' ? 'internal' : 'other'),
      paymentMode: paymentMode || 'NEFT/RTGS',
      referenceNumber: referenceNumber || '',
      category: category || (type === 'receipt' ? 'Customer Collection' : type === 'payment' ? 'Vendor Payment' : 'Internal Transfer'),
      description: description || '',
      reconciliationStatus: reconciliationStatus || 'cleared',
      clearedDate: isCleared ? (transactionDate ? new Date(transactionDate) : new Date()) : null,
      attachments: Array.isArray(attachments) ? attachments : [],
      createdBy: req.user?._id,
    });

    await txn.save();

    // Update account balances
    if (type === 'receipt') {
      primaryAccount.currentBalance = (primaryAccount.currentBalance || 0) + amt;
      await primaryAccount.save();
    } else if (type === 'payment') {
      primaryAccount.currentBalance = (primaryAccount.currentBalance || 0) - amt;
      await primaryAccount.save();
    } else if (type === 'transfer') {
      primaryAccount.currentBalance = (primaryAccount.currentBalance || 0) - amt;
      destAccount.currentBalance = (destAccount.currentBalance || 0) + amt;
      await Promise.all([primaryAccount.save(), destAccount.save()]);
    }

    const populatedTxn = await BankingTransaction.findById(txn._id)
      .populate('account', 'accountName accountNumber accountType')
      .populate('toAccount', 'accountName accountNumber accountType');

    res.status(201).json({
      success: true,
      message: `${type.toUpperCase()} transaction ${transactionNumber} recorded successfully`,
      data: populatedTxn,
    });
  } catch (error) {
    console.error('createTransaction error:', error);
    res.status(500).json({ success: false, message: 'Failed to record transaction', error: error.message });
  }
};

/**
 * DELETE /api/banking/transactions/:id
 * Delete a transaction and reverse account balance updates
 */
exports.deleteTransaction = async (req, res) => {
  try {
    const { id } = req.params;
    const txn = await BankingTransaction.findById(id);

    if (!txn) {
      return res.status(404).json({ success: false, message: 'Transaction not found' });
    }

    const amt = txn.amount || 0;

    // Roll back balance changes
    if (txn.type === 'receipt') {
      await BankAccount.findByIdAndUpdate(txn.account, { $inc: { currentBalance: -amt } });
    } else if (txn.type === 'payment') {
      await BankAccount.findByIdAndUpdate(txn.account, { $inc: { currentBalance: amt } });
    } else if (txn.type === 'transfer') {
      await BankAccount.findByIdAndUpdate(txn.account, { $inc: { currentBalance: amt } });
      if (txn.toAccount) {
        await BankAccount.findByIdAndUpdate(txn.toAccount, { $inc: { currentBalance: -amt } });
      }
    }

    const num = txn.transactionNumber;
    await BankingTransaction.findByIdAndDelete(id);

    res.json({
      success: true,
      message: `Transaction ${num} deleted and balance reverted successfully`,
    });
  } catch (error) {
    console.error('deleteTransaction error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete transaction', error: error.message });
  }
};

/**
 * POST /api/banking/reconcile
 * Bank Reconciliation: Updates statement balance & marks transactions cleared/reconciled
 */
exports.reconcileAccount = async (req, res) => {
  try {
    const { accountId, statementBalance, clearedTransactionIds, reconciliationDate } = req.body;

    const account = await BankAccount.findById(accountId);
    if (!account) {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }

    if (statementBalance !== undefined) {
      account.statementBalance = Number(statementBalance);
    }
    account.lastReconciledDate = reconciliationDate ? new Date(reconciliationDate) : new Date();
    await account.save();

    if (Array.isArray(clearedTransactionIds) && clearedTransactionIds.length > 0) {
      await BankingTransaction.updateMany(
        { _id: { $in: clearedTransactionIds } },
        {
          $set: {
            reconciliationStatus: 'reconciled',
            clearedDate: account.lastReconciledDate,
          },
        }
      );
    }

    // Compute updated BRS metrics
    const accountTxns = await BankingTransaction.find({
      $or: [{ account: accountId }, { toAccount: accountId }],
    });

    let unclearedDeposits = 0;
    let unclearedCheques = 0;

    accountTxns.forEach((t) => {
      if (t.reconciliationStatus === 'uncleared') {
        if (t.type === 'receipt' || (t.type === 'transfer' && t.toAccount?.toString() === accountId)) {
          unclearedDeposits += t.amount || 0;
        } else {
          unclearedCheques += t.amount || 0;
        }
      }
    });

    const bookBalance = account.currentBalance || 0;
    const stmtBal = account.statementBalance || 0;
    const adjustedBalance = stmtBal + unclearedDeposits - unclearedCheques;
    const difference = Math.round((bookBalance - adjustedBalance) * 100) / 100;

    res.json({
      success: true,
      message: `Account "${account.accountName}" reconciliation updated`,
      data: {
        account,
        bookBalance,
        statementBalance: stmtBal,
        unclearedDeposits,
        unclearedCheques,
        adjustedBalance,
        difference,
        isReconciled: difference === 0,
      },
    });
  } catch (error) {
    console.error('reconcileAccount error:', error);
    res.status(500).json({ success: false, message: 'Failed to reconcile account', error: error.message });
  }
};
