import React, { useEffect, useRef, useState } from 'react';
import { computeArcGaugeTicks } from '../../utils/stage23Effects';
import { OdometerNumber } from './OdometerNumber';

interface GhostMeterBarProps {
  label: string;
  value: number;
  max: number;
  unit?: string;
  hint?: string;
  warnAt?: number;
  dangerAt?: number;
}

export const GhostMeterBar: React.FC<GhostMeterBarProps> = ({
  label,
  value,
  max,
  unit = '',
  hint,
  warnAt = 0.75,
  dangerAt = 0.9,
}) => {
  const safeMax = Math.max(0.01, max);
  const pct = Math.max(0, Math.min(100, (value / safeMax) * 100));
  const [ghostPct, setGhostPct] = useState(pct);
  const prevPctRef = useRef(pct);
  const timerRef = useRef<number>(0);

  useEffect(() => {
    const prev = prevPctRef.current;
    prevPctRef.current = pct;

    if (pct < prev - 0.5) {
      setGhostPct((g) => Math.max(g, prev));
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setGhostPct(pct);
      }, 1250);
    } else {
      setGhostPct(pct);
    }
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [pct]);

  const ratio = pct / 100;
  const barColor =
    ratio >= dangerAt
      ? 'bg-rose-500'
      : ratio >= warnAt
      ? 'bg-amber-500'
      : 'bg-emerald-500';
  const ghostDelta = Math.max(0, Math.round(ghostPct - pct));

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-slate-700 dark:text-slate-200">{label}</span>
        <span className="flex items-center gap-1.5 font-mono">
          {ghostDelta > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-bold animate-pulse">
              已释放 -{ghostDelta}%
            </span>
          )}
          <span className="font-bold text-slate-900 dark:text-white">
            {value.toLocaleString()} / {max.toLocaleString()} {unit}
          </span>
        </span>
      </div>
      <div className="relative h-2.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-emerald-400/40 dark:bg-amber-300/35 transition-all duration-700 ease-out"
          style={{ width: `${ghostPct.toFixed(1)}%` }}
        />
        <div
          className={`relative h-full rounded-full transition-all duration-300 ease-out ${barColor}`}
          style={{ width: `${pct.toFixed(1)}%` }}
        />
      </div>
      {hint && <div className="text-[10px] text-slate-400 dark:text-slate-500">{hint}</div>}
    </div>
  );
};

interface ArcBudgetGaugeProps {
  label: string;
  valueText: string;
  ratio: number;
  sublabel?: string;
  warnAt?: number;
  dangerAt?: number;
}

export const ArcBudgetGauge: React.FC<ArcBudgetGaugeProps> = ({
  label,
  valueText,
  ratio,
  sublabel,
  warnAt = 0.75,
  dangerAt = 0.9,
}) => {
  const { ticks, status, clampedPct } = computeArcGaugeTicks(ratio, 28, warnAt, dangerAt);

  const statusColor =
    status === 'danger'
      ? '#f43f5e'
      : status === 'warn'
      ? '#f59e0b'
      : '#10b981';

  const statusBadge =
    status === 'danger'
      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
      : status === 'warn'
      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';

  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-slate-900/65 px-3 py-2">
      <svg viewBox="0 0 128 96" className="w-[86px] h-[64px] shrink-0 select-none">
        {ticks.map((tk) => {
          const stroke = tk.active
            ? tk.tone === 'danger'
              ? '#f43f5e'
              : tk.tone === 'warn'
              ? '#f59e0b'
              : '#10b981'
            : 'currentColor';
          return (
            <line
              key={tk.index}
              x1={tk.x1}
              y1={tk.y1}
              x2={tk.x2}
              y2={tk.y2}
              stroke={stroke}
              strokeOpacity={tk.active ? 0.95 : 0.16}
              strokeWidth={tk.active ? 2.6 : 1.8}
              strokeLinecap="round"
            />
          );
        })}
        <text
          x="64"
          y="64"
          textAnchor="middle"
          fontSize="15"
          fontWeight="800"
          fontFamily="monospace"
          fill={statusColor}
        >
          {clampedPct}%
        </text>
        <text x="64" y="80" textAnchor="middle" fontSize="8.5" fill="#94a3b8">
          {status === 'danger' ? '逼近红线' : status === 'warn' ? '中高负荷' : '健康余量'}
        </text>
      </svg>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">{label}</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold shrink-0 ${statusBadge}`}>
            {status === 'danger' ? '警戒' : status === 'warn' ? '关注' : '充裕'}
          </span>
        </div>
        <div className="text-sm font-bold font-mono text-slate-900 dark:text-white truncate">
          <OdometerNumber value={valueText} />
        </div>
        {sublabel && <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">{sublabel}</div>}
      </div>
    </div>
  );
};
