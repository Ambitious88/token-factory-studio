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

/**
 * Optical Prism Split Allocator (supports unlimited co-deployed models):
 * - Dynamically scales SVG canvas height, prism aperture, beam dispersion fan, and slider grid
 * - Guarantees sum === 100% across all beams at all times
 */
export const PrismSplitAllocator: React.FC<PrismSplitAllocatorProps> = ({
  items,
  onChangeShares,
  title = '棱镜分光算力分配器',
  inputLabel = '100% 总池',
  minShare = 5,
  id,
}) => {
  if (items.length < 2) return null;

  const n = items.length;
  const effectiveMin = Math.max(1, Math.min(minShare, Math.floor(100 / n)));
  const shares = items.map((it) => Math.max(effectiveMin, Math.round(it.sharePct)));

  // Dynamic vertical layout so 5, 6, 8, 12+ models never overlap!
  const svgW = 480;
  const rowPitch = n <= 4 ? 26 : n <= 8 ? 22 : 19;
  const padY = 18;
  const svgH = Math.max(112, padY * 2 + (n - 1) * rowPitch);
  const prismCx = 148;
  const prismCy = svgH / 2;
  const prismHalfH = Math.min(54, Math.max(34, svgH * 0.34));
  const prismHalfW = Math.round(prismHalfH * 1.02);
  const innerSpread = Math.min(prismHalfH * 1.05, Math.max(18, n * 6));
  const labelStartX = svgW - 134;

  const handleSlide = (idx: number, val: number) => {
    const next = rebalancePrismShares(shares, idx, val, effectiveMin);
    onChangeShares(next);
  };

  return (
    <div
      id={id}
      className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-950/65 p-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-bold text-slate-800 dark:text-slate-100">{title}</span>
        <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-300 font-semibold">
          共 {n} 路分光 · 总和锁定 100% · 拖动滑块实时分配
        </span>
      </div>

      <div className="max-h-[300px] overflow-y-auto pr-0.5">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          width="100%"
          style={{ maxHeight: `${Math.min(290, svgH)}px` }}
          className="select-none overflow-visible"
        >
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

          {/* Incoming white compute beam */}
          <line
            x1={14}
            y1={prismCy}
            x2={prismCx - prismHalfW * 0.62}
            y2={prismCy}
            stroke={`url(#prism-in-${id ?? 'def'})`}
            strokeWidth="9"
            strokeLinecap="round"
          />
          <line
            x1={14}
            y1={prismCy}
            x2={prismCx - prismHalfW * 0.62}
            y2={prismCy}
            stroke="#38bdf8"
            strokeWidth="2.5"
            strokeOpacity="0.65"
            strokeDasharray="6 6"
          />
          <text x={14} y={prismCy - 12} fill="#64748b" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            {inputLabel}
          </text>

          {/* Dispersed colored rays for ALL models */}
          {items.map((it, idx) => {
            const share = shares[idx];
            const t = n === 1 ? 0.5 : idx / (n - 1);
            const exitY = padY + t * (svgH - padY * 2);
            const innerY = prismCy + (t - 0.5) * innerSpread;
            const maxStroke = n <= 4 ? 17 : n <= 8 ? 12 : 9;
            const beamWidth = Math.max(1.8, (share / 100) * maxStroke);
            const shortLabel = it.label.length > 12 ? `${it.label.slice(0, 11)}…` : it.label;

            return (
              <g key={it.id}>
                <path
                  d={`M ${prismCx - 12} ${prismCy} L ${prismCx + prismHalfW * 0.62} ${innerY} C ${prismCx + 82} ${innerY}, ${prismCx + 106} ${exitY}, ${labelStartX - 10} ${exitY}`}
                  fill="none"
                  stroke={it.color}
                  strokeWidth={beamWidth + 3.5}
                  strokeOpacity="0.18"
                  strokeLinecap="round"
                />
                <path
                  d={`M ${prismCx - 12} ${prismCy} L ${prismCx + prismHalfW * 0.62} ${innerY} C ${prismCx + 82} ${innerY}, ${prismCx + 106} ${exitY}, ${labelStartX - 10} ${exitY}`}
                  fill="none"
                  stroke={it.color}
                  strokeWidth={beamWidth}
                  strokeOpacity="0.92"
                  strokeLinecap="round"
                />
                <circle cx={labelStartX - 7} cy={exitY} r={Math.max(2.6, beamWidth * 0.4)} fill={it.color} />
                <text
                  x={labelStartX}
                  y={exitY + 3.5}
                  fill="currentColor"
                  fontSize={n > 8 ? '9' : '9.8'}
                  fontWeight="700"
                  className="fill-slate-800 dark:fill-slate-100"
                >
                  {shortLabel} {share}%
                </text>
              </g>
            );
          })}

          {/* Optical Triangular Glass Prism */}
          <polygon
            points={`${prismCx},${prismCy - prismHalfH} ${prismCx + prismHalfW},${prismCy + prismHalfH * 0.82} ${prismCx - prismHalfW},${prismCy + prismHalfH * 0.82}`}
            fill={`url(#prism-glass-${id ?? 'def'})`}
            stroke="#38bdf8"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <line
            x1={prismCx}
            y1={prismCy - prismHalfH + 4}
            x2={prismCx - prismHalfW * 0.56}
            y2={prismCy + prismHalfH * 0.68}
            stroke="#ffffff"
            strokeOpacity="0.55"
            strokeWidth="1.2"
          />
        </svg>
      </div>

      {/* Synchronized Tactile Sliders for ALL models */}
      <div
        className={`grid grid-cols-1 ${
          n >= 6 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2'
        } gap-2`}
      >
        {items.map((it, idx) => (
          <div key={it.id} className="space-y-0.5">
            <div className="flex items-center justify-between text-[10.5px] gap-1">
              <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200 truncate">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: it.color }} />
                <span className="truncate" title={it.label}>
                  {it.label}
                </span>
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-amber-300 shrink-0">
                {shares[idx]}%{it.sublabel ? ` · ${it.sublabel}` : ''}
              </span>
            </div>
            <input
              type="range"
              min={effectiveMin}
              max={100 - effectiveMin * (n - 1)}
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
