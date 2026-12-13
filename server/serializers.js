import { computeAge } from './dates.js';

function getBasePath() {
  return (process.env.BASE_PATH || '').replace(/\/+$/, '');
}

export function serializeEmployee(row) {
  if (!row) return null;
  const age = computeAge(row.birth_date, row.age_manual);
  return {
    id: row.id,
    employeeNo: row.employee_no,
    name: row.name,
    gender: row.gender,
    photoPath: row.photo_path,
    photoUrl: row.photo_path ? `${getBasePath()}/api/uploads/${encodeURIComponent(row.photo_path)}` : null,
    phone: row.phone,
    birthDate: row.birth_date,
    age,
    ageSource: row.birth_date ? 'birth_date' : (row.age_manual !== null ? 'manual' : null),
    educationLevel: row.education_level,
    school: row.school,
    major: row.major,
    department: row.department,
    jobTitle: row.job_title,
    hireDate: row.hire_date,
    status: row.status,
    baseSalary: row.base_salary,
    defaultCommissionRate: row.default_commission_rate,
    inviteId: row.invite_id,
    reviewNote: row.review_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function serializePerformance(row) {
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name ?? undefined,
    employeeNo: row.employee_no ?? undefined,
    projectName: row.project_name,
    clientName: row.client_name,
    category: row.category,
    dealDate: row.deal_date,
    settlementMonth: row.settlement_month,
    performanceAmount: row.performance_amount,
    commissionRate: row.commission_rate,
    commissionAmount: row.commission_amount,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function serializeInvite(row) {
  return {
    id: row.id,
    token: row.token,
    label: row.label,
    defaultDepartment: row.default_department,
    defaultJobTitle: row.default_job_title,
    maxUses: row.max_uses,
    usedCount: row.used_count,
    expiresAt: row.expires_at,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at
  };
}
