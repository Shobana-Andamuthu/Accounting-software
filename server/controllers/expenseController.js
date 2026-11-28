const Expense = require('../models/Expense');
const ExpenseCategory = require('../models/ExpenseCategory');

const DEFAULT_CATEGORIES = [
  { name: 'Rent & Facilities', color: '#3b82f6', monthlyBudget: 50000, description: 'Office and warehouse rental and lease costs' },
  { name: 'Electricity & Utilities', color: '#eab308', monthlyBudget: 20000, description: 'Power, water, gas, and civic utility charges' },
  { name: 'Logistics & Courier', color: '#10b981', monthlyBudget: 25000, description: 'Inward/outward transport, freight, and courier charges' },
  { name: 'Travel & Conveyance', color: '#6366f1', monthlyBudget: 15000, description: 'Client visits, executive travel, and fuel expenses' },
  { name: 'Software & IT Cloud', color: '#06b6d4', monthlyBudget: 20000, description: 'Cloud servers, SaaS subscriptions, email, domain renewals' },
  { name: 'Salaries & Staff Welfare', color: '#f97316', monthlyBudget: 150000, description: 'Employee benefits, contractor wages, office snacks' },
  { name: 'Legal & Professional Fees', color: '#8b5cf6', monthlyBudget: 30000, description: 'CA audit, GST consultant, legal compliance' },
  { name: 'Office Supplies & Printing', color: '#ec4899', monthlyBudget: 10000, description: 'Stationery, printer cartridges, documents' },
  { name: 'Repairs & Maintenance', color: '#f43f5e', monthlyBudget: 15000, description: 'Equipment servicing, AC maintenance, office repairs' },
  { name: 'Advertising & Marketing', color: '#14b8a6', monthlyBudget: 30000, description: 'Digital campaigns, brochures, trade fair costs' },
];

/**
 * Seed initial categories and expenses if database is empty
 */
