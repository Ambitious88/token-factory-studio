import React from 'react';
import { ArrowRight, Calculator, PiggyBank, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import type { BomCategory, CalculatedSolution, SolutionInput } from '../../types';

interface TcoAnalysisViewProps {
  solution: CalculatedSolution;
  onUpdateInput: (patch: Partial<SolutionInput>) => void;
  onOpenPriceBook: () => void;
  onOpenFactoryRoi?: () => void;
}

const CAT_META: { key: BomCategory; label: string; color: string }[] = [
  { key: 'compute', label: '算力服务器', color: '#2563eb' },
  { key: 'software', label: '软件与调度', color: '#8b5cf6' },
  { key: 'network', label: '网络交换机', color: '#0284c7' },
  { key: 'optics', label: '光模块与线缆', color: '#0891b2' },
  { key: 'storage', label: '存储系统', color: '#4f46e5' },
  { key: 'security', label: '安全与网管', color: '#e11d48' },
  { key: 'mgmt', label: '网关与管理', color: '#059669' },
  { key: 'infra', label: '机柜与配套', color: '#64748b' },
];

export const TcoAnalysisView: React.FC<TcoAnalysisViewProps> = ({
  solution,
  onUpdateInput,
  onOpenPriceBook,
  onOpenFactoryRoi,
}) => {
  const { input, tco, compute } = solution;

  if (!tco.hasPricing) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 p-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-blue-500/12 text-blue-600 dark:text-sky-400 flex items-center justify-center mx-auto">
          <Wallet className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            当前为纯技术方案（未填写任何价格）
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
            为避免内置参考价误导汇报，未填写价格时系统自动隐藏所有金额与 TCO 测算。你可以手动填写硬件单价与<strong>软件集群单价（按节点计价）</strong>，或批量上传价格表文件（.xlsx / .csv）。
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            id="btn-tco-open-price-book"
            onClick={onOpenPriceBook}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            手动填写 / 批量上传价格表
          </button>
          {onOpenFactoryRoi && (
            <button
              type="button"
              onClick={onOpenFactoryRoi}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-400 cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5 text-amber-500" />
              <span>打开完整 ROI 测算工作台</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const maxBar = Math.max(
    ...tco.utilizationCurve.map((u) => Math.max(u.selfCostPerM, u.cloudCostPerM)),
    1
  );

  const capexShare = tco.totalTcoWan > 0 ? Math.round((tco.capexWan / tco.totalTcoWan) * 100) : 0;
  const powerShare =
    tco.totalTcoWan > 0 ? Math.round(((tco.annualPowerOpexWan * tco.depreciationYears) / tco.totalTcoWan) * 100) : 0;
  const omShare = Math.max(0, 100 - capexShare - powerShare);

  return (
    <div className="space-y-5 pb-6">
      {/* Parameter strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            经济性测算假设（实时联动下方结果）
          </div>
          {onOpenFactoryRoi && (
            <button
              type="button"
              onClick={onOpenFactoryRoi}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/12 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-semibold cursor-pointer"
            >
              <TrendingUp className="w-3 h-3" />
              <span>深度投入产出比（折旧法/电费/NPV/IRR）</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <label className="block">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">折旧周期 (年)</span>
            <select
              value={input.depreciationYears}
              onChange={(e) => onUpdateInput({ depreciationYears: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-100"
            >
              <option value={3}>3 年</option>
              <option value={4}>4 年</option>
              <option value={5}>5 年</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">电费单价 (元/kWh)</span>
            <input
              type="number"
              step="0.05"
              min="0.1"
              value={input.electricityPriceRmb}
              onChange={(e) => onUpdateInput({ electricityPriceRmb: Math.max(0.1, Number(e.target.value) || 0.7) })}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-100"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">机房 PUE</span>
            <input
              type="number"
              step="0.05"
              min="1.05"
              max="2.5"
              value={input.pue}
              onChange={(e) => onUpdateInput({ pue: Math.max(1.05, Math.min(2.5, Number(e.target.value) || 1.38)) })}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-100"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">年维保比例 (%)</span>
            <input
              type="number"
              step="1"
              min="0"
              max="25"
              value={input.annualOmRatePct}
              onChange={(e) => onUpdateInput({ annualOmRatePct: Math.max(0, Number(e.target.value) || 0) })}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-100"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              对标云端 API (元/{tco.unitCostUnit})
            </span>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={input.cloudApiPricePerMTokens}
              onChange={(e) => onUpdateInput({ cloudApiPricePerMTokens: Math.max(0.5, Number(e.target.value) || 6) })}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-100"
            />
          </label>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <span>CAPEX 硬件总投资</span>
            <Wallet className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
            ¥{tco.capexWan.toLocaleString()} <span className="text-xs font-medium text-slate-500">万</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            单卡均摊投资约 ¥{(tco.capexWan / Math.max(1, compute.totalGpus)).toFixed(1)} 万/卡
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <span>{tco.depreciationYears} 年期总拥有成本 (TCO)</span>
            <Calculator className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
            ¥{tco.totalTcoWan.toLocaleString()} <span className="text-xs font-medium text-slate-500">万</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            年电费 ¥{tco.annualPowerOpexWan}万 · 年维保 ¥{tco.annualOmOpexWan}万 · 月均 ¥{tco.monthlyTotalCostWan}万
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/30 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-blue-700 dark:text-blue-300 mb-1.5">
            <span>{tco.unitCostLabel}</span>
            <TrendingDown className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">
            ¥{tco.selfUnitCostRmb.toFixed(2)} <span className="text-xs font-medium">/ {tco.unitCostUnit}</span>
          </div>
          <div className="text-[11px] text-blue-600/80 dark:text-blue-300/80 mt-1">
            按{compute.workload.dailyCapacityLabel} {compute.workload.dailyCapacityValue}（有效 {input.dutyCycleHoursPerDay}h/天）
          </div>
        </div>

        <div
          className={`rounded-xl border p-4 shadow-xs ${
            tco.savingsPct >= 0
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30'
              : 'border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/30'
          }`}
        >
          <div
            className={`flex items-center justify-between text-xs mb-1.5 ${
              tco.savingsPct >= 0
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-amber-700 dark:text-amber-300'
            }`}
          >
            <span>对比云端 API 经济性</span>
            <PiggyBank
              className={`w-4 h-4 ${
                tco.savingsPct >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            />
          </div>
          <div
            className={`text-2xl font-bold font-mono ${
              tco.savingsPct >= 0
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-amber-700 dark:text-amber-300'
            }`}
          >
            {tco.savingsPct >= 0 ? `省 ${tco.savingsPct}%` : `高 ${Math.abs(tco.savingsPct)}%`}
          </div>
          <div
            className={`text-[11px] mt-1 ${
              tco.savingsPct >= 0
                ? 'text-emerald-700/80 dark:text-emerald-300/80'
                : 'text-amber-700/85 dark:text-amber-300/85'
            }`}
          >
            {tco.savingsPct >= 0
              ? tco.paybackMonths !== null
                ? `静态回本约 ${tco.paybackMonths} 个月（年净省 ¥${Math.max(0, Math.round(tco.annualCloudApiCostWan - tco.totalTcoWan / tco.depreciationYears))}万）`
                : '自建全周期成本低于云端 API 基准'
              : `年摊销 ¥${Math.round(tco.totalTcoWan / tco.depreciationYears)}万 > 云端 ¥${tco.annualCloudApiCostWan}万，建议提升并发利用率`}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* CAPEX & TCO Structure */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-4">
            CAPEX 投资构成与 {tco.depreciationYears} 年 TCO 结构
          </h3>

          {/* Stacked TCO Bar */}
          <div className="mb-5">
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
              <span>TCO 总额：¥{tco.totalTcoWan.toLocaleString()} 万</span>
              <span>硬件 {capexShare}% · 电费 {powerShare}% · 维保 {omShare}%</span>
            </div>
            <div className="h-5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
              <div style={{ width: `${capexShare}%` }} className="bg-blue-600 h-full transition-all" />
              <div style={{ width: `${powerShare}%` }} className="bg-amber-500 h-full transition-all" />
              <div style={{ width: `${omShare}%` }} className="bg-slate-400 h-full transition-all" />
            </div>
          </div>

          {/* CAPEX category breakdown */}
          <div className="space-y-3">
            {CAT_META.map((cat) => {
              const val = tco.capexByCategory[cat.key] ?? 0;
              const pct = tco.capexWan > 0 ? Math.round((val / tco.capexWan) * 1000) / 10 : 0;
              return (
                <div key={cat.key}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: cat.color }} />
                      {cat.label}
                    </span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      ¥{val.toLocaleString()} 万 <span className="text-slate-400 ml-1">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${Math.max(val > 0 ? 1.5 : 0, pct)}%`, backgroundColor: cat.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Utilization Curve SVG Comparison */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-1">
            不同集群利用率下的单位成本对比（元 / {tco.unitCostUnit}）
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-4">
            对比自建集群分摊成本与云端商业 API 基准单价（¥{tco.cloudUnitCostRmb.toFixed(2)}/{tco.unitCostUnit}）
          </p>

          <div className="flex-1 flex items-center justify-center">
            <svg viewBox="0 0 580 264" width="100%" className="max-w-[580px]">
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                const y = 212 - t * 168;
                return (
                  <g key={i}>
                    <line x1={48} y1={y} x2={492} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                    <text x={42} y={y + 4} textAnchor="end" fill="#64748b" fontSize="10" fontFamily="monospace">
                      {(maxBar * t).toFixed(1)}
                    </text>
                  </g>
                );
              })}

              {/* Cloud reference dashed line with non-overlapping right-side badge */}
              {(() => {
                const refY = 212 - (tco.cloudCostPerMillionTokensRmb / maxBar) * 168;
                return (
                  <g>
                    <line x1={48} y1={refY} x2={496} y2={refY} stroke="#f59e0b" strokeWidth="2" strokeDasharray="6 4" />
                    <rect x={498} y={refY - 12} width={76} height={24} rx={5} fill="#fef3c7" stroke="#f59e0b" strokeWidth="1" />
                    <text x={536} y={refY + 4} textAnchor="middle" fill="#b45309" fontSize="10" fontWeight="700" fontFamily="monospace">
                      云端 ¥{tco.cloudCostPerMillionTokensRmb.toFixed(1)}
                    </text>
                  </g>
                );
              })()}

              {/* Bars */}
              {tco.utilizationCurve.map((pt, i) => {
                const cx = 104 + i * 108;
                const h = Math.max(4, (pt.selfCostPerM / maxBar) * 168);
                const cheaper = pt.selfCostPerM <= pt.cloudCostPerM;
                return (
                  <g key={pt.utilizationPct}>
                    <rect
                      x={cx - 25}
                      y={212 - h}
                      width={50}
                      height={h}
                      rx={5}
                      fill={cheaper ? '#10b981' : '#3b82f6'}
                    />
                    <text x={cx} y={205 - h} textAnchor="middle" fill={cheaper ? '#047857' : '#1d4ed8'} fontSize="11" fontWeight="700" fontFamily="monospace">
                      ¥{pt.selfCostPerM.toFixed(2)}
                    </text>
                    <text x={cx} y={232} textAnchor="middle" fill="#334155" fontSize="11" fontWeight="600">
                      {pt.utilizationPct}% 利用率
                    </text>
                    <text x={cx} y={249} textAnchor="middle" fill="#64748b" fontSize="9.5" fontFamily="monospace">
                      {compute.workload.modality === 'llm' || compute.workload.modality === 'omni'
                        ? `${pt.dailyTokensBillion} 亿/天`
                        : `${Math.round((compute.workload.dailyCapacityUnits * pt.utilizationPct) / 100).toLocaleString()} ${compute.workload.dailyCapacityUnitLabel}/天`}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};
