import api from './api'

/**
 * Company Setup Service
 * Handles company profile, GSTIN, tax defaults, and invoice configuration.
 */
export const getCompany = () => api.get('/company')
export const getCompanyProfile = getCompany

export const updateCompany = (companyData) => api.put('/company', companyData)

const companyService = {
  getCompany,
  getCompanyProfile,
  updateCompany,
}

export default companyService