const ensureSeedData = async (userId) => {
  try {
    const categoryCount = await ExpenseCategory.countDocuments();
    if (categoryCount === 0) {
      await ExpenseCategory.insertMany(
        DEFAULT_CATEGORIES.map((c) => ({ ...c, createdBy: userId }))
      );
    }

    const expenseCount = await Expense.countDocuments();
    if (expenseCount === 0) {
      const now = new Date();
      const thisMonthYear = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

      const sampleExpenses = [
        {
          expenseNumber: 'EXP-2026-001',
          expenseDate: new Date(now.getFullYear(), now.getMonth(), 5),
          payee: 'City Commercial Space Leasing LLP',
          category: 'Rent & Facilities',
          description: 'Monthly commercial office space rent for HQ Coimbatore facility',
          billNumber: 'RENT/NOV/2026-08',
          paymentMethod: 'Bank Transfer',
          paymentStatus: 'Paid',
          paymentAccount: 'HDFC Current A/c - 0024',
          transactionReference: 'NEFT-HDFC-992140',
          taxTreatment: 'taxable',
          gstRate: 18,
          isItcEligible: true,
          isInterstate: false,
          taxableAmount: 40000,
          cgstAmount: 3600,
          sgstAmount: 3600,
          igstAmount: 0,
          totalTax: 7200,
          totalAmount: 47200,
          attachments: [
            {
              name: 'Rent_Receipt_Nov2026.pdf',
              dataUrl: 'data:application/pdf;base64,JVBERi0xLjQKJcTl8uXr...',
              size: 142300,
              fileType: 'application/pdf',
            },
          ],
          createdBy: userId,
        },
        {
          expenseNumber: 'EXP-2026-002',
          expenseDate: new Date(now.getFullYear(), now.getMonth(), 8),
          payee: 'Tamil Nadu Electricity Board (TNEB)',
          category: 'Electricity & Utilities',
          description: 'Commercial 3-Phase power consumption bill for warehouse & office',
          billNumber: 'TNEB-04-209-44',
          paymentMethod: 'Bank Transfer',
          paymentStatus: 'Paid',
          paymentAccount: 'SBI Operating A/c - 4182',
          transactionReference: 'TNEB-PAY-883192',
          taxTreatment: 'non_gst',
          gstRate: 0,
          isItcEligible: false,
          isInterstate: false,
          taxableAmount: 14250,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          totalTax: 0,
          totalAmount: 14250,
          attachments: [
            {
              name: 'TNEB_Power_Nov26.pdf',
              dataUrl: 'data:application/pdf;base64,JVBERi0xLjQKJcTl8uXr...',
              size: 98400,
              fileType: 'application/pdf',
            },
          ],
          createdBy: userId,
        },
        {
          expenseNumber: 'EXP-2026-003',
          expenseDate: new Date(now.getFullYear(), now.getMonth(), 12),
          payee: 'Amazon Web Services (AWS)',
          category: 'Software & IT Cloud',
          description: 'Cloud hosting infrastructure, database clusters and data backup',
          billNumber: 'INV-AWS-7782190',
          paymentMethod: 'Credit Card',
          paymentStatus: 'Paid',
          paymentAccount: 'Corporate Credit Card',
          transactionReference: 'CC-TXN-449102',
          taxTreatment: 'taxable',
          gstRate: 18,
          isItcEligible: true,
          isInterstate: true,
          taxableAmount: 8500,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 1530,
          totalTax: 1530,
          totalAmount: 10030,
          attachments: [
            {
              name: 'AWS_Tax_Invoice_Nov26.pdf',
              dataUrl: 'data:application/pdf;base64,JVBERi0xLjQKJcTl8uXr...',
              size: 215400,
              fileType: 'application/pdf',
            },
          ],
          createdBy: userId,
        },
        {
          expenseNumber: 'EXP-2026-004',
          expenseDate: new Date(now.getFullYear(), now.getMonth(), 16),
          payee: 'Blue Dart Express Ltd',
          category: 'Logistics & Courier',
          description: 'Bulk dispatch freight charges for fabric samples & export documentation',
          billNumber: 'BD-EXP-88912',
          paymentMethod: 'UPI',
          paymentStatus: 'Paid',
          paymentAccount: 'HDFC Current A/c - 0024',
          transactionReference: 'UPI/63219488102',
          taxTreatment: 'taxable',
          gstRate: 18,
          isItcEligible: true,
          isInterstate: false,
          taxableAmount: 6200,
          cgstAmount: 558,
          sgstAmount: 558,
          igstAmount: 0,
          totalTax: 1116,
          totalAmount: 7316,
          attachments: [
            {
              name: 'BlueDart_Courier_Bill.pdf',
              dataUrl: 'data:application/pdf;base64,JVBERi0xLjQKJcTl8uXr...',
              size: 112000,
              fileType: 'application/pdf',
            },
          ],
          createdBy: userId,
        },
        {
          expenseNumber: 'EXP-2026-005',
          expenseDate: new Date(now.getFullYear(), now.getMonth(), 20),
          payee: 'Karthikeyan & Associates, CAs',
          category: 'Legal & Professional Fees',
          description: 'Quarterly tax filing, statutory audit and internal book-keeping advisory',
          billNumber: 'KA-PROF-2026-11',
          paymentMethod: 'Cheque',
          paymentStatus: 'Pending',
          paymentAccount: 'HDFC Current A/c - 0024',
          transactionReference: 'CHQ-882103',
          taxTreatment: 'taxable',
          gstRate: 18,
          isItcEligible: true,
          isInterstate: false,
          taxableAmount: 25000,
          cgstAmount: 2250,
          sgstAmount: 2250,
          igstAmount: 0,
          totalTax: 4500,
          totalAmount: 29500,
          attachments: [],
          createdBy: userId,
        },
        {
          expenseNumber: 'EXP-2026-006',
          expenseDate: new Date(now.getFullYear(), now.getMonth(), 24),
          payee: 'Sri Krishna Wholesale Supermarket',
          category: 'Salaries & Staff Welfare',
          description: 'Pantry refreshments, coffee, tea supplies, and client greeting snacks',
          billNumber: 'SK-CASH-99120',
          paymentMethod: 'Cash',
          paymentStatus: 'Paid',
          paymentAccount: 'Petty Cash Box',
          transactionReference: 'PC-VOUCHER-088',
          taxTreatment: 'taxable',
          gstRate: 5,
          isItcEligible: false,
          isInterstate: false,
          taxableAmount: 4800,
          cgstAmount: 120,
          sgstAmount: 120,
          igstAmount: 0,
          totalTax: 240,
          totalAmount: 5040,
          attachments: [],
          createdBy: userId,
        },
      ];

      await Expense.insertMany(sampleExpenses);
    }
  } catch (err) {
    console.warn('Expense seeding note:', err.message);
  }
};

