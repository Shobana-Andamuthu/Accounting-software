const Company = require('../models/Company');

/**
 * GET /api/company
 * Retrieve the active company profile and configuration.
 * Creates a default initialized company if one doesn't exist yet.
 */
const getCompany = async (req, res, next) => {
  try {
    let company = await Company.findOne();

    if (!company) {
      company = await Company.create({
        businessName: 'AccuBooks Enterprises',
        tradeName: 'AccuBooks',
        businessType: 'Private Limited',
        email: 'billing@accubooks.com',
        phone: '+91 98765 43210',
        website: 'https://accubooks.com',
        pan: 'AAACA1234F',
        cin: 'U72900TN2026PTC123456',
        gstin: '33AAACA1234F1Z5',
        state: 'Tamil Nadu',
        stateCode: '33',
        address: {
          street: '123 Anna Salai, Mount Road',
          city: 'Chennai',
          state: 'Tamil Nadu',
          pincode: '600002',
          country: 'India',
        },
        financialYear: {
          currentFY: '2026-2027',
          startDate: '2026-04-01',
          endDate: '2027-03-31',
          booksBeginningDate: '2026-04-01',
        },
        invoiceConfig: {
          prefix: 'INV/26-27/',
          startingNumber: 1,
          suffix: '',
          templateStyle: 'modern',
          termsAndConditions:
            '1. Goods once sold will not be accepted back or exchanged.\n2. Payment is due within 15 days of invoice date.\n3. Delayed payments are subject to 18% p.a. interest.\n4. Disputes subject to local jurisdiction only.',
          notes: 'Thank you for your business!',
          bankDetails: {
            bankName: 'HDFC Bank',
            accountName: 'AccuBooks Enterprises',
            accountNumber: '50200012345678',
            ifscCode: 'HDFC0001234',
            branch: 'Mount Road, Chennai',
            upiId: 'accubooks@hdfcbank',
          },
          signatory: {
            name: 'Authorized Signatory',
            designation: 'Finance Director',
          },
        },
        taxDefaults: {
          defaultGstRate: 18,
          isComposition: false,
          reverseChargeDefault: false,
          pricesIncludeTax: false,
          hsnMandatory: true,
        },
        updatedBy: req.user?._id,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Company profile retrieved successfully.',
      data: company,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/company
 * Update company setup, branding, tax defaults, and invoice configuration.
 */
const updateCompany = async (req, res, next) => {
  try {
    const updateData = {
      ...req.body,
      updatedBy: req.user?._id,
    };

    // Auto-derive stateCode if GSTIN is provided and valid (first 2 digits)
    if (updateData.gstin && updateData.gstin.length >= 2) {
      const codeFromGst = updateData.gstin.substring(0, 2);
      if (/^\d{2}$/.test(codeFromGst) && !updateData.stateCode) {
        updateData.stateCode = codeFromGst;
      }
    }

    const company = await Company.findOneAndUpdate(
      {},
      { $set: updateData },
      {
        new: true,
        upsert: true,
        runValidators: true,
      }
    );

    return res.status(200).json({
      success: true,
      message: 'Company setup updated successfully.',
      data: company,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCompany,
  updateCompany,
};
