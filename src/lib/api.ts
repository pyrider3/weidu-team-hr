import type {
  AdminDashboardResponse,
  AdminEmployeeRow,
  AuthUser,
  EmployeeProfile,
  EmployeeTotals,
  InviteLink,
  MonthSummary,
  PerformanceRecord
} from '../types';
import { withBase } from './basePath';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers || {});
  if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(withBase(url), {
    ...init,
    credentials: 'include',
    headers
  });

  let payload: unknown = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await res.json();
  }

  if (!res.ok) {
    const msg =
      typeof payload === 'object' && payload !== null && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : `请求失败 (${res.status})`;
    throw new ApiError(msg, res.status);
  }

  return payload as T;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ user: AuthUser; employee: EmployeeProfile | null }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  me: () => request<{ user: AuthUser; employee: EmployeeProfile | null }>('/api/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword })
    }),

  getInvite: (token: string) =>
    request<{ invite: InviteLink; teamCount?: number }>(`/api/public/invites/${encodeURIComponent(token)}`),
  submitOnboarding: (token: string, formData: FormData) =>
    request<{ user: AuthUser; employee: EmployeeProfile; memberOrder?: number }>(`/api/public/onboard/${encodeURIComponent(token)}`, {
      method: 'POST',
      body: formData
    }),

  getMyProfile: () =>
    request<{ employee: EmployeeProfile; currentMonthSummary: MonthSummary; totals: EmployeeTotals }>('/api/me/profile'),
  uploadMyPhoto: (file: File) => {
    const fd = new FormData();
    fd.append('photo', file);
    return request<{ employee: EmployeeProfile }>('/api/me/photo', { method: 'POST', body: fd });
  },
  getMyPerformance: (month?: string) =>
    request<{ records: PerformanceRecord[] }>(
      `/api/me/performance${month ? `?month=${encodeURIComponent(month)}` : ''}`
    ),
  getMyPayroll: (month: string) =>
    request<{
      month: string;
      summary: MonthSummary;
      performanceItems: PerformanceRecord[];
      availableMonths: string[];
    }>(`/api/me/payroll?month=${encodeURIComponent(month)}`),

  getDashboard: (month?: string) =>
    request<AdminDashboardResponse>(
      `/api/admin/dashboard${month ? `?month=${encodeURIComponent(month)}` : ''}`
    ),
  listInvites: () => request<{ invites: InviteLink[] }>('/api/admin/invites'),
  createInvite: (body: {
    label: string;
    defaultDepartment: string;
    defaultJobTitle: string;
    maxUses: number | null;
    expiresAt: string | null;
    customToken?: string;
  }) => request<{ invite: InviteLink }>('/api/admin/invites', { method: 'POST', body: JSON.stringify(body) }),
  patchInvite: (id: number, body: { isActive?: boolean; label?: string }) =>
    request<{ invite: InviteLink }>(`/api/admin/invites/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteInvite: (id: number) => request<{ ok: boolean }>(`/api/admin/invites/${id}`, { method: 'DELETE' }),

  getOnboardingQueue: () =>
    request<{ pending: EmployeeProfile[]; recentReviewed: EmployeeProfile[]; nextEmployeeNo: string }>('/api/admin/onboarding'),
  approveOnboarding: (
    id: number,
    body: {
      employeeNo: string;
      department: string;
      jobTitle: string;
      hireDate: string;
      status: 'probation' | 'active';
      baseSalaryYuan: number;
      defaultCommissionRate: number;
      reviewNote: string;
    }
  ) => request<{ employee: EmployeeProfile }>(`/api/admin/onboarding/${id}/approve`, { method: 'POST', body: JSON.stringify(body) }),
  rejectOnboarding: (id: number, reviewNote: string) =>
    request<{ employee: EmployeeProfile }>(`/api/admin/onboarding/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reviewNote })
    }),

  listEmployees: (params?: { q?: string; status?: string; month?: string }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.status) sp.set('status', params.status);
    if (params?.month) sp.set('month', params.month);
    const qs = sp.toString();
    return request<{ month: string; nextEmployeeNo: string; employees: AdminEmployeeRow[] }>(
      `/api/admin/employees${qs ? `?${qs}` : ''}`
    );
  },
  createEmployee: (body: Record<string, unknown>) =>
    request<{ employee: EmployeeProfile }>('/api/admin/employees', { method: 'POST', body: JSON.stringify(body) }),
  getEmployeeDetail: (id: number, month?: string) =>
    request<{
      employee: EmployeeProfile;
      month: string;
      monthSummary: MonthSummary;
      totals: EmployeeTotals;
      performances: PerformanceRecord[];
    }>(`/api/admin/employees/${id}${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  patchEmployee: (id: number, body: Record<string, unknown>) =>
    request<{ employee: EmployeeProfile }>(`/api/admin/employees/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  uploadEmployeePhoto: (id: number, file: File) => {
    const fd = new FormData();
    fd.append('photo', file);
    return request<{ employee: EmployeeProfile }>(`/api/admin/employees/${id}/photo`, { method: 'POST', body: fd });
  },
  resetEmployeePassword: (id: number, newPassword: string) =>
    request<{ ok: boolean }>(`/api/admin/employees/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword })
    }),

  listPerformance: (params?: { month?: string; employeeId?: number; status?: string }) => {
    const sp = new URLSearchParams();
    if (params?.month) sp.set('month', params.month);
    if (params?.employeeId) sp.set('employeeId', String(params.employeeId));
    if (params?.status) sp.set('status', params.status);
    const qs = sp.toString();
    return request<{ records: PerformanceRecord[] }>(`/api/admin/performance${qs ? `?${qs}` : ''}`);
  },
  createPerformance: (body: Record<string, unknown>) =>
    request<{ record: PerformanceRecord }>('/api/admin/performance', { method: 'POST', body: JSON.stringify(body) }),
  patchPerformance: (id: number, body: Record<string, unknown>) =>
    request<{ record: PerformanceRecord }>(`/api/admin/performance/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deletePerformance: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/performance/${id}`, { method: 'DELETE' }),

  getPayroll: (month: string) =>
    request<{
      month: string;
      rows: Array<{ employee: EmployeeProfile; summary: MonthSummary }>;
      totals: {
        confirmedPerformance: number;
        baseSalary: number;
        commissionTotal: number;
        bonusTotal: number;
        deductionTotal: number;
        totalIncome: number;
        paidCount: number;
        unpaidCount: number;
      };
    }>(`/api/admin/payroll?month=${encodeURIComponent(month)}`),
  createIncomeItem: (body: {
    employeeId: number;
    month: string;
    itemType: string;
    title: string;
    amountYuan: number;
    notes: string;
  }) => request<{ item: unknown }>('/api/admin/payroll/items', { method: 'POST', body: JSON.stringify(body) }),
  deleteIncomeItem: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/payroll/items/${id}`, { method: 'DELETE' }),
  settlePayroll: (month: string, employeeIds: number[]) =>
    request<{ ok: boolean }>('/api/admin/payroll/settle', {
      method: 'POST',
      body: JSON.stringify({ month, employeeIds })
    })
};
