import { useEffect, useState } from 'react';
import { ArrowRight, Download, Sparkles } from 'lucide-react';
import { generateWelcomePosterDataUrl } from '../lib/badgeCanvas';
import { playArrivalDrop, playClick, playTumblerLock } from '../lib/sound';
import type { EmployeeProfile } from '../types';
import { LanyardBadge3D } from './LanyardBadge3D';
import { ModalDialog } from './ModalDialog';
import { triggerParticleBurst } from './ParticleBurst';

const GLYPHS = '0123456789ABCDEFW-';

export function MintingCeremony({
  employee,
  onClose,
  onGoProfile
}: {
  employee: EmployeeProfile | null;
  onClose: () => void;
  onGoProfile: (id: number) => void;
}) {
  const targetCode = employee?.employeeNo || 'WD-001';
  const targetChars = targetCode.split('');

  const [lockedCount, setLockedCount] = useState(0);
  const [displayChars, setDisplayChars] = useState<string[]>(() => targetChars.map(() => '0'));
  const [impactPulse, setImpactPulse] = useState(false);
  const [posterSaving, setPosterSaving] = useState(false);

  const isMinted = lockedCount >= targetChars.length;

  useEffect(() => {
    if (!employee) return undefined;
    const chars = (employee.employeeNo || 'WD-001').split('');
    setLockedCount(0);
    setImpactPulse(false);
    setDisplayChars(chars.map((_, i) => (chars[i] === '-' ? '-' : '0')));

    let currentLocked = 0;

    const rollTimer = window.setInterval(() => {
      setDisplayChars(
        chars.map((ch, idx) => {
          if (idx < currentLocked || ch === '-') return ch;
          return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        })
      );
    }, 45);

    const lockTimer = window.setInterval(() => {
      currentLocked += 1;
      if (currentLocked < chars.length && chars[currentLocked] === '-') {
        currentLocked += 1;
      }
      setLockedCount(currentLocked);
      const finalStep = currentLocked >= chars.length;
      playTumblerLock(finalStep);

      if (finalStep) {
        window.clearInterval(rollTimer);
        window.clearInterval(lockTimer);
        setDisplayChars(chars);
        setImpactPulse(true);
        playArrivalDrop();
        triggerParticleBurst();
      }
    }, 210);

    return () => {
      window.clearInterval(rollTimer);
      window.clearInterval(lockTimer);
    };
  }, [employee?.id, employee?.employeeNo]);

  const handleDownloadPoster = async () => {
    if (!employee || posterSaving) return;
    playClick();
    setPosterSaving(true);
    try {
      const url = await generateWelcomePosterDataUrl(employee, employee.status === 'active' ? 'aurora' : 'obsidian');
      const a = document.createElement('a');
      a.download = `${employee.employeeNo || employee.name}-维度官方授牌海报.png`;
      a.href = url;
      a.click();
    } finally {
      setPosterSaving(false);
    }
  };

  return (
    <ModalDialog
      open={Boolean(employee)}
      onClose={onClose}
      title={!isMinted ? '机械锁码铸造维度工号…' : `工号铸造完成 · ${targetCode}`}
      wide
    >
      {employee ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className={`mint-stage${impactPulse ? ' is-impact' : ''}`}>
            <div className="mint-code-label">
              <Sparkles size={15} />
              {!isMinted ? 'MECHANICAL SERIAL TUMBLER LOCKING' : 'OFFICIAL WEIDU CREDENTIAL MINTED'}
            </div>

            <div className="mint-tumbler-row" aria-label={`铸造工号 ${targetCode}`}>
              {displayChars.map((ch, idx) => {
                const locked = idx < lockedCount || ch === '-';
                return (
                  <span
                    key={`${idx}-${ch}`}
                    className={`mint-tumbler-cell mono${locked ? ' is-locked' : ''}`}
                  >
                    {ch}
                  </span>
                );
              })}
            </div>

            <div style={{ fontSize: 13, color: '#94a3b8' }}>
              {!isMinted
                ? '正在逐位锁定唯一身份序列并激活全息金属卡面…'
                : `${employee.name} 已从 1F 入职大厅正式进驻「${employee.department} · ${employee.jobTitle}」`}
            </div>
          </div>

          {isMinted ? (
            <>
              <LanyardBadge3D employee={employee} impulseKey={1} height={400} />
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={handleDownloadPoster} disabled={posterSaving}>
                  <Download size={14} />
                  {posterSaving ? '合成海报…' : '下载欢迎海报 PNG'}
                </button>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" className="btn btn-secondary" onClick={onClose}>留在审核台</button>
                  <button type="button" className="btn btn-primary" onClick={() => { onClose(); onGoProfile(employee.id); }}>
                    前往 TA 的个人档案
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </ModalDialog>
  );
}
