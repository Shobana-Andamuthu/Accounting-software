const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/mastersController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  companyValidator,
  accountValidator,
  supplierValidator,
  productValidator,
  taxValidator,
  bankValidator,
} = require('../validators/mastersValidators');

router.use(authenticate);

// Shared relational lookups
router.get('/lookups', ctrl.getMastersLookups);

// Company Management
router.get('/companies', ctrl.getCompanies);
router.get('/companies/:id', ctrl.getCompanyById);
router.post('/companies', authorize('super_admin', 'admin'), companyValidator(false), ctrl.createCompany);
router.put('/companies/:id', authorize('super_admin', 'admin'), companyValidator(true), ctrl.updateCompany);
router.patch('/companies/:id', authorize('super_admin', 'admin'), companyValidator(true), ctrl.updateCompany);
router.delete('/companies/:id', authorize('super_admin', 'admin'), ctrl.deleteCompany);

// Chart of Accounts
router.get('/accounts', ctrl.getAccounts);
router.post('/accounts/seed-defaults', authorize('super_admin', 'admin', 'accountant'), ctrl.seedDefaultAccounts);
router.get('/accounts/:id', ctrl.getAccountById);
router.post('/accounts', authorize('super_admin', 'admin', 'accountant'), accountValidator(false), ctrl.createAccount);
router.put('/accounts/:id', authorize('super_admin', 'admin', 'accountant'), accountValidator(true), ctrl.updateAccount);
router.patch('/accounts/:id', authorize('super_admin', 'admin', 'accountant'), accountValidator(true), ctrl.updateAccount);
router.delete('/accounts/:id', authorize('super_admin', 'admin'), ctrl.deleteAccount);

// Supplier Management
router.get('/suppliers', ctrl.getSuppliers);
router.get('/suppliers/:id', ctrl.getSupplierById);
router.post('/suppliers', authorize('super_admin', 'admin', 'accountant', 'staff'), supplierValidator(false), ctrl.createSupplier);
router.put('/suppliers/:id', authorize('super_admin', 'admin', 'accountant', 'staff'), supplierValidator(true), ctrl.updateSupplier);
router.patch('/suppliers/:id', authorize('super_admin', 'admin', 'accountant', 'staff'), supplierValidator(true), ctrl.updateSupplier);
router.delete('/suppliers/:id', authorize('super_admin', 'admin'), ctrl.deleteSupplier);

// Product Management
router.get('/products', ctrl.getProducts);
router.get('/products/:id', ctrl.getProductById);
router.post('/products', authorize('super_admin', 'admin', 'accountant', 'staff'), productValidator(false), ctrl.createProduct);
router.put('/products/:id', authorize('super_admin', 'admin', 'accountant', 'staff'), productValidator(true), ctrl.updateProduct);
router.patch('/products/:id', authorize('super_admin', 'admin', 'accountant', 'staff'), productValidator(true), ctrl.updateProduct);
router.delete('/products/:id', authorize('super_admin', 'admin'), ctrl.deleteProduct);

// Tax Management
router.get('/taxes', ctrl.getTaxes);
router.get('/taxes/:id', ctrl.getTaxById);
router.post('/taxes', authorize('super_admin', 'admin', 'accountant'), taxValidator(false), ctrl.createTax);
router.put('/taxes/:id', authorize('super_admin', 'admin', 'accountant'), taxValidator(true), ctrl.updateTax);
router.patch('/taxes/:id', authorize('super_admin', 'admin', 'accountant'), taxValidator(true), ctrl.updateTax);
router.delete('/taxes/:id', authorize('super_admin', 'admin'), ctrl.deleteTax);

// Banking Management
router.get('/banks', ctrl.getBanks);
router.get('/banks/:id', ctrl.getBankById);
router.post('/banks', authorize('super_admin', 'admin', 'accountant'), bankValidator(false), ctrl.createBank);
router.put('/banks/:id', authorize('super_admin', 'admin', 'accountant'), bankValidator(true), ctrl.updateBank);
router.patch('/banks/:id', authorize('super_admin', 'admin', 'accountant'), bankValidator(true), ctrl.updateBank);
router.delete('/banks/:id', authorize('super_admin', 'admin'), ctrl.deleteBank);

module.exports = router;
