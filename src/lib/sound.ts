const STORAGE_KEY = 'weidu_sound';
let ctx: AudioContext | null = null;
let enabled = typeof window !== 'undefined'
  ? window.localStorage.getItem(STORAGE_KEY) !== 'false'
  : true;

function getCtx(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) ctx = new AudioCtx();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function isSoundEnabled(): boolean {
  return enabled;
}

export function setSoundEnabled(next: boolean): void {
  enabled = next;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, next ? 'true' : 'false');
  }
}

export function playClick(): void {
  const audio = getCtx();
  if (!audio) return;
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(680, now);
  osc.frequency.exponentialRampToValueAtTime(220, now + 0.032);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
  osc.connect(gain).connect(audio.destination);
  osc.start(now);
  osc.stop(now + 0.04);
}

export function playTick(): void {
  const audio = getCtx();
  if (!audio) return;
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1180, now);
  osc.frequency.exponentialRampToValueAtTime(740, now + 0.018);
  gain.gain.setValueAtTime(0.045, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
  osc.connect(gain).connect(audio.destination);
  osc.start(now);
  osc.stop(now + 0.025);
}

export function playFlip(): void {
  const audio = getCtx();
  if (!audio) return;
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(260, now);
  osc.frequency.exponentialRampToValueAtTime(560, now + 0.09);
  osc.frequency.exponentialRampToValueAtTime(340, now + 0.16);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.09, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
  osc.connect(gain).connect(audio.destination);
  osc.start(now);
  osc.stop(now + 0.18);
}

export function playMint(): void {
  const audio = getCtx();
  if (!audio) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    const start = audio.currentTime + idx * 0.065;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.1, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + 0.36);
  });
}

export function playWarp(): void {
  const audio = getCtx();
  if (!audio) return;
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(160, now);
  osc.frequency.exponentialRampToValueAtTime(880, now + 0.34);
  gain.gain.setValueAtTime(0.01, now);
  gain.gain.linearRampToValueAtTime(0.11, now + 0.14);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
  osc.connect(gain).connect(audio.destination);
  osc.start(now);
  osc.stop(now + 0.4);
}

export function playLaserEtch(): void {
  const audio = getCtx();
  if (!audio) return;
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(1680, now);
  osc.frequency.exponentialRampToValueAtTime(620, now + 0.068);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.028, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
  osc.connect(gain).connect(audio.destination);
  osc.start(now);
  osc.stop(now + 0.08);
}

export function startChargeHum(): { update: (progress01: number) => void; stop: () => void } {
  const audio = getCtx();
  if (!audio) {
    return { update: () => {}, stop: () => {} };
  }
  const now = audio.currentTime;
  const oscA = audio.createOscillator();
  const oscB = audio.createOscillator();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();

  oscA.type = 'sawtooth';
  oscB.type = 'triangle';
  oscA.frequency.setValueAtTime(90, now);
  oscB.frequency.setValueAtTime(180, now);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(240, now);
  filter.Q.setValueAtTime(3.2, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.06, now + 0.08);

  oscA.connect(filter);
  oscB.connect(filter);
  filter.connect(gain).connect(audio.destination);

  oscA.start(now);
  oscB.start(now);

  let stopped = false;
  return {
    update: (progress01: number) => {
      if (stopped) return;
      const p = Math.max(0, Math.min(1, progress01));
      const t = audio.currentTime;
      oscA.frequency.setTargetAtTime(90 + p * 190, t, 0.04);
      oscB.frequency.setTargetAtTime(180 + p * 380, t, 0.04);
      filter.frequency.setTargetAtTime(240 + p * 1260, t, 0.04);
      gain.gain.setTargetAtTime(0.06 + p * 0.05, t, 0.04);
    },
    stop: () => {
      if (stopped) return;
      stopped = true;
      const t = audio.currentTime;
      try {
        gain.gain.setTargetAtTime(0.0001, t, 0.03);
        oscA.stop(t + 0.08);
        oscB.stop(t + 0.08);
        window.setTimeout(() => {
          try {
            oscA.disconnect();
            oscB.disconnect();
            filter.disconnect();
            gain.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        }, 120);
      } catch {
        // Ignore stopped oscillator errors
      }
    }
  };
}

export function playArrivalDrop(): void {
  const audio = getCtx();
  if (!audio) return;
  const now = audio.currentTime;

  // Sub-bass arrival boom
  const sub = audio.createOscillator();
  const subGain = audio.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(110, now);
  sub.frequency.exponentialRampToValueAtTime(42, now + 0.48);
  subGain.gain.setValueAtTime(0.001, now);
  subGain.gain.linearRampToValueAtTime(0.22, now + 0.025);
  subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
  sub.connect(subGain).connect(audio.destination);
  sub.start(now);
  sub.stop(now + 0.65);

  // Ascending luminous chord
  const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
  notes.forEach((freq, idx) => {
    const start = now + 0.14 + idx * 0.065;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.085, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + 0.58);
  });
}

export function playTumblerLock(isFinal = false): void {
  const audio = getCtx();
  if (!audio) return;
  const now = audio.currentTime;

  const thud = audio.createOscillator();
  const thudGain = audio.createGain();
  thud.type = 'sine';
  thud.frequency.setValueAtTime(isFinal ? 165 : 135, now);
  thud.frequency.exponentialRampToValueAtTime(44, now + 0.11);
  thudGain.gain.setValueAtTime(isFinal ? 0.18 : 0.11, now);
  thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
  thud.connect(thudGain).connect(audio.destination);
  thud.start(now);
  thud.stop(now + 0.14);

  const ping = audio.createOscillator();
  const pingGain = audio.createGain();
  ping.type = 'triangle';
  ping.frequency.setValueAtTime(isFinal ? 1560 : 1180, now);
  pingGain.gain.setValueAtTime(isFinal ? 0.09 : 0.05, now);
  pingGain.gain.exponentialRampToValueAtTime(0.001, now + (isFinal ? 0.24 : 0.09));
  ping.connect(pingGain).connect(audio.destination);
  ping.start(now);
  ping.stop(now + 0.26);
}
