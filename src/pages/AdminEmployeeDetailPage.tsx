import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, Plus, Save, Trash2 } from 'lucide-react';
import { CustomSelect } from '../components/CustomSelect';
import { LanyardBadge3D } from '../components/LanyardBadge3D';
import { AdminLayout } from '../components/Layout';
import { ModalDialog } from '../components/ModalDialog';
import { MonthPicker } from '../components/MonthPicker';
import { OdometerNumber } from '../components/OdometerNumber';
import { triggerParticleBurst } from '../components/ParticleBurst';
import { PhotoUpload } from '../components/PhotoUpload';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { SpotlightCard } from '../components/SpotlightCard';
import { TrendChart } from '../components/TrendChart';
import { api } from '../lib/api';
import { formatYearMonthLabel, getCurrentYearMonth, getTodayPlainDate } from '../lib/dates';
import {
  EDUCATION_LEVELS,
  EMPLOYEE_STATUS_META,
  formatPercent,
  formatYuan,
  INCOME_TYPE_LABEL,
  PERFORMANCE_STATUS_META,
  WEIDU_CATEGORIES,
  WEIDU_DEPARTMENTS
} from '../lib/format';
import { playMint } from '../lib/sound';
import type { AuthUser, EmployeeProfile, EmployeeTotals, MonthSummary, PerformanceRecord } from '../types';

