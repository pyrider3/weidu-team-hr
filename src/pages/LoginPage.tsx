import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, UserPlus } from 'lucide-react';
import { DimensionLogo } from '../components/DimensionLogo';
import { LanyardBadge3D } from '../components/LanyardBadge3D';
import { LiquidBackdrop } from '../components/LiquidBackdrop';
import { api } from '../lib/api';
import { bindModernFormValidation } from '../lib/formValidation';
import { playClick, playWarp } from '../lib/sound';
import { useMediaQuery } from '../lib/useMediaQuery';
import { navigateWithTransition } from '../lib/viewTransition';
import type { AuthUser, EmployeeProfile } from '../types';

export function LoginPage({
  onLoggedIn
}: {
  onLoggedIn: (user: AuthUser, employee: EmployeeProfile | null) => void;
}) {
  const navigate = useNavigate();
  const isMobile = useMediaQuery('(max-width: 880px)');
  const formRef = useRef<HTMLFormElement>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [inviteCode, setInviteCode] = useState('weidu-welcome');
  const [submitting, setSubmitting] = useState(false);
  const [warping, setWarping] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => bindModernFormValidation(formRef.current), []);

  const demoPass = useMemo<EmployeeProfile>(() => ({
    id: 0,
    employeeNo: 'WD-PASS',
    name: username.trim() || '维度成员',
    gender: '男',
    photoPath: null,
    photoUrl: null,
    phone: 'DIMENSION OS',
    birthDate: '1998-05-01',
    age: 28,
    ageSource: 'manual',
    educationLevel: '硕士',
    school: '维度创新实验室',
    major: 'AI 交付与数字架构',
    department: '技术研发',
    jobTitle: '访问通行凭证',
    hireDate: '2026-01-01',
    status: 'active',
    baseSalary: 0,
    defaultCommissionRate: 0.15,
    inviteId: null,
    reviewNote: null,
    createdAt: '',
    updatedAt: ''
  }), [username]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.login(username.trim(), password);
      setWarping(true);
      playWarp();
      window.setTimeout(() => {
        onLoggedIn(res.user, res.employee);
        navigateWithTransition(
          navigate,
          res.user.role === 'admin' ? '/admin' : '/me',
          { replace: true }
        );
      }, 360);
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
      setSubmitting(false);
    }
  };

  return (
    <div className={`theater-login-page${warping ? ' is-warping' : ''}`}>
      <LiquidBackdrop />

      <div className="theater-login-grid">
        <LanyardBadge3D
          employee={demoPass}
          isTopPerformer={true}
          height={isMobile ? 235 : 500}
          showControls={true}
          allowTierPreview={true}
          subtitleHint={isMobile ? '按住拖拽' : '按住拖拽甩动 · 松手回旋'}
        />

        <div className="glass-auth-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <DimensionLogo size={40} />
            <div>
              <h1 style={{ fontSize: 19, fontWeight: 700, color: '#ffffff' }}>维度团队 · DIMENSION OS</h1>
              <p style={{ fontSize: 12, color: '#94a3b8' }}>员工入职 · 个人空间 · 绩效结算</p>
            </div>
          </div>

          {error ? <div className="alert alert-error">{error}</div> : null}

          <form ref={formRef} onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field">
              <label htmlFor="login-username">手机号 / 管理员账号</label>
              <span id="login-username-hint" className="field-hint">
                员工输入 11 位手机号，管理员输入 admin
              </span>
              <input
                id="login-username"
                name="username"
                type="text"
                className="input"
                required
                autoComplete="username"
                spellCheck={false}
                autoCapitalize="none"
                enterKeyHint="next"
                aria-describedby="login-username-hint"
                data-error="login-username-error"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              <div id="login-username-error" className="error-msg">请输入手机号或管理员账号。</div>
            </div>

            <div className="field">
              <label htmlFor="login-password">登录密码</label>
              <div className="password-wrap">
                <input
                  id="login-password"
                  name="password"
                  type={showPwd ? 'text' : 'password'}
                  className="input"
                  required
                  autoComplete="current-password"
                  enterKeyHint="done"
                  data-error="login-password-error"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button type="button" className="password-toggle" onClick={() => { playClick(); setShowPwd((v) => !v); }}>
                  {showPwd ? '隐藏' : '显示'}
                </button>
              </div>
              <div id="login-password-error" className="error-msg">请输入登录密码。</div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%' }}>
              {warping ? '正在进入 DIMENSION OS…' : submitting ? '验证中…' : '进入系统'}
              <ArrowRight size={15} />
            </button>
          </form>

          <div style={{ borderTop: '1px solid rgb(255 255 255 / 0.1)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: '#e2e8f0' }}>新成员自助入职</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input type="text" className="input" aria-label="入职邀请码" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} placeholder="邀请码" />
              <Link to={`/onboard/${encodeURIComponent(inviteCode.trim() || 'weidu-welcome')}`} className="btn btn-secondary" onClick={() => playClick()}>
                <UserPlus size={15} />去填表
              </Link>
            </div>
            <div style={{ fontSize: 11.5, color: '#7e879c', lineHeight: 1.5 }}>
              体验账号：<code>admin</code> / <code>Weidu@2026</code> · 员工 <code>13800138001</code> / <code>Weidu123!</code>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
