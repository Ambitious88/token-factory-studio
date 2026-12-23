import React, { useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  Calculator,
  CheckCircle2,
  Cloud,
  Coins,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  Scale,
  Server,
  Sparkles,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import {
  analyzeTokenRelayWithAi,
  calculateTokenRelayEconomics,
  TOKEN_PRICE_PRESETS,
} from '../../engine/tokenRelayCalculator';
import type {
  AiSettingsState,
  TokenComplianceLevel,
  TokenLaunchUrgency,
  TokenModelNeed,
  TokenOpsCapability,
  TokenRelayConfig,
  TokenTrafficPattern,
} from '../../types';

interface TokenRelayEconomicsViewProps {
  config: TokenRelayConfig;
  onUpdate: (patch: Partial<TokenRelayConfig>) => void;
  proCapexWan: number | null;
  aiSettings: AiSettingsState;
}

export const TokenRelayEconomicsView: React.FC<TokenRelayEconomicsViewProps> = React.memo(({
  config,
  onUpdate,
  proCapexWan,
  aiSettings,
}) => {
  const result = useMemo(() => calculateTokenRelayEconomics(config), [config]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPitch, setAiPitch] = useState<{
    source: 'cloud' | 'local_fallback';
    providerName: string;
    content: string;
  } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleAiAnalyze = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await analyzeTokenRelayWithAi(config, result, aiSettings);
      setAiPitch(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 分析调用失败，请检查模型配置。');
    } finally {
      setAiLoading(false);
    }
  };

  // Chart math (36-month cumulative spending)
  const maxCurveWan = useMemo(() => {
    let maxVal = 1;
    for (const pt of result.curve36m) {
      maxVal = Math.max(maxVal, pt.officialCumWan, pt.relayCumWan, pt.localCumWan ?? 0);
    }
    return maxVal * 1.08;
  }, [result.curve36m]);

  const chartW = 640;
  const chartH = 230;
  const padL = 54;
  const padR = 24;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const toX = (m: number) => padL + (m / 36) * plotW;
  const toY = (wan: number) => padT + plotH - (wan / maxCurveWan) * plotH;

  const buildPath = (getter: (pt: (typeof result.curve36m)[number]) => number | null) => {
    const pts = result.curve36m
      .map((pt) => {
        const v = getter(pt);
        return v === null ? null : `${toX(pt.month).toFixed(1)},${toY(v).toFixed(1)}`;
      })
      .filter((x): x is string => x !== null);
    return pts.length > 1 ? `M ${pts.join(' L ')}` : '';
  };

  return (
    <div className="h-full overflow-y-auto px-4 pb-8 pt-2">
      <div className="max-w-[1440px] mx-auto space-y-4">
        {/* Header Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              <Coins className="w-3.5 h-3.5" />
              中转 Token 售卖评估 · 云端 vs 本地部署决策器
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-1">
              Token 用量测算与客户算账工作台
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              帮客户自下而上算清每月 Token 消耗与三方账单，用盈亏平衡点与 6 维约束客观分辨「买中转」还是「本地部署」
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              id="toggle-relay-margin"
              onClick={() => onUpdate({ showInternalMargin: !config.showInternalMargin })}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                config.showInternalMargin
                  ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-slate-300 dark:border-white/15 neu-capsule text-slate-600 dark:text-slate-300'
              }`}
              title="切换客户演示视图与内部测算视图"
            >
              {config.showInternalMargin ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{config.showInternalMargin ? '内部测算视图' : '客户演示视图'}</span>
            </button>
          </div>
        </div>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 xl:grid-cols-[430px_1fr] gap-4 items-start">
          {/* ==================== LEFT: USAGE, PRICING & DECISION INPUTS ==================== */}
          <div className="space-y-3.5">
            {/* 1. Multi-Scene Monthly Token Estimator */}
            <section className="neural-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Calculator className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  1. 客户每月 Token 用量评估（可多场景叠加）
                </span>
                <span className="font-mono text-xs font-bold text-blue-600 dark:text-amber-300">
                  {result.totalMonthlyBillion} 亿/月
                </span>
              </div>

              {/* Scene A: Chat / RAG */}
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 p-2.5 space-y-2">
                <label className="flex items-center justify-between cursor-pointer text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <span className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={config.enableChatScene}
                      onChange={(e) => onUpdate({ enableChatScene: e.target.checked })}
                      className="w-3.5 h-3.5 accent-blue-600"
                    />
                    <MessageSquare className="w-3.5 h-3.5 text-blue-500" />
                    企业对话 / 智能客服 / 知识库 RAG
                  </span>
                  <span className="font-mono text-[10.5px] text-slate-500">{result.scenes[0].totalM}M/月</span>
                </label>
                {config.enableChatScene && (
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">日活人数 (DAU)</span>
                      <input
                        type="number"
                        min={1}
                        value={config.chatDau}
                        onChange={(e) => onUpdate({ chatDau: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">人均日对话轮数</span>
                      <input
                        type="number"
                        min={1}
                        value={config.chatTurnsPerUserPerDay}
                        onChange={(e) => onUpdate({ chatTurnsPerUserPerDay: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">单轮输入 (含RAG)</span>
                      <input
                        type="number"
                        step={500}
                        min={100}
                        value={config.chatAvgInputTokens}
                        onChange={(e) => onUpdate({ chatAvgInputTokens: Math.max(100, Number(e.target.value) || 1000) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">单轮输出 Tokens</span>
                      <input
                        type="number"
                        step={100}
                        min={50}
                        value={config.chatAvgOutputTokens}
                        onChange={(e) => onUpdate({ chatAvgOutputTokens: Math.max(50, Number(e.target.value) || 300) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Scene B: Coding / Agent */}
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 p-2.5 space-y-2">
                <label className="flex items-center justify-between cursor-pointer text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <span className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={config.enableAgentScene}
                      onChange={(e) => onUpdate({ enableAgentScene: e.target.checked })}
                      className="w-3.5 h-3.5 accent-indigo-600"
                    />
                    <Terminal className="w-3.5 h-3.5 text-indigo-500" />
                    研发编程 Copilot / AI Agent 自动化
                  </span>
                  <span className="font-mono text-[10.5px] text-slate-500">{result.scenes[1].totalM}M/月</span>
                </label>
                {config.enableAgentScene && (
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">研发/Agent 数</span>
                      <input
                        type="number"
                        min={1}
                        value={config.agentUsers}
                        onChange={(e) => onUpdate({ agentUsers: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">日均任务调用次</span>
                      <input
                        type="number"
                        min={1}
                        value={config.agentCallsPerDay}
                        onChange={(e) => onUpdate({ agentCallsPerDay: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">单次上下文 Input</span>
                      <input
                        type="number"
                        step={2000}
                        min={500}
                        value={config.agentAvgInputTokens}
                        onChange={(e) => onUpdate({ agentAvgInputTokens: Math.max(500, Number(e.target.value) || 8000) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">Agent 多轮放大 (×)</span>
                      <input
                        type="number"
                        step={0.5}
                        min={1}
                        max={8}
                        value={config.agentMultiStepMultiplier}
                        onChange={(e) => onUpdate({ agentMultiStepMultiplier: Math.max(1, Number(e.target.value) || 1) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Scene C: Doc Batch */}
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 p-2.5 space-y-2">
                <label className="flex items-center justify-between cursor-pointer text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <span className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={config.enableDocScene}
                      onChange={(e) => onUpdate({ enableDocScene: e.target.checked })}
                      className="w-3.5 h-3.5 accent-teal-600"
                    />
                    <FileText className="w-3.5 h-3.5 text-teal-500" />
                    文档摘要 / 合同审核批处理
                  </span>
                  <span className="font-mono text-[10.5px] text-slate-500">{result.scenes[2].totalM}M/月</span>
                </label>
                {config.enableDocScene && (
                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">月文档份数</span>
                      <input
                        type="number"
                        min={100}
                        step={500}
                        value={config.docCountPerMonth}
                        onChange={(e) => onUpdate({ docCountPerMonth: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">单份汉字(入)</span>
                      <input
                        type="number"
                        min={200}
                        step={500}
                        value={config.docAvgCharsInput}
                        onChange={(e) => onUpdate({ docAvgCharsInput: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">摘要汉字(出)</span>
                      <input
                        type="number"
                        min={50}
                        step={100}
                        value={config.docAvgCharsOutput}
                        onChange={(e) => onUpdate({ docAvgCharsOutput: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Scene D: Direct Bill */}
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 p-2.5 space-y-2">
                <label className="flex items-center justify-between cursor-pointer text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <span className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={config.enableDirectScene}
                      onChange={(e) => onUpdate({ enableDirectScene: e.target.checked })}
                      className="w-3.5 h-3.5 accent-amber-600"
                    />
                    <Activity className="w-3.5 h-3.5 text-amber-500" />
                    直接录入已知月 Token 量（百万）
                  </span>
                  <span className="font-mono text-[10.5px] text-slate-500">{result.scenes[3].totalM}M/月</span>
                </label>
                {config.enableDirectScene && (
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">月 Input (M Tokens)</span>
                      <input
                        type="number"
                        min={0}
                        step={50}
                        value={config.directMonthlyInputM}
                        onChange={(e) => onUpdate({ directMonthlyInputM: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500 dark:text-slate-400">月 Output (M Tokens)</span>
                      <input
                        type="number"
                        min={0}
                        step={20}
                        value={config.directMonthlyOutputM}
                        onChange={(e) => onUpdate({ directMonthlyOutputM: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Prompt Cache & Peak Ratio */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">Prompt 缓存命中</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-300">
                      {config.promptCacheHitPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    step={5}
                    value={config.promptCacheHitPct}
                    onChange={(e) => onUpdate({ promptCacheHitPct: Number(e.target.value) })}
                    className="w-full accent-emerald-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">流量峰谷比</span>
                    <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                      {config.peakToAvgRatio.toFixed(1)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={6}
                    step={0.5}
                    value={config.peakToAvgRatio}
                    onChange={(e) => onUpdate({ peakToAvgRatio: Number(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                </div>
              </div>
            </section>

            {/* 2. Token Pricing & Local Investment */}
            <section className="neural-card rounded-2xl p-4 space-y-3">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                2. 单价口径（元 / 百万 Tokens）与本地投入
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TOKEN_PRICE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      onUpdate({
                        pricePresetLabel: p.label,
                        officialInputPricePerM: p.officialInputPricePerM,
                        officialOutputPricePerM: p.officialOutputPricePerM,
                        officialCachePricePerM: p.officialCachePricePerM,
                        relayInputPricePerM: p.relayInputPricePerM,
                        relayOutputPricePerM: p.relayOutputPricePerM,
                        relayCachePricePerM: p.relayCachePricePerM,
                        upstreamInputCostPerM: p.upstreamInputCostPerM,
                        upstreamOutputCostPerM: p.upstreamOutputCostPerM,
                        upstreamCacheCostPerM: p.upstreamCacheCostPerM,
                      })
                    }
                    className={`px-2 py-1 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                      config.pricePresetLabel === p.label
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {p.label.split(' ')[0]}
                  </button>
                ))}
              </div>

              <div className="space-y-2 text-[11px]">
                <div className="grid grid-cols-4 gap-1.5 items-center text-slate-500 dark:text-slate-400 font-semibold">
                  <span>口径</span>
                  <span className="text-right">输入(¥/M)</span>
                  <span className="text-right">输出(¥/M)</span>
                  <span className="text-right">缓存(¥/M)</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 items-center">
                  <span className="font-medium text-slate-700 dark:text-slate-200">官方直连</span>
                  <input type="number" step="0.1" min="0" value={config.officialInputPricePerM} onChange={(e) => onUpdate({ officialInputPricePerM: Math.max(0, Number(e.target.value) || 0) })} className="rounded border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-1.5 py-1 text-right font-mono text-xs" />
                  <input type="number" step="0.1" min="0" value={config.officialOutputPricePerM} onChange={(e) => onUpdate({ officialOutputPricePerM: Math.max(0, Number(e.target.value) || 0) })} className="rounded border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-1.5 py-1 text-right font-mono text-xs" />
                  <input type="number" step="0.05" min="0" value={config.officialCachePricePerM} onChange={(e) => onUpdate({ officialCachePricePerM: Math.max(0, Number(e.target.value) || 0) })} className="rounded border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-1.5 py-1 text-right font-mono text-xs" />
                </div>
                <div className="grid grid-cols-4 gap-1.5 items-center">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">我方中转</span>
                  <input type="number" step="0.1" min="0" value={config.relayInputPricePerM} onChange={(e) => onUpdate({ relayInputPricePerM: Math.max(0, Number(e.target.value) || 0) })} className="rounded border border-emerald-400/70 bg-white dark:bg-slate-950 px-1.5 py-1 text-right font-mono text-xs" />
                  <input type="number" step="0.1" min="0" value={config.relayOutputPricePerM} onChange={(e) => onUpdate({ relayOutputPricePerM: Math.max(0, Number(e.target.value) || 0) })} className="rounded border border-emerald-400/70 bg-white dark:bg-slate-950 px-1.5 py-1 text-right font-mono text-xs" />
                  <input type="number" step="0.05" min="0" value={config.relayCachePricePerM} onChange={(e) => onUpdate({ relayCachePricePerM: Math.max(0, Number(e.target.value) || 0) })} className="rounded border border-emerald-400/70 bg-white dark:bg-slate-950 px-1.5 py-1 text-right font-mono text-xs" />
                </div>
                {config.showInternalMargin && (
                  <div className="grid grid-cols-4 gap-1.5 items-center pt-1 border-t border-amber-300/40">
                    <span className="font-semibold text-amber-700 dark:text-amber-300">上游成本</span>
                    <input type="number" step="0.1" min="0" value={config.upstreamInputCostPerM} onChange={(e) => onUpdate({ upstreamInputCostPerM: Math.max(0, Number(e.target.value) || 0) })} className="rounded border border-amber-400/70 bg-amber-50/40 dark:bg-amber-950/30 px-1.5 py-1 text-right font-mono text-xs" />
                    <input type="number" step="0.1" min="0" value={config.upstreamOutputCostPerM} onChange={(e) => onUpdate({ upstreamOutputCostPerM: Math.max(0, Number(e.target.value) || 0) })} className="rounded border border-amber-400/70 bg-amber-50/40 dark:bg-amber-950/30 px-1.5 py-1 text-right font-mono text-xs" />
                    <input type="number" step="0.05" min="0" value={config.upstreamCacheCostPerM} onChange={(e) => onUpdate({ upstreamCacheCostPerM: Math.max(0, Number(e.target.value) || 0) })} className="rounded border border-amber-400/70 bg-amber-50/40 dark:bg-amber-950/30 px-1.5 py-1 text-right font-mono text-xs" />
                  </div>
                )}
              </div>

              {/* Local On-Premise Investment */}
              <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    本地私有化对比投入（选填）
                  </span>
                  {proCapexWan !== null && proCapexWan > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdate({ localCapexWan: proCapexWan })}
                      className="text-[10.5px] font-semibold text-blue-600 dark:text-sky-300 hover:underline cursor-pointer"
                    >
                      引用工作台 ¥{proCapexWan.toLocaleString()}万
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <label className="block">
                    <span className="text-slate-500 dark:text-slate-400">一次性硬件投入 (万元)</span>
                    <input
                      id="input-relay-local-capex"
                      type="number"
                      min="0"
                      step="5"
                      placeholder="留空不显示本地报价"
                      value={config.localCapexWan ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) onUpdate({ localCapexWan: null });
                        else {
                          const n = Number(raw);
                          if (Number.isFinite(n) && n >= 0) onUpdate({ localCapexWan: n === 0 ? null : n });
                        }
                      }}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="text-slate-500 dark:text-slate-400">折旧年限 (年)</span>
                    <select
                      value={config.localDepreciationYears}
                      onChange={(e) => onUpdate({ localDepreciationYears: Number(e.target.value) })}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono text-xs"
                    >
                      <option value={3}>3 年折旧</option>
                      <option value={4}>4 年折旧</option>
                      <option value={5}>5 年折旧</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-slate-500 dark:text-slate-400">年电费+机柜托管 (万)</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={config.localAnnualPowerWan}
                      onChange={(e) => onUpdate({ localAnnualPowerWan: Math.max(0, Number(e.target.value) || 0) })}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="text-slate-500 dark:text-slate-400">年运维人力/维保 (万)</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={config.localAnnualOpsWan}
                      onChange={(e) => onUpdate({ localAnnualOpsWan: Math.max(0, Number(e.target.value) || 0) })}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs"
                    />
                  </label>
                </div>
              </div>
            </section>

            {/* 3. 5 Non-Price Enterprise Decision Dimensions */}
            <section className="neural-card rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-indigo-600 dark:text-amber-400" />
                3. 企业 5 维选型约束（决定买中转还是本地部署）
              </div>
              <div className="space-y-2 text-[11px]">
                <label className="block">
                  <span className="text-slate-500 dark:text-slate-400">数据合规与涉密等级</span>
                  <select
                    id="select-relay-compliance"
                    value={config.complianceLevel}
                    onChange={(e) => onUpdate({ complianceLevel: e.target.value as TokenComplianceLevel })}
                    className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value="general">一般商业数据（可走公网 API）</option>
                    <option value="sensitive_maskable">含客户隐私/财务（脱敏后可用中转）</option>
                    <option value="strict_airgap">政企/金融涉密（严禁出网，等保三级）</option>
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-slate-500 dark:text-slate-400">流量波峰特征</span>
                    <select
                      value={config.trafficPattern}
                      onChange={(e) => onUpdate({ trafficPattern: e.target.value as TokenTrafficPattern })}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
                    >
                      <option value="steady">平稳满载 (7×16h+)</option>
                      <option value="workday">工作日白天集中</option>
                      <option value="bursty">强突发潮汐 (&gt;5×)</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-slate-500 dark:text-slate-400">模型选型需求</span>
                    <select
                      value={config.modelNeed}
                      onChange={(e) => onUpdate({ modelNeed: e.target.value as TokenModelNeed })}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
                    >
                      <option value="open_source_ok">开源主力模型即可</option>
                      <option value="need_closed_flagship">需调用 Claude/GPT 旗舰</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-slate-500 dark:text-slate-400">IT / GPU 运维能力</span>
                    <select
                      value={config.opsCapability}
                      onChange={(e) => onUpdate({ opsCapability: e.target.value as TokenOpsCapability })}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
                    >
                      <option value="no_gpu_ops">无专职 GPU 运维</option>
                      <option value="basic_it">有基础 IT 运维</option>
                      <option value="pro_ai_team">有专业 AI 平台团队</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-slate-500 dark:text-slate-400">上线交付周期</span>
                    <select
                      value={config.launchUrgency}
                      onChange={(e) => onUpdate({ launchUrgency: e.target.value as TokenLaunchUrgency })}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
                    >
                      <option value="immediate">本周立即上线</option>
                      <option value="can_wait">可等 1–2 月交付</option>
                    </select>
                  </label>
                </div>
              </div>
            </section>
          </div>

          {/* ==================== RIGHT: DECISION VERDICT, BILLS & 36-MONTH CURVE ==================== */}
          <div className="space-y-4">
            {/* 1. Decision Verdict Card + AI Pitch Button */}
            <section
              className={`rounded-2xl border p-4 space-y-3 ${
                result.verdict === 'local'
                  ? 'border-indigo-300 dark:border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-950/25'
                  : result.verdict === 'relay'
                  ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/25'
                  : 'border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/20'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-[240px]">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    6 维综合评估结论
                  </div>
                  <h2 id="text-relay-verdict" className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    {result.verdictTitle}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {result.verdictSummary}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    id="btn-relay-ai-analyze"
                    disabled={aiLoading}
                    onClick={() => void handleAiAnalyze()}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs disabled:opacity-60 cursor-pointer"
                  >
                    {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{aiLoading ? '生成话术中…' : 'AI 最新分析'}</span>
                  </button>
                </div>
              </div>

              {/* Score tug-of-war bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono font-bold">
                  <span className="text-emerald-700 dark:text-emerald-300">买中转 Token 倾向：{result.relayScore}%</span>
                  <span className="text-indigo-700 dark:text-indigo-300">本地部署倾向：{result.localScore}%</span>
                </div>
                <div className="h-2.5 rounded-full overflow-hidden flex bg-slate-200 dark:bg-white/10">
                  <div className="bg-emerald-500 h-full transition-all" style={{ width: `${result.relayScore}%` }} />
                  <div className="bg-indigo-500 h-full transition-all" style={{ width: `${result.localScore}%` }} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {result.factors.map((f) => (
                  <div
                    key={f.dimension}
                    className="rounded-xl bg-white/75 dark:bg-slate-900/60 border border-white/60 dark:border-white/10 p-2.5 text-[11px] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-slate-800 dark:text-slate-100">{f.dimension}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                          f.winner === 'local'
                            ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : f.winner === 'relay'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {f.winner === 'local' ? '偏向本地' : f.winner === 'relay' ? '偏向中转' : '适合混合'}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-snug">{f.reason}</p>
                  </div>
                ))}
              </div>

              {aiError && (
                <div className="rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                  {aiError}
                </div>
              )}

              {aiPitch && (
                <div
                  id="panel-relay-ai-result"
                  className="rounded-xl border border-indigo-300/80 dark:border-indigo-500/40 bg-white/90 dark:bg-slate-950/75 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1.5 font-bold text-indigo-700 dark:text-amber-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      客户汇报话术与 AI 评估 · {aiPitch.providerName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAiPitch(null)}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      收起
                    </button>
                  </div>
                  <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {aiPitch.content}
                  </div>
                </div>
              )}
            </section>

            {/* 2. Monthly Usage Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="neural-card rounded-2xl p-3.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">月总 Token 消耗</div>
                <div className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                  {result.totalMonthlyBillion} <span className="text-xs font-normal text-slate-500">亿/月</span>
                </div>
                <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                  共 {result.totalMonthlyTokensM.toLocaleString()} M Tokens
                </div>
              </div>
              <div className="neural-card rounded-2xl p-3.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">输入 / 输出结构</div>
                <div className="text-sm font-bold font-mono text-blue-700 dark:text-sky-300 mt-1">
                  入 {result.totalMonthlyInputM.toLocaleString()}M / 出 {result.totalMonthlyOutputM.toLocaleString()}M
                </div>
                <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  缓存命中 {result.cachedInputM.toLocaleString()}M
                </div>
              </div>
              <div className="neural-card rounded-2xl p-3.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Prompt 缓存月省</div>
                <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-300 mt-0.5">
                  ¥{result.cacheSavingsVsNoCacheRmb.toLocaleString()}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  按 {config.promptCacheHitPct}% 命中率折算
                </div>
              </div>
              <div className="neural-card rounded-2xl p-3.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">峰值并发推算</div>
                <div className="text-xl font-bold font-mono text-indigo-700 dark:text-violet-300 mt-0.5">
                  ~{result.estPeakConcurrency} <span className="text-xs font-normal text-slate-500">路</span>
                </div>
                <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                  峰值 ~{result.peakTokensPerSec.toLocaleString()} tok/s
                </div>
              </div>
            </div>

            {/* 3. Three-Way Financial Comparison Cards (+ Optional Internal Seller Margin) */}
            <div className={`grid grid-cols-1 ${config.showInternalMargin ? 'md:grid-cols-2 lg:grid-cols-4' : 'md:grid-cols-3'} gap-3`}>
              <div className="neural-card rounded-2xl p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Cloud className="w-4 h-4 text-slate-500" />
                  云端官方直连 API
                </div>
                <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
                  ¥{result.officialMonthlyRmb.toLocaleString()} <span className="text-xs font-normal text-slate-500">/月</span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  年支出约 ¥{result.officialAnnualWan.toLocaleString()} 万
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-300 dark:border-emerald-600/50 bg-emerald-50/50 dark:bg-emerald-950/25 p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <span className="flex items-center gap-1.5">
                    <Layers className="w-4 h-4" />
                    购买我方中转 Token
                  </span>
                  {result.clientRelaySavingsPct > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9.5px] font-mono font-bold">
                      省 {result.clientRelaySavingsPct}%
                    </span>
                  )}
                </div>
                <div className="text-2xl font-bold font-mono text-emerald-800 dark:text-emerald-200">
                  ¥{result.relayMonthlyRmb.toLocaleString()} <span className="text-xs font-normal">/月</span>
                </div>
                <div className="text-[11px] font-mono text-emerald-700/80 dark:text-emerald-300/80">
                  年约 ¥{result.relayAnnualWan.toLocaleString()} 万 · 均价 ¥{result.blendedRelayPricePerM}/M
                </div>
              </div>

              <div className="neural-card rounded-2xl p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  <Server className="w-4 h-4" />
                  本地私有化部署
                </div>
                {result.hasLocalPricing ? (
                  <>
                    <div className="text-2xl font-bold font-mono text-indigo-800 dark:text-indigo-200">
                      ¥{result.localMonthlyAmortizedRmb.toLocaleString()} <span className="text-xs font-normal">/月摊销</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                      {result.paybackMonthsVsRelay !== null
                        ? `较中转回本 ~${result.paybackMonthsVsRelay} 个月`
                        : '当前用量低于本地月运维，暂不回本'}
                    </div>
                    {result.breakevenMonthlyTokensBillion !== null && (
                      <div className="text-[10.5px] font-mono text-indigo-600 dark:text-amber-300">
                        盈亏临界点：{result.breakevenMonthlyTokensBillion} 亿 Tokens/月
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-xs text-slate-500 dark:text-slate-400 pt-1 leading-relaxed">
                    左侧填入「一次性硬件投入」后，自动测算本地月均摊销、回本月份与盈亏临界点。
                  </div>
                )}
              </div>

              {config.showInternalMargin && (
                <div
                  id="card-relay-internal-margin"
                  className="rounded-2xl border border-amber-300 dark:border-amber-500/50 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-1"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-800 dark:text-amber-300">
                    <span className="flex items-center gap-1.5">
                      <Building2 className="w-4 h-4" />
                      我方中转毛利（内部）
                    </span>
                    <span className="font-mono font-bold">{result.sellerGrossMarginPct}%</span>
                  </div>
                  <div className="text-2xl font-bold font-mono text-amber-700 dark:text-amber-200">
                    ¥{result.sellerMonthlyGrossProfitRmb.toLocaleString()} <span className="text-xs font-normal">/月</span>
                  </div>
                  <div className="text-[11px] font-mono text-amber-800/80 dark:text-amber-300/80">
                    年化 ARR ¥{result.sellerAnnualArrWan}万 · 上游 ¥{result.upstreamMonthlyRmb.toLocaleString()}/月
                  </div>
                </div>
              )}
            </div>

            {/* 4. 36-Month Cumulative Cashflow SVG Chart */}
            <section className="neural-card rounded-2xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    36 个月累计总支出对比曲线（万元）
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium">
                  <span className="flex items-center gap-1 text-slate-500 dark:text-slate-300">
                    <span className="w-3 h-0.5 bg-slate-400 inline-block" /> 官方直连
                  </span>
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-300">
                    <span className="w-3 h-0.5 bg-emerald-500 inline-block" /> 我方中转
                  </span>
                  {result.hasLocalPricing && (
                    <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-300">
                      <span className="w-3 h-0.5 bg-indigo-500 inline-block" /> 本地部署
                    </span>
                  )}
                </div>
              </div>

              <svg viewBox={`0 0 ${chartW} ${chartH}`} width="100%" className="max-h-[240px]">
                {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                  const y = padT + plotH * (1 - t);
                  const val = Math.round(maxCurveWan * t);
                  return (
                    <g key={i}>
                      <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="currentColor" strokeOpacity="0.12" strokeDasharray="3 3" />
                      <text x={padL - 8} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize="10" fontFamily="monospace">
                        ¥{val}万
                      </text>
                    </g>
                  );
                })}
                {[0, 6, 12, 18, 24, 30, 36].map((m) => (
                  <text key={m} x={toX(m)} y={chartH - 10} textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace">
                    {m}月
                  </text>
                ))}

                {/* Official API Line */}
                <path d={buildPath((p) => p.officialCumWan)} fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="5 4" />
                {/* Relay Line */}
                <path d={buildPath((p) => p.relayCumWan)} fill="none" stroke="#10b981" strokeWidth="2.6" />
                {/* Local On-Premise Line */}
                {result.hasLocalPricing && (
                  <path d={buildPath((p) => p.localCumWan)} fill="none" stroke="#6366f1" strokeWidth="2.6" />
                )}

                {/* Breakeven marker if within 36 months */}
                {result.hasLocalPricing && result.paybackMonthsVsRelay !== null && result.paybackMonthsVsRelay <= 36 && (() => {
                  const m = result.paybackMonthsVsRelay;
                  const cumWan = (result.relayMonthlyRmb * m) / 10000;
                  const cx = toX(m);
                  const cy = toY(cumWan);
                  return (
                    <g>
                      <line x1={cx} y1={padT} x2={cx} y2={padT + plotH} stroke="#f59e0b" strokeWidth="1.2" strokeDasharray="3 3" />
                      <circle cx={cx} cy={cy} r="5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
                      <rect x={Math.min(chartW - 125, Math.max(padL, cx - 50))} y={Math.max(4, cy - 26)} width={104} height={19} rx={5} fill="#f59e0b" />
                      <text
                        x={Math.min(chartW - 125, Math.max(padL, cx - 50)) + 52}
                        y={Math.max(4, cy - 26) + 13}
                        textAnchor="middle"
                        fill="#0f172a"
                        fontSize="9.5"
                        fontWeight="700"
                      >
                        {m}个月回本交叉
                      </text>
                    </g>
                  );
                })()}
              </svg>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
});
