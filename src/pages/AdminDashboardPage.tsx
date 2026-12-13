import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, TrendingUp, UserCheck, Users, Wallet } from 'lucide-react';
import { AdminLayout } from '../components/Layout';
import { MonthPicker } from '../components/MonthPicker';
import { OdometerNumber } from '../components/OdometerNumber';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { SpotlightCard } from '../components/SpotlightCard';
import { ThreeDimensionHQ } from '../components/ThreeDimensionHQ';
import { TrendChart } from '../components/TrendChart';
import { api } from '../lib/api';
import { formatYearMonthLabel, getCurrentYearMonth } from '../lib/dates';
import { formatYuan, PERFORMANCE_STATUS_META } from '../lib/format';
import { playClick } from '../lib/sound';
import { navigateWithTransition } from '../lib/viewTransition';
import type { AdminDashboardResponse, AuthUser } from '../types';

export function AdminDashboardPage({
  user,
  onLogout
}: {
  user: AuthUser;
  onLogout: () => void;
}) {
  const navigate = useNavigate();
  const [month, setMonth] = useState(getCurrentYearMonth());
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    api.getDashboard(month)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : '加载总览失败'))
      .finally(() => setLoading(false));
  }, [month]);

  return (
    <AdminLayout
      user={user}
      pendingCount={data?.stats.pendingCount ?? 0}
      title="DIMENSION HQ · 团队空间总览"
      subtitle="可拖拽俯瞰维度总部 · 点击工位推进镜头"
      onLogout={onLogout}
      actions={
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <MonthPicker value={month} onChange={setMonth} />
          <Link
            to="/admin/performance"
            className="btn btn-primary btn-sm"
            onClick={(e) => {
              e.preventDefault();
              playClick();
              navigateWithTransition(navigate, '/admin/performance');
            }}
          >
            录入业绩
          </Link>
        </div>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      {loading && !data ? (
        <div className="card" style={{ textAlign: 'center', color: 'var(--wd-ink-muted)', padding: 48 }}>
          正在载入维度总部空间…
        </div>
      ) : null}

      {data ? (
        <>
          <ThreeDimensionHQ
            rankings={data.rankings}
            pendingApplicants={data.pendingApplicants || []}
            monthLabel={formatYearMonthLabel(data.month)}
            onSelectEmployee={(id) => navigateWithTransition(navigate, `/admin/employees/${id}`)}
            onGoOnboarding={() => navigateWithTransition(navigate, '/admin/onboarding')}
          />

          {data.stats.pendingCount > 0 ? (
            <div className="alert alert-info">
              <span>当前有 <strong>{data.stats.pendingCount}</strong> 位新成员已提交入职资料，等待审核并铸造 WD 工号。</span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => { playClick(); navigateWithTransition(navigate, '/admin/onboarding'); }}>
                立即审核铸号<ArrowRight size={14} />
              </button>
            </div>
          ) : null}

          <div className="kpi-grid">
            <SpotlightCard className="kpi-card">
              <div className="kpi-label">在职团队规模<Users size={15} /></div>
              <div className="kpi-value"><OdometerNumber value={data.stats.onboardCount} formatter={(v) => `${Math.round(v)} 人`} /></div>
              <div className="kpi-foot">正式 {data.stats.activeCount} 人 · 试用 {data.stats.probationCount} 人</div>
            </SpotlightCard>

            <SpotlightCard className="kpi-card">
              <div className="kpi-label">待审核入职申请<UserCheck size={15} /></div>
              <div className="kpi-value"><OdometerNumber value={data.stats.pendingCount} formatter={(v) => `${Math.round(v)} 位`} /></div>
              <div className="kpi-foot"><Link to="/admin/onboarding" style={{ color: 'var(--wd-blue)', fontWeight: 600 }}>管理入职邀请链接 →</Link></div>
            </SpotlightCard>

            <SpotlightCard className="kpi-card">
              <div className="kpi-label">{formatYearMonthLabel(data.month)} 团队业绩<TrendingUp size={15} /></div>
              <div className="kpi-value"><OdometerNumber value={data.stats.monthPerformanceTotal} formatter={(v) => formatYuan(Math.round(v))} /></div>
              <div className="kpi-foot">仅统计已确认成交项目</div>
            </SpotlightCard>

            <SpotlightCard className="kpi-card">
              <div className="kpi-label">{formatYearMonthLabel(data.month)} 应发/实发薪资<Wallet size={15} /></div>
              <div className="kpi-value"><OdometerNumber value={data.stats.monthPayrollTotal} formatter={(v) => formatYuan(Math.round(v))} /></div>
              <div className="kpi-foot">待结算 {data.stats.unsettledCount} 人</div>
            </SpotlightCard>
          </div>

          <div className="two-col-grid">
            <TrendChart data={data.monthlyTrend} title="团队近 6 个月业绩与人力支出趋势" incomeLabel="人力支出" />

            <SpotlightCard className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">{formatYearMonthLabel(data.month)} 员工业绩排行</div>
                  <div className="card-subtitle">第一名自动解锁「星曜全息黑金」通行证</div>
                </div>
                <Link to="/admin/payroll" className="btn btn-secondary btn-sm">月度结算</Link>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {data.rankings.length === 0 ? (
                  <p style={{ color: 'var(--wd-ink-muted)', fontSize: 13 }}>本月暂无在职成员记录</p>
                ) : (
                  data.rankings.map((item, idx) => (
                    <Link
                      key={item.employee.id}
                      to={`/admin/employees/${item.employee.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        playClick();
                        navigateWithTransition(navigate, `/admin/employees/${item.employee.id}`);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: '10px 12px',
                        borderRadius: 12,
                        border: '1px solid var(--wd-border)',
                        background: idx === 0 ? 'var(--wd-gold-soft)' : 'var(--wd-surface-subtle)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <span
                          className="mono"
                          style={{
                            width: 24, height: 24, borderRadius: 7, display: 'grid', placeItems: 'center',
                            fontSize: 12, fontWeight: 700,
                            background: idx === 0 ? '#c59a3a' : 'var(--wd-border)',
                            color: idx === 0 ? '#06070a' : 'var(--wd-ink)'
                          }}
                        >
                          {idx + 1}
                        </span>
                        {item.employee.photoUrl ? <img src={item.employee.photoUrl} alt="" className="avatar-sm" /> : null}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>
                            {item.employee.name}{' '}
                            <span className="mono" style={{ fontSize: 12, color: 'var(--wd-ink-muted)' }}>{item.employee.employeeNo}</span>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--wd-ink-muted)' }}>{item.dealCount} 单 · 收入 {formatYuan(item.totalIncome)}</div>
                        </div>
                      </div>
                      <strong className="tabular-nums" style={{ fontSize: 14 }}>{formatYuan(item.confirmedPerformance)}</strong>
                    </Link>
                  ))
                )}
              </div>
            </SpotlightCard>
          </div>

          <ResponsiveTable caption="近期项目业绩动态" headers={['项目名称', '负责人', '维度业务线', '成交日期', '业绩金额', '提成金额', '状态']} empty={data.recentDeals.length === 0}>
            {data.recentDeals.map((d) => {
              const sm = PERFORMANCE_STATUS_META[d.status];
              return (
                <tr key={d.id}>
                  <th>{d.projectName}</th>
                  <td data-label="负责人">
                    <Link to={`/admin/employees/${d.employeeId}`} style={{ color: 'var(--wd-blue)', fontWeight: 600 }} onClick={(e) => { e.preventDefault(); playClick(); navigateWithTransition(navigate, `/admin/employees/${d.employeeId}`); }}>
                      {d.employeeName}（{d.employeeNo || '待定'}）
                    </Link>
                  </td>
                  <td data-label="维度业务线">{d.category}</td>
                  <td data-label="成交日期" className="tabular-nums">{d.dealDate}</td>
                  <td data-label="业绩金额" className="tabular-nums">{formatYuan(d.performanceAmount)}</td>
                  <td data-label="提成金额" className="tabular-nums">{formatYuan(d.commissionAmount)}</td>
                  <td data-label="状态"><span className={`badge-pill ${sm.className}`}>{sm.label}</span></td>
                </tr>
              );
            })}
          </ResponsiveTable>
        </>
      ) : null}
    </AdminLayout>
  );
}
