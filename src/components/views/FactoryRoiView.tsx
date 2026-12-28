import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  FileSpreadsheet,
  Flame,
  Landmark,
  Loader2,
  RotateCcw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  analyzeFactoryRoiWithAi,
  calculateFactoryRoi,
  DEPRECIATION_METHOD_LABELS,
  exportFactoryRoiToExcel,
} from '../../engine/roiCalculator';
import { AuroraTiltCard } from '../ui/AuroraTiltCard';
import { ChartCrosshairSvgLayer, ChartCrosshairTooltip } from '../ui/ChartCrosshairOverlay';
import { CopyDoneButton } from '../ui/CopyDoneButton';
import { DownloadRingButton } from '../ui/DownloadRingButton';
import { HoldToConfirmButton } from '../ui/HoldToConfirmButton';
import { NumberScrubInput } from '../ui/NumberScrubInput';
import { OdometerNumber } from '../ui/OdometerNumber';
import { ResetDot } from '../ui/ResetDot';
import type {
  AiSettingsState,
  CalculatedSolution,
  FactoryRoiConfig,
  RoiDepreciationMethod,
  RoiRevenueMode,
} from '../../types';
import { PrismSplitAllocator } from '../ui/PrismSplitAllocator';
import { PrivacyIrisMask } from '../ui/PrivacyIris';

interface FactoryRoiViewProps {
  solution: CalculatedSolution;
  config: FactoryRoiConfig;
  onUpdate: (patch: Partial<FactoryRoiConfig>) => void;
  onReset: () => void;
  onOpenPriceBook: () => void;
  onNavigateToTokenRelay?: () => void;
  aiSettings: AiSettingsState;
}

type LeftSectionId = 'capex' | 'dep' | 'power_opex' | 'revenue' | 'finance';
type TableTabId = 'pnl' | 'dep' | 'opex';

