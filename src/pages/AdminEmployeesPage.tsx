import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { CustomSelect } from '../components/CustomSelect';
import { AdminLayout } from '../components/Layout';
import { ModalDialog } from '../components/ModalDialog';
import { triggerParticleBurst } from '../components/ParticleBurst';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { api } from '../lib/api';
import { getTodayPlainDate } from '../lib/dates';
import { EDUCATION_LEVELS, EMPLOYEE_STATUS_META, formatYuan, WEIDU_DEPARTMENTS } from '../lib/format';
import { playClick, playMint } from '../lib/sound';
import { navigateWithTransition } from '../lib/viewTransition';
import type { AdminEmployeeRow, AuthUser } from '../types';

export function AdminEmployeesPage({
  user,
  onLogout
}: {
  user: AuthUser;
  onLogout: () => void;
}) {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<AdminEmployeeRow[]>([]);
  const [nextNo, setNextNo] = useState('WD-001');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [empNo, setEmpNo] = useState('');
  const [name, setName] = useState('');
  const [gender, setGender] = useState<'男' | '女' | '其他'>('男');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [educationLevel, setEducationLevel] = useState<string>('本科');
  const [school, setSchool] = useState('');
  const [major, setMajor] = useState('');
  const [department, setDepartment] = useState<string>('交付与研发');
  const [jobTitle, setJobTitle] = useState('AI 交付工程师');
  const [hireDate, setHireDate] = useState(getTodayPlainDate());
  const [status, setStatus] = useState<'active' | 'probation'>('active');
  const [baseSalaryYuan, setBaseSalaryYuan] = useState('8000');
  const [ratePercent, setRatePercent] = useState('15');
  const [password, setPassword] = useState('Weidu123!');

  const loadList = async (searchQ = q, st = statusFilter) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listEmployees({ q: searchQ, status: st });
      setEmployees(res.employees);
      setNextNo(res.nextEmployeeNo);
      setEmpNo(res.nextEmployeeNo);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载员工名录失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList('', 'all');
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await api.createEmployee({
        employeeNo: empNo.trim(),
        name: name.trim(),
        gender,
        phone: phone.trim(),
        birthDate,
        educationLevel,
        school: school.trim(),
        major: major.trim(),
        department,
        jobTitle: jobTitle.trim(),
        hireDate,
        status,
        baseSalaryYuan: Number(baseSalaryYuan) || 0,
        defaultCommissionRate: (Number(ratePercent) || 0) / 100,
        password
      });
      setCreateOpen(false);
      playMint();
      triggerParticleBurst();
      setName('');
      setPhone('');
      setSchool('');
      setMajor('');
      setNotice(`已新建员工 ${res.employee.name}（${res.employee.employeeNo}），登录账号为手机号`);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : '新建失败');
    } finally {
      setSaving(false);
    }
  };

  const pendingCount = employees.filter((e) => e.status === 'pending').length;

  return (
    <AdminLayout
      user={user}
      pendingCount={pendingCount}
      title="成员名录与档案"
      subtitle="全员花名册 · 点击查看个人通行证与业绩收入"
      onLogout={onLogout}
      actions={
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>
          <Plus size={15} />直接新建员工
        </button>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}
      {notice ? <div className="alert alert-success">{notice}</div> : null}

      <div className="card" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 8, flex: '1 1 260px' }}>
          <input
            type="search"
            className="input"
            aria-label="搜索员工"
            placeholder="搜索姓名、工号、手机号或岗位…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') loadList(q, statusFilter); }}
          />
          <button type="button" className="btn btn-secondary" onClick={() => loadList(q, statusFilter)}>
            <Search size={15} />搜索
          </button>
        </div>

        <CustomSelect
          ariaLabel="按在职状态筛选"
          style={{ width: 'auto', minWidth: 146 }}
          value={statusFilter}
          onChange={(val) => {
            setStatusFilter(val);
            loadList(q, val);
          }}
          options={[
            { value: 'all', label: '全部状态' },
            { value: 'active', label: '正式在职' },
            { value: 'probation', label: '试用期' },
            { value: 'pending', label: '待审核' },
            { value: 'resigned', label: '已离职' },
            { value: 'rejected', label: '已退回' }
          ]}
        />
      </div>

      <ResponsiveTable
        caption="维度团队员工花名册"
        headers={['员工', '工号', '部门 / 岗位', '电话号', '学历 / 年龄', '本月业绩', '本月收入', '状态', '档案']}
        empty={!loading && employees.length === 0}
      >
        {employees.map((emp) => {
          const sm = EMPLOYEE_STATUS_META[emp.status];
          return (
            <tr key={emp.id}>
              <th>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {emp.photoUrl ? (
                    <img src={emp.photoUrl} alt="" className="avatar-sm" />
                  ) : (
                    <div className="avatar-sm" style={{ display: 'grid', placeItems: 'center', fontWeight: 700 }}>{emp.name.slice(0, 1)}</div>
                  )}
                  <div>
                    <div>{emp.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--wd-ink-muted)', fontWeight: 400 }}>{emp.gender}</div>
                  </div>
                </div>
              </th>
              <td data-label="工号" className="mono">{emp.employeeNo || '待分配'}</td>
              <td data-label="部门 / 岗位">
                <div>{emp.department}</div>
                <div style={{ fontSize: 12, color: 'var(--wd-ink-muted)' }}>{emp.jobTitle}</div>
              </td>
              <td data-label="电话号" className="tabular-nums">{emp.phone}</td>
              <td data-label="学历 / 年龄">
                <div>{emp.educationLevel} · {emp.age !== null ? `${emp.age}岁` : '—'}</div>
                <div style={{ fontSize: 12, color: 'var(--wd-ink-muted)' }}>{emp.school}</div>
              </td>
              <td data-label="本月业绩" className="tabular-nums">{formatYuan(emp.monthSummary.confirmedPerformance)}</td>
              <td data-label="本月收入" className="tabular-nums"><strong>{formatYuan(emp.monthSummary.totalIncome)}</strong></td>
              <td data-label="状态"><span className={`badge-pill ${sm.className}`}>{sm.label}</span></td>
              <td data-label="档案">
                <Link
                  to={`/admin/employees/${emp.id}`}
                  className="btn btn-secondary btn-sm"
                  onClick={(e) => {
                    e.preventDefault();
                    playClick();
                    navigateWithTransition(navigate, `/admin/employees/${emp.id}`);
                  }}
                >
                  进入档案
                </Link>
              </td>
            </tr>
          );
        })}
      </ResponsiveTable>

      <ModalDialog open={createOpen} onClose={() => setCreateOpen(false)} title="直接新建员工档案" wide>
        <form onSubmit={handleCreate} className="form-grid">
          <div className="field"><label htmlFor="ce-no">工号（默认自动递增）</label><input id="ce-no" type="text" className="input mono" value={empNo} onChange={(e) => setEmpNo(e.target.value)} placeholder={nextNo} /></div>
          <div className="field"><label htmlFor="ce-name">姓名 *</label><input id="ce-name" type="text" className="input" required value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="field"><label htmlFor="ce-gender">性别 *</label><CustomSelect id="ce-gender" ariaLabel="性别" value={gender} onChange={(val) => setGender(val as '男' | '女' | '其他')} options={[{ value: '男', label: '男' }, { value: '女', label: '女' }, { value: '其他', label: '其他' }]} /></div>
          <div className="field"><label htmlFor="ce-phone">电话号（登录账号）*</label><input id="ce-phone" type="tel" className="input" required pattern="1[3-9][0-9]{9}" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <div className="field"><label htmlFor="ce-birth">出生日期 *</label><input id="ce-birth" type="date" className="input" required max={getTodayPlainDate()} value={birthDate} onChange={(e) => setBirthDate(e.target.value)} /></div>
          <div className="field"><label htmlFor="ce-edu">最高学历 *</label><CustomSelect id="ce-edu" ariaLabel="最高学历" value={educationLevel} onChange={setEducationLevel} options={EDUCATION_LEVELS.map((lv) => ({ value: lv, label: lv }))} /></div>
          <div className="field"><label htmlFor="ce-school">学校 *</label><input id="ce-school" type="text" className="input" required value={school} onChange={(e) => setSchool(e.target.value)} /></div>
          <div className="field"><label htmlFor="ce-major">专业 *</label><input id="ce-major" type="text" className="input" required value={major} onChange={(e) => setMajor(e.target.value)} /></div>
          <div className="field"><label htmlFor="ce-dept">部门 *</label><CustomSelect id="ce-dept" ariaLabel="部门" value={department} onChange={setDepartment} options={WEIDU_DEPARTMENTS.map((d) => ({ value: d, label: d }))} /></div>
          <div className="field"><label htmlFor="ce-job">岗位 *</label><input id="ce-job" type="text" className="input" required value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} /></div>
          <div className="field"><label htmlFor="ce-hire">入职日期 *</label><input id="ce-hire" type="date" className="input" required value={hireDate} onChange={(e) => setHireDate(e.target.value)} /></div>
          <div className="field"><label htmlFor="ce-status">在职状态 *</label><CustomSelect id="ce-status" ariaLabel="在职状态" value={status} onChange={(val) => setStatus(val as 'active' | 'probation')} options={[{ value: 'active', label: '正式在职' }, { value: 'probation', label: '试用期' }]} /></div>
          <div className="field"><label htmlFor="ce-base">月度底薪（元）</label><input id="ce-base" type="number" min={0} step="100" className="input" value={baseSalaryYuan} onChange={(e) => setBaseSalaryYuan(e.target.value)} /></div>
          <div className="field"><label htmlFor="ce-rate">默认提成比例（%）</label><input id="ce-rate" type="number" min={0} max={100} step="0.5" className="input" value={ratePercent} onChange={(e) => setRatePercent(e.target.value)} /></div>
          <div className="field full"><label htmlFor="ce-pwd">员工初始登录密码 *</label><input id="ce-pwd" type="text" className="input" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          <div className="field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>取消</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? '创建中…' : '创建档案与账号'}</button>
          </div>
        </form>
      </ModalDialog>
    </AdminLayout>
  );
}
