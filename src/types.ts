export type UserRole = 'admin' | 'employee';

export type EmployeeStatus = 'pending' | 'probation' | 'active' | 'resigned' | 'rejected';

export type PerformanceStatus = 'pending' | 'confirmed' | 'void';

export type IncomeItemType =
  | 'base_salary'
  | 'bonus'
  | 'allowance'
  | 'reimbursement'
  | 'deduction'
  | 'other';

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  employeeId: number | null;
}

export interface EmployeeProfile {
  id: number;
  employeeNo: string | null;
  name: string;
  gender: '男' | '女' | '其他';
  photoPath: string | null;
  photoUrl: string | null;
  phone: string;
  birthDate: string | null;
  age: number | null;
  ageSource: 'birth_date' | 'manual' | null;
  educationLevel: string;
  school: string;
  major: string;
  department: string;
  jobTitle: string;
  hireDate: string | null;
  status: EmployeeStatus;
  baseSalary: number;
  defaultCommissionRate: number;
  inviteId: number | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IncomeItem {
  id: number;
  item_type: IncomeItemType;
  title: string;
  amount: number;
  paid_status: 'unpaid' | 'paid';
  paid_at: string | null;
  notes: string;
  created_at: string;
}

export interface MonthSummary {
  month: string;
  dealCount: number;
  confirmedPerformance: number;
  commissionTotal: number;
  baseSalary: number;
  baseSalarySource: 'settled' | 'projected' | 'none';
  bonusTotal: number;
  deductionTotal: number;
  totalIncome: number;
  paidStatus: 'paid' | 'unpaid';
  incomeItems: IncomeItem[];
}

export interface EmployeeTotals {
  totalDeals: number;
  totalPerformance: number;
  totalCommission: number;
  totalIncome: number;
  availableMonths: string[];
  monthlySeries: Array<{
    month: string;
    confirmedPerformance: number;
    commissionTotal: number;
    totalIncome: number;
    paidStatus: 'paid' | 'unpaid';
  }>;
}

export interface PerformanceRecord {
  id: number;
  employeeId: number;
  employeeName?: string;
  employeeNo?: string;
  projectName: string;
  clientName: string;
  category: string;
  dealDate: string;
  settlementMonth: string;
  performanceAmount: number;
  commissionRate: number;
  commissionAmount: number;
  status: PerformanceStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface InviteLink {
  id: number;
  token: string;
  label: string;
  defaultDepartment: string;
  defaultJobTitle: string;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface AdminEmployeeRow extends EmployeeProfile {
  monthSummary: MonthSummary;
}

export interface AdminDashboardResponse {
  month: string;
  stats: {
    onboardCount: number;
    activeCount: number;
    probationCount: number;
    pendingCount: number;
    monthPerformanceTotal: number;
    monthPayrollTotal: number;
    unsettledCount: number;
  };
  rankings: Array<{
    employee: EmployeeProfile;
    confirmedPerformance: number;
    dealCount: number;
    commissionTotal: number;
    totalIncome: number;
    paidStatus: 'paid' | 'unpaid';
  }>;
  pendingApplicants: EmployeeProfile[];
  monthlyTrend: Array<{
    month: string;
    confirmedPerformance: number;
    totalIncome: number;
  }>;
  recentDeals: PerformanceRecord[];
}
