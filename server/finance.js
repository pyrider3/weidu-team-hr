import { getCurrentYearMonth, getRecentMonths, listMonthRange, parseYearMonth } from './dates.js';

export function computeEmployeeMonthSummary(db, employee, month) {
  const targetMonth = parseYearMonth(month)?.toString() || getCurrentYearMonth();
  const currentMonth = getCurrentYearMonth();

  const perfAgg = db.prepare(`
    SELECT
      COUNT(*) AS deal_count,
      COALESCE(SUM(performance_amount), 0) AS performance_total,
      COALESCE(SUM(commission_amount), 0) AS commission_total
    FROM performance_records
    WHERE employee_id = ? AND settlement_month = ? AND status = 'confirmed'
  `).get(employee.id, targetMonth);

  const incomeRows = db.prepare(`
    SELECT id, item_type, title, amount, paid_status, paid_at, notes, created_at
    FROM income_items
    WHERE employee_id = ? AND month = ?
    ORDER BY id ASC
  `).all(employee.id, targetMonth);

  let recordedBase = 0;
  let hasBaseRecord = false;
  let bonusTotal = 0;
  let deductionTotal = 0;
  let allItemsPaid = true;

  for (const item of incomeRows) {
    if (item.paid_status !== 'paid') {
      allItemsPaid = false;
    }
    if (item.item_type === 'base_salary') {
      hasBaseRecord = true;
      recordedBase += item.amount;
    } else if (item.item_type === 'deduction') {
      deductionTotal += item.amount;
    } else {
      bonusTotal += item.amount;
    }
  }

  let baseSalary = 0;
  let baseSalarySource = 'none';
  if (hasBaseRecord) {
    baseSalary = recordedBase;
    baseSalarySource = 'settled';
  } else {
    const eligibleStatus = employee.status === 'active' || employee.status === 'probation';
    const hireMonth = employee.hire_date ? employee.hire_date.slice(0, 7) : null;
    const withinEmployment =
      (!hireMonth || targetMonth >= hireMonth) &&
      targetMonth <= currentMonth;
    if (eligibleStatus && withinEmployment && employee.base_salary > 0) {
      baseSalary = employee.base_salary;
      baseSalarySource = 'projected';
    }
  }

  const confirmedPerformance = Number(perfAgg?.performance_total || 0);
  const dealCount = Number(perfAgg?.deal_count || 0);
  const commissionTotal = Number(perfAgg?.commission_total || 0);
  const totalIncome = baseSalary + commissionTotal + bonusTotal - deductionTotal;
  const paidStatus = hasBaseRecord && incomeRows.length > 0 && allItemsPaid ? 'paid' : 'unpaid';

  return {
    month: targetMonth,
    dealCount,
    confirmedPerformance,
    commissionTotal,
    baseSalary,
    baseSalarySource,
    bonusTotal,
    deductionTotal,
    totalIncome,
    paidStatus,
    incomeItems: incomeRows
  };
}

export function collectEmployeeMonths(db, employee) {
  const currentMonth = getCurrentYearMonth();
  const monthSet = new Set();

  if (employee.hire_date && (employee.status === 'active' || employee.status === 'probation' || employee.status === 'resigned')) {
    const startYM = employee.hire_date.slice(0, 7);
    for (const m of listMonthRange(startYM, currentMonth)) {
      monthSet.add(m);
    }
  }

  const perfMonths = db.prepare(`
    SELECT DISTINCT settlement_month AS m FROM performance_records WHERE employee_id = ?
  `).all(employee.id);
  for (const r of perfMonths) monthSet.add(r.m);

  const itemMonths = db.prepare(`
    SELECT DISTINCT month AS m FROM income_items WHERE employee_id = ?
  `).all(employee.id);
  for (const r of itemMonths) monthSet.add(r.m);

  monthSet.add(currentMonth);
  return [...monthSet].sort();
}

export function computeEmployeeTotals(db, employee, endMonth = getCurrentYearMonth()) {
  const months = collectEmployeeMonths(db, employee);
  let totalIncome = 0;
  for (const m of months) {
    const summary = computeEmployeeMonthSummary(db, employee, m);
    totalIncome += summary.totalIncome;
  }

  const perfLifetime = db.prepare(`
    SELECT
      COUNT(*) AS total_deals,
      COALESCE(SUM(performance_amount), 0) AS total_performance,
      COALESCE(SUM(commission_amount), 0) AS total_commission
    FROM performance_records
    WHERE employee_id = ? AND status = 'confirmed'
  `).get(employee.id);

  const recentMonths = getRecentMonths(endMonth, 6);
  const monthlySeries = recentMonths.map((m) => {
    const s = computeEmployeeMonthSummary(db, employee, m);
    return {
      month: m,
      confirmedPerformance: s.confirmedPerformance,
      commissionTotal: s.commissionTotal,
      totalIncome: s.totalIncome,
      paidStatus: s.paidStatus
    };
  });

  return {
    totalDeals: Number(perfLifetime?.total_deals || 0),
    totalPerformance: Number(perfLifetime?.total_performance || 0),
    totalCommission: Number(perfLifetime?.total_commission || 0),
    totalIncome,
    availableMonths: months.slice().reverse(),
    monthlySeries
  };
}
