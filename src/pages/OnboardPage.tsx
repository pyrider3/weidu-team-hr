import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Camera, Check, Download, LogIn, RotateCw, Sparkles, X, Zap
} from 'lucide-react';
import { DimensionLogo } from '../components/DimensionLogo';
import {
  OnboardHQStage,
  type OnboardStagePhase
} from '../components/OnboardHQStage';
import { triggerParticleBurst } from '../components/ParticleBurst';
import { api } from '../lib/api';
import {
  generateWelcomePosterDataUrl,
  type BadgeTier,
  type OnboardBadgeField
} from '../lib/badgeCanvas';
import { computeAgeFromBirthDate, getTodayPlainDate } from '../lib/dates';
import { EDUCATION_LEVELS } from '../lib/format';
import { playArrivalDrop, playClick, playFlip, playLaserEtch, startChargeHum } from '../lib/sound';
import { useMediaQuery } from '../lib/useMediaQuery';
import { navigateWithTransition } from '../lib/viewTransition';
import type { AuthUser, EmployeeProfile, InviteLink } from '../types';

const GENDER_OPTIONS: Array<'男' | '女' | '其他'> = ['男', '女', '其他'];
const FIELD_ORDER: OnboardBadgeField[] = [
  'photo',
  'name',
  'gender',
  'phone',
  'birthDate',
  'educationLevel',
  'school',
  'major',
  'password'
];

const FIELD_META: Record<OnboardBadgeField, string> = {
  photo: '个人照片 *',
  name: '姓名 *',
  gender: '性别 *',
  phone: '联系电话（登录账号）*',
  birthDate: '出生日期 *',
  educationLevel: '最高学历 *',
  school: '毕业学校 *',
  major: '所学专业 *',
  password: '登录密码（至少 6 位）*'
};

