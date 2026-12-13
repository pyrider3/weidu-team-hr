import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, Link2, Plus, Trash2, XCircle } from 'lucide-react';
import { CustomSelect } from '../components/CustomSelect';
import { AdminLayout } from '../components/Layout';
import { MintingCeremony } from '../components/MintingCeremony';
import { ModalDialog } from '../components/ModalDialog';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { api } from '../lib/api';
import { withBase } from '../lib/basePath';
import { getTodayPlainDate } from '../lib/dates';
import { EMPLOYEE_STATUS_META, WEIDU_DEPARTMENTS } from '../lib/format';
import { playClick } from '../lib/sound';
import { navigateWithTransition } from '../lib/viewTransition';
import type { AuthUser, EmployeeProfile, InviteLink } from '../types';

export function AdminOnboardingPage({
  user,
  onLogout
}: {
  user: AuthUser;
  onLogout: () => void;
}) {
  const navigate = useNavigate();
  const [invites, setInvites] = useState<InviteLink[]>([]);
  const [mintedEmployee, setMintedEmployee] = useState<EmployeeProfile | null>(null);
  const [pending, setPending] = useState<EmployeeProfile[]>([]);
  const [recentReviewed, setRecentReviewed] = useState<EmployeeProfile[]>([]);
  const [nextNo, setNextNo] = useState('WD-001');
  const [loading, setLoading] = useState(true);
  const [copiedToken, setCopiedToken] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [invLabel, setInvLabel] = useState('');
  const [invDept, setInvDept] = useState('交付与研发');
  const [invJob, setInvJob] = useState('AI 交付工程师');
  const [invMaxUses, setInvMaxUses] = useState('');
  const [invExpires, setInvExpires] = useState('');

  const [approvingEmp, setApprovingEmp] = useState<EmployeeProfile | null>(null);
  const [apNo, setApNo] = useState('');
  const [apDept, setApDept] = useState('');
  const [apJob, setApJob] = useState('');
  const [apHireDate, setApHireDate] = useState(getTodayPlainDate());
  const [apStatus, setApStatus] = useState<'probation' | 'active'>('probation');
  const [apBaseSalary, setApBaseSalary] = useState('8000');
  const [apRate, setApRate] = useState('15');
  const [apNote, setApNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [rejectingEmp, setRejectingEmp] = useState<EmployeeProfile | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [invRes, qRes] = await Promise.all([api.listInvites(), api.getOnboardingQueue()]);
      setInvites(invRes.invites);
      setPending(qRes.pending);
      setRecentReviewed(qRes.recentReviewed);
      setNextNo(qRes.nextEmployeeNo);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载入职审核失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const copyInviteUrl = async (token: string) => {
    const url = `${window.location.origin}${withBase(`/onboard/${token}`)}`;
    await navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(''), 2000);
  };

  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.createInvite({
        label: invLabel.trim(),
        defaultDepartment: invDept,
        defaultJobTitle: invJob.trim(),
        maxUses: invMaxUses ? Number.parseInt(invMaxUses, 10) : null,
        expiresAt: invExpires || null
      });
      setInviteModalOpen(false);
      setInvLabel('');
      setInvMaxUses('');
      setInvExpires('');
      setNotice('已生成新的入职邀请链接');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建链接失败');
    } finally {
      setSaving(false);
    }
  };

  const openApprove = (emp: EmployeeProfile) => {
    setApprovingEmp(emp);
    setApNo(nextNo);
    setApDept(emp.department);
    setApJob(emp.jobTitle);
    setApHireDate(emp.hireDate || getTodayPlainDate());
    setApStatus('probation');
    setApBaseSalary(String((emp.baseSalary || 800000) / 100));
    setApRate(String(Math.round((emp.defaultCommissionRate || 0.15) * 100)));
    setApNote('');
  };

  const handleApproveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!approvingEmp) return;
    setSaving(true);
    setError('');
    try {
      const res = await api.approveOnboarding(approvingEmp.id, {
        employeeNo: apNo.trim(),
        department: apDept.trim(),
        jobTitle: apJob.trim(),
        hireDate: apHireDate,
        status: apStatus,
        baseSalaryYuan: Number(apBaseSalary) || 0,
        defaultCommissionRate: (Number(apRate) || 0) / 100,
        reviewNote: apNote.trim()
      });
      setApprovingEmp(null);
      setMintedEmployee(res.employee);
      setNotice(`已批准 ${res.employee.name} 入职，铸造工号 ${res.employee.employeeNo}`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '审批失败');
    } finally {
      setSaving(false);
    }
  };

  const handleRejectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectingEmp) return;
    setSaving(true);
    setError('');
    try {
      await api.rejectOnboarding(rejectingEmp.id, rejectReason.trim());
      setRejectingEmp(null);
      setRejectReason('');
      setNotice('已退回该入职申请');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '退回失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      user={user}
      pendingCount={pending.length}
      title="入职审核与邀请链接"
      subtitle="发出入职邀请链接，审批通过后自动分配递增 WD 工号与个人通行证"
      onLogout={onLogout}
      actions={
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setInviteModalOpen(true)}>
          <Plus size={15} />新建入职链接
        </button>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}
      {notice ? <div className="alert alert-success">{notice}</div> : null}

      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">入职邀请链接（发给新同事自助填写）</div>
            <div className="card-subtitle">新同事填写姓名、性别、照片、电话、年龄与学历后，自动进入下方待审核队列</div>
          </div>
        </div>

        <ResponsiveTable caption="可用入职邀请链接列表" headers={['备注名称', '邀请码 / 默认岗位', '已提交人数', '状态', '操作']} empty={!loading && invites.length === 0}>
          {invites.map((inv) => (
            <tr key={inv.id}>
              <th>{inv.label}</th>
              <td data-label="邀请码 / 默认岗位">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <code className="mono">{withBase(`/onboard/${inv.token}`)}</code>
                  <span style={{ fontSize: 12, color: 'var(--wd-ink-muted)' }}>{inv.defaultDepartment} · {inv.defaultJobTitle}</span>
                </div>
              </td>
              <td data-label="已提交人数" className="tabular-nums">{inv.usedCount} {inv.maxUses ? `/ ${inv.maxUses}` : '（不限次数）'}</td>
              <td data-label="状态"><span className={`badge-pill ${inv.isActive ? 'badge-active' : 'badge-resigned'}`}>{inv.isActive ? '启用中' : '已停用'}</span></td>
              <td data-label="操作">
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => copyInviteUrl(inv.token)}>
                    {copiedToken === inv.token ? <Check size={14} /> : <Copy size={14} />}
                    {copiedToken === inv.token ? '已复制' : '复制链接'}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { await api.patchInvite(inv.id, { isActive: !inv.isActive }); await loadData(); }}>
                    <Link2 size={14} />{inv.isActive ? '停用' : '启用'}
                  </button>
                  {inv.token !== 'weidu-welcome' ? (
                    <button type="button" className="btn btn-danger btn-sm" aria-label={`删除 ${inv.label}`} onClick={async () => { await api.deleteInvite(inv.id); await loadData(); }}>
                      <Trash2 size={14} />
                    </button>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </ResponsiveTable>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">待审核入职申请（{pending.length}）</div>
            <div className="card-subtitle">审核通过时自动分配工号（下一个可用工号：{nextNo}）</div>
          </div>
        </div>

        <ResponsiveTable caption="待审核新员工入职资料" headers={['候选人', '电话号', '年龄 / 性别', '最高学历 / 学校专业', '拟任岗位', '操作']} empty={!loading && pending.length === 0} emptyText="暂无待审核的入职申请">
          {pending.map((emp) => (
            <tr key={emp.id}>
              <th>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {emp.photoUrl ? <img src={emp.photoUrl} alt="" className="avatar-sm" /> : <div className="avatar-sm" style={{ display: 'grid', placeItems: 'center', fontWeight: 700 }}>{emp.name.slice(0, 1)}</div>}
                  <span>{emp.name}</span>
                </div>
              </th>
              <td data-label="电话号" className="tabular-nums">{emp.phone}</td>
              <td data-label="年龄 / 性别">{emp.age ?? '—'} 岁 · {emp.gender}</td>
              <td data-label="最高学历 / 学校专业">
                <div>{emp.educationLevel} · {emp.school}</div>
                <div style={{ fontSize: 12, color: 'var(--wd-ink-muted)' }}>{emp.major}</div>
              </td>
              <td data-label="拟任岗位">{emp.department} · {emp.jobTitle}</td>
              <td data-label="操作">
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openApprove(emp)}>审核通过并铸造工号</button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => { setRejectingEmp(emp); setRejectReason(''); }}><XCircle size={14} />退回</button>
                </div>
              </td>
            </tr>
          ))}
        </ResponsiveTable>
      </div>

      {recentReviewed.length > 0 ? (
        <div className="card">
          <div className="card-header"><div className="card-title">最近已处理记录</div></div>
          <ResponsiveTable caption="最近审批通过或退回的入职记录" headers={['姓名', '工号', '部门 / 岗位', '入职日期', '状态']}>
            {recentReviewed.map((emp) => {
              const sm = EMPLOYEE_STATUS_META[emp.status];
              return (
                <tr key={emp.id}>
                  <th>{emp.name}</th>
                  <td data-label="工号" className="mono">{emp.employeeNo || '—'}</td>
                  <td data-label="部门 / 岗位">{emp.department} · {emp.jobTitle}</td>
                  <td data-label="入职日期" className="tabular-nums">{emp.hireDate || '—'}</td>
                  <td data-label="状态"><span className={`badge-pill ${sm.className}`}>{sm.label}</span></td>
                </tr>
              );
            })}
          </ResponsiveTable>
        </div>
      ) : null}

      <ModalDialog open={inviteModalOpen} onClose={() => setInviteModalOpen(false)} title="新建入职邀请链接">
        <form onSubmit={handleCreateInvite} className="form-grid">
          <div className="field full"><label htmlFor="inv-label">链接用途备注 *</label><input id="inv-label" type="text" className="input" required value={invLabel} onChange={(e) => setInvLabel(e.target.value)} placeholder="例如：2026 春招 AI 交付专场" /></div>
          <div className="field"><label htmlFor="inv-dept">默认部门</label><CustomSelect id="inv-dept" ariaLabel="默认部门" value={invDept} onChange={setInvDept} options={WEIDU_DEPARTMENTS.map((d) => ({ value: d, label: d }))} /></div>
          <div className="field"><label htmlFor="inv-job">默认岗位名称</label><input id="inv-job" type="text" className="input" required value={invJob} onChange={(e) => setInvJob(e.target.value)} /></div>
          <div className="field"><label htmlFor="inv-max">最多使用人数（留空不限）</label><input id="inv-max" type="number" min={1} className="input" value={invMaxUses} onChange={(e) => setInvMaxUses(e.target.value)} /></div>
          <div className="field"><label htmlFor="inv-exp">过期日期（留空永不过期）</label><input id="inv-exp" type="date" className="input" value={invExpires} onChange={(e) => setInvExpires(e.target.value)} /></div>
          <div className="field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setInviteModalOpen(false)}>取消</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? '生成中…' : '创建链接'}</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={Boolean(approvingEmp)} onClose={() => setApprovingEmp(null)} title={`审核入职：${approvingEmp?.name ?? ''}`}>
        <form onSubmit={handleApproveSubmit} className="form-grid">
          <div className="field"><label htmlFor="ap-no">分配工号（自动递增）*</label><input id="ap-no" type="text" className="input mono" required value={apNo} onChange={(e) => setApNo(e.target.value)} /></div>
          <div className="field"><label htmlFor="ap-status">入职状态 *</label><CustomSelect id="ap-status" ariaLabel="入职状态" value={apStatus} onChange={(val) => setApStatus(val as 'probation' | 'active')} options={[{ value: 'probation', label: '试用期' }, { value: 'active', label: '正式在职' }]} /></div>
          <div className="field"><label htmlFor="ap-dept">所属部门 *</label><input id="ap-dept" type="text" className="input" required value={apDept} onChange={(e) => setApDept(e.target.value)} /></div>
          <div className="field"><label htmlFor="ap-job">岗位 / 角色 *</label><input id="ap-job" type="text" className="input" required value={apJob} onChange={(e) => setApJob(e.target.value)} /></div>
          <div className="field"><label htmlFor="ap-date">入职日期 *</label><input id="ap-date" type="date" className="input" required value={apHireDate} onChange={(e) => setApHireDate(e.target.value)} /></div>
          <div className="field"><label htmlFor="ap-base">月度底薪（元）*</label><input id="ap-base" type="number" min={0} step="100" className="input" required value={apBaseSalary} onChange={(e) => setApBaseSalary(e.target.value)} /></div>
          <div className="field"><label htmlFor="ap-rate">默认项目提成比例（%）*</label><input id="ap-rate" type="number" min={0} max={100} step="0.5" className="input" required value={apRate} onChange={(e) => setApRate(e.target.value)} /></div>
          <div className="field"><label htmlFor="ap-note">审核备注</label><input id="ap-note" type="text" className="input" value={apNote} onChange={(e) => setApNote(e.target.value)} placeholder="选填" /></div>
          <div className="field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setApprovingEmp(null)}>取消</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? '提交中…' : '确认通过并铸号'}</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={Boolean(rejectingEmp)} onClose={() => setRejectingEmp(null)} title={`退回申请：${rejectingEmp?.name ?? ''}`}>
        <form onSubmit={handleRejectSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field"><label htmlFor="rej-reason">退回原因（员工登录后可见）*</label><textarea id="rej-reason" className="textarea" rows={3} required value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="例如：照片不够清晰，或学校专业信息需补充完整" /></div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setRejectingEmp(null)}>取消</button>
            <button type="submit" className="btn btn-danger" disabled={saving}>{saving ? '处理中…' : '确认退回'}</button>
          </div>
        </form>
      </ModalDialog>

      <MintingCeremony
        employee={mintedEmployee}
        onClose={() => setMintedEmployee(null)}
        onGoProfile={(empId) => { playClick(); navigateWithTransition(navigate, `/admin/employees/${empId}`); }}
      />
    </AdminLayout>
  );
}
