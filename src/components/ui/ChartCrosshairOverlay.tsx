import React from 'react';
import { computeCrosshairSide } from '../../utils/uiMicroMath';

export interface CrosshairDotItem {
  y: number;
  color: string;
}

interface ChartCrosshairSvgLayerProps {
  x: number;
  padL: number;
  padR: number;
  padT: number;
  chartW: number;
  plotH: number;
  dots: CrosshairDotItem[];
}

export const ChartCrosshairSvgLayer: React.FC<ChartCrosshairSvgLayerProps> = ({
  x,
  padL,
  padR,
  padT,
  chartW,
  plotH,
  dots,
}) => {
  const primaryDot = dots[0];
  return (
    <g className="pointer-events-none">
      <line
        x1={x}
        y1={padT}
        x2={x}
        y2={padT + plotH}
        stroke="#38bdf8"
        strokeWidth="1.2"
        strokeDasharray="3 3"
        strokeOpacity="0.85"
      />
      {primaryDot && (
        <line
          x1={padL}
          y1={primaryDot.y}
          x2={chartW - padR}
          y2={primaryDot.y}
          stroke={primaryDot.color}
          strokeWidth="0.9"
          strokeDasharray="2 3"
          strokeOpacity="0.45"
        />
      )}
      {dots.map((d, idx) => (
        <g key={idx}>
          <circle cx={x} cy={d.y} r="8" fill={d.color} fillOpacity="0.18" />
          <circle cx={x} cy={d.y} r="4.3" fill={d.color} stroke="#ffffff" strokeWidth="1.5" />
        </g>
      ))}
    </g>
  );
};

interface ChartCrosshairTooltipProps {
  xRatio: number;
  title: string;
  rows: { color: string; label: string; value: string }[];
  footer?: string;
  footerTone?: 'positive' | 'warn';
}

export const ChartCrosshairTooltip: React.FC<ChartCrosshairTooltipProps> = ({
  xRatio,
  title,
  rows,
  footer,
  footerTone = 'positive',
}) => {
  const clampedX = Math.max(0.06, Math.min(0.94, xRatio));
  const side = computeCrosshairSide(clampedX);

  return (
    <div
      className="pointer-events-none absolute top-2 z-20 min-w-[168px] max-w-[232px] rounded-xl border border-slate-200/90 dark:border-white/15 bg-white/95 dark:bg-slate-900/95 shadow-xl px-3 py-2 text-[11px] transition-all duration-100 ease-out"
      style={{
        left: `${(clampedX * 100).toFixed(1)}%`,
        transform: side === 'left' ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
      }}
    >
      <div className="font-bold text-slate-900 dark:text-white pb-1 mb-1 border-b border-slate-100 dark:border-white/10">
        {title}
      </div>
      <div className="space-y-1">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
              <span>{r.label}</span>
            </span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {r.value}
            </span>
          </div>
        ))}
      </div>
      {footer && (
        <div
          className={`mt-1.5 pt-1 border-t border-slate-100 dark:border-white/10 text-[10px] font-mono font-semibold ${
            footerTone === 'warn'
              ? 'text-amber-600 dark:text-amber-300'
              : 'text-emerald-600 dark:text-emerald-300'
          }`}
        >
          {footer}
        </div>
      )}
    </div>
  );
};
