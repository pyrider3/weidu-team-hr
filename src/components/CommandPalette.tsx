import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download, LayoutDashboard, Moon, Search, Sun, TrendingUp,
  UserCheck, Users, Volume2, VolumeX, Wallet
} from 'lucide-react';
import { api } from '../lib/api';
import { withBase } from '../lib/basePath';
import { getCurrentYearMonth } from '../lib/dates';
import { playClick, playTick } from '../lib/sound';
import { navigateWithTransition } from '../lib/viewTransition';
import type { AdminEmployeeRow, AuthUser } from '../types';

interface CommandItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  keywords: string;
  icon: typeof Search;
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  user,
  theme,
  onToggleTheme,
  soundEnabled,
  onToggleSound
}: {
  open: boolean;
  onClose: () => void;
  user: AuthUser | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
}) {
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [employees, setEmployees] = useState<AdminEmployeeRow[]>([]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setQuery('');
      setActiveIdx(0);
      dialog.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
      if (user?.role === 'admin') {
        api.listEmployees().then((res) => setEmployees(res.employees)).catch(() => {});
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, user?.role]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCloseEvt = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', onCloseEvt);
    return () => dialog.removeEventListener('close', onCloseEvt);
  }, [onClose]);

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [];

    if (user?.role === 'admin') {
      list.push(
        {
          id: 'nav-dashboard',
          group: '工作台',
          title: '团队总览 & 维度总部',
          subtitle: '查看实景办公楼、成员工位与 KPI',
          keywords: '总览 首页 办公室 3d dashboard home',
          icon: LayoutDashboard,
          action: () => navigateWithTransition(navigate, '/admin')
        },
        {
          id: 'nav-onboarding',
          group: '工作台',
          title: '入职审核与邀请链接',
          subtitle: '审批新员工、铸造工号、复制入职通道',
          keywords: '入职 审核 工号 邀请 onboarding',
          icon: UserCheck,
          action: () => navigateWithTransition(navigate, '/admin/onboarding')
        },
        {
          id: 'nav-employees',
          group: '工作台',
          title: '员工名录与档案管理',
          subtitle: '搜索团队花名册或直接新建员工',
          keywords: '员工 名录 花名册 档案 employees',
          icon: Users,
          action: () => navigateWithTransition(navigate, '/admin/employees')
        },
        {
          id: 'nav-perf',
          group: '工作台',
          title: '项目业绩台账（录业绩）',
          subtitle: '录入新项目成交额并自动计算提成',
          keywords: '业绩 项目 提成 录入 performance',
          icon: TrendingUp,
          action: () => navigateWithTransition(navigate, '/admin/performance')
        },
        {
          id: 'nav-payroll',
          group: '工作台',
          title: '月度收入与薪资结算',
          subtitle: '核算全员底薪/提成/奖金、标记发放',
          keywords: '薪资 工资 收入 结算 payroll',
          icon: Wallet,
          action: () => navigateWithTransition(navigate, '/admin/payroll')
        },
        {
          id: 'export-csv',
          group: '快捷动作',
          title: `导出 ${getCurrentYearMonth()} 薪资 CSV`,
          subtitle: '立即下载带 UTF-8 BOM 的 Excel 表格',
          keywords: '导出 csv excel 工资表 export',
          icon: Download,
          action: () => {
            window.location.href = withBase(`/api/admin/payroll/export?month=${encodeURIComponent(getCurrentYearMonth())}`);
          }
        }
      );

      for (const emp of employees) {
        list.push({
          id: `emp-${emp.id}`,
          group: '直达档案',
          title: `${emp.name}${emp.employeeNo ? ` (${emp.employeeNo})` : ''}`,
          subtitle: `${emp.department} · ${emp.jobTitle} · ${emp.phone}`,
          keywords: `${emp.name} ${emp.employeeNo || ''} ${emp.phone} ${emp.department} ${emp.jobTitle}`,
          icon: Users,
          action: () => navigateWithTransition(navigate, `/admin/employees/${emp.id}`)
        });
      }
    } else if (user) {
      list.push({
        id: 'nav-me',
        group: '个人空间',
        title: '我的个人工位与档案',
        subtitle: '查看个人工位、业绩凭证与月度收入账单',
        keywords: '个人 档案 工牌 业绩 收入 me',
        icon: Users,
        action: () => navigateWithTransition(navigate, '/me')
      });
    }

    list.push(
      {
        id: 'toggle-theme',
        group: '系统偏好',
        title: theme === 'dark' ? '切换为「高净白画廊」日间主题' : '切换为「暗夜光学」深色主题',
        subtitle: '全站实时切换 Linear 级暗/亮光学界面',
        keywords: '主题 暗黑 亮色 日间 夜间 模式 theme dark light',
        icon: theme === 'dark' ? Sun : Moon,
        action: onToggleTheme
      },
      {
        id: 'toggle-sound',
        group: '系统偏好',
        title: soundEnabled ? '关闭 Web Audio 机械微音效' : '开启 Web Audio 机械微音效',
        subtitle: '控制界面点击、翻转、铸造与跃迁微音效',
        keywords: '音效 声音 静音 sound audio',
        icon: soundEnabled ? VolumeX : Volume2,
        action: onToggleSound
      }
    );

    return list;
  }, [user, employees, theme, soundEnabled, navigate, onToggleTheme, onToggleSound]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 10);
    return items.filter((it) => `${it.title} ${it.subtitle} ${it.keywords}`.toLowerCase().includes(q)).slice(0, 10);
  }, [items, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const runItem = (item: CommandItem | undefined) => {
    if (!item) return;
    playClick();
    onClose();
    item.action();
  };

  return (
    <dialog ref={dialogRef} className="wd-dialog cmd-dialog" aria-label="维度全局指令面板" {...({ closedby: 'any' } as Record<string, string>)}>
      <div className="cmd-search-bar">
        <Search size={17} style={{ color: 'var(--wd-ink-muted)', flexShrink: 0 }} />
        <input
          ref={inputRef}
          type="search"
          className="cmd-input"
          placeholder="搜索员工姓名 / 工号，或输入指令（如：业绩、导出、主题、音效）…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              playTick();
              setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              playTick();
              setActiveIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              runItem(filtered[activeIdx]);
            }
          }}
        />
        <kbd className="cmd-kbd">ESC</kbd>
      </div>

      <div className="cmd-list" role="listbox" aria-label="匹配指令">
        {filtered.length === 0 ? (
          <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--wd-ink-muted)', fontSize: 13 }}>
            未找到匹配「{query}」的成员或指令
          </div>
        ) : (
          filtered.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === activeIdx;
            return (
              <button key={item.id} type="button" role="option" aria-selected={active} className={`cmd-item${active ? ' is-active' : ''}`} onMouseEnter={() => setActiveIdx(idx)} onClick={() => runItem(item)}>
                <span className="cmd-item-icon"><Icon size={16} /></span>
                <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                  <strong style={{ display: 'block', fontSize: 13.5 }}>{item.title}</strong>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--wd-ink-muted)' }}>{item.subtitle}</span>
                </span>
                <span className="cmd-item-group">{item.group}</span>
              </button>
            );
          })
        )}
      </div>
    </dialog>
  );
}