/**
 * GET /api/expenses
 * List expense vouchers with filters, pagination, and sorting
 */
exports.getExpenses = async (req, res) => {
  try {
    await ensureSeedData(req.user?._id);

    const {
      search,
      category,
      paymentMethod,
      paymentStatus,
      taxTreatment,
      startDate,
      endDate,
      sortBy = 'expenseDate',
      sortOrder = 'desc',
    } = req.query;

    const filter = {};

    if (search) {
      const q = new RegExp(search.trim(), 'i');
      filter.$or = [
        { expenseNumber: q },
        { payee: q },
        { billNumber: q },
        { description: q },
        { category: q },
        { transactionReference: q },
      ];
    }

    if (category && category !== 'all') {
      filter.category = category;
    }

    if (paymentMethod && paymentMethod !== 'all') {
      filter.paymentMethod = paymentMethod;
    }

    if (paymentStatus && paymentStatus !== 'all') {
      filter.paymentStatus = paymentStatus;
    }

    if (taxTreatment && taxTreatment !== 'all') {
      filter.taxTreatment = taxTreatment;
    }

    if (startDate || endDate) {
      filter.expenseDate = {};
      if (startDate) filter.expenseDate.$gte = new Date(startDate);
      if (endDate) filter.expenseDate.$lte = new Date(endDate);
    }

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

    const expenses = await Expense.find(filter).sort(sortOptions);

    res.json({
      success: true,
      count: expenses.length,
      data: expenses,
    });
  } catch (error) {
    console.error('getExpenses error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch expenses', error: error.message });
  }
};

/**
 * GET /api/expenses/overview
 * KPI metrics, categories, payment methods, and tax treatment breakdown
 */
