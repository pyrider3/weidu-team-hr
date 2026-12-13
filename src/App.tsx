import { useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CommandPalette } from './components/CommandPalette';
import { ParticleBurst } from './components/ParticleBurst';
import { api } from './lib/api';
import { APP_BASE } from './lib/basePath';
import { isSoundEnabled, playClick, setSoundEnabled } from './lib/sound';
import { UiContext } from './lib/uiContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminEmployeeDetailPage } from './pages/AdminEmployeeDetailPage';
import { AdminEmployeesPage } from './pages/AdminEmployeesPage';
import { AdminOnboardingPage } from './pages/AdminOnboardingPage';
import { AdminPayrollPage } from './pages/AdminPayrollPage';
import { AdminPerformancePage } from './pages/AdminPerformancePage';
import { EmployeeHomePage } from './pages/EmployeeHomePage';
import { LoginPage } from './pages/LoginPage';
import { OnboardPage } from './pages/OnboardPage';
import type { AuthUser, EmployeeProfile } from './types';

function AppRoutes({
  user,
  onLoggedIn,
  onLogout
}: {
  user: AuthUser | null;
  onLoggedIn: (user: AuthUser, employee: EmployeeProfile | null) => void;
  onLogout: () => void;
}) {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          user ? (
            <Navigate to={user.role === 'admin' ? '/admin' : '/me'} replace />
          ) : (
            <LoginPage onLoggedIn={onLoggedIn} />
          )
        }
      />

      <Route path="/onboard" element={<Navigate to="/onboard/weidu-welcome" replace />} />
      <Route path="/onboard/:token" element={<OnboardPage onLoggedIn={onLoggedIn} />} />

      <Route
        path="/me"
        element={
          !user ? (
            <Navigate to="/login" replace />
          ) : user.role === 'admin' && !user.employeeId ? (
            <Navigate to="/admin" replace />
          ) : (
            <EmployeeHomePage onLogout={onLogout} />
          )
        }
      />

      <Route
        path="/admin"
        element={
          !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'admin' ? (
            <Navigate to="/me" replace />
          ) : (
            <AdminDashboardPage user={user} onLogout={onLogout} />
          )
        }
      />

      <Route
        path="/admin/onboarding"
        element={
          !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'admin' ? (
            <Navigate to="/me" replace />
          ) : (
            <AdminOnboardingPage user={user} onLogout={onLogout} />
          )
        }
      />

      <Route
        path="/admin/employees"
        element={
          !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'admin' ? (
            <Navigate to="/me" replace />
          ) : (
            <AdminEmployeesPage user={user} onLogout={onLogout} />
          )
        }
      />

      <Route
        path="/admin/employees/:id"
        element={
          !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'admin' ? (
            <Navigate to="/me" replace />
          ) : (
            <AdminEmployeeDetailPage user={user} onLogout={onLogout} />
          )
        }
      />

      <Route
        path="/admin/performance"
        element={
          !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'admin' ? (
            <Navigate to="/me" replace />
          ) : (
            <AdminPerformancePage user={user} onLogout={onLogout} />
          )
        }
      />

      <Route
        path="/admin/payroll"
        element={
          !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'admin' ? (
            <Navigate to="/me" replace />
          ) : (
            <AdminPayrollPage user={user} onLogout={onLogout} />
          )
        }
      />

      <Route
        path="*"
        element={
          <Navigate to={!user ? '/login' : user.role === 'admin' ? '/admin' : '/me'} replace />
        }
      />
    </Routes>
  );
}

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [, setEmployee] = useState<EmployeeProfile | null>(null);
  const [booting, setBooting] = useState(true);
  const [cmdOpen, setCmdOpen] = useState(false);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined' && window.localStorage.getItem('weidu_theme_v2') === 'light') {
      return 'light';
    }
    return 'dark';
  });

  const [soundEnabled, setSoundState] = useState<boolean>(() => isSoundEnabled());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('weidu_theme_v2', theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        playClick();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    api.me()
      .then((res) => {
        setUser(res.user);
        setEmployee(res.employee);
      })
      .catch(() => {
        setUser(null);
        setEmployee(null);
      })
      .finally(() => setBooting(false));
  }, []);

  const handleLoggedIn = (nextUser: AuthUser, nextEmp: EmployeeProfile | null) => {
    setUser(nextUser);
    setEmployee(nextEmp);
  };

  const handleLogout = async () => {
    playClick();
    try {
      await api.logout();
    } catch {
      // Ignore logout error
    }
    setUser(null);
    setEmployee(null);
  };

  const uiValue = useMemo(
    () => ({
      theme,
      toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
      soundEnabled,
      toggleSound: () => {
        const next = !soundEnabled;
        setSoundEnabled(next);
        setSoundState(next);
        if (next) playClick();
      },
      openCommandPalette: () => setCmdOpen(true)
    }),
    [theme, soundEnabled]
  );

  if (booting) {
    return (
      <div className="theater-login-page">
        <div className="glass-auth-card" style={{ textAlign: 'center', color: '#94a3b8' }}>
          正在接入 DIMENSION OS…
        </div>
      </div>
    );
  }

  return (
    <UiContext.Provider value={uiValue}>
      <BrowserRouter basename={APP_BASE || undefined}>
        <ParticleBurst />
        <AppRoutes user={user} onLoggedIn={handleLoggedIn} onLogout={handleLogout} />
        <CommandPalette
          open={cmdOpen}
          onClose={() => setCmdOpen(false)}
          user={user}
          theme={theme}
          onToggleTheme={uiValue.toggleTheme}
          soundEnabled={soundEnabled}
          onToggleSound={uiValue.toggleSound}
        />
      </BrowserRouter>
    </UiContext.Provider>
  );
}
export default App;
