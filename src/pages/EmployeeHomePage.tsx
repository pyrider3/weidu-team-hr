import { useEffect, useMemo, useState } from 'react';
import { Award, Briefcase, Clock, Eye, EyeOff, Sparkles, TrendingUp, Wallet } from 'lucide-react';
import { EmployeeLayout } from '../components/Layout';
import { MonthPicker } from '../components/MonthPicker';
import { OdometerNumber } from '../components/OdometerNumber';
import { PersonalDeskStage } from '../components/PersonalDeskStage';
import { PhotoUpload } from '../components/PhotoUpload';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { SpotlightCard } from '../components/SpotlightCard';
import { TrendChart } from '../components/TrendChart';
import { api } from '../lib/api';
import {
  computeTenureDays,
  generateWelcomePosterDataUrl,
  loadPhotoElement,
  paintFrontCanvas,
  resolveDefaultTier
} from '../lib/badgeCanvas';
import { formatYearMonthLabel, getCurrentYearMonth } from '../lib/dates';
import {
  EMPLOYEE_STATUS_META,
  formatPercent,
  formatYuan,
  INCOME_TYPE_LABEL,
  PERFORMANCE_STATUS_META
} from '../lib/format';
import { playClick, playTick } from '../lib/sound';
import type { EmployeeProfile, EmployeeTotals, MonthSummary, PerformanceRecord } from '../types';

function IncomeSpectrumCard({
  summary,
  monthLabel,
  privacyMasked
}: {
  summary: MonthSummary | null;
  monthLabel: string;
  privacyMasked: boolean;
}) {
  const [activeKey, setActiveKey] = useState<'base' | 'commission' | 'bonus'>('commission');

  const segments = useMemo(() => {
    const base = Math.max(0, summary?.baseSalary ?? 0);
    const commission = Math.max(0, summary?.commissionTotal ?? 0);
    const bonus = Math.max(0, summary?.bonusTotal ?? 0);
    const sum = Math.max(1, base + commission + bonus);
    const raw = [
      { key: 'base' as const, label: '月度底薪', value: base, color: '#60a5fa' },
      { key: 'commission' as const, label: '项目提成', value: commission, color: '#e4b85b' },
      { key: 'bonus' as const, label: '奖金与补贴', value: bonus, color: '#4ade80' }
    ];
    let offset = 0;
    return raw.map((seg) => {
      const pct = (seg.value / sum) * 100;
      const item = { ...seg, pct, offset };
      offset += pct;
      return item;
    });
  }, [summary]);

  const totalIncome = summary?.totalIncome ?? 0;
  const activeSeg = segments.find((s) => s.key === activeKey) || segments[1];
  const radius = 54;
  const circumference = 2 * Math.PI * radius;

  return (
    <SpotlightCard className="card" style={{ minWidth: 0 }}>
      <div className="card-header" style={{ marginBottom: 12 }}>
        <div>
          <div className="card-title">本月收入光谱拆解</div>
          <div className="card-subtitle">{monthLabel} · 点击或悬停环段查看占比</div>
        </div>
        <span className={`badge-pill ${summary?.paidStatus === 'paid' ? 'badge-active' : 'badge-pending'}`}>
          {summary?.paidStatus === 'paid' ? '已发放' : '待月度结算'}
        </span>
      </div>

      <div className="income-spectrum-wrap">
        <div className="income-ring-box">
          <svg viewBox="0 0 144 144" className="income-ring-svg" aria-label="收入构成环形图">
            <circle cx="72" cy="72" r={radius} fill="none" stroke="var(--wd-border-strong)" strokeWidth="14" />
            {segments.map((seg) => {
              if (seg.value <= 0) return null;
              const dash = (seg.pct / 100) * circumference;
              const dashOffset = -((seg.offset / 100) * circumference);
              const isAct = seg.key === activeSeg.key;
              return (
                <circle
                  key={seg.key}
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isAct ? 17 : 13}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                  transform="rotate(-90 72 72)"
                  style={{ cursor: 'pointer', transition: 'stroke-width 0.16s ease' }}
                  onMouseEnter={() => {
                    if (activeKey !== seg.key) {
                      playTick();
                      setActiveKey(seg.key);
                    }
                  }}
                  onClick={() => {
                    playTick();
                    setActiveKey(seg.key);
                  }}
                />
              );
            })}
          </svg>
          <div className="income-ring-center">
            <span style={{ fontSize: 11, color: 'var(--wd-ink-muted)' }}>{activeSeg.label}</span>
            <strong className="tabular-nums" style={{ fontSize: 15, color: activeSeg.color }}>
              {privacyMasked ? '••••' : `${Math.round(activeSeg.pct)}%`}
            </strong>
          </div>
        </div>

        <div className="income-legend-list">
          {segments.map((seg) => {
            const isAct = seg.key === activeSeg.key;
            return (
              <button
                key={seg.key}
                type="button"
                className={`income-legend-row${isAct ? ' is-active' : ''}`}
                onMouseEnter={() => setActiveKey(seg.key)}
                onClick={() => {
                  playTick();
                  setActiveKey(seg.key);
                }}
              >
                <span className="income-legend-dot" style={{ background: seg.color }} />
                <span className="income-legend-label">{seg.label}</span>
                <strong className="tabular-nums" style={{ marginLeft: 'auto' }}>
                  {privacyMasked ? '¥ ••••••' : formatYuan(seg.value)}
                </strong>
              </button>
            );
          })}
          <div className="income-legend-total">
            <span>当月实发 / 预计总计</span>
            <strong className="tabular-nums" style={{ color: 'var(--wd-blue)' }}>
              {privacyMasked ? '¥ ••••••' : formatYuan(totalIncome)}
            </strong>
          </div>
        </div>
      </div>
    </SpotlightCard>
  );
}

