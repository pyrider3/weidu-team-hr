import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
}

export function triggerParticleBurst(origin?: { x: number; y: number }): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('weidu:burst', { detail: origin }));
}

export function ParticleBurst() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let particles: Particle[] = [];
    let rafId = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = ['#fde68a', '#c59a3a', '#60a5fa', '#93c5fd', '#ffffff'];

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles = particles.filter((p) => p.alpha > 0.02);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.16;
        p.vx *= 0.985;
        p.alpha -= p.decay;

        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (particles.length > 0) rafId = requestAnimationFrame(tick);
      else rafId = 0;
    };

    const onBurst = (e: Event) => {
      const detail = (e as CustomEvent<{ x?: number; y?: number } | undefined>).detail;
      const cx = detail?.x ?? window.innerWidth * 0.5;
      const cy = detail?.y ?? window.innerHeight * 0.42;

      for (let i = 0; i < 64; i += 1) {
        const angle = (Math.PI * 2 * i) / 64 + (Math.random() - 0.5) * 0.28;
        const speed = 2.6 + Math.random() * 6.4;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2.2,
          size: 2 + Math.random() * 3,
          color: palette[i % palette.length],
          alpha: 1,
          decay: 0.014 + Math.random() * 0.012
        });
      }
      if (!rafId) rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('weidu:burst', onBurst);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('weidu:burst', onBurst);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 9999 }} />;
}
