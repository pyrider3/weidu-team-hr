import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { CustomSelect } from '../components/CustomSelect';
import { AdminLayout } from '../components/Layout';
import { ModalDialog } from '../components/ModalDialog';
import { MonthPicker } from '../components/MonthPicker';
import { triggerParticleBurst } from '../components/ParticleBurst';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { api } from '../lib/api';
import { getCurrentYearMonth, getTodayPlainDate } from '../lib/dates';
import { formatPercent, formatYuan, PERFORMANCE_STATUS_META, WEIDU_CATEGORIES } from '../lib/format';
import { playMint } from '../lib/sound';
import type { AdminEmployeeRow, AuthUser, PerformanceRecord } from '../types';

export function AdminPerformancePage({
  user,
  onLogout
}: {
  user: AuthUser;
  onLogout: () => void;
}) {
  const [monthFilter, setMonthFilter] = useState(getCurrentYearMonth());
  const [showAllMonths, setShowAllMonths] = useState(false);
  const [records, setRecords] = useState<PerformanceRecord[]>([]);
  const [employees, setEmployees] = useState<AdminEmployeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [clientName, setClientName] = useState('');
  const [category, setCategory] = useState<string>('系统定制');
  const [dealDate, setDealDate] = useState(getTodayPlainDate());
  const [perfAmount, setPerfAmount] = useState('');
  const [ratePercent, setRatePercent] = useState('15');
  const [status, setStatus] = useState<'confirmed' | 'pending'>('confirmed');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [perfRes, empRes] = await Promise.all([
        api.listPerformance({ month: showAllMonths ? 'all' : monthFilter }),
        api.listEmployees()
      ]);
      setRecords(perfRes.records);
      const assignable = empRes.employees.filter((e) => e.status === 'active' || e.status === 'probation');
      setEmployees(assignable);
      if (!employeeId && assignable.length > 0) {
        setEmployeeId(String(assignable[0].id));
        setRatePercent(String(Math.round(assignable[0].defaultCommissionRate * 1000) / 10));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载业绩台账失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [monthFilter, showAllMonths]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.createPerformance({
        employeeId: Number.parseInt(employeeId, 10),
        projectName: projectName.trim(),
        clientName: clientName.trim(),
        category,
        dealDate,
        performanceAmountYuan: Number(perfAmount) || 0,
        commissionRate: (Number(ratePercent) || 0) / 100,
        status,
        notes: notes.trim()
      });
      setModalOpen(false);
      playMint();
      triggerParticleBurst();
      setProjectName('');
      setClientName('');
      setPerfAmount('');
      setNotes('');
      setNotice('项目业绩已入账并自动同步员工业绩与提成');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : '录入失败');
    } finally {
      setSaving(false);
    }
  };

  const confirmedTotal = records.filter((r) => r.status === 'confirmed').reduce((acc, r) => acc + r.performanceAmount, 0);
  const commissionTotal = records.filter((r) => r.status === 'confirmed').reduce((acc, r) => acc + r.commissionAmount, 0);

  return (
    <AdminLayout
      user={user}
      title="项目业绩台账"
      subtitle="按项目单笔记录维度业务成交额，实时同步至团队总览与月度收入"
      onLogout={onLogout}
      actions={
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
          <Plus size={15} />录入项目业绩
        </button>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}
      {notice ? <div className="alert alert-success">{notice}</div> : null}

      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <MonthPicker value={monthFilter} onChange={setMonthFilter} disabled={showAllMonths} />
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
            <input type="checkbox" checked={showAllMonths} onChange={(e) => setShowAllMonths(e.target.checked)} />查看全部历史月份
          </label>
        </div>

        <div style={{ display: 'flex', gap: 20, fontSize: 13.5 }}>
          <span>已确认业绩：<strong className="tabular-nums">{formatYuan(confirmedTotal)}</strong></span>
          <span>对应提成：<strong className="tabular-nums">{formatYuan(commissionTotal)}</strong></span>
        </div>
      </div>

      <ResponsiveTable caption="团队项目业绩明细表" headers={['项目名称', '负责人', '客户', '维度业务线', '成交日期', '结算月', '业绩金额', '提成金额', '状态', '操作']} empty={!loading && records.length === 0}>
        {records.map((r) => {
          const sm = PERFORMANCE_STATUS_META[r.status];
          return (
            <tr key={r.id}>
              <th>{r.projectName}</th>
              <td data-label="负责人"><Link to={`/admin/employees/${r.employeeId}`} style={{ color: 'var(--wd-blue)', fontWeight: 600 }}>{r.employeeName}（{r.employeeNo || '—'}）</Link></td>
              <td data-label="客户">{r.clientName || '—'}</td>
              <td data-label="维度业务线">{r.category}</td>
              <td data-label="成交日期" className="tabular-nums">{r.dealDate}</td>
              <td data-label="结算月" className="tabular-nums">{r.settlementMonth}</td>
              <td data-label="业绩金额" className="tabular-nums">{formatYuan(r.performanceAmount)}</td>
              <td data-label="提成金额" className="tabular-nums">{formatYuan(r.commissionAmount)}（{formatPercent(r.commissionRate)}）</td>
              <td data-label="状态"><span className={`badge-pill ${sm.className}`}>{sm.label}</span></td>
              <td data-label="操作">
                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                  {r.status !== 'confirmed' ? (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={async () => { await api.patchPerformance(r.id, { status: 'confirmed' }); await loadAll(); }}>确认</button>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { await api.patchPerformance(r.id, { status: 'void' }); await loadAll(); }}>作废</button>
                  )}
                  <button type="button" className="btn btn-danger btn-sm" aria-label={`删除 ${r.projectName}`} onClick={async () => { await api.deletePerformance(r.id); await loadAll(); }}><Trash2 size={14} /></button>
                </div>
              </td>
            </tr>
          );
        })}
      </ResponsiveTable>

      <ModalDialog open={modalOpen} onClose={() => setModalOpen(false)} title="录入项目业绩">
        <form onSubmit={handleCreate} className="form-grid">
          <div className="field full">
            <label htmlFor="pf-emp">归属员工 *</label>
            <CustomSelect
              id="pf-emp"
              ariaLabel="归属员工"
              value={employeeId}
              onChange={(val) => {
                setEmployeeId(val);
                const found = employees.find((x) => String(x.id) === val);
                if (found) setRatePercent(String(Math.round(found.defaultCommissionRate * 1000) / 10));
              }}
              options={employees.map((emp) => ({
                value: String(emp.id),
                label: `${emp.employeeNo || '待定'} · ${emp.name}`,
                hint: emp.jobTitle
              }))}
            />
          </div>
          <div className="field full"><label htmlFor="pf-name">项目名称 *</label><input id="pf-name" type="text" className="input" required value={projectName} onChange={(e) => setProjectName(e.target.value)} /></div>
          <div className="field"><label htmlFor="pf-client">客户名称</label><input id="pf-client" type="text" className="input" value={clientName} onChange={(e) => setClientName(e.target.value)} /></div>
          <div className="field"><label htmlFor="pf-cat">业务分类 *</label><CustomSelect id="pf-cat" ariaLabel="业务分类" value={category} onChange={setCategory} options={WEIDU_CATEGORIES.map((c) => ({ value: c, label: c }))} /></div>
          <div className="field"><label htmlFor="pf-date">成交日期 *</label><input id="pf-date" type="date" className="input" required value={dealDate} onChange={(e) => setDealDate(e.target.value)} /></div>
          <div className="field"><label htmlFor="pf-status">确认状态 *</label><CustomSelect id="pf-status" ariaLabel="确认状态" value={status} onChange={(val) => setStatus(val as 'confirmed' | 'pending')} options={[{ value: 'confirmed', label: '已确认成交（计入本月收入）' }, { value: 'pending', label: '待确认（暂不计入收入）' }]} /></div>
          <div className="field"><label htmlFor="pf-amt">业绩金额（元）*</label><input id="pf-amt" type="number" min={0} step="1" className="input" required value={perfAmount} onChange={(e) => setPerfAmount(e.target.value)} /></div>
          <div className="field"><label htmlFor="pf-rate">提成比例（%）*</label><input id="pf-rate" type="number" min={0} max={100} step="0.5" className="input" required value={ratePercent} onChange={(e) => setRatePercent(e.target.value)} /></div>
          <div className="field full"><label htmlFor="pf-notes">备注</label><input id="pf-notes" type="text" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <div className="field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>取消</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? '保存中…' : '保存业绩'}</button>
          </div>
        </form>
      </ModalDialog>
    </AdminLayout>
  );
}
