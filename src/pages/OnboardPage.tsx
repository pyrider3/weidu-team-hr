import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Camera, Download, Layers, LogIn, RotateCw, Sparkles, Zap
} from 'lucide-react';
import { CustomSelect } from '../components/CustomSelect';
import { DimensionLogo } from '../components/DimensionLogo';
import {
  OnboardHQStage,
  type OnboardStagePhase
} from '../components/OnboardHQStage';
import { triggerParticleBurst } from '../components/ParticleBurst';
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
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [invite, setInvite] = useState<InviteLink | null>(null);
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

  // Unified Stage Mode: 'preview' (freely draggable 3D lanyard badge) vs 'edit' (integrated interactive glass badge)
  const [stageMode, setStageMode] = useState<'preview' | 'edit'>(() =>
    typeof window !== 'undefined' && window.innerWidth <= 980 ? 'preview' : 'edit'
  );
  const [badgeFlipped, setBadgeFlipped] = useState(false);

  // Stage & Ceremony State
  const [etchTrigger, setEtchTrigger] = useState(0);
  const [flipTrigger, setFlipTrigger] = useState(0);
  const [tierOverride, setTierOverride] = useState<BadgeTier | null>(null);
  const [phase, setPhase] = useState<OnboardStagePhase>('editing');
  const [chargeProgress, setChargeProgress] = useState(0);
  const [showDiveFlash, setShowDiveFlash] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [joinedResult, setJoinedResult] = useState<{
    user: AuthUser;
    employee: EmployeeProfile;
  } | null>(null);
  const [posterSaving, setPosterSaving] = useState(false);
  const [posterSavedHint, setPosterSavedHint] = useState(false);

  const lastSoundAtRef = useRef(0);
  const submittedLockRef = useRef(false);
  const chargeCancelRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    api.getInvite(token)
      .then((res) => {
        if (cancelled) return;
        setInvite(res.invite);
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
    if (!loading && invite && stageMode === 'edit') {
      return bindModernFormValidation(formRef.current);
    }
    return undefined;
  }, [loading, invite, stageMode]);

  useEffect(() => {
    return () => {
      chargeCancelRef.current?.();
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
      department: '',
      jobTitle: '',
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

  const handlePhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setSubmitError('仅支持 JPG、PNG 或 WebP 格式图片');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSubmitError('照片大小不能超过 5MB');
      return;
    }
    setSubmitError('');
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    triggerEtch();
  };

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
        employee: res.employee
      });
      setBadgeFlipped(false);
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

  const handleFlip = () => {
    playFlip();
    if (!isCeremonyMode && stageMode === 'edit') {
      setBadgeFlipped((v) => !v);
    } else {
      setFlipTrigger((k) => k + 1);
    }
  };

  const handleSavePoster = async () => {
    if (!joinedResult || posterSaving) return;
    playClick();
    setPosterSaving(true);
    try {
      const url = await generateWelcomePosterDataUrl(joinedResult.employee, activeTier);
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

  return (
    <div className={`onboard-hq-shell${isCeremonyMode ? ' is-ceremony' : ''}`}>
      <OnboardHQStage
        employee={previewEmployee}
        completionPct={completionPct}
        etchTrigger={etchTrigger}
        phase={phase}
        chargeProgress={chargeProgress}
        tierOverride={tierOverride}
        flipTrigger={flipTrigger}
        hideHeroBadge={!isCeremonyMode && stageMode === 'edit'}
      />

      {showDiveFlash ? <div className="onboard-dive-flash" aria-hidden="true" /> : null}

      {/* Unified Top Floating HUD Bar */}
      <header className="onboard-hud-bar">
        <div className="onboard-hud-group">
          {!isCeremonyMode && stageMode === 'edit' ? (
            <button
              type="button"
              className="hq3d-hud-pill"
              style={{ cursor: 'pointer' }}
              onClick={() => {
                playClick();
                setBadgeFlipped(false);
                setStageMode('preview');
              }}
            >
              <ArrowLeft size={13} />
              拖动预览
            </button>
          ) : (
            <span className="hq3d-hud-pill">
              <span className="iso-live-dot" />
              <strong>DIMENSION HQ · 1F 大厅</strong>
            </span>
          )}
        </div>

        <div className="onboard-hud-group">
          <button
            type="button"
            className="hq3d-hud-pill"
            aria-label="翻转背面"
            style={{ cursor: 'pointer' }}
            onClick={handleFlip}
          >
            <RotateCw size={13} />
            <span>{isMobile ? '翻转' : '翻转背面'}</span>
          </button>

          {!isMobile ? (
            <button
              type="button"
              className="hq3d-hud-pill"
              style={{ cursor: 'pointer' }}
              onClick={cycleTier}
            >
              <Layers size={13} />
              {TIER_LABEL[activeTier]}
            </button>
          ) : null}

          {!isCeremonyMode ? (
            <Link to="/login" className="hq3d-hud-pill" style={{ color: '#e2e8f0' }} onClick={() => playClick()}>
              <LogIn size={13} />
              <span>{isMobile ? '登录' : '已有工号 / 去登录'}</span>
            </Link>
          ) : null}
        </div>
      </header>

      {/* Preview Mode Bottom Floating CTA */}
      {!isCeremonyMode && stageMode === 'preview' ? (
        <section className="onboard-preview-cta" aria-label="维度总部入职邀请">
          <div className="onboard-preview-cta-head">
            <DimensionLogo size={34} />
            <div>
              <div className="mono onboard-preview-eyebrow">DIMENSION INVITATION</div>
              <h1 className="onboard-preview-title">加入维度 · 点亮 1F 坐标</h1>
              <p className="onboard-preview-sub">{invite.label} · 按住上方工牌可自由拖动</p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%', minHeight: 46, fontSize: 15, fontWeight: 700 }}
            onClick={() => {
              playClick();
              setBadgeFlipped(false);
              setStageMode('edit');
            }}
          >
            <Sparkles size={16} />
            {completionPct > 0 ? `继续填写 · 已完成 ${completionPct}%` : '开启入驻 · 直接在工牌上填写'}
            <ArrowRight size={16} />
          </button>
        </section>
      ) : null}

      {/* Edit Mode: Integrated Translucent Glass Badge Form */}
      {!isCeremonyMode && stageMode === 'edit' ? (
        <main className="onboard-badge-stage">
          <div className="onboard-badge-rig">
            <div className="onboard-badge-strap" aria-hidden="true">
              <span>DIMENSION · PASS</span>
            </div>
            <div className="onboard-badge-clasp" aria-hidden="true" />

            <div className={`onboard-badge-flipper${badgeFlipped ? ' is-flipped' : ''}`}>
              {/* Front Face: Interactive Frosted Credential Form */}
              <form
                ref={formRef}
                onSubmit={handleSubmit}
                data-tier={activeTier}
                className={`onboard-badge-face is-front${phase === 'charging' ? ' is-charging' : ''}`}
                aria-label="维度工牌入职登记表"
              >
                <div className="onboard-badge-fx" aria-hidden="true">
                  <div className="onboard-badge-grid-bg" />
                  {etchTrigger > 0 ? <div key={etchTrigger} className="onboard-badge-laser" /> : null}
                </div>

                <div className="onboard-badge-slot" aria-hidden="true" />

                {/* Top Header */}
                <div className="onboard-badge-head">
                  <div>
                    <div className="onboard-badge-brand">DIMENSION</div>
                    <div className="onboard-badge-tier">{TIER_LABEL[activeTier]}</div>
                  </div>
                  <span className="onboard-badge-serial">1F · 待铸号</span>
                </div>

                {/* Click-to-Upload Portrait Frame */}
                <div className="onboard-badge-photo-wrap">
                  <button
                    type="button"
                    className={`onboard-badge-photo${photoPreviewUrl ? ' has-photo' : ''}`}
                    onClick={() => {
                      playClick();
                      photoInputRef.current?.click();
                    }}
                    aria-label="点击上传个人照片"
                  >
                    {photoPreviewUrl ? (
                      <img src={photoPreviewUrl} alt="个人照片预览" />
                    ) : (
                      <span className="onboard-badge-photo-monogram">
                        {(name.trim() || '新').slice(0, 1)}
                      </span>
                    )}
                    <span className="onboard-badge-photo-chip">
                      <Camera size={13} />
                      {photoPreviewUrl ? '更换照片' : '点击上传个人照片'}
                    </span>
                  </button>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoChange}
                    style={{ position: 'absolute', opacity: 0, width: 1, height: 1, pointerEvents: 'none' }}
                  />
                </div>

                {/* Integrated Name + Gender Row */}
                <div className="onboard-badge-identity">
                  <div className="onboard-badge-name-box">
                    <input
                      id="ob-name"
                      name="name"
                      type="text"
                      className="badge-inline-name"
                      required
                      autoComplete="name"
                      aria-label="姓名"
                      placeholder="输入姓名 *"
                      data-error="ob-name-err"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        triggerEtch();
                      }}
                    />
                    <div id="ob-name-err" className="error-msg">请填写您的真实姓名。</div>
                  </div>

                  <div className="onboard-badge-gender-box">
                    <CustomSelect
                      id="ob-gender"
                      name="gender"
                      ariaLabel="性别"
                      className="is-badge-select is-gender"
                      value={gender}
                      onChange={(val) => {
                        setGender(val as '男' | '女' | '其他');
                        triggerEtch();
                      }}
                      options={GENDER_OPTIONS}
                    />
                  </div>
                </div>

                {/* Status Pill + Etch Progress */}
                <div className="onboard-badge-status-row">
                  <span className="onboard-badge-status-pill">
                    <span className="iso-live-dot" />
                    待审核
                  </span>
                  <div className="onboard-badge-progress-wrap">
                    <div className="onboard-badge-progress-track">
                      <div className="onboard-badge-progress-fill" style={{ width: `${Math.max(4, completionPct)}%` }} />
                    </div>
                    <span className="tabular-nums">{completionPct}%</span>
                  </div>
                </div>

                <div className="onboard-badge-divider" />

                {submitError ? <div className="alert alert-error onboard-badge-alert">{submitError}</div> : null}

                {/* 2-Column Etched Credential Fields */}
                <div className="onboard-badge-fields">
                  <div className="onboard-badge-cell">
                    <label htmlFor="ob-phone">联系电话（登录账号）*</label>
                    <input
                      id="ob-phone"
                      name="phone"
                      type="tel"
                      className="badge-inline-input"
                      required
                      pattern="1[3-9][0-9]{9}"
                      autoComplete="tel"
                      spellCheck={false}
                      data-error="ob-phone-err"
                      placeholder="11位手机号"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        triggerEtch();
                      }}
                    />
                    <div id="ob-phone-err" className="error-msg">请输入 11 位手机号。</div>
                  </div>

                  <div className="onboard-badge-cell">
                    <label htmlFor="ob-birth">
                      出生日期 *{computedAge !== null ? ` · ${computedAge}岁` : ''}
                    </label>
                    <input
                      id="ob-birth"
                      name="birthDate"
                      type="date"
                      className="badge-inline-input"
                      required
                      max={getTodayPlainDate()}
                      data-error="ob-birth-err"
                      value={birthDate}
                      onChange={(e) => {
                        setBirthDate(e.target.value);
                        triggerEtch();
                      }}
                    />
                    <div id="ob-birth-err" className="error-msg">请选择出生日期。</div>
                  </div>

                  <div className="onboard-badge-cell">
                    <label htmlFor="ob-edu">最高学历 *</label>
                    <CustomSelect
                      id="ob-edu"
                      name="educationLevel"
                      ariaLabel="最高学历"
                      className="is-badge-select"
                      value={educationLevel}
                      onChange={(val) => {
                        setEducationLevel(val);
                        triggerEtch();
                      }}
                      options={EDUCATION_OPTIONS}
                    />
                  </div>

                  <div className="onboard-badge-cell">
                    <label htmlFor="ob-school">毕业学校 *</label>
                    <input
                      id="ob-school"
                      name="school"
                      type="text"
                      className="badge-inline-input"
                      required
                      data-error="ob-school-err"
                      placeholder="例如：清华大学"
                      value={school}
                      onChange={(e) => {
                        setSchool(e.target.value);
                        triggerEtch();
                      }}
                    />
                    <div id="ob-school-err" className="error-msg">请填写毕业学校。</div>
                  </div>

                  <div className="onboard-badge-cell">
                    <label htmlFor="ob-major">所学专业 *</label>
                    <input
                      id="ob-major"
                      name="major"
                      type="text"
                      className="badge-inline-input"
                      required
                      data-error="ob-major-err"
                      placeholder="例如：人工智能"
                      value={major}
                      onChange={(e) => {
                        setMajor(e.target.value);
                        triggerEtch();
                      }}
                    />
                    <div id="ob-major-err" className="error-msg">请填写所学专业。</div>
                  </div>

                  <div className="onboard-badge-cell">
                    <label htmlFor="ob-pwd">登录密码（至少 6 位）*</label>
                    <div className="badge-inline-pwd-wrap">
                      <input
                        id="ob-pwd"
                        name="password"
                        type={showPwd ? 'text' : 'password'}
                        className="badge-inline-input"
                        required
                        minLength={6}
                        autoComplete="new-password"
                        data-error="ob-pwd-err"
                        placeholder="设置密码"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="badge-inline-pwd-btn"
                        onClick={() => setShowPwd((v) => !v)}
                      >
                        {showPwd ? '隐藏' : '显示'}
                      </button>
                    </div>
                    <div id="ob-pwd-err" className="error-msg">至少 6 位密码。</div>
                  </div>
                </div>

                {/* Integrated Bottom Ignite CTA */}
                <button
                  type="submit"
                  className="btn btn-primary ignite-btn onboard-badge-submit"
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
                      ? '正在写入 1F 坐标…'
                      : phase === 'charging'
                        ? `能量注入中 ${Math.round(chargeProgress * 100)}% · 松手亦可提交`
                        : '点亮 1F 坐标 · 提交入职'}
                    <ArrowRight size={16} />
                  </span>
                </button>

                <div className="onboard-badge-foot">WEIDU DIMENSION OS // ACCESS CREDENTIAL</div>
              </form>

              {/* Back Face: Magnetic Stripe & Live Credential Verification */}
              <div
                data-tier={activeTier}
                className="onboard-badge-face is-back"
                aria-hidden={!badgeFlipped}
              >
                <div className="onboard-badge-slot" aria-hidden="true" />
                <div className="onboard-badge-magstripe" aria-hidden="true" />

                <div className="onboard-badge-back-body">
                  <div className="mono" style={{ fontSize: 11, color: '#93c5fd', fontWeight: 700, letterSpacing: '0.08em' }}>
                    DIMENSION SECURITY CREDENTIAL
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#ffffff', marginTop: 4 }}>
                    维度入职待激活
                  </div>
                  <div style={{ fontSize: 13, color: '#e4b85b', fontWeight: 600, marginTop: 2 }}>
                    维度团队官方数字身份凭证
                  </div>

                  <div className="onboard-badge-back-matrix" aria-hidden="true">
                    {Array.from({ length: 25 }).map((_, i) => (
                      <span
                        key={i}
                        className={(i + (name.length * 3) + (phone.length * 5)) % 3 !== 0 ? 'is-lit' : ''}
                      />
                    ))}
                  </div>

                  <div className="onboard-badge-back-meta">
                    <div><span>姓名 / 性别</span><strong>{name.trim() || '待填写'} · {gender}</strong></div>
                    <div><span>出生日期</span><strong>{birthDate || '待选择'}{computedAge !== null ? ` (${computedAge}岁)` : ''}</strong></div>
                    <div><span>学历 / 学校</span><strong>{educationLevel} · {school.trim() || '待填写'}</strong></div>
                    <div><span>所学专业</span><strong>{major.trim() || '待填写'}</strong></div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ width: '100%', marginTop: 'auto' }}
                    onClick={() => {
                      playFlip();
                      setBadgeFlipped(false);
                    }}
                  >
                    <ArrowLeft size={15} />
                    翻回正面继续填写
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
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
              1F LOBBY ACTIVATED
            </span>
          </div>

          <section className="onboard-arrival-dock" aria-label="入驻仪式达成">
            <div className="onboard-arrival-meta">
              <div className="onboard-arrival-title">
                欢迎加入维度团队，{joinedResult.employee.name}
              </div>
              <div className="onboard-arrival-sub">
                通行证已在 1F 大厅点亮，待管理员审核分配工号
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
