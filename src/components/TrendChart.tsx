import { useState } from 'react';
import { formatYuan } from '../lib/format';
import { SpotlightCard } from './SpotlightCard';

interface SeriesPoint {
  month: string;
  confirmedPerformance: number;
  totalIncome: number;
}

export function TrendChart({
  data,
  title = '近 6 个月趋势',
  incomeLabel = '个人总收入',
  privacyMasked = false
}: {
  data: SeriesPoint[];
  title?: string;
  incomeLabel?: string;
  privacyMasked?: boolean;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (!data.length) return null;

  const maxVal = Math.max(100, ...data.map((d) => Math.max(d.confirmedPerformance, d.totalIncome)));
  const width = 620;
  const height = 220;
  const padLeft = 20;
  const padRight = 20;
  const padTop = 24;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const stepX = chartW / Math.max(1, data.length);
  const barW = Math.min(20, stepX * 0.24);

  const linePoints = data.map((pt, i) => {
    const cx = padLeft + stepX * i + stepX / 2;
    const cy = padTop + chartH - (pt.confirmedPerformance / maxVal) * chartH;
    return { x: cx, y: cy };
  });

  const polyline = linePoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = linePoints.length
    ? `M ${linePoints[0].x},${padTop + chartH} ` +
      linePoints.map((p) => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') +
      ` L ${linePoints[linePoints.length - 1].x},${padTop + chartH} Z`
    : '';

  const hovered = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1];

  return (
    <SpotlightCard className="card" style={{ minWidth: 0, overflow: 'hidden' }}>
      <div className="card-header" style={{ marginBottom: 10 }}>
        <div>
          <div className="card-title">{title}</div>
          <div className="card-subtitle">
            {hovered
              ? privacyMasked
                ? `${hovered.month} · 业绩 ¥ •••••• · ${incomeLabel} ¥ ••••••`
                : `${hovered.month} · 业绩 ${formatYuan(hovered.confirmedPerformance)} · ${incomeLabel} ${formatYuan(hovered.totalIncome)}`
              : '单位：人民币（元）'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 14, fontSize: 12, color: 'var(--wd-ink-muted)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 9, height: 9, borderRadius: 99, background: '#60a5fa', boxShadow: '0 0 8px #60a5fa' }} />
            业绩曲线
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 9, height: 9, borderRadius: 3, background: '#e4b85b' }} />
            {incomeLabel}
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', maxWidth: '100%', height: 'auto', display: 'block' }} role="img" aria-label={title}>
        <defs>
          <linearGradient id="perf-area-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#60a5fa" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padTop + chartH * (1 - ratio);
          return <line key={ratio} x1={padLeft} x2={width - padRight} y1={y} y2={y} stroke="var(--wd-border)" strokeDasharray="3 4" />;
        })}

        {areaPath ? <path d={areaPath} fill="url(#perf-area-grad)" /> : null}
        {polyline ? (
          <polyline fill="none" stroke="#60a5fa" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" points={polyline} />
        ) : null}

        {data.map((pt, i) => {
          const cx = padLeft + stepX * i + stepX / 2;
          const perfH = Math.max(2, (pt.confirmedPerformance / maxVal) * chartH);
          const incH = Math.max(2, (pt.totalIncome / maxVal) * chartH);
          const perfY = padTop + chartH - perfH;
          const incY = padTop + chartH - incH;
          const isHot = hoverIdx === i;

          return (
            <g
              key={pt.month}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <rect x={cx - stepX / 2} y={padTop} width={stepX} height={chartH} fill="transparent" />
              <rect
                x={cx - barW - 2}
                y={perfY}
                width={barW}
                height={perfH}
                rx={4}
                fill="#3b82f6"
                opacity={isHot ? 0.95 : 0.48}
              />
              <rect
                x={cx + 2}
                y={incY}
                width={barW}
                height={incH}
                rx={4}
                fill="#e4b85b"
                opacity={isHot ? 1 : 0.82}
              />
              <circle cx={cx} cy={perfY} r={isHot ? 5 : 3.2} fill="#93c5fd" stroke="#06070a" strokeWidth="1.5" />
              <text x={cx} y={height - 10} textAnchor="middle" fontSize="11" fill={isHot ? 'var(--wd-ink)' : 'var(--wd-ink-muted)'}>
                {pt.month.slice(2)}
              </text>
            </g>
          );
        })}
      </svg>
    </SpotlightCard>
  );
}