export function EmployeeHomePage({ onLogout }: { onLogout: () => void }) {
  const [employee, setEmployee] = useState<EmployeeProfile | null>(null);
  const [currentSummary, setCurrentSummary] = useState<MonthSummary | null>(null);
  const [totals, setTotals] = useState<EmployeeTotals | null>(null);
  const [performances, setPerformances] = useState<PerformanceRecord[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentYearMonth());
  const [payrollData, setPayrollData] = useState<{
    month: string;
    summary: MonthSummary;
    performanceItems: PerformanceRecord[];
    availableMonths: string[];
  } | null>(null);

  const [tab, setTab] = useState<'performance' | 'income' | 'basic'>('performance');
  const [privacyMasked, setPrivacyMasked] = useState(false);
  const [posterSaving, setPosterSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [prof, perf] = await Promise.all([api.getMyProfile(), api.getMyPerformance()]);
      setEmployee(prof.employee);
      setCurrentSummary(prof.currentMonthSummary);
      setTotals(prof.totals);
      setPerformances(perf.records);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载个人档案失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    api.getMyPayroll(selectedMonth).then(setPayrollData).catch(() => {});
  }, [selectedMonth]);

  const handlePhotoUpdate = async (file: File) => {
    setNotice('');
    setError('');
    try {
      const res = await api.uploadMyPhoto(file);
      setEmployee(res.employee);
      setNotice('个人照片已更新并同步至个人通行证');
    } catch (err) {
      setError(err instanceof Error ? err.message : '照片更新失败');
    }
  };

  const handleDownloadBadge = async () => {
    if (!employee) return;
    playClick();
    const totalPerf = totals?.totalPerformance ?? 0;
    const tier = resolveDefaultTier(employee, totalPerf >= 10000000, totalPerf);
    const c = document.createElement('canvas');
    const photoImg = await loadPhotoElement(employee.photoUrl);
    await paintFrontCanvas(c, employee, tier, photoImg);
    const a = document.createElement('a');
    a.download = `${employee.employeeNo || employee.name}-维度通行证.png`;
    a.href = c.toDataURL('image/png');
    a.click();
  };

  const handleDownloadPoster = async () => {
    if (!employee || posterSaving) return;
    playClick();
    setPosterSaving(true);
    try {
      const totalPerf = totals?.totalPerformance ?? 0;
      const tier = resolveDefaultTier(employee, totalPerf >= 10000000, totalPerf);
      const url = await generateWelcomePosterDataUrl(employee, tier);
      const a = document.createElement('a');
      a.download = `${employee.name}-维度个人成就海报.png`;
      a.href = url;
      a.click();
    } finally {
      setPosterSaving(false);
    }
  };

  if (loading) {
    return (
      <EmployeeLayout employee={employee} onLogout={onLogout}>
        <div className="card" style={{ textAlign: 'center', color: 'var(--wd-ink-muted)', padding: 48 }}>
          正在载入你的维度个人工位与数字档案…
        </div>
      </EmployeeLayout>
    );
  }

  if (!employee) {
    return (
      <EmployeeLayout employee={null} onLogout={onLogout}>
        <div className="alert alert-error">{error || '未找到你的员工档案'}</div>
      </EmployeeLayout>
    );
  }

  const statusMeta = EMPLOYEE_STATUS_META[employee.status];
  const tenureDays = computeTenureDays(employee.hireDate);
  const maskText = (val: number) => (privacyMasked ? '¥ ••••••' : formatYuan(val));

  return (
    <EmployeeLayout employee={employee} onLogout={onLogout}>
      {error ? <div className="alert alert-error">{error}</div> : null}
      {notice ? <div className="alert alert-success">{notice}</div> : null}

      {/* Top Identity Banner + Privacy Shield Toggle */}
      <div className="os-page-head no-print">
        <div style={{ minWidth: 0 }}>
          <h1 tabIndex={-1} className="os-page-title">
            {employee.name} 的维度工位
          </h1>
          <p className="os-page-sub">
            {employee.department} · {employee.jobTitle} · {tenureDays !== null ? `已加入维度第 ${tenureDays} 天` : '入职待激活'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className={`badge-pill ${statusMeta.className}`}>{statusMeta.label}</span>
          <button
            type="button"
            className={`btn btn-sm privacy-toggle-btn${privacyMasked ? ' is-active' : ''}`}
            onClick={() => {
              playClick();
              setPrivacyMasked((v) => !v);
            }}
          >
            {privacyMasked ? <Eye size={14} /> : <EyeOff size={14} />}
            {privacyMasked ? '显示金额' : '隐藏金额'}
          </button>
        </div>
      </div>

      {employee.status === 'pending' ? (
        <div className="alert alert-info">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Clock size={16} />
            你的入职资料已提交，正在等待管理员审核并分配正式工号（WD-XXX）。
          </span>
        </div>
      ) : null}

      {employee.status === 'rejected' ? (
        <div className="alert alert-error">
          入职申请已被退回：{employee.reviewNote || '请联系管理员确认资料。'}
        </div>
      ) : null}

      {/* Scheme P2: First-Person Personal Executive Workstation */}
      <PersonalDeskStage
        employee={employee}
        currentMonthPerformance={currentSummary?.confirmedPerformance ?? 0}
        currentMonthIncome={currentSummary?.totalIncome ?? 0}
        totalPerformance={totals?.totalPerformance ?? 0}
        totalDeals={totals?.totalDeals ?? 0}
        monthlySeries={totals?.monthlySeries ?? []}
        privacyMasked={privacyMasked}
        onDownloadBadge={handleDownloadBadge}
        onDownloadPoster={handleDownloadPoster}
        posterSaving={posterSaving}
      />

      {/* 4 Key Personal Metrics */}
      <div className="kpi-grid me-kpi-grid">
        <SpotlightCard className="kpi-card">
          <div className="kpi-label">本月业绩<TrendingUp size={15} /></div>
          <div className="kpi-value">
            {privacyMasked ? '¥ ••••••' : <OdometerNumber value={currentSummary?.confirmedPerformance ?? 0} formatter={(v) => formatYuan(Math.round(v))} />}
          </div>
          <div className="kpi-foot">已确认 {currentSummary?.dealCount ?? 0} 个项目</div>
        </SpotlightCard>

        <SpotlightCard className="kpi-card">
          <div className="kpi-label">本月预计/实发收入<Wallet size={15} /></div>
          <div className="kpi-value">
            {privacyMasked ? '¥ ••••••' : <OdometerNumber value={currentSummary?.totalIncome ?? 0} formatter={(v) => formatYuan(Math.round(v))} />}
          </div>
          <div className="kpi-foot">{currentSummary?.paidStatus === 'paid' ? '已确认发放' : '待月度结算'}</div>
        </SpotlightCard>

        <SpotlightCard className="kpi-card">
          <div className="kpi-label">累计总业绩<Briefcase size={15} /></div>
          <div className="kpi-value">
            {privacyMasked ? '¥ ••••••' : <OdometerNumber value={totals?.totalPerformance ?? 0} formatter={(v) => formatYuan(Math.round(v))} />}
          </div>
          <div className="kpi-foot">累计成交 {totals?.totalDeals ?? 0} 笔</div>
        </SpotlightCard>

        <SpotlightCard className="kpi-card">
          <div className="kpi-label">累计总收入<Award size={15} /></div>
          <div className="kpi-value">
            {privacyMasked ? '¥ ••••••' : <OdometerNumber value={totals?.totalIncome ?? 0} formatter={(v) => formatYuan(Math.round(v))} />}
          </div>
          <div className="kpi-foot">含底薪 + 提成 + 奖金 - 扣款</div>
        </SpotlightCard>
      </div>

      {/* Interactive Income Spectrum + 6-Month Waveform */}
      <div className="two-col-grid">
        <IncomeSpectrumCard
          summary={currentSummary}
          monthLabel={formatYearMonthLabel(getCurrentYearMonth())}
          privacyMasked={privacyMasked}
        />
        {totals ? (
          <TrendChart
            data={totals.monthlySeries}
            title="个人近 6 个月业绩与收入"
            privacyMasked={privacyMasked}
          />
        ) : null}
      </div>

      {/* Personal Vault Tabs */}
      <div className="card">
        <div className="tab-bar" role="tablist" aria-label="个人数字档案与资产">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'performance'}
            className={`tab-btn${tab === 'performance' ? ' active' : ''}`}
            onClick={() => { playClick(); setTab('performance'); }}
          >
            业绩战绩凭证（{performances.length}）
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'income'}
            className={`tab-btn${tab === 'income' ? ' active' : ''}`}
            onClick={() => { playClick(); setTab('income'); }}
          >
            月度收入账单
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'basic'}
            className={`tab-btn${tab === 'basic' ? ' active' : ''}`}
            onClick={() => { playClick(); setTab('basic'); }}
          >
            个人基本档案
          </button>
        </div>

        {tab === 'performance' ? (
          <div style={{ marginTop: 16 }}>
            {performances.length === 0 ? (
              <div style={{ padding: 28, textAlign: 'center', color: 'var(--wd-ink-muted)', fontSize: 13.5 }}>
                暂未录入项目业绩，成交首笔项目后即可点亮桌面荣誉摆件与战绩凭证。
              </div>
            ) : (
              <div className="deal-voucher-grid">
                {performances.map((p) => {
                  const sm = PERFORMANCE_STATUS_META[p.status];
                  return (
                    <article key={p.id} className="deal-voucher-card">
                      <div className="deal-voucher-head">
                        <span className="os-brand-tag" style={{ color: 'var(--wd-blue)' }}>
                          <Sparkles size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                          {p.category}
                        </span>
                        <span className={`badge-pill ${sm.className}`}>{sm.label}</span>
                      </div>
                      <h2 style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--wd-ink)' }}>{p.projectName}</h2>
                      <div style={{ fontSize: 12.5, color: 'var(--wd-ink-muted)' }}>
                        客户：{p.clientName || '内部合作'} · 成交于 {p.dealDate} · 结算月 {p.settlementMonth}
                      </div>
                      <div className="deal-voucher-metrics">
                        <div>
                          <div className="field-hint">成交额</div>
                          <strong className="tabular-nums" style={{ fontSize: 15 }}>{maskText(p.performanceAmount)}</strong>
                        </div>
                        <div>
                          <div className="field-hint">个人提成（{formatPercent(p.commissionRate)}）</div>
                          <strong className="tabular-nums" style={{ fontSize: 16, color: 'var(--wd-gold)' }}>
                            {maskText(p.commissionAmount)}
                          </strong>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {tab === 'income' ? (
          <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--wd-ink-muted)' }}>选择账期</span>
                <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
              </div>
              {payrollData ? (
                <span className={`badge-pill ${payrollData.summary.paidStatus === 'paid' ? 'badge-active' : 'badge-pending'}`}>
                  {formatYearMonthLabel(payrollData.month)} · {payrollData.summary.paidStatus === 'paid' ? '已发放' : '待月度结算'}
                </span>
              ) : null}
            </div>

            {payrollData ? (
              <>
                <div className="kpi-grid me-kpi-grid">
                  <SpotlightCard className="kpi-card">
                    <div className="kpi-label">月度底薪<span>{payrollData.summary.baseSalarySource === 'settled' ? '已锁定' : '按档案带入'}</span></div>
                    <div className="kpi-value">{maskText(payrollData.summary.baseSalary)}</div>
                  </SpotlightCard>
                  <SpotlightCard className="kpi-card"><div className="kpi-label">项目提成合计</div><div className="kpi-value">{maskText(payrollData.summary.commissionTotal)}</div></SpotlightCard>
                  <SpotlightCard className="kpi-card"><div className="kpi-label">奖金与补贴</div><div className="kpi-value">{maskText(payrollData.summary.bonusTotal)}</div></SpotlightCard>
                  <SpotlightCard className="kpi-card"><div className="kpi-label">当月总收入（扣款后）</div><div className="kpi-value" style={{ color: 'var(--wd-blue)' }}>{maskText(payrollData.summary.totalIncome)}</div></SpotlightCard>
                </div>

                <ResponsiveTable caption={`${formatYearMonthLabel(payrollData.month)} 薪资与补贴明细`} headers={['项目', '类型', '金额', '发放状态', '备注']} empty={payrollData.summary.incomeItems.length === 0 && payrollData.summary.commissionTotal === 0} emptyText="本月暂无额外工资条或项目提成">
                  {payrollData.summary.baseSalarySource === 'projected' ? (
                    <tr>
                      <th>月度底薪（按档案预计）</th>
                      <td data-label="类型">月度底薪</td>
                      <td data-label="金额" className="tabular-nums">{maskText(payrollData.summary.baseSalary)}</td>
                      <td data-label="发放状态"><span className="badge-pill badge-pending">待结算</span></td>
                      <td data-label="备注">月度结算时将正式生成工资条</td>
                    </tr>
                  ) : null}
                  {payrollData.performanceItems.map((p) => (
                    <tr key={`perf-${p.id}`}>
                      <th>项目提成：{p.projectName}</th>
                      <td data-label="类型">项目提成</td>
                      <td data-label="金额" className="tabular-nums">{maskText(p.commissionAmount)}</td>
                      <td data-label="发放状态"><span className="badge-pill badge-active">已确认业绩</span></td>
                      <td data-label="备注">{privacyMasked ? '••••' : `业绩 ${formatYuan(p.performanceAmount)} × ${formatPercent(p.commissionRate)}`}</td>
                    </tr>
                  ))}
                  {payrollData.summary.incomeItems.map((item) => (
                    <tr key={item.id}>
                      <th>{item.title}</th>
                      <td data-label="类型">{INCOME_TYPE_LABEL[item.item_type]}</td>
                      <td data-label="金额" className="tabular-nums">
                        {privacyMasked ? '¥ ••••••' : item.item_type === 'deduction' ? `-${formatYuan(item.amount)}` : formatYuan(item.amount)}
                      </td>
                      <td data-label="发放状态"><span className={`badge-pill ${item.paid_status === 'paid' ? 'badge-active' : 'badge-pending'}`}>{item.paid_status === 'paid' ? '已发放' : '待发放'}</span></td>
                      <td data-label="备注">{item.notes || '—'}</td>
                    </tr>
                  ))}
                </ResponsiveTable>
              </>
            ) : null}
          </div>
        ) : null}

        {tab === 'basic' ? (
          <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <PhotoUpload label="个人照片（更新后实时同步至工位通行证）" currentUrl={employee.photoUrl} fallbackName={employee.name} onSelectFile={handlePhotoUpdate} />
            <div className="form-grid">
              <div><div className="field-hint">工号</div><strong className="mono">{employee.employeeNo || '待审核分配'}</strong></div>
              <div><div className="field-hint">在职状态</div><span className={`badge-pill ${statusMeta.className}`}>{statusMeta.label}</span></div>
              <div><div className="field-hint">姓名 / 性别</div><strong>{employee.name}（{employee.gender}）</strong></div>
              <div><div className="field-hint">出生日期</div><strong>{employee.birthDate || '—'}{employee.age !== null ? `（${employee.age} 岁）` : ''}</strong></div>
              <div><div className="field-hint">电话号</div><strong className="tabular-nums">{employee.phone}</strong></div>
              <div><div className="field-hint">部门 / 岗位</div><strong>{employee.department} · {employee.jobTitle}</strong></div>
              <div><div className="field-hint">最高学历</div><strong>{employee.educationLevel}</strong></div>
              <div><div className="field-hint">学校 / 专业</div><strong>{employee.school} · {employee.major}</strong></div>
              <div><div className="field-hint">入职日期</div><strong className="tabular-nums">{employee.hireDate || '—'}</strong></div>
              <div><div className="field-hint">月度底薪 / 默认提成比例</div><strong className="tabular-nums">{maskText(employee.baseSalary)} · {formatPercent(employee.defaultCommissionRate)}</strong></div>
            </div>
          </div>
        ) : null}
      </div>
    </EmployeeLayout>
  );
}
