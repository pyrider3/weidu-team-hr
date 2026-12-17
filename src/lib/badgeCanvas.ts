import { getTodayPlainDate } from './dates';
import { EMPLOYEE_STATUS_META, formatYuan } from './format';
import type { EmployeeProfile } from '../types';

export type BadgeTier = 'aurora' | 'obsidian' | 'frost';

export type OnboardBadgeField =
  | 'photo'
  | 'name'
  | 'gender'
  | 'phone'
  | 'birthDate'
  | 'educationLevel'
  | 'school'
  | 'major'
  | 'password';

export interface BadgeInteractiveState {
  activeField: OnboardBadgeField | null;
  hoveredField?: OnboardBadgeField | null;
  passwordLength?: number;
  completionPct?: number;
  nameEmpty?: boolean;
  phoneEmpty?: boolean;
  birthDateEmpty?: boolean;
  schoolEmpty?: boolean;
  majorEmpty?: boolean;
}

export const BADGE_SLOT_RECTS: Record<
  OnboardBadgeField,
  { x: number; y: number; w: number; h: number }
> = {
  photo: { x: 74, y: 248, w: 876, h: 500 },
  name: { x: 64, y: 778, w: 636, h: 120 },
  gender: { x: 718, y: 794, w: 232, h: 90 },
  phone: { x: 64, y: 1024, w: 432, h: 118 },
  birthDate: { x: 528, y: 1024, w: 432, h: 118 },
  educationLevel: { x: 64, y: 1156, w: 432, h: 118 },
  school: { x: 528, y: 1156, w: 432, h: 118 },
  major: { x: 64, y: 1288, w: 432, h: 118 },
  password: { x: 528, y: 1288, w: 432, h: 118 }
};

export function hitTestBadgeUv(u: number, v: number): OnboardBadgeField | null {
  const cx = u * 1024;
  const cy = (1 - v) * 1520;
  for (const [field, r] of Object.entries(BADGE_SLOT_RECTS) as Array<
    [OnboardBadgeField, { x: number; y: number; w: number; h: number }]
  >) {
    if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) {
      return field;
    }
  }
  return null;
}

export const TIER_LABEL: Record<BadgeTier, string> = {
  aurora: '星曜全息黑金',
  obsidian: '拉丝黑曜钛',
  frost: '冰蓝晶透玻璃'
};

export function resolveDefaultTier(
  employee: EmployeeProfile,
  isTopPerformer?: boolean,
  totalPerformanceCents = 0
): BadgeTier {
  if (isTopPerformer || totalPerformanceCents >= 10000000) return 'aurora';
  if (employee.status === 'active') return 'obsidian';
  return 'frost';
}

export function computeTenureDays(hireDate: string | null): number | null {
  if (!hireDate || !/^\d{4}-\d{2}-\d{2}$/.test(hireDate)) return null;
  try {
    const start = Temporal.PlainDate.from(hireDate);
    const today = Temporal.Now.plainDateISO();
    const diff = start.until(today, { largestUnit: 'days' }).days;
    return diff >= 0 ? diff + 1 : 0;
  } catch {
    return null;
  }
}

export function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function loadPhotoElement(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('image load failed'));
      img.src = url;
    });
    return img;
  } catch {
    return null;
  }
}

