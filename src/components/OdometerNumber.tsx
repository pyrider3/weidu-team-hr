import { useEffect, useRef, useState } from 'react';

interface OdometerNumberProps {
  value: number;
  formatter?: (val: number) => string;
  duration?: number;
}

export function OdometerNumber({
  value,
  formatter = (v) => String(Math.round(v)),
  duration = 560
}: OdometerNumberProps) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    prevRef.current = value;

    const reduced = typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || from === to) {
      setDisplay(to);
      return undefined;
    }

    const start = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setDisplay(from + (to - from) * eased);
      if (progress < 1) rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration]);

  return <span className="tabular-nums">{formatter(display)}</span>;
}
