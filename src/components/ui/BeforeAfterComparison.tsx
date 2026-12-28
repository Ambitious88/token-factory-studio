import React, { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Minus, Trophy } from 'lucide-react';
import type { CalculatedSolution } from '../../types';
import { computeRankChanges } from '../../utils/stage23Effects';

interface BeforeAfterCurtainProps {
  leftSol: CalculatedSolution;
  rightSol: CalculatedSolution;
  showPricing: boolean;
}

export const BeforeAfterCurtain: React.FC<BeforeAfterCurtainProps> = ({
  leftSol,
  rightSol,
  showPricing,
}) => {
  const [splitPct, setSplitPct] = useState(50);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPct(Math.max(8, Math.min(92, Math.round(pct * 10) / 10)));
  };

  const renderPlanPanel = (sol: CalculatedSolution, side: 'left' | 'right') => {
    const isLeft = side === 'left';
    return (
      <div
        className={`w-full h-full p-5 flex flex-col justify-between gap-3 ${
          isLeft
            ? 'bg-gradient-to-br from-blue-50 via-white to-sky-50 dark:from-[#0f172a] dark:via-[#111c36] dark:to-[#0c1428]'
            : 'bg-gradient-to-br from-indigo-50 via-white to-amber-50/70 dark:from-[#17132a] dark:via-[#1c1633] dark:to-[#131126]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className={isLeft ? 'text-left' : 'text-right ml-auto'}>
            <span
              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold transition-opacity ${
                isLeft
                  ? 'bg-blue-600 text-white'
                  : 'bg-indigo-600 text-white'
              }`}
              style={{
                opacity: isLeft
                  ? splitPct < 24
                    ? 0.2
                    : 1
                  : splitPct > 76
                  ? 0.2
                  : 1,
              }}
            >
              {isLeft ? '方案 A · 左侧基准' : '方案 B · 对比方案'}
            </span>
            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-1.5 truncate max-w-[360px]">
              {sol.input.name}
            </h4>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
              {sol.compute.model.name.split('(')[0].trim()} ({sol.compute.precision}) · {sol.compute.server.gpuModel}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-xl bg-white/80 dark:bg-white/6 border border-slate-200/70 dark:border-white/10 p-2.5">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">算力规模</div>
            <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
              {sol.compute.totalGpuServers}台 / {sol.compute.totalGpus}卡
            </div>
          </div>
          <div className="rounded-xl bg-white/80 dark:bg-white/6 border border-slate-200/70 dark:border-white/10 p-2.5">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">日产 Token</div>
            <div className="font-mono font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
              {sol.compute.dailyTokensBillion} 亿/天
            </div>
          </div>
          <div className="rounded-xl bg-white/80 dark:bg-white/6 border border-slate-200/70 dark:border-white/10 p-2.5">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">机柜 / 功耗</div>
            <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
              {sol.dcInfra.totalRacks}柜 · {sol.dcInfra.totalItTypicalPowerKw}kW
            </div>
          </div>
          <div className="rounded-xl bg-white/80 dark:bg-white/6 border border-slate-200/70 dark:border-white/10 p-2.5">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              {showPricing ? 'CAPEX / 单位成本' : '吞吐 / 延迟'}
            </div>
            <div className="font-mono font-bold text-blue-700 dark:text-amber-300 mt-0.5 truncate">
              {showPricing && sol.tco.hasPricing
                ? `¥${sol.tco.capexWan.toLocaleString()}万`
                : `${sol.compute.sustainedTotalTps.toLocaleString()} tok/s`}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
      <div className="px-4 py-2 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50/80 dark:bg-slate-950/60">
        <span className="font-bold text-slate-800 dark:text-slate-100">
          推拉幕布双方案实景对比（左右拖动中央光幕）
        </span>
        <span className="font-mono text-slate-500 dark:text-slate-400">
          A {Math.round(splitPct)}% ｜ B {Math.round(100 - splitPct)}%
        </span>
      </div>

      <div
        ref={trackRef}
        id="curtain-before-after-compare"
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        className="relative min-h-[192px] select-none cursor-ew-resize overflow-hidden"
      >
        <div className="w-full h-full">{renderPlanPanel(rightSol, 'right')}</div>

        <div
          className="absolute inset-0"
          style={{ clipPath: `inset(0 ${(100 - splitPct).toFixed(2)}% 0 0)` }}
        >
          {renderPlanPanel(leftSol, 'left')}
        </div>

        <div
          className="pointer-events-none absolute inset-y-0 w-[2px] bg-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.8)] z-20"
          style={{ left: `${splitPct}%` }}
        >
          <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/90 dark:bg-amber-400 text-amber-300 dark:text-slate-950 border-2 border-white/80 shadow-xl flex items-center justify-center">
            <GripVertical className="w-4 h-4" />
          </div>
        </div>
      </div>
    </div>
  );
};

export interface RankBoardEntry {
  id: string;
  name: string;
  ecosystem: string;
  gpus: number;
  vramGB: number;
  dailyBillion: number;
  powerKw: number;
  capexWan: number | null;
  unitCost: number | null;
}

type SortDimensionId = 'daily' | 'vram' | 'power' | 'capex' | 'unitCost';

