import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Building2, Camera, Download, Eye, Layers, LogIn, RotateCw, Sparkles, Zap
} from 'lucide-react';
import { CustomSelect } from '../components/CustomSelect';
import { DimensionLogo } from '../components/DimensionLogo';
import {
  OnboardHQStage,
  type OnboardCameraMode,
  type OnboardMobileView,
  type OnboardStagePhase
} from '../components/OnboardHQStage';
import { triggerParticleBurst } from '../components/ParticleBurst';
import { PhotoUpload } from '../components/PhotoUpload';
import { api } from '../lib/api';
import { generateWelcomePosterDataUrl, TIER_LABEL, type BadgeTier } from '../lib/badgeCanvas';
import { computeAgeFromBirthDate, getTodayPlainDate } from '../lib/dates';
import { EDUCATION_LEVELS } from '../lib/format';
import { bindModernFormValidation } from '../lib/formValidation';
import { playArrivalDrop, playClick, playFlip, playLaserEtch, startChargeHum } from '../lib/sound';
import { useMediaQuery } from '../lib/useMediaQuery';
import { navigateWithTransition } from '../lib/viewTransition';
import type { AuthUser, EmployeeProfile, InviteLink } from '../types';

const GENDER_OPTIONS = [
  { value: '男', label: '男' },
  { value: '女', label: '女' },
  { value: '其他', label: '其他' }
];

const EDUCATION_OPTIONS = EDUCATION_LEVELS.map((lv) => ({ value: lv, label: lv }));