export const FactoryRoiView: React.FC<FactoryRoiViewProps> = React.memo(({
  solution,
  config,
  onUpdate,
  onReset,
  onOpenPriceBook,
  onNavigateToTokenRelay,
  aiSettings,
}) => {
  const result = useMemo(() => calculateFactoryRoi(solution, config), [solution, config]);
  const [openSections, setOpenSections] = useState<Record<LeftSectionId, boolean>>({
    capex: true,
    dep: true,
    power_opex: false,
    revenue: true,
    finance: false,
  });
  const [tableTab, setTableTab] = useState<TableTabId>('pnl');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<{
    source: 'cloud' | 'local_fallback';
    providerName: string;
    content: string;
  } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [hoveredCfYear, setHoveredCfYear] = useState<number | null>(null);

  const toggleSection = (id: LeftSectionId) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleRunAi = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await analyzeFactoryRoiWithAi(solution, config, result, aiSettings);
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 投资评估调用失败，请检查模型设置。');
    } finally {
      setAiLoading(false);
    }
  };

  const handleExportExcel = () => {
    const fileName = exportFactoryRoiToExcel(solution, config, result);
    setExportMsg(`已导出 Excel 财务模型：${fileName}`);
    window.setTimeout(() => setExportMsg(null), 3500);
  };

  // Cumulative Cashflow SVG metrics
  const cfChart = useMemo(() => {
    const rows = result.yearlyRows;
    let minV = 0;
    let maxV = 10;
    for (const r of rows) {
      minV = Math.min(minV, r.cumulativeCashFlowWan, r.cumulativeDiscountedWan);
      maxV = Math.max(maxV, r.cumulativeCashFlowWan, r.cumulativeDiscountedWan);
    }
    const span = Math.max(10, maxV - minV);
    const lo = minV - span * 0.1;
    const hi = maxV + span * 0.12;
    return { lo, hi, span: Math.max(1, hi - lo) };
  }, [result.yearlyRows]);

  // Annual Revenue vs Cost Bar Chart max
  const barMax = useMemo(() => {
    let m = 10;
    for (const r of result.yearlyRows) {
      if (r.year === 0) continue;
      m = Math.max(m, r.netRevenueWan, r.totalOpexWan + r.depreciationWan + r.interestWan + r.taxWan);
    }
    return m * 1.15;
  }, [result.yearlyRows]);

  // Unit Economics Stacked Bar segments
  const ue = result.unitEconomics;
  const unitSegments = [
    { key: 'dep', label: '折旧摊销', val: ue.depPerUnit, color: '#6366f1' },
    { key: 'itpwr', label: 'IT 算力电费', val: ue.itPowerPerUnit, color: '#f59e0b' },
    { key: 'coolpwr', label: '制冷/PUE电费', val: ue.coolingPowerPerUnit, color: '#fb923c' },
    { key: 'coloc', label: '托管/带宽', val: ue.colocBandwidthPerUnit, color: '#0ea5e9' },
    { key: 'om', label: '维保/软件', val: ue.omSoftwarePerUnit, color: '#14b8a6' },
    { key: 'staff', label: '运维人力', val: ue.opsStaffPerUnit, color: '#ec4899' },
    { key: 'fin', label: '保险/利息', val: ue.otherFinancePerUnit, color: '#64748b' },
  ];
  const unitSum = Math.max(0.01, unitSegments.reduce((s, x) => s + x.val, 0));

  const renderSectionHeader = (
    id: LeftSectionId,
    icon: React.ReactNode,
    title: string,
    summary: string
  ) => (
    <button
      type="button"
      onClick={() => toggleSection(id)}
      className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left cursor-pointer hover:bg-slate-50/60 dark:hover:bg-white/4 transition-colors"
    >
      <div className="flex items-center gap-2 min-w-0">
        {icon}
        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{title}</span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">{summary}</span>
        {openSections[id] ? (
          <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        )}
      </div>
    </button>
  );

  const verdictStyle =
    result.verdictLevel === 'excellent'
      ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/75 dark:bg-emerald-950/25'
      : result.verdictLevel === 'viable'
      ? 'border-blue-300 dark:border-sky-500/40 bg-blue-50/75 dark:bg-sky-950/25'
      : result.verdictLevel === 'caution'
      ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50/75 dark:bg-amber-950/25'
      : result.verdictLevel === 'loss'
      ? 'border-rose-300 dark:border-rose-500/40 bg-rose-50/75 dark:bg-rose-950/25'
      : 'border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60';

  const VerdictIcon =
    result.verdictLevel === 'excellent' || result.verdictLevel === 'viable'
      ? CheckCircle2
      : result.verdictLevel === 'loss'
      ? XCircle
      : AlertTriangle;

  return (
    <div data-parallax-scroller className="h-full overflow-y-auto px-4 pb-8 pt-2">
      <div className="max-w-[1460px] mx-auto space-y-4">
        {/* Top Title & Action Bar */}
        <div data-parallax-hero className="parallax-hero flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
              <TrendingUp className="w-3.5 h-3.5" />
              Token 工厂全周期财务模型 · 联动当前方案与已填价格
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-1">
              Token 工厂投入产出比（ROI）测算工作台
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              当前方案：<strong className="text-slate-700 dark:text-slate-200">{solution.input.name}</strong> ·{' '}
              {solution.compute.totalGpuServers} 台 / {solution.compute.totalGpus} 卡 {solution.compute.server.gpuModel} ·{' '}
              {solution.compute.model.name.split('(')[0].trim()} ({solution.compute.precision}) ·{' '}
              <span className={result.pricedBomItems > 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-400 font-semibold'}>
                {result.capexSource === 'manual_override'
                  ? '临时模拟总投入模式'
                  : `价格表已填 ${result.pricedBomItems}/${result.totalBomItems} 项`}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="btn-roi-open-price-book"
              onClick={onOpenPriceBook}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full neu-capsule text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>编辑价格表</span>
            </button>
            {onNavigateToTokenRelay && (
              <button
                type="button"
                onClick={onNavigateToTokenRelay}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full neu-capsule text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>客户 Token 算账</span>
              </button>
            )}
            <button
              type="button"
              id="btn-roi-sync-solution"
              onClick={() =>
                onUpdate({
                  manualCapexOverrideWan: null,
                  horizonYears: Math.max(3, Math.min(6, solution.input.depreciationYears || 3)),
                  gpuDepreciationYears: null,
                  electricityPriceRmb: null,
                  pueOverride: null,
                  operatingHoursPerDay: null,
                  annualOmRatePct: null,
                  cloudBenchPriceOverride: null,
                  sellUnitPriceRmb: null,
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full neu-capsule text-xs font-semibold text-blue-700 dark:text-sky-300 hover:opacity-90 cursor-pointer"
              title="将折旧年限、电价、PUE、运行时长、维保费率与对标单价重新对齐到当前方案（保留手动调整项时可先点此同步）"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>同步方案参数</span>
            </button>
            <HoldToConfirmButton
              id="btn-roi-reset-assumptions"
              tone="amber"
              durationMs={700}
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              label="长按重置假设"
              holdingLabel="按住重置…"
              confirmedLabel="已重置"
              onConfirm={onReset}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full neu-capsule text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              title="长按 0.7 秒恢复默认财务测算参数（松手取消，不影响方案本身与价格表）"
            />
            <DownloadRingButton
              id="btn-roi-export-excel"
              disabled={!result.hasPricing}
              onClick={handleExportExcel}
              icon={<FileSpreadsheet className="w-3.5 h-3.5" />}
              label="导出 ROI Excel"
              busyLabel="导出中…"
              doneLabel="已导出 Excel"
              className="px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-45"
            />
            <button
              type="button"
              id="btn-roi-ai-analyze"
              disabled={aiLoading || !result.hasPricing}
              onClick={() => void handleRunAi()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
            >
              {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>{aiLoading ? '评估中…' : 'AI 投资评估'}</span>
            </button>
          </div>
        </div>

        {exportMsg && (
          <div className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 text-xs text-emerald-800 dark:text-emerald-200">
            {exportMsg}
          </div>
        )}

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 xl:grid-cols-[410px_1fr] gap-4 items-start">
          {/* ==================== LEFT: PARAMETER CONTROLS ==================== */}
          <div className="space-y-3">
            {/* Solution Sync Status Banner */}
            <div className="rounded-2xl border border-blue-200/80 dark:border-sky-500/25 bg-blue-50/70 dark:bg-sky-950/20 px-3.5 py-2.5 text-[10.5px] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-blue-900 dark:text-sky-200">
                  已带入当前方案参数（可随时逐项修改）
                </span>
                <span className="font-mono text-[9.5px] text-blue-700 dark:text-sky-300">
                  {solution.compute.workload.dailyCapacityValue}
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-300 font-mono text-[10px] leading-relaxed">
                CAPEX: {solution.tco.hasPricing ? `¥${solution.tco.capexWan.toLocaleString()}万` : '未填价'} ·
                折旧 {solution.input.depreciationYears}年 ·
                电价 ¥{solution.input.electricityPriceRmb} ·
                PUE {solution.dcInfra.pue} ·
                {solution.input.dutyCycleHoursPerDay}h/天 ·
                维保 {solution.input.annualOmRatePct}%
              </div>
            </div>

            {/* Section 1: Initial CAPEX */}
            <section className="neural-card rounded-2xl overflow-hidden">
              {renderSectionHeader(
                'capex',
                <Wallet className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />,
                '1. 初始投入 CAPEX 与一次性费用',
                result.hasPricing ? `¥${result.totalInitialCapexWan.toLocaleString()}万` : '未填价'
              )}
              {openSections.capex && (
                <div className="px-4 pb-4 pt-1 border-t border-slate-200/60 dark:border-white/8 space-y-2.5 text-[11px]">
                  <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-2.5 space-y-1 font-mono text-[10.5px]">
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">方案 BOM 硬件/算力：</span>
                      <span className="text-slate-800 dark:text-slate-200">
                        {solution.tco.hasPricing ? `¥${solution.tco.hardwareCapexWan.toLocaleString()}万` : '未填写'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">方案 BOM 集群软件：</span>
                      <span className="text-slate-800 dark:text-slate-200">
                        {solution.tco.hasPricing ? `¥${solution.tco.softwareCapexWan.toLocaleString()}万` : '未填写'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">已计入不可预见费 ({config.contingencyPct}%)：</span>
                      <span className="text-slate-800 dark:text-slate-200">¥{result.contingencyWan.toLocaleString()}万</span>
                    </div>
                  </div>
                  <label className="block">
                    <span className="text-slate-500 dark:text-slate-400">
                      临时模拟总 CAPEX 覆写（万元，留空则严格使用价格表）
                    </span>
                    <NumberScrubInput
                      id="input-roi-manual-capex"
                      nullable
                      min={0}
                      step={10}
                      placeholder={solution.tco.hasPricing ? '留空用价格表（可拖/算式如 450-10%）' : '例如 450（可拖拽或输入算式）'}
                      value={config.manualCapexOverrideWan}
                      onChange={(v) => onUpdate({ manualCapexOverrideWan: v })}
                      className="mt-1"
                    />
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">机房改造(万)</span>
                      <input
                        type="number"
                        min="0"
                        step="5"
                        value={config.facilityFitoutWan}
                        onChange={(e) => onUpdate({ facilityFitoutWan: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">集成实施(万)</span>
                      <input
                        type="number"
                        min="0"
                        step="2"
                        value={config.integrationFeeWan}
                        onChange={(e) => onUpdate({ integrationFeeWan: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">不可预见(%)</span>
                      <input
                        type="number"
                        min="0"
                        max="30"
                        step="1"
                        value={config.contingencyPct}
                        onChange={(e) => onUpdate({ contingencyPct: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                </div>
              )}
            </section>

            {/* Section 2: Depreciation & Salvage */}
            <section className="neural-card rounded-2xl overflow-hidden">
              {renderSectionHeader(
                'dep',
                <TrendingDown className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />,
                '2. 折旧率、折旧方法与残值回收',
                `${result.avgAnnualDepRatePct}%/年`
              )}
              {openSections.dep && (
                <div className="px-4 pb-4 pt-1 border-t border-slate-200/60 dark:border-white/8 space-y-2.5 text-[11px]">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">评估周期</span>
                      <select
                        id="select-roi-horizon"
                        value={config.horizonYears}
                        onChange={(e) => onUpdate({ horizonYears: Number(e.target.value) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs font-mono"
                      >
                        {[3, 4, 5, 6].map((y) => (
                          <option key={y} value={y}>{y} 年周期</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">折旧计算法</span>
                      <select
                        id="select-roi-dep-method"
                        value={config.depreciationMethod}
                        onChange={(e) => onUpdate({ depreciationMethod: e.target.value as RoiDepreciationMethod })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
                      >
                        {(Object.keys(DEPRECIATION_METHOD_LABELS) as RoiDepreciationMethod[]).map((k) => (
                          <option key={k} value={k}>{DEPRECIATION_METHOD_LABELS[k]}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span>算力卡折旧年限</span>
                        <ResetDot
                          modified={config.gpuDepreciationYears !== null}
                          defaultHint={`${solution.input.depreciationYears}年`}
                          onReset={() => onUpdate({ gpuDepreciationYears: null })}
                        />
                      </span>
                      <NumberScrubInput
                        min={1}
                        max={10}
                        step={1}
                        value={config.gpuDepreciationYears ?? solution.input.depreciationYears}
                        onChange={(v) => onUpdate({ gpuDepreciationYears: v ?? solution.input.depreciationYears })}
                        className="mt-0.5"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">算力期末残值率 (%)</span>
                      <input
                        type="number"
                        min="0"
                        max="40"
                        step="1"
                        value={config.gpuSalvagePct}
                        onChange={(e) => onUpdate({ gpuSalvagePct: Math.max(0, Math.min(40, Number(e.target.value) || 0)) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">配套基建折旧年限</span>
                      <input
                        type="number"
                        min="1"
                        max="15"
                        value={config.infraDepreciationYears}
                        onChange={(e) => onUpdate({ infraDepreciationYears: Math.max(1, Math.min(15, Number(e.target.value) || 5)) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">配套残值率 (%)</span>
                      <input
                        type="number"
                        min="0"
                        max="40"
                        step="1"
                        value={config.infraSalvagePct}
                        onChange={(e) => onUpdate({ infraSalvagePct: Math.max(0, Math.min(40, Number(e.target.value) || 0)) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2 items-center">
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">软件摊销年限</span>
                      <input
                        type="number"
                        min="1"
                        max="10"
                        value={config.softwareAmortizationYears}
                        onChange={(e) => onUpdate({ softwareAmortizationYears: Math.max(1, Math.min(10, Number(e.target.value) || 3)) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer pt-4 text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={config.includeTerminalValue}
                        onChange={(e) => onUpdate({ includeTerminalValue: e.target.checked })}
                        className="w-3.5 h-3.5 accent-indigo-600"
                      />
                      <span>期末回收残值/净值</span>
                    </label>
                  </div>
                </div>
              )}
            </section>

            {/* Section 3: Electricity & OPEX */}
            <section className="neural-card rounded-2xl overflow-hidden">
              {renderSectionHeader(
                'power_opex',
                <Zap className="w-4 h-4 text-amber-500 shrink-0" />,
                '3. 电费、机房托管与运维 OPEX',
                `电费 ¥${result.avgAnnualPowerWan}万/年`
              )}
              {openSections.power_opex && (
                <div className="px-4 pb-4 pt-1 border-t border-slate-200/60 dark:border-white/8 space-y-2.5 text-[11px]">
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block">
                      <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span>电价(元/度)</span>
                        <ResetDot
                          modified={config.electricityPriceRmb !== null}
                          defaultHint={`¥${solution.input.electricityPriceRmb}`}
                          onReset={() => onUpdate({ electricityPriceRmb: null })}
                        />
                      </span>
                      <NumberScrubInput
                        min={0}
                        max={5}
                        step={0.05}
                        decimals={2}
                        value={config.electricityPriceRmb ?? solution.input.electricityPriceRmb}
                        onChange={(v) => onUpdate({ electricityPriceRmb: v ?? solution.input.electricityPriceRmb })}
                        className="mt-0.5"
                      />
                    </label>
                    <label className="block">
                      <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span>机房 PUE</span>
                        <ResetDot
                          modified={config.pueOverride !== null}
                          defaultHint={`${solution.dcInfra.pue}`}
                          onReset={() => onUpdate({ pueOverride: null })}
                        />
                      </span>
                      <NumberScrubInput
                        min={1.05}
                        max={2.5}
                        step={0.05}
                        decimals={2}
                        value={config.pueOverride ?? solution.dcInfra.pue}
                        onChange={(v) => onUpdate({ pueOverride: v ?? solution.dcInfra.pue })}
                        className="mt-0.5"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">峰谷系数</span>
                      <input
                        type="number"
                        min="0.5"
                        max="1.5"
                        step="0.05"
                        value={config.touPriceFactor}
                        onChange={(e) => onUpdate({ touPriceFactor: Math.max(0.5, Math.min(1.5, Number(e.target.value) || 1)) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">空载功耗比(%)</span>
                      <input
                        type="number"
                        min="15"
                        max="80"
                        step="2"
                        value={config.idlePowerRatioPct}
                        onChange={(e) => onUpdate({ idlePowerRatioPct: Math.max(15, Math.min(80, Number(e.target.value) || 38)) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span>日运行时长(h)</span>
                        <ResetDot
                          modified={config.operatingHoursPerDay !== null}
                          defaultHint={`${solution.input.dutyCycleHoursPerDay}h`}
                          onReset={() => onUpdate({ operatingHoursPerDay: null })}
                        />
                      </span>
                      <NumberScrubInput
                        min={1}
                        max={24}
                        step={1}
                        value={config.operatingHoursPerDay ?? solution.input.dutyCycleHoursPerDay}
                        onChange={(v) => onUpdate({ operatingHoursPerDay: v ?? solution.input.dutyCycleHoursPerDay })}
                        className="mt-0.5"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">电价年涨(%)</span>
                      <input
                        type="number"
                        min="0"
                        max="15"
                        step="0.5"
                        value={config.annualPowerEscalationPct}
                        onChange={(e) => onUpdate({ annualPowerEscalationPct: Math.max(0, Math.min(15, Number(e.target.value) || 0)) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-200/60 dark:border-white/8">
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">IDC 机柜托管(元/柜·月)</span>
                      <input
                        type="number"
                        min="0"
                        step="500"
                        value={config.rackLeasePerRackMonthRmb}
                        onChange={(e) => onUpdate({ rackLeasePerRackMonthRmb: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">公网带宽/防D(万/年)</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={config.annualBandwidthWan}
                        onChange={(e) => onUpdate({ annualBandwidthWan: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span>硬件维保费率(%)</span>
                        <ResetDot
                          modified={config.annualOmRatePct !== null}
                          defaultHint={`${solution.input.annualOmRatePct}%`}
                          onReset={() => onUpdate({ annualOmRatePct: null })}
                        />
                      </span>
                      <NumberScrubInput
                        min={0}
                        max={25}
                        step={0.5}
                        decimals={1}
                        value={config.annualOmRatePct ?? solution.input.annualOmRatePct}
                        onChange={(v) => onUpdate({ annualOmRatePct: v ?? solution.input.annualOmRatePct })}
                        className="mt-0.5"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">软件年度订阅(万/年)</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={config.annualSoftwareSubWan}
                        onChange={(e) => onUpdate({ annualSoftwareSubWan: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">专职运维人力(人)</span>
                      <input
                        type="number"
                        min="0"
                        max="20"
                        step="0.5"
                        value={config.opsHeadcount}
                        onChange={(e) => onUpdate({ opsHeadcount: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">人均年薪成本(万/年)</span>
                      <input
                        type="number"
                        min="0"
                        step="2"
                        value={config.opsAnnualSalaryWan}
                        onChange={(e) => onUpdate({ opsAnnualSalaryWan: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">保险/等保审计(万/年)</span>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={config.annualInsuranceAuditWan}
                        onChange={(e) => onUpdate({ annualInsuranceAuditWan: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">其他OPEX通胀(%/年)</span>
                      <input
                        type="number"
                        min="0"
                        max="15"
                        step="0.5"
                        value={config.opexEscalationPct}
                        onChange={(e) => onUpdate({ opexEscalationPct: Math.max(0, Math.min(15, Number(e.target.value) || 0)) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-200 pt-1">
                    <input
                      type="checkbox"
                      checked={config.firstYearWarrantyFree}
                      onChange={(e) => onUpdate({ firstYearWarrantyFree: e.target.checked })}
                      className="w-3.5 h-3.5 accent-amber-500"
                    />
                    <span>首年原厂质保期内免硬件维保费</span>
                  </label>
                </div>
              )}
            </section>

            {/* Section 4: Revenue / Output Mode */}
            <section className="neural-card rounded-2xl overflow-hidden">
              {renderSectionHeader(
                'revenue',
                <Coins className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />,
                '4. 产出价值、商业模式与爬坡率',
                `利用率 ${config.utilizationPct}%`
              )}
              {openSections.revenue && (
                <div className="px-4 pb-4 pt-1 border-t border-slate-200/60 dark:border-white/8 space-y-2.5 text-[11px]">
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { id: 'replace_cloud' as RoiRevenueMode, label: '自用替代云端' },
                      { id: 'sell_tokens' as RoiRevenueMode, label: '对外售卖' },
                      { id: 'hybrid' as RoiRevenueMode, label: '自用+售卖' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        id={`btn-roi-mode-${m.id}`}
                        onClick={() => onUpdate({ revenueMode: m.id })}
                        className={`py-1.5 rounded-lg border text-[10.5px] font-semibold cursor-pointer ${
                          config.revenueMode === m.id
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">目标稳态利用率</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-300">{config.utilizationPct}%</span>
                    </div>
                    <input
                      id="slider-roi-util"
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={config.utilizationPct}
                      onChange={(e) => onUpdate({ utilizationPct: Number(e.target.value) })}
                      className="w-full accent-emerald-500 mt-0.5"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span>{config.revenueMode === 'sell_tokens' ? '参考云端基准' : '替代云端单价'} (元/{ue.costUnit})</span>
                        <ResetDot
                          modified={config.cloudBenchPriceOverride !== null}
                          defaultHint={`¥${solution.input.cloudApiPricePerMTokens}`}
                          onReset={() => onUpdate({ cloudBenchPriceOverride: null })}
                        />
                      </span>
                      <NumberScrubInput
                        min={0.1}
                        step={0.2}
                        decimals={2}
                        value={config.cloudBenchPriceOverride ?? solution.input.cloudApiPricePerMTokens}
                        onChange={(v) => onUpdate({ cloudBenchPriceOverride: v ?? solution.input.cloudApiPricePerMTokens })}
                        className="mt-0.5"
                      />
                    </label>
                    {config.revenueMode !== 'replace_cloud' && (
                      <label className="block">
                        <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span>对外售卖单价 (元/{ue.costUnit})</span>
                          <ResetDot
                            modified={config.sellUnitPriceRmb !== null}
                            syncedLabel="自动定价"
                            onReset={() => onUpdate({ sellUnitPriceRmb: null })}
                          />
                        </span>
                        <NumberScrubInput
                          min={0.1}
                          step={0.2}
                          decimals={2}
                          value={config.sellUnitPriceRmb ?? result.effectiveSellUnitPrice}
                          onChange={(v) => onUpdate({ sellUnitPriceRmb: v ?? result.effectiveSellUnitPrice })}
                          className="mt-0.5 border-emerald-400/70"
                        />
                      </label>
                    )}
                    {config.revenueMode === 'hybrid' && (
                      <div className="col-span-2">
                        <PrismSplitAllocator
                          id="prism-roi-hybrid-split"
                          title="混合产能分光切分（自用降本 vs 对外售卖）"
                          inputLabel="100% 产能"
                          items={[
                            { id: 'internal', label: '内部自用替代', sharePct: config.selfUseSharePct, color: '#3b82f6' },
                            { id: 'external', label: '对外商业售卖', sharePct: 100 - config.selfUseSharePct, color: '#10b981' },
                          ]}
                          onChangeShares={(shares) => onUpdate({ selfUseSharePct: shares[0] ?? 60 })}
                        />
                      </div>
                    )}
                    {config.revenueMode !== 'replace_cloud' && (
                      <label className="block">
                        <span className="text-slate-500 dark:text-slate-400">售出变现率 (%)</span>
                        <input
                          type="number"
                          min="20"
                          max="100"
                          step="5"
                          value={config.sellThroughPct}
                          onChange={(e) => onUpdate({ sellThroughPct: Math.max(20, Math.min(100, Number(e.target.value) || 85)) })}
                          className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                        />
                      </label>
                    )}
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">API 年降价压力 (%)</span>
                      <input
                        type="number"
                        min="0"
                        max="30"
                        step="1"
                        value={config.annualApiPriceDecayPct}
                        onChange={(e) => onUpdate({ annualApiPriceDecayPct: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">附加年收益(万/年)</span>
                      <input
                        type="number"
                        min="0"
                        step="5"
                        value={config.extraAnnualValueWan}
                        onChange={(e) => onUpdate({ extraAnnualValueWan: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">第1年爬坡%</span>
                      <input type="number" min="10" max="100" step="5" value={config.rampYear1Pct} onChange={(e) => onUpdate({ rampYear1Pct: Math.max(10, Math.min(100, Number(e.target.value) || 70)) })} className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs" />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">第2年爬坡%</span>
                      <input type="number" min="10" max="100" step="5" value={config.rampYear2Pct} onChange={(e) => onUpdate({ rampYear2Pct: Math.max(10, Math.min(100, Number(e.target.value) || 90)) })} className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs" />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">第3年+爬坡%</span>
                      <input type="number" min="10" max="100" step="5" value={config.rampYear3PlusPct} onChange={(e) => onUpdate({ rampYear3PlusPct: Math.max(10, Math.min(100, Number(e.target.value) || 100)) })} className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs" />
                    </label>
                  </div>
                  {config.revenueMode !== 'replace_cloud' && (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-slate-500 dark:text-slate-400">渠道/支付费率(%)</span>
                        <input type="number" min="0" max="30" step="0.5" value={config.channelFeePct} onChange={(e) => onUpdate({ channelFeePct: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })} className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs" />
                      </label>
                      <label className="block">
                        <span className="text-slate-500 dark:text-slate-400">坏账折损率(%)</span>
                        <input type="number" min="0" max="15" step="0.5" value={config.badDebtPct} onChange={(e) => onUpdate({ badDebtPct: Math.max(0, Math.min(15, Number(e.target.value) || 0)) })} className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs" />
                      </label>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Section 5: Financing & Tax */}
            <section className="neural-card rounded-2xl overflow-hidden">
              {renderSectionHeader(
                'finance',
                <Landmark className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />,
                '5. 资金成本、折现率与所得税',
                `WACC ${config.discountRatePct}% · 税${config.taxRatePct}%`
              )}
              {openSections.finance && (
                <div className="px-4 pb-4 pt-1 border-t border-slate-200/60 dark:border-white/8 space-y-2.5 text-[11px]">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">自有资金比例 (%)</span>
                      <input type="number" min="10" max="100" step="10" value={config.equityPct} onChange={(e) => onUpdate({ equityPct: Math.max(10, Math.min(100, Number(e.target.value) || 100)) })} className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs" />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">贷款年化利率 (%)</span>
                      <input type="number" min="0" max="20" step="0.25" value={config.interestRatePct} onChange={(e) => onUpdate({ interestRatePct: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })} className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs" />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">折现率 / WACC (%)</span>
                      <input type="number" min="0" max="30" step="0.5" value={config.discountRatePct} onChange={(e) => onUpdate({ discountRatePct: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })} className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs" />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">企业所得税率 (%)</span>
                      <input type="number" min="0" max="40" step="1" value={config.taxRatePct} onChange={(e) => onUpdate({ taxRatePct: Math.max(0, Math.min(40, Number(e.target.value) || 0)) })} className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs" />
                    </label>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[
                      { lbl: '0% 税前', v: 0 },
                      { lbl: '15% 高新', v: 15 },
                      { lbl: '25% 标准', v: 25 },
                    ].map((preset) => (
                      <button
                        key={preset.v}
                        type="button"
                        onClick={() => onUpdate({ taxRatePct: preset.v })}
                        className={`flex-1 py-1 rounded-md border text-[10px] font-semibold cursor-pointer ${
                          config.taxRatePct === preset.v
                            ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                            : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {preset.lbl}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* ==================== RIGHT: EXECUTIVE ROI DASHBOARD ==================== */}
          <div className="space-y-4">
            {/* Verdict Banner */}
            <section className={`rounded-2xl border p-4 space-y-2.5 ${verdictStyle}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <VerdictIcon className="w-5 h-5 shrink-0 mt-0.5 text-slate-800 dark:text-white" />
                  <div className="space-y-0.5 min-w-0">
                    <div id="text-roi-verdict" className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {result.verdictTitle}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {result.verdictSummary}
                    </p>
                  </div>
                </div>
                {!result.hasPricing && (
                  <button
                    type="button"
                    onClick={onOpenPriceBook}
                    className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    立即填报价格表
                  </button>
                )}
              </div>

              {aiError && (
                <div className="rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                  {aiError}
                </div>
              )}

              {aiResult && (
                <div id="panel-roi-ai-result" className="rounded-xl border border-indigo-300/70 dark:border-indigo-500/40 bg-white/92 dark:bg-slate-950/80 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1.5 font-bold text-indigo-700 dark:text-amber-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      AI 投资评审意见 · {aiResult.providerName}
                    </span>
                    <div className="flex items-center gap-2">
                      <CopyDoneButton
                        label="复制评审"
                        doneLabel="已复制"
                        onCopy={async () => {
                          try {
                            await navigator.clipboard.writeText(aiResult.content);
                            return true;
                          } catch {
                            return false;
                          }
                        }}
                        className="px-2 py-0.5 rounded-full border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-slate-900 text-[10.5px] font-medium text-slate-600 dark:text-slate-300 hover:border-indigo-400"
                      />
                      <button
                        type="button"
                        onClick={() => setAiResult(null)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        收起
                      </button>
                    </div>
                  </div>
                  <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {aiResult.content}
                  </div>
                </div>
              )}
            </section>

            {/* Unpriced Empty State */}
            {!result.hasPricing ? (
              <div className="neural-card rounded-2xl p-10 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center mx-auto">
                  <Building2 className="w-6 h-6" />
                </div>
                <div className="space-y-1.5 max-w-lg mx-auto">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    填入方案报价后，自动生成完整 ROI 财务报表
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    本页面严格关联当前方案（<strong>{solution.compute.totalGpuServers} 台 {solution.compute.server.gpuModel}</strong> · 典型 IT 功耗 <strong>{solution.dcInfra.totalItTypicalPowerKw} kW</strong> · 含 PUE <strong>{solution.dcInfra.facilityPowerKw} kW</strong>），包含折旧法对比、电费/PUE 拆解、税盾、NPV/IRR、盈亏平衡点及敏感性矩阵。
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onOpenPriceBook}
                    className="px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    打开价格表录入 / 上传 Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdate({ manualCapexOverrideWan: 400 })}
                    className="px-5 py-2.5 rounded-full neu-capsule text-xs font-semibold text-indigo-700 dark:text-amber-300 cursor-pointer"
                  >
                    临时填入 ¥400 万快速试算
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* 6 Headline KPI Cards (Aurora Tilt) */}
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                  <AuroraTiltCard accent="blue" className="neural-card rounded-2xl p-3.5 space-y-1">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">初始总投入 (Total CAPEX)</div>
                    <div className="text-xl font-bold font-mono text-slate-900 dark:text-white">
                      <OdometerNumber value={result.totalInitialCapexWan} prefix="¥" /> <span className="text-xs font-normal text-slate-500">万</span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      算力 {result.gpuHardwareCapexWan} · 配套 {result.infraHardwareCapexWan} · 软 {result.softwareCapexWan}
                    </div>
                  </AuroraTiltCard>
                  <PrivacyIrisMask label="内部利润与 ROI 已脱敏">
                    <AuroraTiltCard accent="emerald" className="neural-card rounded-2xl p-3.5 space-y-1 h-full">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">年化 ROI / 生命周期 ROI</div>
                      <div className={`text-xl font-bold font-mono ${result.annualizedRoiPct >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-400'}`}>
                        <OdometerNumber value={result.annualizedRoiPct} suffix="%" /> <span className="text-xs font-normal opacity-80">/ 总 <OdometerNumber value={result.lifecycleRoiPct} suffix="%" /></span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {result.horizonYears}年累计净利润 ¥{result.totalNetProfitWan.toLocaleString()}万
                      </div>
                    </AuroraTiltCard>
                  </PrivacyIrisMask>
                  <AuroraTiltCard accent="blue" className="neural-card rounded-2xl p-3.5 space-y-1">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">静态回收期 / 折现回收期</div>
                    <div className="text-xl font-bold font-mono text-blue-700 dark:text-sky-300">
                      {result.staticPaybackMonths !== null ? <OdometerNumber value={result.staticPaybackMonths} suffix=" 月" /> : '未回本'}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      动态折现回本：{result.discountedPaybackMonths !== null ? `${result.discountedPaybackMonths} 个月` : `超出 ${result.horizonYears} 年`}
                    </div>
                  </AuroraTiltCard>
                  <AuroraTiltCard accent="indigo" className="neural-card rounded-2xl p-3.5 space-y-1">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">净现值 NPV / 内部收益率 IRR</div>
                    <div className={`text-xl font-bold font-mono ${result.npvWan >= 0 ? 'text-indigo-700 dark:text-violet-300' : 'text-rose-600 dark:text-rose-400'}`}>
                      <OdometerNumber value={result.npvWan} prefix="¥" /> <span className="text-xs font-normal text-slate-500">万</span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      IRR：{result.irrPct !== null ? `${result.irrPct}%` : '无解'} · PI：{result.profitabilityIndex ?? '-'}
                    </div>
                  </AuroraTiltCard>
                  <AuroraTiltCard accent="emerald" className="neural-card rounded-2xl p-3.5 space-y-1">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">综合单位全成本 vs 等效单价</div>
                    <div className="text-xl font-bold font-mono text-slate-900 dark:text-white">
                      <OdometerNumber value={ue.totalCostPerUnit} decimals={2} prefix="¥" /> <span className="text-xs font-normal text-slate-500">/ {ue.costUnit}</span>
                    </div>
                    <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                      收益单价 ¥{ue.effectivePricePerUnit.toFixed(2)} · 毛利率 {result.grossMarginPct}%
                    </div>
                  </AuroraTiltCard>
                  <AuroraTiltCard accent="amber" className="neural-card rounded-2xl p-3.5 space-y-1">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">盈亏平衡利用率 / 保本单价</div>
                    <div className="text-xl font-bold font-mono text-amber-600 dark:text-amber-300">
                      {result.breakevenUtilizationPct !== null ? <OdometerNumber value={result.breakevenUtilizationPct} suffix="%" /> : '>100%'}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      保本单价 ≥ ¥{result.breakevenUnitPriceRmb ?? '-'} / {ue.costUnit}
                    </div>
                  </AuroraTiltCard>
                </div>

                {/* 3 Scenarios Comparison */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {result.scenarios.map((sc) => {
                    const isBase = sc.id === 'base';
                    return (
                      <div
                        key={sc.id}
                        className={`rounded-2xl border p-3.5 space-y-1.5 ${
                          isBase
                            ? 'border-blue-400 dark:border-amber-400/60 bg-blue-50/40 dark:bg-amber-400/6'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151e]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">{sc.label}</span>
                          <span className={`font-mono text-xs font-bold ${sc.annualizedRoiPct >= 0 ? 'text-emerald-600 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-400'}`}>
                            {sc.annualizedRoiPct}% /年
                          </span>
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400">{sc.assumptionNote}</div>
                        <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-100 dark:border-white/8 text-slate-700 dark:text-slate-200">
                          <span>净利 ¥{sc.totalNetProfitWan.toLocaleString()}万</span>
                          <span>{sc.staticPaybackMonths ? `${sc.staticPaybackMonths}月回本` : '未回本'}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Dual SVG Charts */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Chart 1: Cumulative Cashflow & Payback Curve */}
                  <section className="neural-card rounded-2xl p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        累计现金流与回本交叉曲线（万元）
                      </h3>
                      <div className="flex items-center gap-3 text-[10.5px] text-slate-500 dark:text-slate-400">
                        <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-emerald-500 inline-block" /> 静态累计</span>
                        <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-indigo-500 inline-block" /> 折现累计</span>
                      </div>
                    </div>
                    {(() => {
                      const padL = 56;
                      const padR = 20;
                      const padT = 18;
                      const padB = 30;
                      const pw = 540 - padL - padR;
                      const ph = 220 - padT - padB;
                      const xOf = (y: number) => padL + (y / Math.max(1, result.horizonYears)) * pw;
                      const yOf = (v: number) => padT + ph - ((v - cfChart.lo) / cfChart.span) * ph;
                      const zeroY = yOf(0);
                      const staticPts = result.yearlyRows.map((r) => `${xOf(r.year).toFixed(1)},${yOf(r.cumulativeCashFlowWan).toFixed(1)}`).join(' L ');
                      const discPts = result.yearlyRows.map((r) => `${xOf(r.year).toFixed(1)},${yOf(r.cumulativeDiscountedWan).toFixed(1)}`).join(' L ');
                      const hoveredRow = hoveredCfYear !== null
                        ? result.yearlyRows.find((r) => r.year === hoveredCfYear) ?? null
                        : null;

                      return (
                        <div className="relative">
                          {hoveredRow && (
                            <ChartCrosshairTooltip
                              xRatio={xOf(hoveredRow.year) / 540}
                              title={hoveredRow.year === 0 ? '第 0 年（初始建厂投入）' : `第 ${hoveredRow.year} 年末累计现金流`}
                              rows={[
                                { color: '#10b981', label: '静态累计', value: `¥${hoveredRow.cumulativeCashFlowWan.toLocaleString()}万` },
                                { color: '#6366f1', label: '折现累计', value: `¥${hoveredRow.cumulativeDiscountedWan.toLocaleString()}万` },
                                ...(hoveredRow.year >= 1
                                  ? [{ color: '#f59e0b', label: '当年净现金流', value: `¥${hoveredRow.netCashFlowWan.toLocaleString()}万` }]
                                  : []),
                              ]}
                              footer={
                                hoveredRow.cumulativeCashFlowWan >= 0
                                  ? `已收回初始投入并净赚 ¥${hoveredRow.cumulativeCashFlowWan.toLocaleString()}万`
                                  : `距静态回本还差 ¥${Math.abs(hoveredRow.cumulativeCashFlowWan).toLocaleString()}万`
                              }
                              footerTone={hoveredRow.cumulativeCashFlowWan >= 0 ? 'positive' : 'warn'}
                            />
                          )}
                          <svg viewBox="0 0 540 220" width="100%" className="max-h-[220px] select-none">
                            <g>
                              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                                const val = cfChart.lo + cfChart.span * t;
                                const gy = yOf(val);
                                return (
                                  <g key={t}>
                                    <line x1={padL} y1={gy} x2={540 - padR} y2={gy} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="3 3" />
                                    <text x={padL - 6} y={gy + 3.5} textAnchor="end" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                                      {Math.round(val)}
                                    </text>
                                  </g>
                                );
                              })}
                              {zeroY >= padT && zeroY <= padT + ph && (
                                <line x1={padL} y1={zeroY} x2={540 - padR} y2={zeroY} stroke="#f59e0b" strokeWidth="1.4" strokeDasharray="5 3" />
                              )}
                              <path d={`M ${staticPts}`} fill="none" stroke="#10b981" strokeWidth="2.5" />
                              <path d={`M ${discPts}`} fill="none" stroke="#6366f1" strokeWidth="2.2" strokeDasharray="5 3" />
                              {result.yearlyRows.map((r) => (
                                <g key={r.year}>
                                  <circle cx={xOf(r.year)} cy={yOf(r.cumulativeCashFlowWan)} r="3.8" fill="#10b981" stroke="#fff" strokeWidth="1.2" />
                                  <circle cx={xOf(r.year)} cy={yOf(r.cumulativeDiscountedWan)} r="3" fill="#6366f1" stroke="#fff" strokeWidth="1" />
                                  <text x={xOf(r.year)} y={220 - 10} textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace">
                                    Y{r.year}
                                  </text>
                                </g>
                              ))}
                              {hoveredRow && (
                                <ChartCrosshairSvgLayer
                                  x={xOf(hoveredRow.year)}
                                  padL={padL}
                                  padR={padR}
                                  padT={padT}
                                  chartW={540}
                                  plotH={ph}
                                  dots={[
                                    { y: yOf(hoveredRow.cumulativeCashFlowWan), color: '#10b981' },
                                    { y: yOf(hoveredRow.cumulativeDiscountedWan), color: '#6366f1' },
                                  ]}
                                />
                              )}
                              <rect
                                x={padL}
                                y={padT}
                                width={pw}
                                height={ph}
                                fill="transparent"
                                className="cursor-crosshair"
                                onMouseMove={(e) => {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                                  setHoveredCfYear(Math.round(ratio * result.horizonYears));
                                }}
                                onMouseLeave={() => setHoveredCfYear(null)}
                              />
                            </g>
                          </svg>
                        </div>
                      );
                    })()}
                  </section>

                  {/* Chart 2: Annual Revenue vs Cost Stacked Bars */}
                  <section className="neural-card rounded-2xl p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        年度产出 vs 成本结构（万元）
                      </h3>
                      <div className="flex items-center gap-2.5 text-[10px] text-slate-500 dark:text-slate-400">
                        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />净收入</span>
                        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-indigo-500 inline-block" />折旧</span>
                        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />电费</span>
                        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-sky-500 inline-block" />其他OPEX</span>
                      </div>
                    </div>
                    <svg viewBox="0 0 540 220" width="100%" className="max-h-[220px]">
                      {(() => {
                        const opsRows = result.yearlyRows.filter((r) => r.year >= 1);
                        const padL = 52;
                        const padR = 16;
                        const padT = 18;
                        const padB = 30;
                        const pw = 540 - padL - padR;
                        const ph = 220 - padT - padB;
                        const slotW = pw / Math.max(1, opsRows.length);
                        const barW = Math.min(28, slotW * 0.34);
                        const hOf = (v: number) => Math.max(0, (v / barMax) * ph);
                        return (
                          <g>
                            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                              const gy = padT + ph * (1 - t);
                              return (
                                <g key={t}>
                                  <line x1={padL} y1={gy} x2={540 - padR} y2={gy} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="3 3" />
                                  <text x={padL - 6} y={gy + 3.5} textAnchor="end" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                                    {Math.round(barMax * t)}
                                  </text>
                                </g>
                              );
                            })}
                            {opsRows.map((r, i) => {
                              const cx = padL + i * slotW + slotW / 2;
                              const revH = hOf(r.netRevenueWan);
                              const otherOpex = Math.max(0, r.totalOpexWan - r.totalPowerCostWan);
                              const hOther = hOf(otherOpex);
                              const hPwr = hOf(r.totalPowerCostWan);
                              const hDep = hOf(r.depreciationWan);
                              const hFin = hOf(r.interestWan + r.taxWan);
                              const baseY = padT + ph;
                              return (
                                <g key={r.year}>
                                  <rect x={cx - barW - 2} y={baseY - revH} width={barW} height={revH} rx={3} fill="#10b981" />
                                  <rect x={cx + 2} y={baseY - hOther} width={barW} height={hOther} fill="#0ea5e9" />
                                  <rect x={cx + 2} y={baseY - hOther - hPwr} width={barW} height={hPwr} fill="#f59e0b" />
                                  <rect x={cx + 2} y={baseY - hOther - hPwr - hDep} width={barW} height={hDep} fill="#6366f1" />
                                  {hFin > 0 && (
                                    <rect x={cx + 2} y={baseY - hOther - hPwr - hDep - hFin} width={barW} height={hFin} fill="#94a3b8" />
                                  )}
                                  <text x={cx} y={220 - 10} textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace">
                                    Y{r.year}
                                  </text>
                                </g>
                              );
                            })}
                          </g>
                        );
                      })()}
                    </svg>
                  </section>
                </div>

                {/* Unit Economics & Key Ratios Strip */}
                <section className="neural-card rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Flame className="w-4 h-4 text-amber-500" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        单位全成本拆解（元 / {ue.costUnit}）与成本占比
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                      <span>折旧占全成本 <strong>{result.depShareOfTotalCostPct}%</strong></span>
                      <span>电费占 OPEX <strong>{result.powerShareOfOpexPct}%</strong></span>
                      <span>折旧税盾 <strong>¥{result.totalDepTaxShieldWan.toLocaleString()}万</strong></span>
                    </div>
                  </div>
                  <div className="h-5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-white/10">
                    {unitSegments.filter((s) => s.val > 0).map((s) => (
                      <div
                        key={s.key}
                        style={{ width: `${(s.val / unitSum) * 100}%`, backgroundColor: s.color }}
                        title={`${s.label}：¥${s.val.toFixed(2)} / ${ue.costUnit}`}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[11px]">
                    {unitSegments.map((s) => (
                      <div key={s.key} className="rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/8 px-2.5 py-2">
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                          <span className="truncate">{s.label}</span>
                        </div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                          ¥{s.val.toFixed(2)}
                        </div>
                        <div className="font-mono text-[9.5px] text-slate-400">
                          {Math.round((s.val / unitSum) * 100)}%
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 2D Sensitivity Matrix */}
                <section className="neural-card rounded-2xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      双维敏感性分析矩阵（利用率 × 单价波动 → 年化 ROI %）
                    </h3>
                    <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      绿：≥20% 高回报 · 蓝：5–20% 稳健 · 黄：0–5% 微利 · 红：亏损
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-center border-collapse text-[11px] font-mono">
                      <thead>
                        <tr className="text-slate-500 dark:text-slate-400">
                          <th className="py-1.5 px-2 text-left">利用率 \ 单价</th>
                          {result.sensitivityMults.map((m) => (
                            <th key={m} className="py-1.5 px-2">
                              {Math.round(m * 100)}%
                              <span className="block text-[9.5px] font-normal">
                                ¥{((config.revenueMode === 'sell_tokens' ? result.effectiveSellUnitPrice : result.effectiveCloudBenchPrice) * m).toFixed(2)}
                              </span>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/40 dark:divide-slate-800/40">
                        {result.sensitivityUtils.map((u) => (
                          <tr key={u}>
                            <td className="py-2 px-2 text-left font-bold text-slate-700 dark:text-slate-200">{u}%</td>
                            {result.sensitivityMults.map((m) => {
                              const cell = result.sensitivityMatrix.find((c) => c.utilizationPct === u && c.priceMult === m)!;
                              const cls =
                                cell.status === 'strong'
                                  ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                                  : cell.status === 'positive'
                                  ? 'bg-blue-500/15 text-blue-800 dark:text-sky-200'
                                  : cell.status === 'marginal'
                                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                  : 'bg-rose-500/18 text-rose-800 dark:text-rose-200';
                              return (
                                <td key={m} className={`py-2 px-2 border border-white/70 dark:border-slate-900/70 ${cls}`}>
                                  <div className="font-bold">{cell.annualizedRoiPct}%</div>
                                  <div className="text-[9.5px] opacity-80">
                                    {cell.paybackMonths !== null ? `${cell.paybackMonths}月` : '未回本'}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Detailed Financial Schedules */}
                <section className="neural-card rounded-2xl overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200/70 dark:border-white/10">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      逐年财务测算明细表（单位：万元人民币）
                    </div>
                    <div className="inline-flex p-0.5 rounded-full neu-capsule text-[11px] font-semibold">
                      {[
                        { id: 'pnl' as TableTabId, label: '损益与现金流' },
                        { id: 'dep' as TableTabId, label: '分类折旧明细' },
                        { id: 'opex' as TableTabId, label: '电费与OPEX拆解' },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTableTab(t.id)}
                          className={`px-3 py-1 rounded-full cursor-pointer ${
                            tableTab === t.id ? 'neu-pill-active text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    {tableTab === 'pnl' && (
                      <table className="w-full text-right border-collapse text-[11px] font-mono">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                            <th className="py-2 px-3 text-left">年度</th>
                            <th className="py-2 px-2">利用率</th>
                            <th className="py-2 px-2">净收入</th>
                            <th className="py-2 px-2">总OPEX</th>
                            <th className="py-2 px-2">EBITDA</th>
                            <th className="py-2 px-2">折旧</th>
                            <th className="py-2 px-2">税/息</th>
                            <th className="py-2 px-2">净利润</th>
                            <th className="py-2 px-2">净现金流</th>
                            <th className="py-2 px-3">累计现金流</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {result.yearlyRows.map((r) => (
                            <tr key={r.year} className="hover:bg-slate-50/60 dark:hover:bg-white/4">
                              <td className="py-2 px-3 text-left font-sans font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">{r.label}</td>
                              <td className="py-2 px-2 text-slate-500">{r.year === 0 ? '—' : `${r.effectiveUtilPct}%`}</td>
                              <td className="py-2 px-2 text-emerald-700 dark:text-emerald-300">{r.year === 0 ? '—' : r.netRevenueWan.toLocaleString()}</td>
                              <td className="py-2 px-2">{r.year === 0 ? '—' : r.totalOpexWan.toLocaleString()}</td>
                              <td className="py-2 px-2">{r.year === 0 ? '—' : r.ebitdaWan.toLocaleString()}</td>
                              <td className="py-2 px-2 text-indigo-600 dark:text-indigo-300">{r.year === 0 ? '—' : r.depreciationWan.toLocaleString()}</td>
                              <td className="py-2 px-2 text-slate-500">{r.year === 0 ? '—' : (r.taxWan + r.interestWan).toFixed(2)}</td>
                              <td className={`py-2 px-2 font-semibold ${r.netProfitWan >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-400'}`}>
                                {r.year === 0 ? '—' : r.netProfitWan.toLocaleString()}
                              </td>
                              <td className={`py-2 px-2 font-semibold ${r.netCashFlowWan >= 0 ? 'text-blue-700 dark:text-sky-300' : 'text-rose-600 dark:text-rose-400'}`}>
                                {r.netCashFlowWan.toLocaleString()}
                              </td>
                              <td className={`py-2 px-3 font-bold ${r.cumulativeCashFlowWan >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-700 dark:text-slate-300'}`}>
                                {r.cumulativeCashFlowWan.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    {tableTab === 'dep' && (
                      <table className="w-full text-right border-collapse text-[11px] font-mono">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                            <th className="py-2 px-3 text-left">年度</th>
                            <th className="py-2 px-2">算力卡折旧</th>
                            <th className="py-2 px-2">配套基建折旧</th>
                            <th className="py-2 px-2">软件摊销</th>
                            <th className="py-2 px-2">年度折旧合计</th>
                            <th className="py-2 px-2">综合折旧率</th>
                            <th className="py-2 px-2">算力净值</th>
                            <th className="py-2 px-3">总账面净值</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {result.depreciationSchedule.map((d) => (
                            <tr key={d.year} className="hover:bg-slate-50/60 dark:hover:bg-white/4">
                              <td className="py-2 px-3 text-left font-sans font-semibold text-slate-800 dark:text-slate-100">第 {d.year} 年</td>
                              <td className="py-2 px-2">{d.gpuDepWan.toLocaleString()}</td>
                              <td className="py-2 px-2">{d.infraDepWan.toLocaleString()}</td>
                              <td className="py-2 px-2">{d.softwareDepWan.toLocaleString()}</td>
                              <td className="py-2 px-2 font-bold text-indigo-700 dark:text-indigo-300">{d.totalDepWan.toLocaleString()}</td>
                              <td className="py-2 px-2">{d.effectiveDepRatePct}%</td>
                              <td className="py-2 px-2 text-slate-500">{d.gpuBookEndWan.toLocaleString()}</td>
                              <td className="py-2 px-3 font-semibold">{d.totalBookEndWan.toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    {tableTab === 'opex' && (
                      <table className="w-full text-right border-collapse text-[11px] font-mono">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                            <th className="py-2 px-3 text-left">年度</th>
                            <th className="py-2 px-2">IT电费</th>
                            <th className="py-2 px-2">制冷/PUE电费</th>
                            <th className="py-2 px-2">托管/带宽</th>
                            <th className="py-2 px-2">硬件维保</th>
                            <th className="py-2 px-2">软件订阅</th>
                            <th className="py-2 px-2">运维人力</th>
                            <th className="py-2 px-2">保险审计</th>
                            <th className="py-2 px-3">年度OPEX合计</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {result.yearlyRows.filter((r) => r.year >= 1).map((r) => (
                            <tr key={r.year} className="hover:bg-slate-50/60 dark:hover:bg-white/4">
                              <td className="py-2 px-3 text-left font-sans font-semibold text-slate-800 dark:text-slate-100">{r.label}</td>
                              <td className="py-2 px-2 text-amber-700 dark:text-amber-300">{r.itPowerCostWan.toLocaleString()}</td>
                              <td className="py-2 px-2 text-orange-600 dark:text-orange-300">{r.coolingPowerCostWan.toLocaleString()}</td>
                              <td className="py-2 px-2">{(r.rackLeaseWan + r.bandwidthWan).toFixed(2)}</td>
                              <td className="py-2 px-2">{r.omCostWan.toLocaleString()}</td>
                              <td className="py-2 px-2">{r.softwareSubWan.toLocaleString()}</td>
                              <td className="py-2 px-2">{r.opsStaffWan.toLocaleString()}</td>
                              <td className="py-2 px-2">{r.insuranceAuditWan.toLocaleString()}</td>
                              <td className="py-2 px-3 font-bold">{r.totalOpexWan.toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
