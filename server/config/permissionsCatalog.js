const PERMISSION_ACTIONS = ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'export', 'print', 'manage'];

const MODULE_CATALOG = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    submodules: ['overview', 'financial_summary', 'alerts'],
    actions: ['view', 'export', 'manage'],
  },
  {
    key: 'masters',
    label: 'Masters',
    submodules: ['companies', 'accounts', 'customers', 'suppliers', 'products', 'taxes', 'banks'],
    actions: ['view', 'create', 'edit', 'delete', 'export'],
  },
  {
    key: 'sales',
    label: 'Sales',
    submodules: ['enquiries', 'quotations', 'orders', 'invoices', 'returns'],
    actions: ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'export', 'print'],
  },
  {
    key: 'purchase',
    label: 'Purchase',
    submodules: ['requisitions', 'rfqs', 'orders', 'grns', 'bills', 'returns'],
    actions: ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'export', 'print'],
  },
  {
    key: 'accounting',
    label: 'Accounting',
    submodules: ['journals', 'payments', 'receipts', 'contras', 'ledger'],
    actions: ['view', 'create', 'edit', 'delete', 'approve', 'export', 'print'],
  },
  {
    key: 'inventory',
    label: 'Inventory',
    submodules: ['stock', 'warehouses', 'transfers', 'adjustments'],
    actions: ['view', 'create', 'edit', 'approve', 'reject', 'export', 'print'],
  },
  {
    key: 'banking',
    label: 'Banking',
    submodules: ['accounts', 'transactions', 'reconciliation'],
    actions: ['view', 'create', 'edit', 'approve', 'export', 'print'],
  },
  {
    key: 'receivables',
    label: 'Receivables',
    submodules: ['outstanding', 'ageing', 'collections'],
    actions: ['view', 'create', 'approve', 'export', 'print'],
  },
  {
    key: 'payables',
    label: 'Payables',
    submodules: ['outstanding', 'due_payments'],
    actions: ['view', 'create', 'approve', 'export', 'print'],
  },
  {
    key: 'gst',
    label: 'GST & Tax',
    submodules: ['gst_management', 'einvoice', 'ewaybill', 'tds', 'tcs'],
    actions: ['view', 'create', 'edit', 'approve', 'export', 'manage'],
  },
  {
    key: 'expenses',
    label: 'Expenses',
    submodules: ['expenses', 'reimbursements', 'approvals'],
    actions: ['view', 'create', 'edit', 'approve', 'reject', 'export', 'print'],
  },
  {
    key: 'fixed_assets',
    label: 'Fixed Assets',
    submodules: ['register', 'depreciation', 'disposal'],
    actions: ['view', 'create', 'edit', 'approve', 'export', 'manage'],
  },
  {
    key: 'budgeting',
    label: 'Budget & Costing',
    submodules: ['budgets', 'cost_centres', 'cost_analysis'],
    actions: ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'export', 'print'],
  },
  {
    key: 'reports',
    label: 'Reports & Analytics',
    submodules: ['overview', 'financial', 'sales', 'purchase'],
    actions: ['view', 'export', 'print'],
  },
  {
    key: 'users_roles',
    label: 'User & Role Management',
    submodules: ['users', 'roles', 'permissions', 'access_control'],
    actions: ['view', 'create', 'edit', 'delete', 'manage'],
  },
  {
    key: 'settings',
    label: 'Settings',
    submodules: ['company', 'financial_year', 'preferences'],
    actions: ['view', 'create', 'edit', 'delete', 'approve', 'manage'],
  },
];

const buildAllPermissions = () => {
  const keys = [];
  for (const mod of MODULE_CATALOG) {
    for (const act of mod.actions) {
      keys.push(`${mod.key}:${act}`);
    }
    for (const sub of mod.submodules) {
      for (const act of mod.actions) {
        keys.push(`${mod.key}.${sub}:${act}`);
      }
    }
  }
  return keys;
};

const pickModulePerms = (rules = {}) => {
  const keys = [];
  for (const [modKey, actions] of Object.entries(rules)) {
    const modDef = MODULE_CATALOG.find((m) => m.key === modKey);
    if (!modDef) continue;
    for (const act of actions) {
      keys.push(`${modKey}:${act}`);
      for (const sub of modDef.submodules) {
        keys.push(`${modKey}.${sub}:${act}`);
      }
    }
  }
  return keys;
};

