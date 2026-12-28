import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import { buildDonutArcs } from '../../utils/uiMicroMath';
import { OdometerNumber } from './OdometerNumber';

export interface DonutDrillChild {
  id: string;
  label: string;
  value: number;
  sublabel?: string;
}

export interface DonutDrillCategory {
  id: string;
  label: string;
  value: number;
  color: string;
  children: DonutDrillChild[];
}

interface DonutDrillDownProps {
  categories: DonutDrillCategory[];
  totalLabel: string;
  unitPrefix?: string;
  unitSuffix?: string;
  decimals?: number;
  emptyText?: string;
  id?: string;
}

const CHILD_PALETTE = [
  '#3b82f6',
  '#06b6d4',
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#14b8a6',
];

export const DonutDrillDown: React.FC<DonutDrillDownProps> = ({
  categories,
  totalLabel,
  unitPrefix = '',
  unitSuffix = '',
  decimals,
  emptyText = '暂无分布数据',
  id,
}) => {
  const [drilledId, setDrilledId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const activeCategory = useMemo(
    () => (drilledId ? categories.find((c) => c.id === drilledId) ?? null : null),
    [categories, drilledId]
  );

  const currentItems = useMemo(() => {
    if (activeCategory) {
      return activeCategory.children
        .filter((ch) => ch.value > 0)
        .map((ch, idx) => ({
          id: ch.id,
          label: ch.label,
          value: ch.value,
          color: idx === 0 ? activeCategory.color : CHILD_PALETTE[idx % CHILD_PALETTE.length],
          sublabel: ch.sublabel,
          canDrill: false,
        }));
    }
    return categories
      .filter((c) => c.value > 0)
      .map((c) => ({
        id: c.id,
        label: c.label,
        value: c.value,
        color: c.color,
        sublabel: `${c.children.length} 项明细`,
        canDrill: c.children.filter((ch) => ch.value > 0).length > 0,
      }));
  }, [activeCategory, categories]);

  const arcs = useMemo(() => buildDonutArcs(currentItems, 100, 100, 84, 55), [currentItems]);
  const totalValue = useMemo(
    () => currentItems.reduce((sum, it) => sum + it.value, 0),
    [currentItems]
  );

  const hoveredArc = useMemo(
    () => (hoveredId ? arcs.find((a) => a.id === hoveredId) ?? null : null),
    [arcs, hoveredId]
  );

  if (arcs.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
        {emptyText}
      </div>
    );
  }

  const centerValue = hoveredArc ? hoveredArc.value : totalValue;
  const centerCaption = hoveredArc
    ? hoveredArc.label
    : activeCategory
    ? `${activeCategory.label}（点击返回）`
    : totalLabel;

  return (
    <div id={id} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          {activeCategory ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setDrilledId(null);
                  setHoveredId(null);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/12 dark:bg-amber-400/15 text-blue-700 dark:text-amber-300 font-semibold hover:bg-blue-500/20 dark:hover:bg-amber-400/25 transition cursor-pointer"
              >
                <ChevronLeft className="w-3 h-3" />
                <span>返回总览</span>
              </button>
              <span className="text-slate-400">/</span>
              <span className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: activeCategory.color }}
                />
                {activeCategory.label}明细
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <Layers className="w-3 h-3 text-blue-500 dark:text-amber-400" />
              <span>点击任意环段或条目可下钻查看具体 SKU 明细</span>
            </span>
          )}
        </div>
        {hoveredArc && (
          <span className="font-mono text-[10.5px] font-semibold text-blue-600 dark:text-amber-300">
            占比 {hoveredArc.pct}%
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[196px_1fr] gap-4 items-center">
        <div className="relative mx-auto w-[192px] h-[192px] shrink-0">
          <svg viewBox="0 0 200 200" className="w-full h-full overflow-visible select-none">
            <circle
              cx="100"
              cy="100"
              r="69.5"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.07"
              strokeWidth="29"
            />
            {arcs.map((arc) => {
              const isHovered = hoveredId === arc.id;
              const dimmed = hoveredId !== null && !isHovered;
              const match = currentItems.find((ci) => ci.id === arc.id);
              const clickable = Boolean(!activeCategory && match?.canDrill);
              return (
                <path
                  key={`${drilledId ?? 'root'}-${arc.id}`}
                  d={arc.pathD}
                  fill={arc.color}
                  opacity={dimmed ? 0.35 : 0.94}
                  className={`transition-all duration-200 ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
                  style={{
                    transformOrigin: '100px 100px',
                    transform: isHovered ? 'scale(1.045)' : 'scale(1)',
                  }}
                  onMouseEnter={() => setHoveredId(arc.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => {
                    if (clickable) {
                      setDrilledId(arc.id);
                      setHoveredId(null);
                    }
                  }}
                />
              );
            })}
          </svg>

          <button
            type="button"
            disabled={!activeCategory}
            onClick={() => {
              if (activeCategory) {
                setDrilledId(null);
                setHoveredId(null);
              }
            }}
            className={`absolute inset-[46px] rounded-full flex flex-col items-center justify-center text-center px-2 transition ${
              activeCategory
                ? 'hover:bg-slate-100/80 dark:hover:bg-white/10 cursor-pointer'
                : 'cursor-default'
            }`}
            title={activeCategory ? '点击中心返回一级分类总览' : undefined}
          >
            <span className="text-[9.5px] text-slate-500 dark:text-slate-400 line-clamp-1 max-w-[92px]">
              {centerCaption}
            </span>
            <span className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-0.5">
              <OdometerNumber
                value={centerValue}
                decimals={decimals}
                prefix={unitPrefix}
                suffix={unitSuffix}
              />
            </span>
            {hoveredArc && (
              <span className="text-[9.5px] font-mono font-semibold text-blue-600 dark:text-amber-300 mt-0.5">
                {hoveredArc.pct}%
              </span>
            )}
          </button>
        </div>

        <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
          {arcs.map((arc) => {
            const isHovered = hoveredId === arc.id;
            const match = currentItems.find((ci) => ci.id === arc.id);
            const clickable = Boolean(!activeCategory && match?.canDrill);
            return (
              <button
                key={arc.id}
                type="button"
                onMouseEnter={() => setHoveredId(arc.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => {
                  if (clickable) {
                    setDrilledId(arc.id);
                    setHoveredId(null);
                  }
                }}
                className={`w-full text-left rounded-xl px-2.5 py-1.5 border transition-all ${
                  isHovered
                    ? 'border-blue-400/70 dark:border-amber-400/60 bg-blue-50/60 dark:bg-white/8'
                    : 'border-transparent hover:bg-slate-50 dark:hover:bg-white/5'
                } ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: arc.color }}
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                      {arc.label}
                    </span>
                    {match?.sublabel && (
                      <span className="hidden xl:inline text-[9.5px] text-slate-400 truncate">
                        {match.sublabel}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-1 font-mono text-[11px] text-slate-700 dark:text-slate-200 shrink-0">
                    <span>
                      {unitPrefix}
                      {decimals !== undefined ? arc.value.toFixed(decimals) : arc.value.toLocaleString()}
                      {unitSuffix}
                    </span>
                    <span className="text-slate-400 text-[10px]">({arc.pct}%)</span>
                    {clickable && <ChevronRight className="w-3 h-3 text-slate-400" />}
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(2, arc.pct)}%`,
                      backgroundColor: arc.color,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