export async function paintFrontCanvas(
  canvas: HTMLCanvasElement,
  employee: EmployeeProfile,
  tier: BadgeTier,
  photoImg: HTMLImageElement | null,
  interactive?: BadgeInteractiveState
): Promise<void> {
  const W = 1024;
  const H = 1520;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const statusMeta = EMPLOYEE_STATUS_META[employee.status];

  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (tier === 'aurora') {
    bg.addColorStop(0, '#070912');
    bg.addColorStop(0.45, '#171937');
    bg.addColorStop(1, '#2d1f0a');
  } else if (tier === 'obsidian') {
    bg.addColorStop(0, '#090b11');
    bg.addColorStop(0.5, '#101524');
    bg.addColorStop(1, '#07090f');
  } else {
    bg.addColorStop(0, '#0a162c');
    bg.addColorStop(0.5, '#112447');
    bg.addColorStop(1, '#070e1c');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 2;
  for (let x = 80; x < W; x += 120) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  const orb = ctx.createRadialGradient(840, 200, 20, 840, 200, 520);
  orb.addColorStop(0, tier === 'aurora' ? 'rgba(228,184,91,0.16)' : 'rgba(96,165,250,0.10)');
  orb.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, W, H);

  // Punch-hole slot outline at top
  ctx.fillStyle = '#030407';
  drawRoundedRectPath(ctx, 432, 54, 160, 34, 17);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Brand top row
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 34px "Inter", "PingFang SC", sans-serif';
  ctx.fillText('DIMENSION', 74, 166);
  ctx.fillStyle = tier === 'aurora' ? '#fde68a' : '#93c5fd';
  ctx.font = '600 24px ui-monospace, monospace';
  ctx.fillText(TIER_LABEL[tier], 74, 206);

  // Serial pill
  const serial = employee.employeeNo || 'WD-PENDING';
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  drawRoundedRectPath(ctx, 640, 128, 310, 68, 34);
  ctx.fill();
  ctx.strokeStyle = tier === 'aurora' ? 'rgba(253,230,138,0.45)' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.font = '700 34px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(serial, 795, 174);
  ctx.textAlign = 'left';

  // Portrait frame & lower content (interactive mode vs standard static mode)
  if (interactive) {
    const drawSlotBox = (
      r: { x: number; y: number; w: number; h: number },
      field: OnboardBadgeField,
      radius = 24,
      dashedEmpty = false
    ) => {
      const isActive = interactive.activeField === field;
      const isHovered = interactive.hoveredField === field;
      ctx.save();
      drawRoundedRectPath(ctx, r.x, r.y, r.w, r.h, radius);
      ctx.fillStyle = isActive
        ? 'rgba(56, 189, 248, 0.16)'
        : isHovered
          ? 'rgba(147, 197, 253, 0.10)'
          : 'rgba(5, 8, 18, 0.34)';
      ctx.fill();
      if (dashedEmpty && !isActive && !isHovered) {
        ctx.setLineDash([12, 10]);
      }
      if (isActive) {
        ctx.shadowColor = tier === 'aurora' ? 'rgba(253, 230, 138, 0.7)' : 'rgba(56, 189, 248, 0.75)';
        ctx.shadowBlur = 22;
      }
      ctx.strokeStyle = isActive
        ? tier === 'aurora'
          ? '#fde68a'
          : '#38bdf8'
        : isHovered
          ? 'rgba(147, 197, 253, 0.72)'
          : 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = isActive ? 5 : isHovered ? 3.5 : 2.5;
      ctx.stroke();
      ctx.restore();
    };

    const pr = BADGE_SLOT_RECTS.photo;
    ctx.save();
    drawRoundedRectPath(ctx, pr.x, pr.y, pr.w, pr.h, 36);
    ctx.clip();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
    if (photoImg) {
      const scale = Math.max(pr.w / photoImg.width, pr.h / photoImg.height);
      const dw = photoImg.width * scale;
      const dh = photoImg.height * scale;
      ctx.drawImage(photoImg, pr.x + (pr.w - dw) / 2, pr.y + (pr.h - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#0d1526';
      ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 200px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((employee.name || '新').slice(0, 1), pr.x + pr.w / 2, pr.y + pr.h / 2 - 10);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
    // Bottom-right photo action pill
    ctx.fillStyle = 'rgba(5, 8, 18, 0.78)';
    const chipW = photoImg ? 186 : 244;
    const chipX = pr.x + pr.w - chipW - 22;
    const chipY = pr.y + pr.h - 76;
    drawRoundedRectPath(ctx, chipX, chipY, chipW, 54, 27);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 24px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(photoImg ? '更换照片' : '点击上传照片', chipX + chipW / 2, chipY + 36);
    ctx.textAlign = 'left';
    ctx.restore();
    drawSlotBox(pr, 'photo', 36, !photoImg);

    // Name & Gender slots
    const nr = BADGE_SLOT_RECTS.name;
    drawSlotBox(nr, 'name', 26, false);
    ctx.save();
    drawRoundedRectPath(ctx, nr.x, nr.y, nr.w, nr.h, 26);
    ctx.clip();
    ctx.fillStyle = interactive.nameEmpty ? 'rgba(226, 232, 240, 0.42)' : '#ffffff';
    ctx.font = interactive.nameEmpty
      ? '700 48px "PingFang SC", sans-serif'
      : '800 66px "PingFang SC", sans-serif';
    ctx.fillText(
      interactive.nameEmpty ? '点击填写姓名 *' : (employee.name || '').slice(0, 10),
      nr.x + 28,
      nr.y + (interactive.nameEmpty ? 76 : 82)
    );
    ctx.restore();

    const gr = BADGE_SLOT_RECTS.gender;
    drawSlotBox(gr, 'gender', 24, false);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 38px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${employee.gender}  ▾`, gr.x + gr.w / 2, gr.y + 58);
    ctx.textAlign = 'left';

    // Status pill & completion bar
    const pillY = 922;
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    drawRoundedRectPath(ctx, 74, pillY, 210, 52, 26);
    ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(106, pillY + 26, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '600 26px "PingFang SC", sans-serif';
    ctx.fillText(statusMeta.label, 128, pillY + 35);

    const pct = Math.max(0, Math.min(100, interactive.completionPct ?? 0));
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    drawRoundedRectPath(ctx, 640, pillY + 18, 200, 16, 8);
    ctx.fill();
    const fillGrad = ctx.createLinearGradient(640, 0, 840, 0);
    fillGrad.addColorStop(0, '#38bdf8');
    fillGrad.addColorStop(1, '#fde68a');
    ctx.fillStyle = fillGrad;
    drawRoundedRectPath(ctx, 640, pillY + 18, Math.max(18, (200 * pct) / 100), 16, 8);
    ctx.fill();
    ctx.fillStyle = tier === 'aurora' ? '#fde68a' : '#93c5fd';
    ctx.font = '700 28px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${pct}%`, 950, pillY + 36);
    ctx.textAlign = 'left';

    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(64, 1000);
    ctx.lineTo(960, 1000);
    ctx.stroke();

    const interactiveCells: Array<{
      field: OnboardBadgeField;
      label: string;
      value: string;
      isEmpty: boolean;
    }> = [
      {
        field: 'phone',
        label: '联系电话 *',
        value: interactive.phoneEmpty ? '点击填手机号' : employee.phone,
        isEmpty: Boolean(interactive.phoneEmpty)
      },
      {
        field: 'birthDate',
        label: employee.age !== null ? `出生日期 * · ${employee.age}岁` : '出生日期 *',
        value: interactive.birthDateEmpty ? '点击选日期' : employee.birthDate || '',
        isEmpty: Boolean(interactive.birthDateEmpty)
      },
      {
        field: 'educationLevel',
        label: '最高学历 *',
        value: `${employee.educationLevel}  ▾`,
        isEmpty: false
      },
      {
        field: 'school',
        label: '毕业学校 *',
        value: interactive.schoolEmpty ? '点击填学校' : employee.school,
        isEmpty: Boolean(interactive.schoolEmpty)
      },
      {
        field: 'major',
        label: '所学专业 *',
        value: interactive.majorEmpty ? '点击填专业' : employee.major,
        isEmpty: Boolean(interactive.majorEmpty)
      },
      {
        field: 'password',
        label: '登录密码（≥6位）*',
        value:
          (interactive.passwordLength ?? 0) > 0
            ? '●'.repeat(Math.min(10, interactive.passwordLength ?? 0))
            : '点击设密码',
        isEmpty: (interactive.passwordLength ?? 0) === 0
      }
    ];

    interactiveCells.forEach((cell) => {
      const r = BADGE_SLOT_RECTS[cell.field];
      drawSlotBox(r, cell.field, 22, false);
      ctx.save();
      drawRoundedRectPath(ctx, r.x, r.y, r.w, r.h, 22);
      ctx.clip();
      ctx.fillStyle = interactive.activeField === cell.field ? '#fde68a' : '#93c5fd';
      ctx.font = '600 24px "PingFang SC", sans-serif';
      ctx.fillText(cell.label, r.x + 22, r.y + 38);
      ctx.fillStyle = cell.isEmpty ? 'rgba(226, 232, 240, 0.42)' : '#ffffff';
      ctx.font = '700 34px "PingFang SC", sans-serif';
      ctx.fillText(String(cell.value).slice(0, 14), r.x + 22, r.y + 90);
      ctx.restore();
    });
  } else {
    const photoX = 74;
    const photoY = 266;
    const photoW = 876;
    const photoH = 540;
    ctx.save();
    drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 40);
    ctx.clip();
    ctx.fillStyle = '#111827';
    ctx.fillRect(photoX, photoY, photoW, photoH);
    if (photoImg) {
      const scale = Math.max(photoW / photoImg.width, photoH / photoImg.height);
      const dw = photoImg.width * scale;
      const dh = photoImg.height * scale;
      ctx.drawImage(photoImg, photoX + (photoW - dw) / 2, photoY + (photoH - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(photoX, photoY, photoW, photoH);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 220px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((employee.name || '新').slice(0, 1), photoX + photoW / 2, photoY + photoH / 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();

    drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 40);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Name & Status
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 84px "PingFang SC", sans-serif';
    ctx.fillText(employee.name || '新成员', 74, 915);

    const roleLine =
      employee.status === 'pending'
        ? ''
        : [employee.department, employee.jobTitle].filter((s) => s && s.trim()).join('  ·  ');
    if (roleLine) {
      ctx.fillStyle = tier === 'aurora' ? '#fde68a' : '#60a5fa';
      ctx.font = '600 34px "PingFang SC", sans-serif';
      ctx.fillText(roleLine, 74, 976);
    }

    const pillY = roleLine ? 1012 : 956;
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    drawRoundedRectPath(ctx, 74, pillY, 210, 52, 26);
    ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(106, pillY + 26, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '600 26px "PingFang SC", sans-serif';
    ctx.fillText(statusMeta.label, 128, pillY + 35);

    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(74, 1110);
    ctx.lineTo(950, 1110);
    ctx.stroke();

    const rows: Array<[string, string]> = [
      ['入职日期', employee.hireDate || '待审核'],
      ['联系电话', employee.phone || '待填写'],
      ['最高学历', `${employee.educationLevel} · ${employee.school || '待填写'}`],
      ['专业 / 年龄', `${employee.major || '待填写'}${employee.age !== null ? ` · ${employee.age}岁` : ''}`]
    ];
    rows.forEach(([label, value], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 74 + col * 450;
      const y = 1185 + row * 140;
      ctx.fillStyle = '#7e879c';
      ctx.font = '600 24px "PingFang SC", sans-serif';
      ctx.fillText(label, x, y);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 32px "PingFang SC", sans-serif';
      ctx.fillText(String(value).slice(0, 18), x, y + 48);
    });
  }

  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  ctx.font = '600 20px ui-monospace, monospace';
  ctx.fillText('WEIDU DIMENSION OS  //  ACCESS CREDENTIAL', 74, 1466);
}

export function paintBackCanvas(
  canvas: HTMLCanvasElement,
  employee: EmployeeProfile,
  tier: BadgeTier,
  totalPerformanceCents: number
): void {
  const W = 1024;
  const H = 1520;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const tenureDays = computeTenureDays(employee.hireDate);

  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (tier === 'frost') {
    bg.addColorStop(0, '#0f203c');
    bg.addColorStop(1, '#091121');
  } else if (tier === 'aurora') {
    bg.addColorStop(0, '#0b0e18');
    bg.addColorStop(0.55, '#15192e');
    bg.addColorStop(1, '#241a0b');
  } else {
    bg.addColorStop(0, '#0b0e16');
    bg.addColorStop(1, '#121826');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 2;
  for (let x = 80; x < W; x += 120) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // Magnetic stripe
  ctx.fillStyle = '#020305';
  ctx.fillRect(0, 140, W, 118);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 140);
  ctx.lineTo(W, 140);
  ctx.moveTo(0, 258);
  ctx.lineTo(W, 258);
  ctx.stroke();

  ctx.fillStyle = '#93c5fd';
  ctx.font = '700 24px ui-monospace, monospace';
  ctx.fillText('DIMENSION SECURITY CREDENTIAL', 74, 355);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 62px "PingFang SC", sans-serif';
  ctx.fillText(tenureDays !== null ? `加入维度第 ${tenureDays} 天` : '维度入职待激活', 74, 445);

  ctx.fillStyle = '#e4b85b';
  ctx.font = '600 32px "PingFang SC", sans-serif';
  ctx.fillText(
    totalPerformanceCents > 0
      ? `累计已确认业绩：${formatYuan(totalPerformanceCents)}`
      : '维度团队官方数字身份凭证',
    74,
    510
  );

  const seedStr = employee.employeeNo || employee.phone || employee.name || 'WEIDU';
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const mx = 74;
  const my = 590;
  const cell = 64;
  const gap = 14;
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  drawRoundedRectPath(ctx, mx - 24, my - 24, 5 * cell + 4 * gap + 48, 5 * cell + 4 * gap + 48, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let i = 0; i < 25; i += 1) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const on = (hash & 1) === 1 || i === 0 || i === 4 || i === 20 || i === 24;
    const r = Math.floor(i / 5);
    const c = i % 5;
    ctx.fillStyle = on ? '#e4b85b' : 'rgba(255,255,255,0.1)';
    drawRoundedRectPath(ctx, mx + c * (cell + gap), my + r * (cell + gap), cell, cell, 12);
    ctx.fill();
  }

  const details: Array<[string, string]> = [
    ['工号标识', employee.employeeNo || 'PENDING'],
    ['性别 / 年龄', `${employee.gender} · ${employee.age !== null ? `${employee.age}岁` : '—'}`],
    ['毕业院校', employee.school || '—'],
    ['所学专业', employee.major || '—']
  ];
  details.forEach(([k, v], idx) => {
    const y = 1070 + idx * 92;
    ctx.fillStyle = '#7e879c';
    ctx.font = '600 24px "PingFang SC", sans-serif';
    ctx.fillText(k, 74, y);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 30px "PingFang SC", sans-serif';
    ctx.fillText(String(v).slice(0, 26), 280, y);
  });

  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.font = '600 22px ui-monospace, monospace';
  ctx.fillText('VERIFIED BY WEIDU DIMENSION HR  ·  DRAG & FLING ENABLED', 74, 1466);
}

/**
 * High-contrast miniature badge texture (320x476) used on floating 3D badges inside the 3D HQ building.
 */
export function paintMiniBadgeCanvas(
  canvas: HTMLCanvasElement,
  employee: EmployeeProfile,
  tier: BadgeTier,
  photoImg: HTMLImageElement | null,
  badgeSubtitle?: string
): void {
  const W = 320;
  const H = 476;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (tier === 'aurora') {
    bg.addColorStop(0, '#101222');
    bg.addColorStop(0.55, '#1e203e');
    bg.addColorStop(1, '#3b280b');
  } else if (tier === 'obsidian') {
    bg.addColorStop(0, '#0c1222');
    bg.addColorStop(1, '#15223e');
  } else {
    bg.addColorStop(0, '#102446');
    bg.addColorStop(1, '#1a3868');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const accent = tier === 'aurora' ? '#fbbf24' : tier === 'obsidian' ? '#60a5fa' : '#f59e0b';

  // Crisp outer perimeter frame so miniature 3D card pops against dark interior walls
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Top Serial Pill
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  drawRoundedRectPath(ctx, 26, 28, W - 52, 44, 22);
  ctx.fill();
  ctx.fillStyle = tier === 'aurora' ? '#fde68a' : '#bfdbfe';
  ctx.font = '700 22px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(employee.employeeNo || '1F · 待铸号', W / 2, 58);

  // Avatar / Initial block
  const px = 38;
  const py = 92;
  const pw = W - 76;
  const ph = 186;
  ctx.save();
  drawRoundedRectPath(ctx, px, py, pw, ph, 24);
  ctx.clip();
  if (photoImg) {
    const scale = Math.max(pw / photoImg.width, ph / photoImg.height);
    const dw = photoImg.width * scale;
    const dh = photoImg.height * scale;
    ctx.drawImage(photoImg, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 104px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((employee.name || '新').slice(0, 1), px + pw / 2, py + ph / 2);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();

  drawRoundedRectPath(ctx, px, py, pw, ph, 24);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Name & role
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 42px "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText((employee.name || '新成员').slice(0, 7), W / 2, 342);

  ctx.fillStyle = tier === 'aurora' ? '#fde68a' : '#93c5fd';
  ctx.font = '600 20px "PingFang SC", sans-serif';
  ctx.fillText((badgeSubtitle || employee.jobTitle || employee.department).slice(0, 14), W / 2, 384);

  // Bottom energy light bar
  ctx.fillStyle = accent;
  drawRoundedRectPath(ctx, 42, H - 52, W - 84, 14, 7);
  ctx.fill();
  ctx.textAlign = 'left';
}

/**
 * Renders a 1080x1920 vertical celebration poster PNG containing the member's 3D-styled badge.
 */
export async function generateWelcomePosterDataUrl(
  employee: EmployeeProfile,
  tier: BadgeTier,
  memberOrder?: number
): Promise<string> {
  const W = 1080;
  const H = 1920;
  const poster = document.createElement('canvas');
  poster.width = W;
  poster.height = H;
  const ctx = poster.getContext('2d')!;

  // Deep optical dark canvas background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#05070e');
  bg.addColorStop(0.5, '#0b1020');
  bg.addColorStop(1, '#070912');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Radial aurora highlights
  const topGlow = ctx.createRadialGradient(W * 0.5, 420, 40, W * 0.5, 420, 680);
  topGlow.addColorStop(0, tier === 'aurora' ? 'rgba(228, 184, 91, 0.28)' : 'rgba(59, 130, 246, 0.26)');
  topGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, W, H);

  const botGlow = ctx.createRadialGradient(W * 0.2, 1620, 30, W * 0.2, 1620, 560);
  botGlow.addColorStop(0, 'rgba(139, 92, 246, 0.2)');
  botGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = botGlow;
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1.5;
  for (let x = 90; x < W; x += 150) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 120; y < H; y += 150) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Top HUD row
  ctx.fillStyle = '#93c5fd';
  ctx.font = '700 24px ui-monospace, monospace';
  ctx.fillText('DIMENSION HQ  //  1F LOBBY ACTIVATED', 84, 112);

  if (memberOrder) {
    const orderLabel = `MEMBER NO.${String(memberOrder).padStart(3, '0')}`;
    ctx.fillStyle = 'rgba(228, 184, 91, 0.14)';
    drawRoundedRectPath(ctx, 730, 74, 266, 54, 27);
    ctx.fill();
    ctx.strokeStyle = 'rgba(228, 184, 91, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 22px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(orderLabel, 863, 108);
    ctx.textAlign = 'left';
  }

  // Lanyard strap rising from top center to badge
  const badgeW = 580;
  const badgeH = 860;
  const badgeX = (W - badgeW) / 2;
  const badgeY = 278;

  ctx.fillStyle = '#0d111b';
  ctx.fillRect(W / 2 - 42, 0, 84, badgeY - 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(W / 2 - 42, -4, 84, badgeY - 8);
  ctx.save();
  ctx.translate(W / 2, badgeY * 0.48);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.font = '700 18px "Inter", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DIMENSION · 维度', 0, 6);
  ctx.restore();

  // Metallic clasp
  ctx.fillStyle = '#cbd5e1';
  drawRoundedRectPath(ctx, W / 2 - 44, badgeY - 22, 88, 34, 10);
  ctx.fill();

  // Render full-resolution front card offscreen and composite
  const cardCanvas = document.createElement('canvas');
  const photoImg = await loadPhotoElement(employee.photoUrl);
  await paintFrontCanvas(cardCanvas, employee, tier, photoImg);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 70;
  ctx.shadowOffsetY = 28;
  drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 36);
  ctx.fillStyle = '#090b10';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 36);
  ctx.clip();
  ctx.drawImage(cardCanvas, badgeX, badgeY, badgeW, badgeH);
  ctx.restore();

  // Chamfered outer bezel sheen
  drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 36);
  ctx.strokeStyle = tier === 'aurora' ? 'rgba(253, 230, 138, 0.58)' : 'rgba(147, 197, 253, 0.45)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Bottom Celebration Typography
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e4b85b';
  ctx.font = '700 24px ui-monospace, monospace';
  ctx.fillText('WELCOME TO WEIDU DIMENSION', W / 2, 1245);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 68px "PingFang SC", sans-serif';
  ctx.fillText(`欢迎加入维度团队，${employee.name}`, W / 2, 1340);

  const posterRoleLine =
    employee.status === 'pending'
      ? ''
      : [employee.department, employee.jobTitle].filter((s) => s && s.trim()).join('  ·  ');
  if (posterRoleLine) {
    ctx.fillStyle = '#93c5fd';
    ctx.font = '600 32px "PingFang SC", sans-serif';
    ctx.fillText(posterRoleLine, W / 2, 1412);
  }

  const joinDate = employee.hireDate || getTodayPlainDate();
  const dateY = posterRoleLine ? 1475 : 1425;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 26px "PingFang SC", sans-serif';
  ctx.fillText(`入驻坐标：维度总部 1F 玻璃入职大厅 · ${joinDate}`, W / 2, dateY);

  // Decorative divider
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, 1555);
  ctx.lineTo(W - 140, 1555);
  ctx.stroke();

  // Verification seal footer
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  drawRoundedRectPath(ctx, 180, 1610, W - 360, 132, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.font = '700 26px ui-monospace, monospace';
  ctx.fillText(employee.employeeNo ? `CREDENTIAL ${employee.employeeNo}` : '1F LOBBY · PENDING SERIAL MINTING', W / 2, 1668);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 22px "PingFang SC", sans-serif';
  ctx.fillText(`${employee.educationLevel} · ${employee.school} · ${employee.major}`, W / 2, 1712);

  ctx.fillStyle = 'rgba(255,255,255,0.36)';
  ctx.font = '600 20px ui-monospace, monospace';
  ctx.fillText('WEIDU DIMENSION OS  //  OFFICIAL ONBOARDING CERTIFICATE', W / 2, 1846);
  ctx.textAlign = 'left';

  return poster.toDataURL('image/png');
}