const DEFAULT_SYSTEM_ROLES = [
  {
    code: 'super_admin',
    name: 'Super Admin',
    description: 'Full unrestricted control over all ERP modules, security policies, and system roles.',
    baseTier: 'super_admin',
    isSystem: true,
    permissionKeys: buildAllPermissions(),
  },
  {
    code: 'admin',
    name: 'Admin',
    description: 'Organization administrator managing users, approvals, accounting, and operations.',
    baseTier: 'admin',
    isSystem: true,
    permissionKeys: buildAllPermissions(),
  },
  {
    code: 'finance_manager',
    name: 'Finance Manager',
    description: 'Full control over Accounting, Banking, Receivables, Payables, GST, Expenses, Fixed Assets, Budgeting & Financial Reports.',
    baseTier: 'accountant',
    isSystem: true,
    permissionKeys: pickModulePerms({
      dashboard: ['view', 'export'],
      masters: ['view', 'create', 'edit', 'export'],
      sales: ['view', 'export', 'print'],
      purchase: ['view', 'approve', 'export', 'print'],
      accounting: ['view', 'create', 'edit', 'approve', 'export', 'print'],
      banking: ['view', 'create', 'edit', 'approve', 'export', 'print'],
      receivables: ['view', 'create', 'approve', 'export', 'print'],
      payables: ['view', 'create', 'approve', 'export', 'print'],
      gst: ['view', 'create', 'edit', 'approve', 'export', 'manage'],
      expenses: ['view', 'create', 'edit', 'approve', 'reject', 'export', 'print'],
      fixed_assets: ['view', 'create', 'edit', 'approve', 'export', 'manage'],
      budgeting: ['view', 'create', 'edit', 'approve', 'reject', 'export', 'print'],
      reports: ['view', 'export', 'print'],
      settings: ['view', 'approve'],
    }),
  },
  {
    code: 'accountant',
    name: 'Accountant',
    description: 'Manages journals, ledgers, reconciliations, GST compliance, expenses, and financial statements.',
    baseTier: 'accountant',
    isSystem: true,
    permissionKeys: pickModulePerms({
      dashboard: ['view'],
      masters: ['view', 'create', 'edit', 'export'],
      sales: ['view', 'export', 'print'],
      purchase: ['view', 'export', 'print'],
      accounting: ['view', 'create', 'edit', 'approve', 'export', 'print'],
      banking: ['view', 'create', 'edit', 'approve', 'export', 'print'],
      receivables: ['view', 'create', 'approve', 'export', 'print'],
      payables: ['view', 'create', 'approve', 'export', 'print'],
      gst: ['view', 'create', 'edit', 'approve', 'export'],
      expenses: ['view', 'create', 'edit', 'approve', 'reject', 'export', 'print'],
      fixed_assets: ['view', 'create', 'edit', 'approve', 'export'],
      budgeting: ['view', 'create', 'edit', 'export', 'print'],
      reports: ['view', 'export', 'print'],
    }),
  },
  {
    code: 'sales_manager',
    name: 'Sales Manager',
    description: 'Oversees Sales pipeline, customer pricing, quotations, orders, invoices, returns, and sales reports.',
    baseTier: 'staff',
    isSystem: true,
    permissionKeys: [
      ...pickModulePerms({
        dashboard: ['view'],
        masters: ['view', 'create', 'edit'],
        sales: ['view', 'create', 'edit', 'approve', 'reject', 'export', 'print'],
        receivables: ['view', 'export', 'print'],
      }),
      'reports:view',
      'reports.sales:view',
      'reports.sales:export',
      'reports.sales:print',
    ],
  },
  {
    code: 'sales_executive',
    name: 'Sales Executive',
    description: 'Creates enquiries, quotations, orders, and invoices; restricted from Purchase, Accounting, and User Management.',
    baseTier: 'staff',
    isSystem: true,
    permissionKeys: [
      'dashboard:view',
      'dashboard.overview:view',
      'masters:view',
      'masters.customers:view',
      'masters.customers:create',
      'masters.products:view',
      ...pickModulePerms({
        sales: ['view', 'create', 'edit', 'print'],
      }),
      'reports:view',
      'reports.sales:view',
    ],
  },
  {
    code: 'purchase_manager',
    name: 'Purchase Manager',
    description: 'Oversees requisitions, RFQs, vendor quotes, Purchase Orders, GRNs, bills, and inventory receipts.',
    baseTier: 'staff',
    isSystem: true,
    permissionKeys: [
      ...pickModulePerms({
        dashboard: ['view'],
        masters: ['view', 'create', 'edit'],
        purchase: ['view', 'create', 'edit', 'approve', 'reject', 'export', 'print'],
        inventory: ['view', 'create', 'edit', 'approve', 'export', 'print'],
        payables: ['view', 'export', 'print'],
      }),
      'reports:view',
      'reports.purchase:view',
      'reports.purchase:export',
      'reports.purchase:print',
    ],
  },
  {
    code: 'purchase_executive',
    name: 'Purchase Executive',
    description: 'Handles PRs, RFQs, Purchase Orders, and GRNs; restricted from Financial Statements and Sales.',
    baseTier: 'staff',
    isSystem: true,
    permissionKeys: [
      'dashboard:view',
      'dashboard.overview:view',
      'masters:view',
      'masters.suppliers:view',
      'masters.products:view',
      ...pickModulePerms({
        purchase: ['view', 'create', 'edit', 'print'],
        inventory: ['view'],
      }),
      'reports:view',
      'reports.purchase:view',
    ],
  },
  {
    code: 'hr_manager',
    name: 'HR Manager',
    description: 'Reviews employee expense reimbursements, team profiles, and operational access.',
    baseTier: 'staff',
    isSystem: true,
    permissionKeys: [
      ...pickModulePerms({
        dashboard: ['view'],
        expenses: ['view', 'create', 'approve', 'reject', 'export'],
      }),
      'users_roles:view',
      'users_roles.users:view',
    ],
  },
  {
    code: 'employee',
    name: 'Employee',
    description: 'Submits personal expenses and reimbursement claims and views own dashboard alerts.',
    baseTier: 'staff',
    isSystem: true,
    permissionKeys: [
      'dashboard:view',
      'dashboard.overview:view',
      'expenses:view',
      'expenses:create',
      'expenses.reimbursements:view',
      'expenses.reimbursements:create',
    ],
  },
  {
    code: 'staff',
    name: 'Staff',
    description: 'Standard ERP operational staff role with customer, sales/purchase entry, and expense submission rights.',
    baseTier: 'staff',
    isSystem: true,
    permissionKeys: [
      'dashboard:view',
      'dashboard.overview:view',
      ...pickModulePerms({
        masters: ['view', 'create'],
        sales: ['view', 'create', 'edit', 'print'],
        purchase: ['view', 'create', 'edit', 'print'],
        expenses: ['view', 'create'],
      }),
      'reports:view',
      'reports.sales:view',
      'reports.purchase:view',
    ],
  },
];

module.exports = {
  PERMISSION_ACTIONS,
  MODULE_CATALOG,
  DEFAULT_SYSTEM_ROLES,
  buildAllPermissions,
};
