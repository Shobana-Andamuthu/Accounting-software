const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  ACCOUNTANT: 'accountant',
  STAFF: 'staff',
};

const PERMISSIONS = {
  super_admin: [
    'manage_users',
    'manage_roles',
    'manage_accounts',
    'view_reports',
    'export_data',
    'manage_settings',
    'delete_records',
    'approve_transactions',
    'manage_invoices',
    'manage_payroll',
  ],
  admin: [
    'manage_users',
    'manage_accounts',
    'view_reports',
    'export_data',
    'approve_transactions',
    'manage_invoices',
    'manage_payroll',
  ],
  accountant: [
    'manage_accounts',
    'view_reports',
    'export_data',
    'manage_invoices',
    'approve_transactions',
  ],
  staff: [
    'view_reports',
    'manage_invoices',
  ],
};

const PUBLIC_REGISTRATION_ROLE = 'staff';

const getCookieConfig = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
});

module.exports = {
  ROLES,
  PERMISSIONS,
  PUBLIC_REGISTRATION_ROLE,
  getCookieConfig,
};
