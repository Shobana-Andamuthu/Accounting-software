const { getFinancialYear } = require('./taxEngineService');

const startOfUtcDay = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
const endOfUtcDay = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));

const getFyBounds = (fyStr) => {
  const fy = String(fyStr || getFinancialYear(new Date())).trim();
  const m = fy.match(/^(\d{4})-(\d{2})$/);
  if (!m) {
    const err = new Error('Financial year must use YYYY-YY format (e.g., 2026-27).');
    err.statusCode = 400;
    throw err;
  }
  const startYr = parseInt(m[1], 10);
  return {
    financialYear: fy,
    fromDate: new Date(Date.UTC(startYr, 3, 1, 0, 0, 0, 0)),
    toDate: new Date(Date.UTC(startYr + 1, 2, 31, 23, 59, 59, 999)),
  };
};

/**
 * Resolve standardized report date range from presets, custom dates, financial year, or sub-periods.
 * Supports: today, yesterday, this_week, this_month, last_month, this_quarter, this_year,
 * prev_year, financial_year, custom, monthly, quarterly, yearly, all_time.
 */
const resolveReportDateRange = ({
  preset = 'this_year',
  financialYear,
  month,
  quarter,
  fromDate,
  toDate,
  asOfDate,
} = {}) => {
  const now = new Date();
  let start = null;
  let end = null;
  let label = '';
  let resolvedPreset = String(preset || 'this_year').toLowerCase();

  if (asOfDate) {
    const d = new Date(asOfDate);
    if (Number.isNaN(d.getTime())) {
      const err = new Error('Invalid asOfDate.');
      err.statusCode = 400;
      throw err;
    }
    return {
      preset: 'as_of',
      label: `As of ${d.toISOString().slice(0, 10)}`,
      fromDate: null,
      toDate: endOfUtcDay(d),
      prevFromDate: null,
      prevToDate: null,
      financialYear: getFinancialYear(d),
    };
  }

  if (fromDate || toDate) {
    resolvedPreset = 'custom';
    start = fromDate ? startOfUtcDay(new Date(fromDate)) : new Date(Date.UTC(2000, 0, 1));
    end = toDate ? endOfUtcDay(new Date(toDate)) : endOfUtcDay(now);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      const err = new Error('Invalid custom date range.');
      err.statusCode = 400;
      throw err;
    }
    label = `${start.toISOString().slice(0, 10)} to ${end.toISOString().slice(0, 10)}`;
  } else if (resolvedPreset === 'today') {
    start = startOfUtcDay(now);
    end = endOfUtcDay(now);
    label = 'Today';
  } else if (resolvedPreset === 'yesterday') {
    const y = new Date(now.getTime() - 86400000);
    start = startOfUtcDay(y);
    end = endOfUtcDay(y);
    label = 'Yesterday';
  } else if (resolvedPreset === 'this_week') {
    const day = now.getUTCDay();
    const diffToMon = (day + 6) % 7;
    const mon = new Date(now.getTime() - diffToMon * 86400000);
    start = startOfUtcDay(mon);
    end = endOfUtcDay(now);
    label = 'This Week';
  } else if (resolvedPreset === 'this_month' || (resolvedPreset === 'monthly' && !month)) {
    start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
    end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
    label = 'This Month';
  } else if (resolvedPreset === 'last_month') {
    start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 0, 0, 0));
    end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999));
    label = 'Last Month';
  } else if (resolvedPreset === 'monthly' && month) {
    const m = String(month).match(/^(\d{4})-(\d{2})$/);
    if (!m) {
      const err = new Error('Month must match YYYY-MM format.');
      err.statusCode = 400;
      throw err;
    }
    const y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10) - 1;
    start = new Date(Date.UTC(y, mo, 1, 0, 0, 0, 0));
    end = new Date(Date.UTC(y, mo + 1, 0, 23, 59, 59, 999));
    label = month;
  } else if (resolvedPreset === 'this_quarter' || resolvedPreset === 'quarterly') {
    const fyInfo = getFyBounds(financialYear);
    const fyStartYr = parseInt(fyInfo.financialYear.slice(0, 4), 10);
    let q = String(quarter || '').toUpperCase();
    if (!q) {
      const m = now.getUTCMonth(); // 0-11
      if (m >= 3 && m <= 5) q = 'Q1';
      else if (m >= 6 && m <= 8) q = 'Q2';
      else if (m >= 9 && m <= 11) q = 'Q3';
      else q = 'Q4';
    }
    const qMap = {
      Q1: { sy: fyStartYr, sm: 3, ey: fyStartYr, em: 5, ed: 30 },
      Q2: { sy: fyStartYr, sm: 6, ey: fyStartYr, em: 8, ed: 30 },
      Q3: { sy: fyStartYr, sm: 9, ey: fyStartYr, em: 11, ed: 31 },
      Q4: { sy: fyStartYr + 1, sm: 0, ey: fyStartYr + 1, em: 2, ed: 31 },
    };
    const cfg = qMap[q] || qMap.Q1;
    start = new Date(Date.UTC(cfg.sy, cfg.sm, 1, 0, 0, 0, 0));
    end = new Date(Date.UTC(cfg.ey, cfg.em, cfg.ed, 23, 59, 59, 999));
    label = `${q} (${fyInfo.financialYear})`;
  } else if (resolvedPreset === 'prev_year') {
    const curFy = getFinancialYear(now);
    const prevStart = parseInt(curFy.slice(0, 4), 10) - 1;
    const prevFy = `${prevStart}-${String((prevStart + 1) % 100).padStart(2, '0')}`;
    const b = getFyBounds(prevFy);
    start = b.fromDate;
    end = b.toDate;
    label = `FY ${prevFy}`;
  } else if (resolvedPreset === 'all_time') {
    start = null;
    end = null;
    label = 'All Time';
  } else {
    // this_year / yearly / financial_year -> active Indian Financial Year
    const b = getFyBounds(financialYear);
    start = b.fromDate;
    end = b.toDate;
    label = `FY ${b.financialYear}`;
  }

  let prevFromDate = null;
  let prevToDate = null;
  if (start && end) {
    const durationMs = end.getTime() - start.getTime();
    prevToDate = new Date(start.getTime() - 1);
    prevFromDate = new Date(prevToDate.getTime() - durationMs);
  }

  return {
    preset: resolvedPreset,
    label,
    fromDate: start,
    toDate: end,
    prevFromDate,
    prevToDate,
    financialYear: financialYear || getFinancialYear(start || now),
  };
};

module.exports = {
  getFyBounds,
  resolveReportDateRange,
};
