import api from './api'

/**
 * Dashboard service for retrieving live accounting metrics,
 * cash flow, balances, and chart datasets from backend API.
 */
export const getDashboardSummary = () => api.get('/dashboard/summary')

const dashboardService = {
  getDashboardSummary,
}

export default dashboardService