exports.getExpenseOverview = async (req, res) => {
  try {
    await ensureSeedData(req.user?._id);

    const expenses = await Expense.find();

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    let totalExpenses = 0;
    let thisMonthExpenses = 0;
    let totalTax = 0;
    let totalItcClaimed = 0;
    let paidAmount = 0;
    let pendingAmount = 0;

    const categoryMap = {};
    const methodMap = {};
    const taxTreatmentMap = {
      taxable: { label: 'Taxable Goods & Services', count: 0, amount: 0, tax: 0 },
      exempt: { label: 'Exempted from GST', count: 0, amount: 0, tax: 0 },
      non_gst: { label: 'Non-GST Outlay', count: 0, amount: 0, tax: 0 },
      reverse_charge: { label: 'Reverse Charge (RCM)', count: 0, amount: 0, tax: 0 },
    };

    expenses.forEach((exp) => {
      const amt = exp.totalAmount || 0;
      const tax = exp.totalTax || 0;
      totalExpenses += amt;
      totalTax += tax;

      if (exp.isItcEligible) {
        totalItcClaimed += tax;
      }

      if (exp.paymentStatus === 'Paid') {
        paidAmount += amt;
      } else {
        pendingAmount += amt;
      }

      const d = new Date(exp.expenseDate);
      if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
        thisMonthExpenses += amt;
      }

      // Category breakdown
      const cat = exp.category || 'General';
      if (!categoryMap[cat]) {
        categoryMap[cat] = { name: cat, amount: 0, count: 0 };
      }
      categoryMap[cat].amount += amt;
      categoryMap[cat].count += 1;

      // Method breakdown
      const method = exp.paymentMethod || 'Other';
      if (!methodMap[method]) {
        methodMap[method] = { name: method, amount: 0, count: 0 };
      }
      methodMap[method].amount += amt;
      methodMap[method].count += 1;

      // Tax Treatment breakdown
      const tt = exp.taxTreatment || 'taxable';
      if (taxTreatmentMap[tt]) {
        taxTreatmentMap[tt].count += 1;
        taxTreatmentMap[tt].amount += amt;
        taxTreatmentMap[tt].tax += tax;
      }
    });

    const categories = await ExpenseCategory.find({ isActive: true });
    const categoryColors = {
      'Rent & Facilities': '#3b82f6',
      'Electricity & Utilities': '#eab308',
      'Logistics & Courier': '#10b981',
      'Travel & Conveyance': '#6366f1',
      'Software & IT Cloud': '#06b6d4',
      'Salaries & Staff Welfare': '#f97316',
      'Legal & Professional Fees': '#8b5cf6',
      'Office Supplies & Printing': '#ec4899',
      'Repairs & Maintenance': '#f43f5e',
      'Advertising & Marketing': '#14b8a6',
    };

    const categoryBreakdown = Object.values(categoryMap).map((c, i) => {
      const meta = categories.find((cat) => cat.name === c.name);
      return {
        ...c,
        color: meta?.color || categoryColors[c.name] || '#94a3b8',
        budget: meta?.monthlyBudget || 0,
        pct: totalExpenses > 0 ? ((c.amount / totalExpenses) * 100).toFixed(1) : 0,
      };
    });

    categoryBreakdown.sort((a, b) => b.amount - a.amount);

    const paymentMethodBreakdown = Object.values(methodMap).map((m) => ({
      ...m,
      pct: totalExpenses > 0 ? ((m.amount / totalExpenses) * 100).toFixed(1) : 0,
    }));

    res.json({
      success: true,
      data: {
        totalExpenses,
        thisMonthExpenses,
        totalTax,
        totalItcClaimed,
        paidAmount,
        pendingAmount,
        expenseCount: expenses.length,
        categoryBreakdown,
        paymentMethodBreakdown,
        taxTreatmentBreakdown: Object.values(taxTreatmentMap),
        recentExpenses: expenses.slice(0, 5),
      },
    });
  } catch (error) {
    console.error('getExpenseOverview error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch expense overview', error: error.message });
  }
};

/**
 * GET /api/expenses/categories
 * List active categories with monthly budget and current usage
 */
exports.getCategories = async (req, res) => {
  try {
    await ensureSeedData(req.user?._id);

    const categories = await ExpenseCategory.find({ isActive: true }).sort({ name: 1 });
    const expenses = await Expense.find();

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    const result = categories.map((cat) => {
      const catExpenses = expenses.filter((e) => e.category === cat.name);
      const totalSpent = catExpenses.reduce((sum, e) => sum + (e.totalAmount || 0), 0);
      const monthSpent = catExpenses
        .filter((e) => {
          const d = new Date(e.expenseDate);
          return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
        })
        .reduce((sum, e) => sum + (e.totalAmount || 0), 0);

      const budget = cat.monthlyBudget || 0;
      const budgetPct = budget > 0 ? ((monthSpent / budget) * 100).toFixed(1) : 0;

      return {
        _id: cat._id,
        name: cat.name,
        description: cat.description,
        color: cat.color,
        monthlyBudget: budget,
        totalSpent,
        monthSpent,
        budgetPct: Number(budgetPct),
        voucherCount: catExpenses.length,
        isActive: cat.isActive,
      };
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('getCategories error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch categories', error: error.message });
  }
};

/**
 * POST /api/expenses/categories
 * Create new expense category
 */
exports.createCategory = async (req, res) => {
  try {
    const { name, description, color, monthlyBudget } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Category name is required' });
    }

    const existing = await ExpenseCategory.findOne({ name: name.trim() });
    if (existing) {
      return res.status(400).json({ success: false, message: 'A category with this name already exists' });
    }

    const newCategory = new ExpenseCategory({
      name: name.trim(),
      description: description || '',
      color: color || '#3b82f6',
      monthlyBudget: Number(monthlyBudget) || 0,
      createdBy: req.user?._id,
    });

    await newCategory.save();

    res.status(201).json({
      success: true,
      message: 'Expense category created successfully',
      data: newCategory,
    });
  } catch (error) {
    console.error('createCategory error:', error);
    res.status(500).json({ success: false, message: 'Failed to create category', error: error.message });
  }
};

