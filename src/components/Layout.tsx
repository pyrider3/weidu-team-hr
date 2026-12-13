import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Command, KeyRound, LayoutDashboard, LogOut, Menu,
  Moon, Sun, TrendingUp, UserCheck, Users, Volume2, VolumeX, Wallet
} from 'lucide-react';
import { api } from '../lib/api';
import { playClick } from '../lib/sound';
import { useUi } from '../lib/uiContext';
import { navigateWithTransition } from '../lib/viewTransition';
import type { AuthUser, EmployeeProfile } from '../types';
import { DimensionLogo } from './DimensionLogo';
import { ModalDialog } from './ModalDialog';

function PasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setDone(true);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog open={open} onClose={onClose} title="修改登录密码">
      {done ? (
        <div className="alert alert-success">
          密码已更新，其他设备会话已自动失效。
          <button type="button" className="btn btn-primary btn-sm" onClick={() => { setDone(false); onClose(); }}>
            完成
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error ? <div className="alert alert-error">{error}</div> : null}
          <div className="field">
            <label htmlFor="pwd-current">当前密码</label>
            <input id="pwd-current" type="password" className="input" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="pwd-new">新密码（至少 6 位）</label>
            <input id="pwd-new" type="password" className="input" required minLength={6} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>取消</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? '保存中…' : '确认修改'}</button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

