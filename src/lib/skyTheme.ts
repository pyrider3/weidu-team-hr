export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface SkyState {
  hourFloat: number;
  phase: SkyPhase;
  label: string;
  clockText: string;
  timeShort: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  cloudOpacity: number;
  starOpacity: number;
  windowGlow: number;
  sunPos: { x: number; y: number; visible: boolean };
  moonPos: { x: number; y: number; visible: boolean };
  isDarkSky: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(lerp(r1, r2, t));
  const g = Math.round(lerp(g1, g2, t));
  const bl = Math.round(lerp(b1, b2, t));
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

interface Keyframe {
  h: number;
  top: string;
  mid: string;
  bottom: string;
}

const KEYFRAMES: Keyframe[] = [
  { h: 0, top: '#050816', mid: '#0b132b', bottom: '#172554' },
  { h: 5, top: '#090d24', mid: '#17224d', bottom: '#2b3266' },
  { h: 6.5, top: '#2b3d7a', mid: '#7c538c', bottom: '#f59e6c' },
  { h: 8.5, top: '#7cb8eb', mid: '#c4def7', bottom: '#eef5fc' },
  { h: 12, top: '#66a9e8', mid: '#b8d7f5', bottom: '#e9f2fc' },
  { h: 16.5, top: '#78b2ea', mid: '#c6dff6', bottom: '#eef3fa' },
  { h: 18, top: '#2c3d75', mid: '#9c5a7a', bottom: '#f29f67' },
  { h: 19.5, top: '#111936', mid: '#1e2c59', bottom: '#353d6e' },
  { h: 24, top: '#050816', mid: '#0b132b', bottom: '#172554' }
];

export function getNowHourFloat(): number {
  if (typeof Temporal !== 'undefined') {
    const t = Temporal.Now.plainTimeISO();
    return t.hour + t.minute / 60;
  }
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
}

export function getSkyState(hourInput: number): SkyState {
  const hourFloat = ((hourInput % 24) + 24) % 24;
  let k0 = KEYFRAMES[0];
  let k1 = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i += 1) {
    if (hourFloat >= KEYFRAMES[i].h && hourFloat <= KEYFRAMES[i + 1].h) {
      k0 = KEYFRAMES[i];
      k1 = KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(0.01, k1.h - k0.h);
  const t = (hourFloat - k0.h) / span;

  const skyTop = mixHex(k0.top, k1.top, t);
  const skyMid = mixHex(k0.mid, k1.mid, t);
  const skyBottom = mixHex(k0.bottom, k1.bottom, t);

  let phase: SkyPhase = 'day';
  let label = '晴朗白昼';
  if (hourFloat >= 5.5 && hourFloat < 8) {
    phase = 'dawn';
    label = '清晨微光';
  } else if (hourFloat >= 8 && hourFloat < 17) {
    phase = 'day';
    label = '晴朗白昼';
  } else if (hourFloat >= 17 && hourFloat < 19.3) {
    phase = 'dusk';
    label = '黄金黄昏';
  } else {
    phase = 'night';
    label = '星夜值守';
  }

  const totalMins = Math.round(hourFloat * 60) % (24 * 60);
  const hh = Math.floor(totalMins / 60);
  const mm = totalMins % 60;
  const timeShort = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  const period = hh < 6 ? '凌晨' : hh < 12 ? '上午' : hh < 18 ? '下午' : '晚上';
  const clockText = `${period} ${timeShort}`;

  const sunT = (hourFloat - 6) / 12.5;
  const sunVisible = hourFloat >= 5.6 && hourFloat <= 18.8;
  const sunPos = {
    x: lerp(120, 840, sunT),
    y: 165 - Math.sin(clamp(sunT, 0, 1) * Math.PI) * 120,
    visible: sunVisible
  };

  const nightElapsed = hourFloat >= 18 ? hourFloat - 18 : hourFloat + 6;
  const moonT = nightElapsed / 12;
  const moonVisible = hourFloat >= 18.2 || hourFloat <= 6.2;
  const moonPos = {
    x: lerp(140, 820, moonT),
    y: 155 - Math.sin(clamp(moonT, 0, 1) * Math.PI) * 108,
    visible: moonVisible
  };

  const starOpacity = hourFloat >= 18.5
    ? clamp((hourFloat - 18.5) / 1.5, 0, 1)
    : hourFloat <= 6.2
      ? clamp((6.2 - hourFloat) / 1.5, 0, 1)
      : 0;

  const cloudOpacity = clamp(1 - starOpacity * 0.85, 0.15, 0.9);
  const windowGlow = hourFloat >= 17.5 || hourFloat < 6.5 ? 1 : 0.12;
  const isDarkSky = phase === 'night' || hourFloat >= 18.5 || hourFloat < 6.5;

  return {
    hourFloat, phase, label, clockText, timeShort,
    skyTop, skyMid, skyBottom, cloudOpacity, starOpacity, windowGlow,
    sunPos, moonPos, isDarkSky
  };
}
