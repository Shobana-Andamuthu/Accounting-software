import api from './api'

const reportsService = {
  getLookups: () => api.get('/reports/lookups'),
  getOverview: (params) => api.get('/reports/overview', { params }),

  // Financial Reports
  getProfitAndLoss: (params) => api.get('/reports/financial/profit-loss', { params }),
  getBalanceSheet: (params) => api.get('/reports/financial/balance-sheet', { params }),
  getCashFlow: (params) => api.get('/reports/financial/cash-flow', { params }),
  getTrialBalance: (params) => api.get('/reports/financial/trial-balance', { params }),
  getGeneralLedger: (params) => api.get('/reports/financial/general-ledger', { params }),
  getDayBook: (params) => api.get('/reports/financial/day-book', { params }),
  getOtherFinancials: (params) => api.get('/reports/financial/other', { params }),

  // Sales & Purchase Reports
  getSalesReports: (params) => api.get('/reports/sales', { params }),
  getPurchaseReports: (params) => api.get('/reports/purchase', { params }),

  // Respecting active filters: Authenticated CSV / Excel (.xls) download
  downloadExport: async (params) => {
    const res = await api.get('/reports/export', { params, responseType: 'blob' })
    const disp = res.headers?.['content-disposition'] || ''
    const match = disp.match(/filename="([^"]+)"/)
    const ext = params.format === 'excel' || params.format === 'xls' ? 'xls' : 'csv'
    const filename = match?.[1] || `${params.reportType || 'report'}.${ext}`
    const url = URL.createObjectURL(res.data)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
    return filename
  },
}

export default reportsService
