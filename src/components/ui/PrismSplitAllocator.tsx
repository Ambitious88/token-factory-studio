import React from 'react';
import { rebalancePrismShares } from '../../utils/stage23Effects';

export interface PrismBeamItem {
  id: string;
  label: string;
  sharePct: number;
  color: string;
  sublabel?: string;
}

interface PrismSplitAllocatorProps {
  items: PrismBeamItem[];
  onChangeShares: (nextShares: number[]) => void;
  title?: string;
  inputLabel?: string;
  minShare?: number;
  id?: string;
}

export const PrismSplitAllocator: React.FC<PrismSplitAllocatorProps> = ({
  items,
  onChangeShares,
  title = '棱镜分光算力分配器',
  inputLabel = '100% 总池',
  minShare = 5,
  id,
}) => {
  if (items.length < 2) return null;

  const shares = items.map((it) => Math.max(minShare, Math.round(it.sharePct)));
  const n = items.length;
  const svgW = 460;
  const svgH = 112;
  const prismCx = 148;
  const prismCy = 56;

  const handleSlide = (idx: number, val: number) => {
    const next = rebalancePrismShares(shares, idx, val, minShare);
    onChangeShares(next);
  };

  return (
    <div
      id={id}
      className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-950/65 p-3 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-bold text-slate-800 dark:text-slate-100">{title}</span>
        <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-300 font-semibold">
          总和锁定 100% · 拖动滑块实时分光
        </span>
      </div>

      <svg viewBox={`0 0 ${svgW} ${svgH}`} width="100%" className="max-h-[112px] select-none overflow-visible">
        <defs>
          <linearGradient id={`prism-glass-${id ?? 'def'}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.65" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#818cf8" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id={`prism-in-${id ?? 'def'}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#f8fafc" stopOpacity="0.95" />
          </linearGradient>
        </defs>

        <line
          x1={14}
          y1={prismCy}
          x2={prismCx - 22}
          y2={prismCy}
          stroke={`url(#prism-in-${id ?? 'def'})`}
          strokeWidth="9"
          strokeLinecap="round"
        />
        <line
          x1={14}
          y1={prismCy}
          x2={prismCx - 22}
          y2={prismCy}
          stroke="#38bdf8"
          strokeWidth="2.5"
          strokeOpacity="0.65"
          strokeDasharray="6 6"
        />
        <text x={14} y={prismCy - 12} fill="#64748b" fontSize="9.5" fontFamily="monospace" fontWeight="700">
          {inputLabel}
        </text>

        {items.map((it, idx) => {
          const share = shares[idx];
          const t = n === 1 ? 0.5 : idx / (n - 1);
          const exitY = 18 + t * (svgH - 36);
          const innerY = prismCy + (t - 0.5) * 18;
          const beamWidth = Math.max(2.2, (share / 100) * 18);
          return (
            <g key={it.id}>
              <path
                d={`M ${prismCx - 12} ${prismCy} L ${prismCx + 22} ${innerY} C ${prismCx + 85} ${innerY}, ${prismCx + 110} ${exitY}, ${svgW - 115} ${exitY}`}
                fill="none"
                stroke={it.color}
                strokeWidth={beamWidth + 4}
                strokeOpacity="0.18"
                strokeLinecap="round"
              />
              <path
                d={`M ${prismCx - 12} ${prismCy} L ${prismCx + 22} ${innerY} C ${prismCx + 85} ${innerY}, ${prismCx + 110} ${exitY}, ${svgW - 115} ${exitY}`}
                fill="none"
                stroke={it.color}
                strokeWidth={beamWidth}
                strokeOpacity="0.92"
                strokeLinecap="round"
              />
              <circle cx={svgW - 112} cy={exitY} r={Math.max(3, beamWidth * 0.42)} fill={it.color} />
              <text
                x={svgW - 103}
                y={exitY + 3.5}
                fill="currentColor"
                fontSize="10"
                fontWeight="700"
                className="fill-slate-800 dark:fill-slate-100"
              >
                {it.label.slice(0, 10)} {share}%
              </text>
            </g>
          );
        })}

        <polygon
          points={`${prismCx},${prismCy - 36} ${prismCx + 36},${prismCy + 28} ${prismCx - 36},${prismCy + 28}`}
          fill={`url(#prism-glass-${id ?? 'def'})`}
          stroke="#38bdf8"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <line
          x1={prismCx}
          y1={prismCy - 32}
          x2={prismCx - 20}
          y2={prismCy + 22}
          stroke="#ffffff"
          strokeOpacity="0.55"
          strokeWidth="1.2"
        />
      </svg>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {items.map((it, idx) => (
          <div key={it.id} className="space-y-0.5">
            <div className="flex items-center justify-between text-[10.5px]">
              <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200 truncate">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: it.color }} />
                <span className="truncate">{it.label}</span>
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-amber-300 shrink-0">
                {shares[idx]}%{it.sublabel ? ` · ${it.sublabel}` : ''}
              </span>
            </div>
            <input
              type="range"
              min={minShare}
              max={100 - minShare * (n - 1)}
              step={1}
              value={shares[idx]}
              onChange={(e) => handleSlide(idx, Number(e.target.value))}
              className="w-full h-1.5 cursor-pointer"
              style={{ accentColor: it.color }}
            />
          </div>
        ))}
      </div>
    </div>
  );
};