export function OnboardPage({
  onLoggedIn
}: {
  onLoggedIn: (user: AuthUser, employee: EmployeeProfile | null) => void;
}) {
  const { token = 'weidu-welcome' } = useParams();
  const navigate = useNavigate();
  const isMobile = useMediaQuery('(max-width: 980px)');
  const formRef = useRef<HTMLFormElement>(null);

  const [invite, setInvite] = useState<InviteLink | null>(null);
  const [teamCount, setTeamCount] = useState<number>(0);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [gender, setGender] = useState<'男' | '女' | '其他'>('男');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [educationLevel, setEducationLevel] = useState<string>('本科');
  const [school, setSchool] = useState('');
  const [major, setMajor] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);

  // Mobile M1 Wizard State
  const [mobileView, setMobileView] = useState<'intro' | 'sheet'>('intro');
  const [mobileStep, setMobileStep] = useState<0 | 1 | 2>(0);
  const [inputFocused, setInputFocused] = useState(false);

  // Stage & Ceremony State
  const [etchTrigger, setEtchTrigger] = useState(0);
  const [flipTrigger, setFlipTrigger] = useState(0);
  const [cameraMode, setCameraMode] = useState<OnboardCameraMode>('lobby');
  const [tierOverride, setTierOverride] = useState<BadgeTier | null>(null);
  const [phase, setPhase] = useState<OnboardStagePhase>('editing');
  const [chargeProgress, setChargeProgress] = useState(0);
  const [showDiveFlash, setShowDiveFlash] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [joinedResult, setJoinedResult] = useState<{
    user: AuthUser;
    employee: EmployeeProfile;
    memberOrder: number;
  } | null>(null);
  const [posterSaving, setPosterSaving] = useState(false);
  const [posterSavedHint, setPosterSavedHint] = useState(false);

  const lastSoundAtRef = useRef(0);
  const submittedLockRef = useRef(false);
  const chargeCancelRef = useRef<(() => void) | null>(null);
  const blurTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    api.getInvite(token)
      .then((res) => {
        if (cancelled) return;
        setInvite(res.invite);
        setTeamCount(res.teamCount ?? 0);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : '邀请链接无效');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [token]);

  useEffect(() => {
    if (!loading && invite) return bindModernFormValidation(formRef.current);
    return undefined;
  }, [loading, invite, isMobile, mobileView, mobileStep]);

  useEffect(() => {
    return () => {
      chargeCancelRef.current?.();
      if (blurTimerRef.current) window.clearTimeout(blurTimerRef.current);
    };
  }, []);

  const computedAge = computeAgeFromBirthDate(birthDate);

  const triggerEtch = () => {
    setEtchTrigger((k) => k + 1);
    const now = performance.now();
    if (now - lastSoundAtRef.current > 220) {
      lastSoundAtRef.current = now;
      playLaserEtch();
    }
  };

  const completionPct = useMemo(() => {
    const checks = [
      Boolean(name.trim()),
      /^1[3-9]\d{9}$/.test(phone.trim()),
      Boolean(birthDate),
      Boolean(school.trim()),
      Boolean(major.trim()),
      password.length >= 6,
      Boolean(photoFile)
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [name, phone, birthDate, school, major, password, photoFile]);

  const previewEmployee = useMemo<EmployeeProfile>(() => {
    if (joinedResult) return joinedResult.employee;
    return {
      id: 0,
      employeeNo: '1F · 待铸号',
      name: name.trim() || '新成员',
      gender,
      photoPath: null,
      photoUrl: photoPreviewUrl,
      phone: phone.trim() || '待填写手机号',
      birthDate: birthDate || null,
      age: computedAge,
      ageSource: 'birth_date',
      educationLevel,
      school: school.trim() || '待填写毕业学校',
      major: major.trim() || '待填写专业',
      department: invite?.defaultDepartment || '交付与研发',
      jobTitle: invite?.defaultJobTitle || '核心成员',
      hireDate: getTodayPlainDate(),
      status: 'pending',
      baseSalary: 0,
      defaultCommissionRate: 0.15,
      inviteId: invite?.id ?? null,
      reviewNote: null,
      createdAt: '',
      updatedAt: ''
    };
  }, [joinedResult, name, gender, photoPreviewUrl, phone, birthDate, computedAge, educationLevel, school, major, invite]);

  const activeTier: BadgeTier = useMemo(() => {
    if (tierOverride) return tierOverride;
    if (phase === 'diving' || phase === 'arrived' || completionPct >= 100) return 'aurora';
    if (completionPct >= 65) return 'obsidian';
    return 'frost';
  }, [tierOverride, phase, completionPct]);

  const executeOnboardingSubmit = async () => {
    if (submittedLockRef.current) return;
    setSubmitError('');

    const formEl = formRef.current;
    if (formEl && !formEl.checkValidity()) {
      formEl.reportValidity();
      return;
    }

    if (!birthDate) {
      setSubmitError('请选择出生日期');
      if (isMobile) setMobileStep(1);
      return;
    }

    submittedLockRef.current = true;
    const fd = new FormData();
    fd.append('name', name.trim());
    fd.append('gender', gender);
    fd.append('phone', phone.trim());
    fd.append('birthDate', birthDate);
    fd.append('educationLevel', educationLevel);
    fd.append('school', school.trim());
    fd.append('major', major.trim());
    fd.append('password', password);
    if (photoFile) fd.append('photo', photoFile);

    setSubmitting(true);
    try {
      const res = await api.submitOnboarding(token, fd);
      setJoinedResult({
        user: res.user,
        employee: res.employee,
        memberOrder: res.memberOrder ?? teamCount + 1
      });
      setInputFocused(false);
      setCameraMode('badge');
      setPhase('diving');
      setShowDiveFlash(true);
      playArrivalDrop();
      triggerParticleBurst();
      window.setTimeout(() => setShowDiveFlash(false), 620);
      window.setTimeout(() => setPhase('arrived'), 1550);
    } catch (err) {
      submittedLockRef.current = false;
      setPhase('editing');
      setChargeProgress(0);
      setSubmitError(err instanceof Error ? err.message : '提交失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    chargeCancelRef.current?.();
    await executeOnboardingSubmit();
  };

  const startHoldIgnite = () => {
    if (submitting || submittedLockRef.current || phase === 'diving' || phase === 'arrived') return;
    const formEl = formRef.current;
    if (formEl && !formEl.checkValidity()) {
      return;
    }

    chargeCancelRef.current?.();
    const hum = startChargeHum();
    setPhase('charging');
    const startedAt = performance.now();
    const HOLD_MS = 850;
    let cancelled = false;
    let raf = 0;

    const tick = (now: number) => {
      if (cancelled) return;
      const p = Math.min(1, (now - startedAt) / HOLD_MS);
      setChargeProgress(p);
      hum.update(p);
      if (p >= 1) {
        cancelled = true;
        hum.stop();
        void executeOnboardingSubmit();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    chargeCancelRef.current = () => {
      if (cancelled) return;
      cancelled = true;
      cancelAnimationFrame(raf);
      hum.stop();
      setChargeProgress(0);
      setPhase((prev) => (prev === 'charging' ? 'editing' : prev));
    };
  };

  const releaseHoldIgnite = () => {
    chargeCancelRef.current?.();
    chargeCancelRef.current = null;
  };

  const cycleTier = () => {
    playClick();
    const order: BadgeTier[] = ['frost', 'obsidian', 'aurora'];
    setTierOverride(order[(order.indexOf(activeTier) + 1) % order.length]);
  };

  const handleSavePoster = async () => {
    if (!joinedResult || posterSaving) return;
    playClick();
    setPosterSaving(true);
    try {
      const url = await generateWelcomePosterDataUrl(joinedResult.employee, activeTier, joinedResult.memberOrder);
      const a = document.createElement('a');
      a.download = `${joinedResult.employee.name}-维度入职官宣海报.png`;
      a.href = url;
      a.click();
      setPosterSavedHint(true);
      window.setTimeout(() => setPosterSavedHint(false), 2800);
    } finally {
      setPosterSaving(false);
    }
  };

  const handleEnterSpace = () => {
    if (!joinedResult) return;
    playClick();
    onLoggedIn(joinedResult.user, joinedResult.employee);
    navigateWithTransition(navigate, '/me', { replace: true });
  };

  const handleMobileNextStep = () => {
    setSubmitError('');
    const formEl = formRef.current;
    if (formEl && !formEl.checkValidity()) {
      formEl.reportValidity();
      return;
    }
    if (mobileStep === 1 && !birthDate) {
      setSubmitError('请选择出生日期');
      return;
    }
    playClick();
    setInputFocused(false);
    setMobileStep((s) => (s === 0 ? 1 : 2));
  };

  const handleSheetFocusCapture = (target: EventTarget) => {
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
      return;
    }
    if (target.type === 'file') return;
    if (blurTimerRef.current) {
      window.clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    setInputFocused(true);
  };

  const handleSheetBlurCapture = () => {
    if (blurTimerRef.current) window.clearTimeout(blurTimerRef.current);
    blurTimerRef.current = window.setTimeout(() => {
      const active = document.activeElement;
      const stillInInput = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
      if (!stillInInput) setInputFocused(false);
    }, 140);
  };

  if (loading) {
    return (
      <div className="theater-login-page">
        <div className="glass-auth-card" style={{ textAlign: 'center', color: '#94a3b8' }}>
          正在接入维度总部 1F 空间坐标…
        </div>
      </div>
    );
  }

  if (loadError || !invite) {
    return (
      <div className="theater-login-page">
        <div className="glass-auth-card" style={{ width: 'min(420px, 100%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <DimensionLogo size={34} />
            <h1 style={{ fontSize: 18 }}>入职链接不可用</h1>
          </div>
          <div className="alert alert-error">{loadError || '链接已失效'}</div>
          <Link to="/login" className="btn btn-primary">返回登录页</Link>
        </div>
      </div>
    );
  }

  const isCeremonyMode = phase === 'diving' || phase === 'arrived';
  const mobileStageMode: OnboardMobileView = !isMobile
    ? null
    : mobileView === 'intro'
      ? 'intro'
      : inputFocused
        ? 'sheet-focused'
        : 'sheet';

  return (
    <div className={`onboard-hq-shell${isCeremonyMode ? ' is-ceremony' : ''}`}>
      <OnboardHQStage
        employee={previewEmployee}
        completionPct={completionPct}
        etchTrigger={etchTrigger}
        phase={phase}
        chargeProgress={chargeProgress}
        cameraMode={cameraMode}
        tierOverride={tierOverride}
        flipTrigger={flipTrigger}
        mobileViewMode={mobileStageMode}
      />

      {showDiveFlash ? <div className="onboard-dive-flash" aria-hidden="true" /> : null}

      {/* Desktop Top Floating HUD Bar */}
      {!isMobile ? (
        <header className="onboard-hud-bar">
          <div className="onboard-hud-group">
            <span className="hq3d-hud-pill">
              <span className="iso-live-dot" />
              <strong>DIMENSION HQ · 1F 入职大厅</strong>
            </span>
            <span className="hq3d-hud-pill" style={{ color: '#93c5fd' }}>
              已有 {teamCount} 位维度成员 · {TIER_LABEL[activeTier]} {completionPct}%
            </span>
          </div>

          <div className="onboard-hud-group">
            <div className="hq3d-cam-bar" role="group" aria-label="总部视角切换">
              {([
                ['lobby', '1F 大厅', Building2],
                ['overview', '总部全景', Eye],
                ['badge', '近景', Camera]
              ] as const).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  className={`hq3d-cam-btn${cameraMode === id ? ' is-active' : ''}`}
                  onClick={() => {
                    playClick();
                    setCameraMode(id);
                  }}
                >
                  <Icon size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="hq3d-hud-pill"
              style={{ cursor: 'pointer' }}
              onClick={() => {
                playFlip();
                setFlipTrigger((k) => k + 1);
              }}
            >
              <RotateCw size={12} />
              翻转背面
            </button>

            <button
              type="button"
              className="hq3d-hud-pill"
              style={{ cursor: 'pointer' }}
              onClick={cycleTier}
            >
              <Layers size={12} />
              {TIER_LABEL[activeTier]}
            </button>

            {!isCeremonyMode ? (
              <Link to="/login" className="hq3d-hud-pill" style={{ color: '#e2e8f0' }} onClick={() => playClick()}>
                已有工号 / 去登录
              </Link>
            ) : null}
          </div>
        </header>
      ) : null}

      {/* Desktop Left Floating Glass Dock */}
      {!isMobile && !isCeremonyMode ? (
        <main className="onboard-dock-stage">
          <section className={`onboard-glass-dock${phase === 'charging' ? ' is-charging' : ''}`} aria-label="维度总部入职资料台">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                <DimensionLogo size={36} />
                <div>
                  <h1 style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>加入维度团队 · 信息激活</h1>
                  <p style={{ fontSize: 12, color: '#94a3b8' }}>
                    {invite.label} · 「{invite.defaultDepartment}」 · 右侧通行证实时同步刻录
                  </p>
                </div>
              </div>
              <span className="badge-pill badge-probation tabular-nums">{completionPct}%</span>
            </div>

            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${Math.max(4, completionPct)}%` }} />
            </div>

            {submitError ? <div className="alert alert-error">{submitError}</div> : null}

            <form ref={formRef} onSubmit={handleSubmit} className="form-grid">
              <div className="field full">
                <div className="onboard-section-tag">01 · 个人形象与身份</div>
                <PhotoUpload
                  label="个人照片（建议正面清晰形象照）"
                  fallbackName={name || '新'}
                  onSelectFile={(file) => {
                    setPhotoFile(file);
                    setPhotoPreviewUrl(URL.createObjectURL(file));
                    triggerEtch();
                  }}
                />
              </div>

              <div className="field">
                <label htmlFor="ob-name">姓名 *</label>
                <input id="ob-name" name="name" type="text" className="input" required autoComplete="name" data-error="ob-name-err" value={name} onChange={(e) => { setName(e.target.value); triggerEtch(); }} />
                <div id="ob-name-err" className="error-msg">请填写您的真实姓名。</div>
              </div>

              <div className="field">
                <label htmlFor="ob-gender">性别 *</label>
                <CustomSelect
                  id="ob-gender"
                  name="gender"
                  ariaLabel="性别"
                  value={gender}
                  onChange={(val) => {
                    setGender(val as '男' | '女' | '其他');
                    triggerEtch();
                  }}
                  options={GENDER_OPTIONS}
                />
              </div>

              <div className="field full">
                <label htmlFor="ob-phone">手机号（登录账号）*</label>
                <input id="ob-phone" name="phone" type="tel" className="input" required pattern="1[3-9][0-9]{9}" autoComplete="tel" spellCheck={false} data-error="ob-phone-err" placeholder="11 位中国大陆手机号" value={phone} onChange={(e) => { setPhone(e.target.value); triggerEtch(); }} />
                <div id="ob-phone-err" className="error-msg">请输入正确的 11 位手机号码。</div>
              </div>

              <div className="field full">
                <div className="onboard-section-tag">02 · 出生日期与教育履历</div>
              </div>

              <div className="field">
                <label htmlFor="ob-birth">出生日期 *{computedAge !== null ? `（${computedAge} 岁）` : ''}</label>
                <input id="ob-birth" name="birthDate" type="date" className="input" required max={getTodayPlainDate()} data-error="ob-birth-err" value={birthDate} onChange={(e) => { setBirthDate(e.target.value); triggerEtch(); }} />
                <div id="ob-birth-err" className="error-msg">请选择您的出生日期。</div>
              </div>

              <div className="field">
                <label htmlFor="ob-edu">最高学历 *</label>
                <CustomSelect
                  id="ob-edu"
                  name="educationLevel"
                  ariaLabel="最高学历"
                  value={educationLevel}
                  onChange={(val) => {
                    setEducationLevel(val);
                    triggerEtch();
                  }}
                  options={EDUCATION_OPTIONS}
                />
              </div>

              <div className="field">
                <label htmlFor="ob-school">毕业学校 *</label>
                <input id="ob-school" name="school" type="text" className="input" required data-error="ob-school-err" value={school} onChange={(e) => { setSchool(e.target.value); triggerEtch(); }} placeholder="例如：清华大学" />
                <div id="ob-school-err" className="error-msg">请填写毕业学校名称。</div>
              </div>

              <div className="field">
                <label htmlFor="ob-major">所学专业 *</label>
                <input id="ob-major" name="major" type="text" className="input" required data-error="ob-major-err" value={major} onChange={(e) => { setMajor(e.target.value); triggerEtch(); }} placeholder="例如：人工智能" />
                <div id="ob-major-err" className="error-msg">请填写所学专业。</div>
              </div>

              <div className="field full">
                <div className="onboard-section-tag">03 · 设置通行密钥并点亮 1F 坐标</div>
                <label htmlFor="ob-pwd">登录密码（至少 6 位）*</label>
                <div className="password-wrap">
                  <input id="ob-pwd" name="password" type={showPwd ? 'text' : 'password'} className="input" required minLength={6} autoComplete="new-password" data-error="ob-pwd-err" value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" className="password-toggle" onClick={() => setShowPwd((v) => !v)}>{showPwd ? '隐藏' : '显示'}</button>
                </div>
                <div id="ob-pwd-err" className="error-msg">请设置至少 6 位密码。</div>
              </div>

              <div className="field full" style={{ paddingTop: 4 }}>
                <button
                  type="submit"
                  className="btn btn-primary ignite-btn"
                  disabled={submitting}
                  onPointerDown={startHoldIgnite}
                  onPointerUp={releaseHoldIgnite}
                  onPointerLeave={releaseHoldIgnite}
                  onPointerCancel={releaseHoldIgnite}
                >
                  <span className="ignite-charge-fill" style={{ width: `${Math.round(chargeProgress * 100)}%` }} aria-hidden="true" />
                  <span className="ignite-btn-inner">
                    <Zap size={16} />
                    {submitting
                      ? '正在写入维度总部坐标…'
                      : phase === 'charging'
                        ? `能量注入中 ${Math.round(chargeProgress * 100)}% · 松手亦可直接提交`
                        : '提交并点亮 1F 坐标（支持长按蓄能点火）'}
                    <ArrowRight size={16} />
                  </span>
                </button>
              </div>
            </form>
          </section>
        </main>
      ) : null}

      {/* MOBILE M1 UI: Fullscreen Opening + 3-Step iOS Bottom Sheet */}
      {isMobile && !isCeremonyMode && mobileView === 'intro' ? (
        <>
          <header className="onboard-mobile-topbar">
            <span className="hq3d-hud-pill">
              <span className="iso-live-dot" />
              <strong>DIMENSION HQ · 1F 大厅</strong>
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="hq3d-hud-pill"
                aria-label="翻转背面"
                style={{ cursor: 'pointer', padding: '7px 11px' }}
                onClick={() => {
                  playFlip();
                  setFlipTrigger((k) => k + 1);
                }}
              >
                <RotateCw size={14} />
              </button>
              <Link to="/login" className="hq3d-hud-pill" style={{ padding: '7px 11px', color: '#e2e8f0' }} onClick={() => playClick()}>
                <LogIn size={14} />
                登录
              </Link>
            </div>
          </header>

          <section className="onboard-mobile-intro-card" aria-label="维度总部入职邀请">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span className="mono" style={{ fontSize: 11, color: '#93c5fd', fontWeight: 700, letterSpacing: '0.08em' }}>
                DIMENSION INVITATION
              </span>
              <span className="badge-pill badge-probation" style={{ fontSize: 11 }}>
                已有 {teamCount} 位成员
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <DimensionLogo size={34} />
              <div>
                <h1 style={{ fontSize: 19, fontWeight: 800, color: '#ffffff', letterSpacing: '-0.02em' }}>
                  加入维度 · 点亮 1F 坐标
                </h1>
                <p style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 2 }}>
                  {invite.label} · 「{invite.defaultDepartment}」 · 可划屏环视大楼
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', minHeight: 46, fontSize: 15, fontWeight: 700 }}
              onClick={() => {
                playClick();
                setCameraMode('lobby');
                setMobileView('sheet');
              }}
            >
              <Sparkles size={16} />
              开启入驻 · 填写个人资料
              <ArrowRight size={16} />
            </button>
          </section>
        </>
      ) : null}

      {isMobile && !isCeremonyMode && mobileView === 'sheet' ? (
        <>
          {inputFocused ? (
            <div className="onboard-mobile-mini-strip" role="status">
              <span className="iso-live-dot" />
              <strong style={{ fontSize: 12.5, color: '#f8fafc' }}>通行证实时刻录中</strong>
              <span style={{ fontSize: 12, color: '#93c5fd', marginLeft: 'auto' }}>
                {name.trim() || '新成员'} · {completionPct}%
              </span>
            </div>
          ) : (
            <div className="onboard-mobile-sheet-topbar">
              <button
                type="button"
                className="hq3d-hud-pill"
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  playClick();
                  setMobileView('intro');
                }}
              >
                <ArrowLeft size={13} />
                返回预览
              </button>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="hq3d-hud-pill"
                  aria-label="翻转背面"
                  style={{ cursor: 'pointer', padding: '7px 11px' }}
                  onClick={() => {
                    playFlip();
                    setFlipTrigger((k) => k + 1);
                  }}
                >
                  <RotateCw size={13} />
                  翻转
                </button>
                <button
                  type="button"
                  className="hq3d-hud-pill"
                  style={{ cursor: 'pointer', padding: '7px 11px' }}
                  onClick={() => {
                    playClick();
                    setCameraMode((prev) => (prev === 'overview' ? 'lobby' : 'overview'));
                  }}
                >
                  <Eye size={13} />
                  {cameraMode === 'overview' ? '1F 大厅' : '全景'}
                </button>
              </div>
            </div>
          )}

          <section
            className={`onboard-mobile-sheet${inputFocused ? ' is-focused' : ''}${phase === 'charging' ? ' is-charging' : ''}`}
            aria-label="三步入职资料填报"
            onFocusCapture={(e) => handleSheetFocusCapture(e.target)}
            onBlurCapture={handleSheetBlurCapture}
          >
            <div className="onboard-sheet-handle" aria-hidden="true" />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div className="onboard-step-pills" role="tablist" aria-label="入职步骤">
                {(['01 身份', '02 履历', '03 点火'] as const).map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    role="tab"
                    aria-selected={mobileStep === idx}
                    className={`onboard-step-pill${mobileStep === idx ? ' is-active' : idx < mobileStep ? ' is-done' : ''}`}
                    onClick={() => {
                      if (idx < mobileStep) {
                        playClick();
                        setMobileStep(idx as 0 | 1 | 2);
                      }
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="badge-pill badge-probation tabular-nums">{completionPct}%</span>
            </div>

            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${Math.max(5, completionPct)}%` }} />
            </div>

            {submitError ? <div className="alert alert-error">{submitError}</div> : null}

            <form ref={formRef} onSubmit={handleSubmit} className="form-grid">
              {mobileStep === 0 ? (
                <>
                  <div className="field full">
                    <PhotoUpload
                      label="个人照片（建议正面清晰形象照）"
                      fallbackName={name || '新'}
                      onSelectFile={(file) => {
                        setPhotoFile(file);
                        setPhotoPreviewUrl(URL.createObjectURL(file));
                        triggerEtch();
                      }}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="ob-name">姓名 *</label>
                    <input id="ob-name" name="name" type="text" className="input" required autoComplete="name" data-error="ob-name-err" value={name} onChange={(e) => { setName(e.target.value); triggerEtch(); }} />
                    <div id="ob-name-err" className="error-msg">请填写您的真实姓名。</div>
                  </div>
                  <div className="field">
                    <label htmlFor="ob-gender">性别 *</label>
                    <CustomSelect
                      id="ob-gender"
                      name="gender"
                      ariaLabel="性别"
                      value={gender}
                      onChange={(val) => {
                        setGender(val as '男' | '女' | '其他');
                        triggerEtch();
                      }}
                      options={GENDER_OPTIONS}
                    />
                  </div>
                  <div className="field full">
                    <label htmlFor="ob-phone">手机号（登录账号）*</label>
                    <input id="ob-phone" name="phone" type="tel" className="input" required pattern="1[3-9][0-9]{9}" autoComplete="tel" spellCheck={false} data-error="ob-phone-err" placeholder="11 位中国大陆手机号" value={phone} onChange={(e) => { setPhone(e.target.value); triggerEtch(); }} />
                    <div id="ob-phone-err" className="error-msg">请输入正确的 11 位手机号码。</div>
                  </div>
                  <div className="field full onboard-sheet-actions">
                    <button type="button" className="btn btn-primary" style={{ width: '100%', minHeight: 44 }} onClick={handleMobileNextStep}>
                      下一步：出生日期与学历
                      <ArrowRight size={16} />
                    </button>
                  </div>
                </>
              ) : null}

              {mobileStep === 1 ? (
                <>
                  <div className="field">
                    <label htmlFor="ob-birth">出生日期 *{computedAge !== null ? `（${computedAge} 岁）` : ''}</label>
                    <input id="ob-birth" name="birthDate" type="date" className="input" required max={getTodayPlainDate()} data-error="ob-birth-err" value={birthDate} onChange={(e) => { setBirthDate(e.target.value); triggerEtch(); }} />
                    <div id="ob-birth-err" className="error-msg">请选择您的出生日期。</div>
                  </div>
                  <div className="field">
                    <label htmlFor="ob-edu">最高学历 *</label>
                    <CustomSelect
                      id="ob-edu"
                      name="educationLevel"
                      ariaLabel="最高学历"
                      value={educationLevel}
                      onChange={(val) => {
                        setEducationLevel(val);
                        triggerEtch();
                      }}
                      options={EDUCATION_OPTIONS}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="ob-school">毕业学校 *</label>
                    <input id="ob-school" name="school" type="text" className="input" required data-error="ob-school-err" value={school} onChange={(e) => { setSchool(e.target.value); triggerEtch(); }} placeholder="例如：浙江大学" />
                    <div id="ob-school-err" className="error-msg">请填写毕业学校名称。</div>
                  </div>
                  <div className="field">
                    <label htmlFor="ob-major">所学专业 *</label>
                    <input id="ob-major" name="major" type="text" className="input" required data-error="ob-major-err" value={major} onChange={(e) => { setMajor(e.target.value); triggerEtch(); }} placeholder="例如：软件工程" />
                    <div id="ob-major-err" className="error-msg">请填写所学专业。</div>
                  </div>
                  <div className="field full onboard-sheet-actions">
                    <button type="button" className="btn btn-secondary" style={{ minHeight: 44 }} onClick={() => { playClick(); setMobileStep(0); }}>
                      <ArrowLeft size={15} />
                      上一步
                    </button>
                    <button type="button" className="btn btn-primary" style={{ flex: 1, minHeight: 44 }} onClick={handleMobileNextStep}>
                      下一步：设置密钥
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </>
              ) : null}

              {mobileStep === 2 ? (
                <>
                  <div className="field full">
                    <div className="onboard-summary-chip">
                      <span>{name.trim() || '新成员'} · {gender}{computedAge !== null ? ` · ${computedAge}岁` : ''}</span>
                      <span style={{ color: '#93c5fd' }}>{educationLevel} · {school.trim() || '待填学校'}</span>
                    </div>
                  </div>
                  <div className="field full">
                    <label htmlFor="ob-pwd">设置登录密码（至少 6 位）*</label>
                    <div className="password-wrap">
                      <input id="ob-pwd" name="password" type={showPwd ? 'text' : 'password'} className="input" required minLength={6} autoComplete="new-password" data-error="ob-pwd-err" value={password} onChange={(e) => setPassword(e.target.value)} />
                      <button type="button" className="password-toggle" onClick={() => setShowPwd((v) => !v)}>{showPwd ? '隐藏' : '显示'}</button>
                    </div>
                    <div id="ob-pwd-err" className="error-msg">请设置至少 6 位密码。</div>
                  </div>
                  <div className="field full onboard-sheet-actions">
                    <button type="button" className="btn btn-secondary" style={{ minHeight: 46 }} onClick={() => { playClick(); setMobileStep(1); }}>
                      <ArrowLeft size={15} />
                      上一步
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary ignite-btn"
                      style={{ flex: 1, minHeight: 46 }}
                      disabled={submitting}
                      onPointerDown={startHoldIgnite}
                      onPointerUp={releaseHoldIgnite}
                      onPointerLeave={releaseHoldIgnite}
                      onPointerCancel={releaseHoldIgnite}
                    >
                      <span className="ignite-charge-fill" style={{ width: `${Math.round(chargeProgress * 100)}%` }} aria-hidden="true" />
                      <span className="ignite-btn-inner">
                        <Zap size={15} />
                        {submitting
                          ? '写入坐标中…'
                          : phase === 'charging'
                            ? `蓄能 ${Math.round(chargeProgress * 100)}%`
                            : '点亮 1F 坐标并加入'}
                        <ArrowRight size={15} />
                      </span>
                    </button>
                  </div>
                </>
              ) : null}
            </form>
          </section>
        </>
      ) : null}

      {/* Arrival Ceremony Overlays */}
      {phase === 'diving' ? (
        <div className="onboard-diving-caption">
          <Sparkles size={15} style={{ color: '#fde68a' }} />
          正在穿入维度总部 1F 玻璃大厅 · 点亮你的专属坐标…
        </div>
      ) : null}

      {phase === 'arrived' && joinedResult ? (
        <>
          <div className="onboard-arrival-header">
            <span className="hq3d-hud-pill" style={{ borderColor: 'rgba(228,184,91,0.5)', color: '#fde68a' }}>
              <Sparkles size={13} />
              1F LOBBY ACTIVATED · 第 {joinedResult.memberOrder} 位成员
            </span>
          </div>

          <section className="onboard-arrival-dock" aria-label="入驻仪式达成">
            <div className="onboard-arrival-meta">
              <div className="onboard-arrival-title">
                欢迎加入维度团队，{joinedResult.employee.name}
              </div>
              <div className="onboard-arrival-sub">
                {joinedResult.employee.department} · 通行证已在 1F 大厅点亮，待管理员审核分配工号
              </div>
            </div>

            <div className="onboard-arrival-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleSavePoster}
                disabled={posterSaving}
              >
                <Download size={15} />
                {posterSaving ? '生成海报中…' : posterSavedHint ? '已保存 1080×1920 海报' : '保存 1080×1920 官宣海报 PNG'}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleEnterSpace}
              >
                推开维度大门 · 进入个人空间
                <ArrowRight size={15} />
              </button>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
