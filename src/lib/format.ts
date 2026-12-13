import type { EmployeeStatus, IncomeItemType, PerformanceStatus } from '../types';

export function formatYuan(cents: number | null | undefined): string {
  const val = typeof cents === 'number' ? cents / 100 : 0;
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'CNY',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(val);
}

export function formatPercent(rate: number): string {
  return `${(rate * 100).toFixed(1).replace(/\.0$/, '')}%`;
}

export const EMPLOYEE_STATUS_META: Record<EmployeeStatus, { label: string; className: string }> = {
  pending: { label: '待审核', className: 'badge-pending' },
  probation: { label: '试用期', className: 'badge-probation' },
  active: { label: '正式在职', className: 'badge-active' },
  resigned: { label: '已离职', className: 'badge-resigned' },
  rejected: { label: '已退回', className: 'badge-rejected' }
};

export const PERFORMANCE_STATUS_META: Record<PerformanceStatus, { label: string; className: string }> = {
  pending: { label: '待确认', className: 'badge-pending' },
  confirmed: { label: '已确认', className: 'badge-active' },
  void: { label: '已作废', className: 'badge-void' }
};

export const INCOME_TYPE_LABEL: Record<IncomeItemType, string> = {
  base_salary: '月度底薪',
  bonus: '项目/绩效奖金',
  allowance: '补贴津贴',
  reimbursement: '费用报销',
  deduction: '扣款调整',
  other: '其他收入'
};

export const EDUCATION_LEVELS = ['博士', '硕士', '本科', '大专', '高中及以下', '其他'] as const;

export const WEIDU_DEPARTMENTS = ['交付与研发', '技术研发', '产品设计', '客户成功与运营', '市场与增长', '综合管理'] as const;

export const WEIDU_CATEGORIES = [
  '官网焕新',
  '系统定制',
  'AI 客服',
  '企业知识库',
  'AI 内容代运营',
  '经营数据看板',
  '运维托管',
  '其他'
] as const;