function MobileAccountSheet({
  open,
  onClose,
  displayName,
  subtitle,
  onOpenPassword,
  onLogout
}: {
  open: boolean;
  onClose: () => void;
  displayName: string;
  subtitle?: string;
  onOpenPassword: () => void;
  onLogout: () => void;
}) {
  const { theme, toggleTheme, soundEnabled, toggleSound, openCommandPalette } = useUi();

  return (
    <ModalDialog open={open} onClose={onClose} title={`${displayName}${subtitle ? ` · ${subtitle}` : ''}`} sheetMobile>
      <div className="mobile-sheet-list">
        <button
          type="button"
          className="btn btn-secondary mobile-sheet-item"
          onClick={() => {
            playClick();
            onClose();
            openCommandPalette();
          }}
        >
          <Command size={16} />
          打开全局指令台
        </button>

        <button
          type="button"
          className="btn btn-secondary mobile-sheet-item"
          onClick={() => {
            playClick();
            toggleTheme();
          }}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          {theme === 'dark' ? '切换高净白日间模式' : '切换暗夜光学模式'}
        </button>

        <button
          type="button"
          className="btn btn-secondary mobile-sheet-item"
          onClick={toggleSound}
        >
          {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          {soundEnabled ? '关闭交互微音效' : '开启交互微音效'}
        </button>

        <button
          type="button"
          className="btn btn-secondary mobile-sheet-item"
          onClick={() => {
            playClick();
            onClose();
            onOpenPassword();
          }}
        >
          <KeyRound size={16} />
          修改登录密码
        </button>

        <button
          type="button"
          className="btn btn-danger mobile-sheet-item"
          onClick={() => {
            onClose();
            onLogout();
          }}
        >
          <LogOut size={16} />
          退出登录
        </button>
      </div>
    </ModalDialog>
  );
}

function GlobalToolbarControls() {
  const { theme, toggleTheme, soundEnabled, toggleSound, openCommandPalette } = useUi();

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <button type="button" className="cmd-trigger-btn" onClick={() => { playClick(); openCommandPalette(); }} aria-label="打开全局指令面板">
        <Command size={13} />
        <span className="cmd-label-text">指令台</span>
        <kbd className="cmd-kbd">⌘K</kbd>
      </button>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={() => { playClick(); toggleTheme(); }}
        aria-label={theme === 'dark' ? '切换为高净白日间模式' : '切换为暗夜光学模式'}
        title={theme === 'dark' ? '切换为高净白日间模式' : '切换为暗夜光学模式'}
      >
        {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
      </button>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={toggleSound}
        aria-label={soundEnabled ? '关闭机械微音效' : '开启机械微音效'}
        title={soundEnabled ? '关闭机械微音效' : '开启机械微音效'}
      >
        {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
      </button>
    </div>
  );
}

export function AdminLayout({
  user,
  pendingCount = 0,
  title,
  subtitle,
  actions,
  onLogout,
  children
}: {
  user: AuthUser;
  pendingCount?: number;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  onLogout: () => void;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const { openCommandPalette } = useUi();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);

  const navItems = [
    { to: '/admin', label: '总览', icon: LayoutDashboard, end: true },
    { to: '/admin/onboarding', label: '入职', icon: UserCheck, badge: pendingCount > 0 ? pendingCount : undefined },
    { to: '/admin/employees', label: '成员', icon: Users },
    { to: '/admin/performance', label: '业绩', icon: TrendingUp },
    { to: '/admin/payroll', label: '薪资', icon: Wallet }
  ];

  return (
    <div className="os-shell has-mobile-tabbar">
      <header className="os-header no-print">
        <div className="os-header-left">
          <Link
            to="/admin"
            className="os-brand"
            onClick={(e) => {
              e.preventDefault();
              playClick();
              navigateWithTransition(navigate, '/admin');
            }}
          >
            <DimensionLogo size={26} />
            <span className="os-brand-name">维度</span>
            <span className="os-brand-tag">OS</span>
          </Link>

          <nav className="os-nav-pills" aria-label="主导航">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={(e) => {
                    e.preventDefault();
                    playClick();
                    navigateWithTransition(navigate, item.to);
                  }}
                  className={({ isActive }) => `os-nav-pill${isActive ? ' active' : ''}`}
                >
                  <Icon size={14} />
                  {item.label}
                  {item.badge ? <span className="os-pill-count">{item.badge}</span> : null}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="os-header-right">
          <div className="os-desktop-controls">
            <GlobalToolbarControls />
            <span className="os-brand-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              {user.username}
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPwdOpen(true)} title="修改密码" aria-label="修改密码">
              <KeyRound size={14} />
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onLogout} title="退出登录" aria-label="退出登录">
              <LogOut size={14} />
            </button>
          </div>

          <div className="os-mobile-controls">
            <button type="button" className="btn btn-secondary btn-icon-mobile" aria-label="打开全局指令面板" onClick={() => { playClick(); openCommandPalette(); }}>
              <Command size={16} />
            </button>
            <button type="button" className="btn btn-secondary btn-pill-mobile" aria-label="账号与设置菜单" onClick={() => { playClick(); setSheetOpen(true); }}>
              <span>{user.username}</span>
              <Menu size={15} />
            </button>
          </div>
        </div>
      </header>

      <main className="os-main">
        <div className="os-page-head no-print">
          <div style={{ minWidth: 0 }}>
            <h1 tabIndex={-1} className="os-page-title">{title}</h1>
            {subtitle ? <p className="os-page-sub">{subtitle}</p> : null}
          </div>
          {actions ? <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', maxWidth: '100%' }}>{actions}</div> : null}
        </div>
        {children}
      </main>

      {/* Fixed iOS Frosted-Glass Bottom TabBar on Mobile */}
      <nav className="os-mobile-tabbar no-print" aria-label="移动端底部导航">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={(e) => {
                e.preventDefault();
                playClick();
                navigateWithTransition(navigate, item.to);
              }}
              className={({ isActive }) => `os-tabbar-item${isActive ? ' active' : ''}`}
            >
              <span className="os-tabbar-icon">
                <Icon size={18} />
                {item.badge ? <span className="os-tabbar-badge">{item.badge}</span> : null}
              </span>
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <MobileAccountSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        displayName={user.username}
        subtitle="管理员"
        onOpenPassword={() => setPwdOpen(true)}
        onLogout={onLogout}
      />
      <PasswordDialog open={pwdOpen} onClose={() => setPwdOpen(false)} />
    </div>
  );
}

export function EmployeeLayout({
  employee,
  onLogout,
  children
}: {
  employee: EmployeeProfile | null;
  onLogout: () => void;
  children: ReactNode;
}) {
  const { openCommandPalette } = useUi();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);

  return (
    <div className="os-shell">
      <header className="os-header no-print">
        <div className="os-header-left">
          <Link to="/me" className="os-brand">
            <DimensionLogo size={26} />
            <span className="os-brand-name">维度 · 个人空间</span>
            {employee?.employeeNo ? <span className="os-brand-tag">{employee.employeeNo}</span> : null}
          </Link>
        </div>

        <div className="os-header-right">
          <div className="os-desktop-controls">
            <GlobalToolbarControls />
            {employee ? (
              <span className="badge-pill badge-gold">{employee.name}</span>
            ) : null}
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPwdOpen(true)}>
              <KeyRound size={14} />改密
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onLogout}>
              <LogOut size={14} />退出
            </button>
          </div>

          <div className="os-mobile-controls">
            <button type="button" className="btn btn-secondary btn-icon-mobile" aria-label="打开全局指令面板" onClick={() => { playClick(); openCommandPalette(); }}>
              <Command size={16} />
            </button>
            <button type="button" className="btn btn-secondary btn-pill-mobile" aria-label="个人账号菜单" onClick={() => { playClick(); setSheetOpen(true); }}>
              <span>{employee?.name || '我的'}</span>
              <Menu size={15} />
            </button>
          </div>
        </div>
      </header>

      <main className="os-main" style={{ maxWidth: 1240 }}>{children}</main>

      <MobileAccountSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        displayName={employee?.name || '维度成员'}
        subtitle={employee?.employeeNo || '待审核'}
        onOpenPassword={() => setPwdOpen(true)}
        onLogout={onLogout}
      />
      <PasswordDialog open={pwdOpen} onClose={() => setPwdOpen(false)} />
    </div>
  );
}