/**
 * Helper to generate next unique expense voucher number
 */
const generateExpenseNumber = async () => {
  const currentYear = new Date().getFullYear();
  const prefix = `EXP-${currentYear}-`;

  const last = await Expense.findOne({ expenseNumber: new RegExp(`^${prefix}`) })
    .sort({ createdAt: -1 })
    .lean();

  if (!last || !last.expenseNumber) {
    return `${prefix}001`;
  }

  const parts = last.expenseNumber.split('-');
  const seq = parseInt(parts[parts.length - 1], 10) || 0;
  return `${prefix}${String(seq + 1).padStart(3, '0')}`;
};

/**
 * Helper to compute GST taxes
 */
const computeTaxes = ({ taxableAmount, gstRate, taxTreatment, isInterstate }) => {
  const taxable = Number(taxableAmount) || 0;
  const rate = Number(gstRate) || 0;

  if (taxTreatment === 'exempt' || taxTreatment === 'non_gst') {
    return {
      taxableAmount: taxable,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalTax: 0,
      totalAmount: taxable,
    };
  }

  const totalTax = Math.round(((taxable * rate) / 100) * 100) / 100;

  if (isInterstate) {
    return {
      taxableAmount: taxable,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: totalTax,
      totalTax,
      totalAmount: taxable + totalTax,
    };
  } else {
    const halfTax = Math.round((totalTax / 2) * 100) / 100;
    return {
      taxableAmount: taxable,
      cgstAmount: halfTax,
      sgstAmount: totalTax - halfTax,
      igstAmount: 0,
      totalTax,
      totalAmount: taxable + totalTax,
    };
  }
};

/**
 * POST /api/expenses
 * Create a new expense voucher
 */
exports.createExpense = async (req, res) => {
  try {
    const {
      expenseDate,
      payee,
      category,
      description,
      billNumber,
      paymentMethod,
      paymentStatus,
      paymentAccount,
      transactionReference,
      taxTreatment,
      gstRate,
      isItcEligible,
      isInterstate,
      taxableAmount,
      attachments,
      notes,
    } = req.body;

    if (!payee || !payee.trim()) {
      return res.status(400).json({ success: false, message: 'Payee or vendor name is required' });
    }

    if (!category || !category.trim()) {
      return res.status(400).json({ success: false, message: 'Expense category is required' });
    }

    if (taxableAmount === undefined || taxableAmount === null || Number(taxableAmount) < 0) {
      return res.status(400).json({ success: false, message: 'Valid taxable amount is required' });
    }

    const expenseNumber = await generateExpenseNumber();

    const taxCalc = computeTaxes({
      taxableAmount: Number(taxableAmount),
      gstRate: Number(gstRate) || 0,
      taxTreatment: taxTreatment || 'taxable',
      isInterstate: Boolean(isInterstate),
    });

    const expense = new Expense({
      expenseNumber,
      expenseDate: expenseDate ? new Date(expenseDate) : new Date(),
      payee: payee.trim(),
      category: category.trim(),
      description: description || '',
      billNumber: billNumber || '',
      paymentMethod: paymentMethod || 'Bank Transfer',
      paymentStatus: paymentStatus || 'Paid',
      paymentAccount: paymentAccount || 'Primary Bank Account',
      transactionReference: transactionReference || '',
      taxTreatment: taxTreatment || 'taxable',
      gstRate: Number(gstRate) || 0,
      isItcEligible: isItcEligible !== undefined ? Boolean(isItcEligible) : true,
      isInterstate: Boolean(isInterstate),
      taxableAmount: taxCalc.taxableAmount,
      cgstAmount: taxCalc.cgstAmount,
      sgstAmount: taxCalc.sgstAmount,
      igstAmount: taxCalc.igstAmount,
      totalTax: taxCalc.totalTax,
      totalAmount: taxCalc.totalAmount,
      attachments: Array.isArray(attachments) ? attachments : [],
      notes: notes || '',
      createdBy: req.user?._id,
    });

    await expense.save();

    res.status(201).json({
      success: true,
      message: `Expense voucher ${expenseNumber} created successfully`,
      data: expense,
    });
  } catch (error) {
    console.error('createExpense error:', error);
    res.status(500).json({ success: false, message: 'Failed to create expense voucher', error: error.message });
  }
};