export function AdminEmployeeDetailPage({
  user,
  onLogout
}: {
  user: AuthUser;
  onLogout: () => void;
}) {
  const { id } = useParams();
  const empId = Number.parseInt(id || '', 10);

  const [month, setMonth] = useState(getCurrentYearMonth());
  const [employee, setEmployee] = useState<EmployeeProfile | null>(null);
  const [monthSummary, setMonthSummary] = useState<MonthSummary | null>(null);
  const [totals, setTotals] = useState<EmployeeTotals | null>(null);
  const [performances, setPerformances] = useState<PerformanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [formState, setFormState] = useState({
    employeeNo: '',
    name: '',
    gender: '男' as '男' | '女' | '其他',
    phone: '',
    birthDate: '',
    educationLevel: '本科',
    school: '',
    major: '',
    department: '',
    jobTitle: '',
    hireDate: '',
    status: 'active' as EmployeeProfile['status'],
    baseSalaryYuan: '0',
    defaultCommissionRate: '15'
  });
  const [savingBasic, setSavingBasic] = useState(false);

  const [perfOpen, setPerfOpen] = useState(false);
  const [pName, setPName] = useState('');
  const [pClient, setPClient] = useState('');
  const [pCat, setPCat] = useState<string>('系统定制');
  const [pDate, setPDate] = useState(getTodayPlainDate());
  const [pAmount, setPAmount] = useState('');
  const [pRate, setPRate] = useState('15');

  const [incOpen, setIncOpen] = useState(false);
  const [incType, setIncType] = useState('bonus');
  const [incTitle, setIncTitle] = useState('');
  const [incAmount, setIncAmount] = useState('');
  const [incNotes, setIncNotes] = useState('');

  const [pwdOpen, setPwdOpen] = useState(false);
  const [newPwd, setNewPwd] = useState('Weidu123!');

  const loadDetail = async () => {
    if (!Number.isInteger(empId)) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.getEmployeeDetail(empId, month);
      setEmployee(res.employee);
      setMonthSummary(res.monthSummary);
      setTotals(res.totals);
      setPerformances(res.performances);
      setFormState({
        employeeNo: res.employee.employeeNo || '',
        name: res.employee.name,
        gender: res.employee.gender,
        phone: res.employee.phone,
        birthDate: res.employee.birthDate || '',
        educationLevel: res.employee.educationLevel,
        school: res.employee.school,
        major: res.employee.major,
        department: res.employee.department,
        jobTitle: res.employee.jobTitle,
        hireDate: res.employee.hireDate || '',
        status: res.employee.status,
        baseSalaryYuan: String(res.employee.baseSalary / 100),
        defaultCommissionRate: String(Math.round(res.employee.defaultCommissionRate * 1000) / 10)
      });
      setPRate(String(Math.round(res.employee.defaultCommissionRate * 1000) / 10));
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载员工档案失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [empId, month]);

  const handleSaveBasic = async (e: FormEvent) => {
    e.preventDefault();
    setSavingBasic(true);
    setError('');
    setNotice('');
    try {
      await api.patchEmployee(empId, {
        employeeNo: formState.employeeNo.trim() || undefined,
        name: formState.name.trim(),
        gender: formState.gender,
        phone: formState.phone.trim(),
        birthDate: formState.birthDate || null,
        educationLevel: formState.educationLevel,
        school: formState.school.trim(),
        major: formState.major.trim(),
        department: formState.department.trim(),
        jobTitle: formState.jobTitle.trim(),
        hireDate: formState.hireDate || null,
        status: formState.status,
        baseSalaryYuan: Number(formState.baseSalaryYuan) || 0,
        defaultCommissionRate: (Number(formState.defaultCommissionRate) || 0) / 100
      });
      setNotice('员工基本信息已保存');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSavingBasic(false);
    }
  };

  const handleAddPerformance = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.createPerformance({
        employeeId: empId,
        projectName: pName.trim(),
        clientName: pClient.trim(),
        category: pCat,
        dealDate: pDate,
        performanceAmountYuan: Number(pAmount) || 0,
        commissionRate: (Number(pRate) || 0) / 100,
        status: 'confirmed'
      });
      setPerfOpen(false);
      playMint();
      triggerParticleBurst();
      setPName('');
      setPClient('');
      setPAmount('');
      setNotice('已新增项目业绩，员工档案将自动同步提成与汇总');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : '录入业绩失败');
    }
  };

  const handleAddIncomeItem = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.createIncomeItem({
        employeeId: empId,
        month,
        itemType: incType,
        title: incTitle.trim(),
        amountYuan: Number(incAmount) || 0,
        notes: incNotes.trim()
      });
      setIncOpen(false);
      setIncTitle('');
      setIncAmount('');
      setIncNotes('');
      setNotice('已录入月度收入调整项');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : '录入收入项失败');
    }
  };

  return (
    <AdminLayout
      user={user}
      title={employee ? `${employee.name} · ${employee.employeeNo || '待分配工号'}` : '员工档案详情'}
      subtitle={employee ? `${employee.department} · ${employee.jobTitle}` : undefined}
      onLogout={onLogout}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <MonthPicker value={month} onChange={setMonth} />
          <Link to="/admin/employees" className="btn btn-secondary btn-sm"><ArrowLeft size={14} />名录</Link>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPwdOpen(true)}>
            <KeyRound size={14} />重置密码
          </button>
        </div>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}
      {notice ? <div className="alert alert-success">{notice}</div> : null}

      {loading && !employee ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--wd-ink-muted)' }}>正在读取员工完整档案…</div>
      ) : null}

      {employee && monthSummary && totals ? (
        <>
          <div className="studio-split-grid">
            <LanyardBadge3D employee={employee} totalPerformanceCents={totals.totalPerformance} height={460} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
              <div className="kpi-grid me-kpi-grid">
                <SpotlightCard className="kpi-card">
                  <div className="kpi-label">工号与状态</div>
                  <div className="kpi-value mono" style={{ fontSize: 22 }}>{employee.employeeNo || '待分配'}</div>
                  <div className="kpi-foot"><span className={`badge-pill ${EMPLOYEE_STATUS_META[employee.status].className}`}>{EMPLOYEE_STATUS_META[employee.status].label}</span></div>
                </SpotlightCard>
                <SpotlightCard className="kpi-card">
                  <div className="kpi-label">累计确认业绩</div>
                  <div className="kpi-value"><OdometerNumber value={totals.totalPerformance} formatter={(v) => formatYuan(Math.round(v))} /></div>
                  <div className="kpi-foot">共 {totals.totalDeals} 笔成交</div>
                </SpotlightCard>
                <SpotlightCard className="kpi-card">
                  <div className="kpi-label">{formatYearMonthLabel(month)} 总收入</div>
                  <div className="kpi-value"><OdometerNumber value={monthSummary.totalIncome} formatter={(v) => formatYuan(Math.round(v))} /></div>
                  <div className="kpi-foot">底薪 {formatYuan(monthSummary.baseSalary)} + 提成 {formatYuan(monthSummary.commissionTotal)}</div>
                </SpotlightCard>
                <SpotlightCard className="kpi-card">
                  <div className="kpi-label">累计总收入</div>
                  <div className="kpi-value"><OdometerNumber value={totals.totalIncome} formatter={(v) => formatYuan(Math.round(v))} /></div>
                  <div className="kpi-foot">年龄：{employee.age !== null ? `${employee.age} 岁` : '—'}</div>
                </SpotlightCard>
              </div>

              <TrendChart data={totals.monthlySeries} title={`${employee.name} 近 6 个月业绩与收入`} />
            </div>
          </div>

          <div className="two-col-grid">
            <form onSubmit={handleSaveBasic} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="card-header" style={{ marginBottom: 4 }}>
                <div>
                  <div className="card-title">基本信息与工号配置</div>
                  <div className="card-subtitle">支持调整工号、底薪、默认提成比例及在职状态</div>
                </div>
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingBasic}><Save size={14} />{savingBasic ? '保存中…' : '保存修改'}</button>
              </div>

              <PhotoUpload
                label="员工证件照 / 头像"
                currentUrl={employee.photoUrl}
                fallbackName={employee.name}
                onSelectFile={async (file) => {
                  const res = await api.uploadEmployeePhoto(empId, file);
                  setEmployee(res.employee);
                  setNotice('员工照片已更新');
                }}
              />

              <div className="form-grid">
                <div className="field"><label htmlFor="ed-no">工号</label><input id="ed-no" type="text" className="input mono" value={formState.employeeNo} onChange={(e) => setFormState({ ...formState, employeeNo: e.target.value })} /></div>
                <div className="field"><label htmlFor="ed-status">在职状态</label><CustomSelect id="ed-status" ariaLabel="在职状态" value={formState.status} onChange={(val) => setFormState({ ...formState, status: val as EmployeeProfile['status'] })} options={[{ value: 'pending', label: '待审核' }, { value: 'probation', label: '试用期' }, { value: 'active', label: '正式在职' }, { value: 'resigned', label: '已离职' }, { value: 'rejected', label: '已退回' }]} /></div>
                <div className="field"><label htmlFor="ed-name">姓名</label><input id="ed-name" type="text" className="input" required value={formState.name} onChange={(e) => setFormState({ ...formState, name: e.target.value })} /></div>
                <div className="field"><label htmlFor="ed-gender">性别</label><CustomSelect id="ed-gender" ariaLabel="性别" value={formState.gender} onChange={(val) => setFormState({ ...formState, gender: val as '男' | '女' | '其他' })} options={[{ value: '男', label: '男' }, { value: '女', label: '女' }, { value: '其他', label: '其他' }]} /></div>
                <div className="field"><label htmlFor="ed-phone">电话号</label><input id="ed-phone" type="tel" className="input" required value={formState.phone} onChange={(e) => setFormState({ ...formState, phone: e.target.value })} /></div>
                <div className="field"><label htmlFor="ed-birth">出生日期（当前 {employee.age ?? '—'} 岁）</label><input id="ed-birth" type="date" className="input" value={formState.birthDate} onChange={(e) => setFormState({ ...formState, birthDate: e.target.value })} /></div>
                <div className="field"><label htmlFor="ed-edu">最高学历</label><CustomSelect id="ed-edu" ariaLabel="最高学历" value={formState.educationLevel} onChange={(val) => setFormState({ ...formState, educationLevel: val })} options={EDUCATION_LEVELS.map((lv) => ({ value: lv, label: lv }))} /></div>
                <div className="field"><label htmlFor="ed-school">学校</label><input id="ed-school" type="text" className="input" required value={formState.school} onChange={(e) => setFormState({ ...formState, school: e.target.value })} /></div>
                <div className="field"><label htmlFor="ed-major">专业</label><input id="ed-major" type="text" className="input" required value={formState.major} onChange={(e) => setFormState({ ...formState, major: e.target.value })} /></div>
                <div className="field"><label htmlFor="ed-hire">入职日期</label><input id="ed-hire" type="date" className="input" value={formState.hireDate} onChange={(e) => setFormState({ ...formState, hireDate: e.target.value })} /></div>
                <div className="field"><label htmlFor="ed-dept">部门</label><CustomSelect id="ed-dept" ariaLabel="部门" value={formState.department} onChange={(val) => setFormState({ ...formState, department: val })} options={[...WEIDU_DEPARTMENTS.map((d) => ({ value: d, label: d })), ...(!WEIDU_DEPARTMENTS.includes(formState.department as never) && formState.department ? [{ value: formState.department, label: formState.department }] : [])]} /></div>
                <div className="field"><label htmlFor="ed-job">岗位</label><input id="ed-job" type="text" className="input" required value={formState.jobTitle} onChange={(e) => setFormState({ ...formState, jobTitle: e.target.value })} /></div>
                <div className="field"><label htmlFor="ed-base">月度底薪（元）</label><input id="ed-base" type="number" min={0} step="100" className="input" value={formState.baseSalaryYuan} onChange={(e) => setFormState({ ...formState, baseSalaryYuan: e.target.value })} /></div>
                <div className="field"><label htmlFor="ed-rate">默认提成比例（%）</label><input id="ed-rate" type="number" min={0} max={100} step="0.5" className="input" value={formState.defaultCommissionRate} onChange={(e) => setFormState({ ...formState, defaultCommissionRate: e.target.value })} /></div>
              </div>
            </form>

            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">{formatYearMonthLabel(month)} 收入明细</div>
                  <div className="card-subtitle">录入该月奖金、补贴或扣款项</div>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setIncOpen(true)}><Plus size={14} />记一笔收入项</button>
              </div>

              <ResponsiveTable caption="当月收入明细与调整项" headers={['项目', '类型', '金额', '状态', '操作']} empty={monthSummary.incomeItems.length === 0 && monthSummary.baseSalary === 0 && monthSummary.commissionTotal === 0}>
                {monthSummary.baseSalarySource === 'projected' ? (
                  <tr>
                    <th>月度底薪（按档案预计）</th>
                    <td data-label="类型">月度底薪</td>
                    <td data-label="金额" className="tabular-nums">{formatYuan(monthSummary.baseSalary)}</td>
                    <td data-label="状态"><span className="badge-pill badge-pending">待结算</span></td>
                    <td data-label="操作">—</td>
                  </tr>
                ) : null}
                {monthSummary.commissionTotal > 0 ? (
                  <tr>
                    <th>本月项目提成合计</th>
                    <td data-label="类型">业绩提成</td>
                    <td data-label="金额" className="tabular-nums">{formatYuan(monthSummary.commissionTotal)}</td>
                    <td data-label="状态"><span className="badge-pill badge-active">随业绩计算</span></td>
                    <td data-label="操作">—</td>
                  </tr>
                ) : null}
                {monthSummary.incomeItems.map((item) => (
                  <tr key={item.id}>
                    <th>{item.title}</th>
                    <td data-label="类型">{INCOME_TYPE_LABEL[item.item_type]}</td>
                    <td data-label="金额" className="tabular-nums">{item.item_type === 'deduction' ? `-${formatYuan(item.amount)}` : formatYuan(item.amount)}</td>
                    <td data-label="状态"><span className={`badge-pill ${item.paid_status === 'paid' ? 'badge-active' : 'badge-pending'}`}>{item.paid_status === 'paid' ? '已发放' : '待发放'}</span></td>
                    <td data-label="操作"><button type="button" className="btn btn-danger btn-sm" aria-label={`删除 ${item.title}`} onClick={async () => { await api.deleteIncomeItem(item.id); await loadDetail(); }}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </ResponsiveTable>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">名下项目业绩明细（{performances.length}）</div>
                <div className="card-subtitle">已确认项目将自动计入对应结算月的个人收入</div>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setPerfOpen(true)}><Plus size={14} />为 TA 录入业绩</button>
            </div>

            <ResponsiveTable caption="个人全部项目业绩记录" headers={['项目名称', '客户', '业务线', '成交日期', '结算月', '业绩金额', '提成', '状态', '操作']} empty={performances.length === 0}>
              {performances.map((p) => {
                const sm = PERFORMANCE_STATUS_META[p.status];
                return (
                  <tr key={p.id}>
                    <th>{p.projectName}</th>
                    <td data-label="客户">{p.clientName || '—'}</td>
                    <td data-label="业务线">{p.category}</td>
                    <td data-label="成交日期" className="tabular-nums">{p.dealDate}</td>
                    <td data-label="结算月" className="tabular-nums">{p.settlementMonth}</td>
                    <td data-label="业绩金额" className="tabular-nums">{formatYuan(p.performanceAmount)}</td>
                    <td data-label="提成" className="tabular-nums">{formatYuan(p.commissionAmount)}（{formatPercent(p.commissionRate)}）</td>
                    <td data-label="状态"><span className={`badge-pill ${sm.className}`}>{sm.label}</span></td>
                    <td data-label="操作"><button type="button" className="btn btn-danger btn-sm" aria-label={`删除 ${p.projectName}`} onClick={async () => { await api.deletePerformance(p.id); await loadDetail(); }}><Trash2 size={14} /></button></td>
                  </tr>
                );
              })}
            </ResponsiveTable>
          </div>

          <ModalDialog open={perfOpen} onClose={() => setPerfOpen(false)} title={`为 ${employee.name} 录入项目业绩`}>
            <form onSubmit={handleAddPerformance} className="form-grid">
              <div className="field full"><label htmlFor="dp-name">项目名称 *</label><input id="dp-name" type="text" className="input" required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="例如：某品牌官网焕新 + AI 客服" /></div>
              <div className="field"><label htmlFor="dp-client">客户名称</label><input id="dp-client" type="text" className="input" value={pClient} onChange={(e) => setPClient(e.target.value)} /></div>
              <div className="field"><label htmlFor="dp-cat">维度业务线</label><CustomSelect id="dp-cat" ariaLabel="维度业务线" value={pCat} onChange={setPCat} options={WEIDU_CATEGORIES.map((c) => ({ value: c, label: c }))} /></div>
              <div className="field"><label htmlFor="dp-date">成交日期 *</label><input id="dp-date" type="date" className="input" required value={pDate} onChange={(e) => setPDate(e.target.value)} /></div>
              <div className="field"><label htmlFor="dp-amt">业绩金额（元）*</label><input id="dp-amt" type="number" min={0} step="1" className="input" required value={pAmount} onChange={(e) => setPAmount(e.target.value)} /></div>
              <div className="field full"><label htmlFor="dp-rate">提成比例（%）*</label><input id="dp-rate" type="number" min={0} max={100} step="0.5" className="input" required value={pRate} onChange={(e) => setPRate(e.target.value)} /></div>
              <div className="field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setPerfOpen(false)}>取消</button>
                <button type="submit" className="btn btn-primary">保存业绩</button>
              </div>
            </form>
          </ModalDialog>

          <ModalDialog open={incOpen} onClose={() => setIncOpen(false)} title={`录入 ${formatYearMonthLabel(month)} 收入调整项`}>
            <form onSubmit={handleAddIncomeItem} className="form-grid">
              <div className="field"><label htmlFor="di-type">类型 *</label><CustomSelect id="di-type" ariaLabel="收入类型" value={incType} onChange={setIncType} options={[{ value: 'bonus', label: '项目/绩效奖金' }, { value: 'allowance', label: '补贴津贴' }, { value: 'reimbursement', label: '费用报销' }, { value: 'base_salary', label: '月度底薪覆盖' }, { value: 'deduction', label: '扣款调整' }, { value: 'other', label: '其他收入' }]} /></div>
              <div className="field"><label htmlFor="di-amt">金额（元）*</label><input id="di-amt" type="number" min={0} step="0.01" className="input" required value={incAmount} onChange={(e) => setIncAmount(e.target.value)} /></div>
              <div className="field full"><label htmlFor="di-title">说明标题 *</label><input id="di-title" type="text" className="input" required value={incTitle} onChange={(e) => setIncTitle(e.target.value)} placeholder="例如：月度全勤奖 / 项目交付激励" /></div>
              <div className="field full"><label htmlFor="di-notes">备注</label><input id="di-notes" type="text" className="input" value={incNotes} onChange={(e) => setIncNotes(e.target.value)} /></div>
              <div className="field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setIncOpen(false)}>取消</button>
                <button type="submit" className="btn btn-primary">确认录入</button>
              </div>
            </form>
          </ModalDialog>

          <ModalDialog open={pwdOpen} onClose={() => setPwdOpen(false)} title={`重置 ${employee.name} 登录密码`}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.resetEmployeePassword(empId, newPwd);
                setPwdOpen(false);
                setNotice(`已重置 ${employee.name} 的登录密码`);
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              <div className="field"><label htmlFor="rp-pwd">新密码（至少 6 位）*</label><input id="rp-pwd" type="text" className="input" required minLength={6} value={newPwd} onChange={(e) => setNewPwd(e.target.value)} /></div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setPwdOpen(false)}>取消</button>
                <button type="submit" className="btn btn-primary">确认重置</button>
              </div>
            </form>
          </ModalDialog>
        </>
      ) : null}
    </AdminLayout>
  );
}
