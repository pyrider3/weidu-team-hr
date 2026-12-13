import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, Plus } from 'lucide-react';
import { CustomSelect } from '../components/CustomSelect';
import { AdminLayout } from '../components/Layout';
import { ModalDialog } from '../components/ModalDialog';
import { MonthPicker } from '../components/MonthPicker';
import { OdometerNumber } from '../components/OdometerNumber';
import { triggerParticleBurst } from '../components/ParticleBurst';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { SpotlightCard } from '../components/SpotlightCard';
import { api } from '../lib/api';
import { withBase } from '../lib/basePath';
import { formatYearMonthLabel, getCurrentYearMonth } from '../lib/dates';
import { formatYuan } from '../lib/format';
import { playMint } from '../lib/sound';
import type { AuthUser, EmployeeProfile, MonthSummary } from '../types';

export function AdminPayrollPage({
  user,
  onLogout
}: {
  user: AuthUser;
  onLogout: () => void;
}) {
  const [month, setMonth] = useState(getCurrentYearMonth());
  const [rows, setRows] = useState<Array<{ employee: EmployeeProfile; summary: MonthSummary }>>([]);
  const [totals, setTotals] = useState<{
    confirmedPerformance: number;
    baseSalary: number;
    commissionTotal: number;
    bonusTotal: number;
    deductionTotal: number;
    totalIncome: number;
    paidCount: number;
    unpaidCount: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [itemModalEmp, setItemModalEmp] = useState<EmployeeProfile | null>(null);
  const [itemType, setItemType] = useState('bonus');
  const [itemTitle, setItemTitle] = useState('');
  const [itemAmount, setItemAmount] = useState('');
  const [itemNotes, setItemNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadPayroll = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getPayroll(month);
      setRows(res.rows);
      setTotals(res.totals);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载月度收入表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPayroll();
  }, [month]);

  const handleSettle = async (employeeIds: number[]) => {
    if (!employeeIds.length) return;
    setError('');
    try {
      await api.settlePayroll(month, employeeIds);
      playMint();
      triggerParticleBurst();
      setNotice(`已完成 ${employeeIds.length} 位员工 ${formatYearMonthLabel(month)} 工资条锁定与发放标记`);
      await loadPayroll();
    } catch (err) {
      setError(err instanceof Error ? err.message : '结算失败');
    }
  };

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!itemModalEmp) return;
    setSaving(true);
    setError('');
    try {
      await api.createIncomeItem({
        employeeId: itemModalEmp.id,
        month,
        itemType,
        title: itemTitle.trim(),
        amountYuan: Number(itemAmount) || 0,
        notes: itemNotes.trim()
      });
      setItemModalEmp(null);
      setItemTitle('');
      setItemAmount('');
      setItemNotes('');
      setNotice('已更新员工收入调整项');
      await loadPayroll();
    } catch (err) {
      setError(err instanceof Error ? err.message : '录入失败');
    } finally {
      setSaving(false);
    }
  };

  const unpaidIds = rows.filter((r) => r.summary.paidStatus !== 'paid').map((r) => r.employee.id);

  return (
    <AdminLayout
      user={user}
      title="月度收入与薪资结算"
      subtitle="整数分精确核算底薪 + 项目提成 + 奖惩，一键确认发放与导出"
      onLogout={onLogout}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <MonthPicker value={month} onChange={setMonth} />
          <a href={withBase(`/api/admin/payroll/export?month=${encodeURIComponent(month)}`)} className="btn btn-secondary btn-sm">
            <Download size={14} />导出 CSV
          </a>
          {unpaidIds.length > 0 ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => handleSettle(unpaidIds)}>
              <CheckCircle2 size={14} />一键结算全员（{unpaidIds.length} 人）
            </button>
          ) : null}
        </div>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}
      {notice ? <div className="alert alert-success">{notice}</div> : null}

      {totals ? (
        <div className="kpi-grid">
          <SpotlightCard className="kpi-card">
            <div className="kpi-label">本月团队确认业绩</div>
            <div className="kpi-value"><OdometerNumber value={totals.confirmedPerformance} formatter={(v) => formatYuan(Math.round(v))} /></div>
          </SpotlightCard>
          <SpotlightCard className="kpi-card">
            <div className="kpi-label">本月应付底薪合计</div>
            <div className="kpi-value"><OdometerNumber value={totals.baseSalary} formatter={(v) => formatYuan(Math.round(v))} /></div>
          </SpotlightCard>
          <SpotlightCard className="kpi-card">
            <div className="kpi-label">提成 + 奖金补贴</div>
            <div className="kpi-value"><OdometerNumber value={totals.commissionTotal + totals.bonusTotal} formatter={(v) => formatYuan(Math.round(v))} /></div>
          </SpotlightCard>
          <SpotlightCard className="kpi-card">
            <div className="kpi-label">实发 / 应发总计</div>
            <div className="kpi-value" style={{ color: 'var(--wd-blue)' }}><OdometerNumber value={totals.totalIncome} formatter={(v) => formatYuan(Math.round(v))} /></div>
            <div className="kpi-foot">已发 {totals.paidCount} 人 · 待结算 {totals.unpaidCount} 人</div>
          </SpotlightCard>
        </div>
      ) : null}

      <ResponsiveTable caption={`${formatYearMonthLabel(month)} 全员收入明细汇总`} headers={['员工 / 工号', '本月业绩', '底薪', '项目提成', '奖金补贴', '扣款', '总收入', '状态', '操作']} empty={!loading && rows.length === 0}>
        {rows.map(({ employee, summary }) => (
          <tr key={employee.id}>
            <th><Link to={`/admin/employees/${employee.id}`} style={{ color: 'var(--wd-blue)' }}>{employee.name}（{employee.employeeNo || '—'}）</Link></th>
            <td data-label="本月业绩" className="tabular-nums">{formatYuan(summary.confirmedPerformance)}</td>
            <td data-label="底薪" className="tabular-nums">{formatYuan(summary.baseSalary)}</td>
            <td data-label="项目提成" className="tabular-nums">{formatYuan(summary.commissionTotal)}</td>
            <td data-label="奖金补贴" className="tabular-nums">{formatYuan(summary.bonusTotal)}</td>
            <td data-label="扣款" className="tabular-nums">{summary.deductionTotal > 0 ? `-${formatYuan(summary.deductionTotal)}` : '¥0.00'}</td>
            <td data-label="总收入" className="tabular-nums"><strong>{formatYuan(summary.totalIncome)}</strong></td>
            <td data-label="状态">
              <span className={`badge-pill ${summary.paidStatus === 'paid' ? 'badge-active' : 'badge-pending'}`}>{summary.paidStatus === 'paid' ? '已发放' : '待结算'}</span>
            </td>
            <td data-label="操作">
              <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setItemModalEmp(employee)}><Plus size={13} />奖惩/补贴</button>
                {summary.paidStatus !== 'paid' ? <button type="button" className="btn btn-primary btn-sm" onClick={() => handleSettle([employee.id])}>确认发放</button> : null}
              </div>
            </td>
          </tr>
        ))}
      </ResponsiveTable>

      <ModalDialog open={Boolean(itemModalEmp)} onClose={() => setItemModalEmp(null)} title={`为 ${itemModalEmp?.name ?? ''} 添加 ${formatYearMonthLabel(month)} 收入项`}>
        <form onSubmit={handleAddItem} className="form-grid">
          <div className="field"><label htmlFor="py-type">项目类型 *</label><CustomSelect id="py-type" ariaLabel="项目类型" value={itemType} onChange={setItemType} options={[{ value: 'bonus', label: '项目/绩效奖金' }, { value: 'allowance', label: '补贴津贴' }, { value: 'reimbursement', label: '费用报销' }, { value: 'base_salary', label: '月度底薪覆盖' }, { value: 'deduction', label: '扣款调整' }, { value: 'other', label: '其他收入' }]} /></div>
          <div className="field"><label htmlFor="py-amt">金额（元）*</label><input id="py-amt" type="number" min={0} step="0.01" className="input" required value={itemAmount} onChange={(e) => setItemAmount(e.target.value)} /></div>
          <div className="field full"><label htmlFor="py-title">项目标题 *</label><input id="py-title" type="text" className="input" required value={itemTitle} onChange={(e) => setItemTitle(e.target.value)} placeholder="例如：季度超额奖 / 差旅补贴" /></div>
          <div className="field full"><label htmlFor="py-notes">备注</label><input id="py-notes" type="text" className="input" value={itemNotes} onChange={(e) => setItemNotes(e.target.value)} /></div>
          <div className="field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setItemModalEmp(null)}>取消</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? '保存中…' : '确认添加'}</button>
          </div>
        </form>
      </ModalDialog>
    </AdminLayout>
  );
}