const SORT_DIMENSIONS: { id: SortDimensionId; label: string; dir: 'desc' | 'asc'; unit: string }[] = [
  { id: 'daily', label: '日产 Token 最高', dir: 'desc', unit: '亿/天' },
  { id: 'vram', label: '总显存最大', dir: 'desc', unit: 'GB' },
  { id: 'power', label: 'IT 功耗最低', dir: 'asc', unit: 'kW' },
  { id: 'capex', label: 'CAPEX 最省', dir: 'asc', unit: '万' },
  { id: 'unitCost', label: '单位成本最低', dir: 'asc', unit: '元/M' },
];

export const RankChangeBoard: React.FC<{
  entries: RankBoardEntry[];
  showPricing: boolean;
}> = ({ entries, showPricing }) => {
  const availableDims = useMemo(
    () => (showPricing ? SORT_DIMENSIONS : SORT_DIMENSIONS.filter((d) => d.id !== 'capex' && d.id !== 'unitCost')),
    [showPricing]
  );

  const [dimId, setDimId] = useState<SortDimensionId>('daily');
  const prevOrderRef = useRef<string[]>(entries.map((e) => e.id));

  const activeDim = availableDims.find((d) => d.id === dimId) ?? availableDims[0];

  const getScore = (e: RankBoardEntry, dim: SortDimensionId): number => {
    if (dim === 'daily') return e.dailyBillion;
    if (dim === 'vram') return e.vramGB;
    if (dim === 'power') return e.powerKw;
    if (dim === 'capex') return e.capexWan ?? 999999;
    return e.unitCost ?? 999999;
  };

  const { rankedRows, entryMap, maxScore } = useMemo(() => {
    const map = new Map<string, RankBoardEntry>();
    entries.forEach((e) => map.set(e.id, e));
    const scored = entries.map((e) => ({ id: e.id, score: getScore(e, activeDim.id) }));
    const ranked = computeRankChanges(scored, activeDim.dir, prevOrderRef.current);
    const maxVal = Math.max(...scored.filter((s) => s.score < 999990).map((s) => s.score), 1);
    return { rankedRows: ranked, entryMap: map, maxScore: maxVal };
  }, [entries, activeDim]);

  const handleChangeDim = (nextDim: SortDimensionId) => {
    prevOrderRef.current = rankedRows.map((r) => r.id);
    setDimId(nextDim);
  };

  return (
    <div id="panel-comparison-rank-board" className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
          <Trophy className="w-4 h-4 text-amber-500" />
          <span>多方案动态排名变动榜（点击指标实时换位）</span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {availableDims.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => handleChangeDim(d.id)}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition cursor-pointer ${
                activeDim.id === d.id
                  ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950'
                  : 'bg-slate-100 dark:bg-white/8 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        {rankedRows.slice(0, 6).map((row) => {
          const item = entryMap.get(row.id);
          if (!item) return null;
          const rawScore = getScore(item, activeDim.id);
          const validScore = rawScore < 999990;
          const barPct = validScore
            ? activeDim.dir === 'desc'
              ? Math.max(8, (rawScore / maxScore) * 100)
              : Math.max(12, Math.min(100, (1 - rawScore / (maxScore * 1.15)) * 100 + 20))
            : 6;

          return (
            <div
              key={row.id}
              className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/4 px-3 py-2 flex items-center gap-3 transition-all duration-300"
            >
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono text-xs font-extrabold shrink-0 ${
                  row.rank === 1
                    ? 'bg-amber-400 text-slate-950 shadow-xs'
                    : row.rank === 2
                    ? 'bg-slate-300 dark:bg-slate-600 text-slate-900 dark:text-white'
                    : row.rank === 3
                    ? 'bg-orange-300/80 dark:bg-orange-500/40 text-slate-900 dark:text-orange-100'
                    : 'bg-slate-200/70 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                }`}
              >
                {row.rank}
              </span>

              <span className="w-10 shrink-0 text-center font-mono text-[10px] font-bold">
                {row.delta > 0 ? (
                  <span className="inline-flex items-center text-emerald-600 dark:text-emerald-400">
                    <ArrowUp className="w-3 h-3" />
                    {row.delta}
                  </span>
                ) : row.delta < 0 ? (
                  <span className="inline-flex items-center text-rose-500 dark:text-rose-400">
                    <ArrowDown className="w-3 h-3" />
                    {Math.abs(row.delta)}
                  </span>
                ) : (
                  <span className="inline-flex items-center text-slate-400">
                    <Minus className="w-3 h-3" />
                  </span>
                )}
              </span>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900 dark:text-white truncate">
                    {item.name}
                    <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                      {item.ecosystem} · {item.gpus}卡
                    </span>
                  </span>
                  <span className="font-mono font-bold text-blue-700 dark:text-amber-300 shrink-0">
                    {validScore ? `${rawScore.toLocaleString()} ${activeDim.unit}` : '未填价'}
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      row.rank === 1 ? 'bg-amber-400' : 'bg-blue-500 dark:bg-sky-400'
                    }`}
                    style={{ width: `${barPct.toFixed(1)}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