export function OnboardPage({
  onLoggedIn
}: {
  onLoggedIn: (user: AuthUser, employee: EmployeeProfile | null) => void;
}) {
  const { token = 'weidu-welcome' } = useParams();
  const navigate = useNavigate();
  const isMobile = useMediaQuery('(max-width: 980px)');
  const photoInputRef = useRef<HTMLInputElement>(null);
  const activeInputRef = useRef<HTMLInputElement>(null);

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

  // Direct 3D Badge UV Selection State (no separate 2D card overlay)
  const [activeField, setActiveField] = useState<OnboardBadgeField | null>(null);
  const [fieldError, setFieldError] = useState('');

  // Stage & Ceremony State
  const [etchTrigger, setEtchTrigger] = useState(0);
  const [flipTrigger, setFlipTrigger] = useState(0);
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
    return () => {
      chargeCancelRef.current?.();
    };
  }, []);

  useEffect(() => {
    setFieldError('');
    if (activeField && activeField !== 'gender' && activeField !== 'educationLevel' && activeField !== 'photo') {
      const raf = requestAnimationFrame(() => {
        activeInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(raf);
    }
    return undefined;
  }, [activeField]);

  const computedAge = computeAgeFromBirthDate(birthDate);

  const triggerEtch = () => {
    setEtchTrigger((k) => k + 1);
    const now = performance.now();
    if (now - lastSoundAtRef.current > 220) {
      lastSoundAtRef.current = now;
      playLaserEtch();
    }
  };

  const requiredChecks = useMemo(
    () => [
      { field: 'photo' as const, ok: Boolean(photoFile), msg: '请先上传个人照片' },
      { field: 'name' as const, ok: Boolean(name.trim()), msg: '请填写您的真实姓名' },
      { field: 'phone' as const, ok: /^1[3-9]\d{9}$/.test(phone.trim()), msg: '请输入正确的 11 位手机号码' },
      { field: 'birthDate' as const, ok: Boolean(birthDate), msg: '请选择您的出生日期' },
      { field: 'school' as const, ok: Boolean(school.trim()), msg: '请填写毕业学校名称' },
      { field: 'major' as const, ok: Boolean(major.trim()), msg: '请填写所学专业' },
      { field: 'password' as const, ok: password.length >= 6, msg: '请设置至少 6 位登录密码' }
    ],
    [photoFile, name, phone, birthDate, school, major, password]
  );

  const filledRequiredCount = useMemo(
    () => requiredChecks.filter((c) => c.ok).length,
    [requiredChecks]
  );
  const allRequiredValid = filledRequiredCount === requiredChecks.length;

  const completionPct = useMemo(
    () => Math.round((filledRequiredCount / requiredChecks.length) * 100),
    [requiredChecks.length, filledRequiredCount]
  );

  const findFirstMissing = () => requiredChecks.find((c) => !c.ok) ?? null;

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
    if (phase === 'diving' || phase === 'arrived' || completionPct >= 100) return 'aurora';
    if (completionPct >= 65) return 'obsidian';
    return 'frost';
  }, [phase, completionPct]);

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
    setFieldError('');
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    triggerEtch();
    if (activeField === 'photo') {
      const next = requiredChecks.find((c) => c.field !== 'photo' && !c.ok)?.field ?? null;
      setActiveField(next);
    }
  };

  const executeOnboardingSubmit = async () => {
    if (submittedLockRef.current) return;
    setSubmitError('');

    const missing = findFirstMissing();
    if (missing) {
      setActiveField(missing.field);
      setFieldError(missing.msg);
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
      setActiveField(null);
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

  const startHoldIgnite = () => {
    if (submitting || submittedLockRef.current || phase === 'diving' || phase === 'arrived') return;
    if (!allRequiredValid) return;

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

  const advanceFromField = (current: OnboardBadgeField) => {
    if (current === 'photo' && !photoFile) {
      setFieldError('请先上传个人照片');
      return;
    }
    if (current === 'phone' && phone.trim() && !/^1[3-9]\d{9}$/.test(phone.trim())) {
      setFieldError('请输入正确的 11 位手机号码');
      return;
    }
    if (current === 'password' && password && password.length < 6) {
      setFieldError('密码长度至少 6 位');
      return;
    }
    playClick();
    const idx = FIELD_ORDER.indexOf(current);
    if (idx >= 0 && idx < FIELD_ORDER.length - 1) {
      setActiveField(FIELD_ORDER[idx + 1]);
      return;
    }
    const missing = findFirstMissing();
    if (missing) {
      setActiveField(missing.field);
      setFieldError(missing.msg);
    } else {
      setActiveField(null);
    }
  };

  const stepPrevField = (current: OnboardBadgeField) => {
    playClick();
    const idx = FIELD_ORDER.indexOf(current);
    if (idx > 0) {
      setActiveField(FIELD_ORDER[idx - 1]);
    } else {
      setActiveField(null);
    }
  };

  const handleFieldFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activeField) return;
    if (activeField === 'password' && allRequiredValid) {
      chargeCancelRef.current?.();
      void executeOnboardingSubmit();
      return;
    }
    advanceFromField(activeField);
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
  const currentEditingField = activeField;

  return (
    <div className={`onboard-hq-shell${isCeremonyMode ? ' is-ceremony' : ''}`}>
      <OnboardHQStage
        employee={previewEmployee}
        completionPct={completionPct}
        etchTrigger={etchTrigger}
        phase={phase}
        chargeProgress={chargeProgress}
        tierOverride={null}
        flipTrigger={flipTrigger}
        interactive={
          !isCeremonyMode
            ? {
                activeField,
                passwordLength: password.length,
                completionPct,
                nameEmpty: !name.trim(),
                phoneEmpty: !phone.trim(),
                birthDateEmpty: !birthDate,
                schoolEmpty: !school.trim(),
                majorEmpty: !major.trim()
              }
            : undefined
        }
        onSelectField={(field) => {
          if (field) playClick();
          setActiveField(field);
        }}
        onPhotoTap={() => {
          playClick();
          photoInputRef.current?.click();
        }}
      />

      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handlePhotoChange}
        aria-label="上传个人照片"
        style={{ position: 'fixed', top: -200, left: -200, opacity: 0, width: 1, height: 1, pointerEvents: 'none' }}
      />

      {showDiveFlash ? <div className="onboard-dive-flash" aria-hidden="true" /> : null}

      {/* Minimal Top Floating HUD */}
      <header className="onboard-hud-bar">
        <div className="onboard-hud-group">
          <span className="hq3d-hud-pill">
            <span className="iso-live-dot" />
            <strong>DIMENSION HQ · 1F 大厅</strong>
          </span>
        </div>

        <div className="onboard-hud-group">
          <button
            type="button"
            className="hq3d-hud-pill"
            aria-label="翻转背面"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              playFlip();
              setActiveField(null);
              setFlipTrigger((k) => k + 1);
            }}
          >
            <RotateCw size={13} />
            <span>{isMobile ? '翻转' : '翻转背面'}</span>
          </button>

          {!isCeremonyMode ? (
            <Link to="/login" className="hq3d-hud-pill" style={{ color: '#e2e8f0' }} onClick={() => playClick()}>
              <LogIn size={13} />
              <span>{isMobile ? '登录' : '已有工号 / 去登录'}</span>
            </Link>
          ) : null}
        </div>
      </header>

      {/* Bottom Compact Action Bar (idle when tapping directly on 3D badge) */}
      {!isCeremonyMode && !currentEditingField ? (
        <section className="onboard-float-bar" aria-label="入职交互提示与提交">
          {submitError ? <div className="alert alert-error onboard-float-err">{submitError}</div> : null}

          {allRequiredValid ? (
            <button
              type="button"
              className="btn btn-primary ignite-btn"
              disabled={submitting}
              onClick={() => {
                chargeCancelRef.current?.();
                void executeOnboardingSubmit();
              }}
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
          ) : (
            <div className="onboard-float-idle">
              <div className="onboard-float-hint">
                点选 3D 工牌任意项直接填写 · 按住可拖动
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ minHeight: 38, padding: '0 14px', whiteSpace: 'nowrap' }}
                onClick={() => {
                  playClick();
                  const next = findFirstMissing()?.field ?? 'photo';
                  setActiveField(next);
                }}
              >
                开始填写 ({filledRequiredCount}/{requiredChecks.length})
                <ArrowRight size={14} />
              </button>
            </div>
          )}
        </section>
      ) : null}

      {/* Minimal Single-Field Floating Editor Bar (writes directly onto 3D badge) */}
      {!isCeremonyMode && currentEditingField ? (
        <form
          className="onboard-inline-dock"
          onSubmit={handleFieldFormSubmit}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setActiveField(null);
            }
          }}
          aria-label="工牌字段实时刻录栏"
        >
          <div className="onboard-inline-head">
            <span className="onboard-inline-label">
              <span className="iso-live-dot" />
              {currentEditingField === 'birthDate' && computedAge !== null
                ? `出生日期 * · ${computedAge}岁`
                : FIELD_META[currentEditingField]}
            </span>

            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                type="button"
                className="onboard-inline-mini-btn"
                onClick={() => stepPrevField(currentEditingField)}
              >
                <ArrowLeft size={12} />
                上一项
              </button>
              <button
                type="button"
                className="onboard-inline-mini-btn"
                aria-label="完成收起"
                onClick={() => {
                  playClick();
                  setActiveField(null);
                }}
              >
                <X size={12} />
                收起
              </button>
            </div>
          </div>

          {fieldError ? <div className="onboard-inline-error">{fieldError}</div> : null}

          {currentEditingField === 'photo' ? (
            <div className="onboard-inline-row">
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1, minHeight: 40 }}
                onClick={() => {
                  playClick();
                  photoInputRef.current?.click();
                }}
              >
                <Camera size={15} />
                {photoFile ? `已选：${photoFile.name.slice(0, 14)}（点击更换）` : '选择 / 拍摄个人照片 *'}
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                style={{ minHeight: 40, padding: '0 14px', whiteSpace: 'nowrap' }}
              >
                下一项
                <ArrowRight size={14} />
              </button>
            </div>
          ) : currentEditingField === 'gender' ? (
            <div className="onboard-inline-pills" role="radiogroup" aria-label="性别">
              {GENDER_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={gender === opt}
                  className={`onboard-inline-pill${gender === opt ? ' is-selected' : ''}`}
                  onClick={() => {
                    setGender(opt);
                    triggerEtch();
                    advanceFromField('gender');
                  }}
                >
                  {gender === opt ? <Check size={13} /> : null}
                  {opt}
                </button>
              ))}
            </div>
          ) : currentEditingField === 'educationLevel' ? (
            <div className="onboard-inline-pills" role="radiogroup" aria-label="最高学历">
              {EDUCATION_LEVELS.map((lv) => (
                <button
                  key={lv}
                  type="button"
                  role="radio"
                  aria-checked={educationLevel === lv}
                  className={`onboard-inline-pill${educationLevel === lv ? ' is-selected' : ''}`}
                  onClick={() => {
                    setEducationLevel(lv);
                    triggerEtch();
                    advanceFromField('educationLevel');
                  }}
                >
                  {educationLevel === lv ? <Check size={13} /> : null}
                  {lv}
                </button>
              ))}
            </div>
          ) : (
            <div className="onboard-inline-row">
              {currentEditingField === 'name' ? (
                <input
                  ref={activeInputRef}
                  id="ob-name"
                  name="name"
                  type="text"
                  className="onboard-inline-input"
                  autoComplete="name"
                  placeholder="输入真实姓名"
                  value={name}
                  onChange={(e) => {
                    setFieldError('');
                    setName(e.target.value);
                    triggerEtch();
                  }}
                />
              ) : null}

              {currentEditingField === 'phone' ? (
                <input
                  ref={activeInputRef}
                  id="ob-phone"
                  name="phone"
                  type="tel"
                  className="onboard-inline-input"
                  autoComplete="tel"
                  spellCheck={false}
                  placeholder="11 位中国大陆手机号"
                  value={phone}
                  onChange={(e) => {
                    setFieldError('');
                    setPhone(e.target.value);
                    triggerEtch();
                  }}
                />
              ) : null}

              {currentEditingField === 'birthDate' ? (
                <input
                  ref={activeInputRef}
                  id="ob-birth"
                  name="birthDate"
                  type="date"
                  className="onboard-inline-input"
                  max={getTodayPlainDate()}
                  value={birthDate}
                  onChange={(e) => {
                    setFieldError('');
                    setBirthDate(e.target.value);
                    triggerEtch();
                  }}
                />
              ) : null}

              {currentEditingField === 'school' ? (
                <input
                  ref={activeInputRef}
                  id="ob-school"
                  name="school"
                  type="text"
                  className="onboard-inline-input"
                  placeholder="例如：清华大学"
                  value={school}
                  onChange={(e) => {
                    setFieldError('');
                    setSchool(e.target.value);
                    triggerEtch();
                  }}
                />
              ) : null}

              {currentEditingField === 'major' ? (
                <input
                  ref={activeInputRef}
                  id="ob-major"
                  name="major"
                  type="text"
                  className="onboard-inline-input"
                  placeholder="例如：人工智能"
                  value={major}
                  onChange={(e) => {
                    setFieldError('');
                    setMajor(e.target.value);
                    triggerEtch();
                  }}
                />
              ) : null}

              {currentEditingField === 'password' ? (
                <div className="onboard-inline-pwd-box">
                  <input
                    ref={activeInputRef}
                    id="ob-pwd"
                    name="password"
                    type={showPwd ? 'text' : 'password'}
                    className="onboard-inline-input"
                    autoComplete="new-password"
                    placeholder="设置至少 6 位密码"
                    value={password}
                    onChange={(e) => {
                      setFieldError('');
                      setPassword(e.target.value);
                    }}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPwd((v) => !v)}
                  >
                    {showPwd ? '隐藏' : '显示'}
                  </button>
                </div>
              ) : null}

              <button
                type="submit"
                className="btn btn-primary btn-sm"
                style={{ minHeight: 40, padding: '0 14px', whiteSpace: 'nowrap' }}
                disabled={submitting}
              >
                {currentEditingField === 'password' && allRequiredValid ? (
                  <>
                    <Zap size={14} />
                    点亮入职
                  </>
                ) : (
                  <>
                    下一项
                    <ArrowRight size={14} />
                  </>
                )}
              </button>
            </div>
          )}
        </form>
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