/**
 * PUT /api/expenses/:id
 * Update an existing expense voucher
 */
exports.updateExpense = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      expenseDate,
      payee,
      category,
      description,
      billNumber,
      paymentMethod,
      paymentStatus,
      paymentAccount,
      transactionReference,
      taxTreatment,
      gstRate,
      isItcEligible,
      isInterstate,
      taxableAmount,
      attachments,
      notes,
    } = req.body;

    const expense = await Expense.findById(id);
    if (!expense) {
      return res.status(404).json({ success: false, message: 'Expense voucher not found' });
    }

    if (payee) expense.payee = payee.trim();
    if (category) expense.category = category.trim();
    if (description !== undefined) expense.description = description;
    if (billNumber !== undefined) expense.billNumber = billNumber;
    if (expenseDate) expense.expenseDate = new Date(expenseDate);
    if (paymentMethod) expense.paymentMethod = paymentMethod;
    if (paymentStatus) expense.paymentStatus = paymentStatus;
    if (paymentAccount !== undefined) expense.paymentAccount = paymentAccount;
    if (transactionReference !== undefined) expense.transactionReference = transactionReference;
    if (taxTreatment) expense.taxTreatment = taxTreatment;
    if (gstRate !== undefined) expense.gstRate = Number(gstRate);
    if (isItcEligible !== undefined) expense.isItcEligible = Boolean(isItcEligible);
    if (isInterstate !== undefined) expense.isInterstate = Boolean(isInterstate);
    if (notes !== undefined) expense.notes = notes;
    if (Array.isArray(attachments)) expense.attachments = attachments;

    const targetTaxable = taxableAmount !== undefined ? Number(taxableAmount) : expense.taxableAmount;
    const taxCalc = computeTaxes({
      taxableAmount: targetTaxable,
      gstRate: expense.gstRate,
      taxTreatment: expense.taxTreatment,
      isInterstate: expense.isInterstate,
    });

    expense.taxableAmount = taxCalc.taxableAmount;
    expense.cgstAmount = taxCalc.cgstAmount;
    expense.sgstAmount = taxCalc.sgstAmount;
    expense.igstAmount = taxCalc.igstAmount;
    expense.totalTax = taxCalc.totalTax;
    expense.totalAmount = taxCalc.totalAmount;

    await expense.save();

    res.json({
      success: true,
      message: `Expense voucher ${expense.expenseNumber} updated successfully`,
      data: expense,
    });
  } catch (error) {
    console.error('updateExpense error:', error);
    res.status(500).json({ success: false, message: 'Failed to update expense', error: error.message });
  }
};

/**
 * DELETE /api/expenses/:id
 * Delete an expense voucher
 */
exports.deleteExpense = async (req, res) => {
  try {
    const { id } = req.params;
    const expense = await Expense.findById(id);

    if (!expense) {
      return res.status(404).json({ success: false, message: 'Expense voucher not found' });
    }

    const num = expense.expenseNumber;
    await Expense.findByIdAndDelete(id);

    res.json({
      success: true,
      message: `Expense voucher ${num} deleted successfully`,
    });
  } catch (error) {
    console.error('deleteExpense error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete expense', error: error.message });
  }
};
