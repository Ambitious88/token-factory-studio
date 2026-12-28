import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Box,
  Check,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  Droplets,
  FileSpreadsheet,
  Film,
  Image as ImageIcon,
  Layers,
  MessageSquareCode,
  Mic,
  Network,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wind,
  Wrench,
  XCircle,
  Zap,
} from 'lucide-react';
import { BUILTIN_ORCHESTRATORS } from '../../data/catalog';
import type { CatalogData } from '../../engine/calculator';
import {
  buildAutoFixPatch,
  detectWizardHardwareStyle,
  detectWizardReliability,
  detectWizardScale,
  detectWizardScenario,
  estimateHardwareStyleCards,
  WIZARD_HARDWARE_STYLES,
  WIZARD_RELIABILITY_TIERS,
  WIZARD_SCALES,
  WIZARD_SCENARIOS,
  WIZARD_SECURITY_BOUNDARIES,
  type WizardScenarioId,
} from '../../engine/wizardHelpers';
import type {
  AiChatMessage,
  AiRecommendation,
  AiSettingsState,
  CalculatedSolution,
  SolutionInput,
  ThemeMode,
} from '../../types';
import { NetworkTopologySvg } from '../diagrams/NetworkTopologySvg';
import { OverallArchitectureSvg } from '../diagrams/OverallArchitectureSvg';
import { ServerExplodedSvg } from '../diagrams/ServerExplodedSvg';
import { ModelMultiPicker, type PickerTabId } from '../ModelMultiPicker';
import { AuroraTiltCard } from '../ui/AuroraTiltCard';
import { AiAdvisorPanel } from './AiAdvisorPanel';

export type WizardStep = 1 | 2 | 3 | 4;

interface GuidedWizardViewProps {
  step: WizardStep;
  onStepChange: (step: WizardStep) => void;
  input: SolutionInput;
  solution: CalculatedSolution;
  catalog: CatalogData;
  priceBook: Record<string, number>;
  theme: ThemeMode;
  animateFlow: boolean;
  onUpdate: (patch: Partial<SolutionInput>) => void;
  onOpenExport: () => void;
  onOpenPriceBook: () => void;
  onOpenModelCatalog?: () => void;
  onEnterProMode: () => void;
  aiSettings: AiSettingsState;
  aiMessages: AiChatMessage[];
  onAiMessagesChange: (next: AiChatMessage[]) => void;
  aiRecommendation: AiRecommendation | null;
  onApplyAiRecommendation: (rec: AiRecommendation, target: 'summary' | 'step2') => void;
}

const STEP_META: { step: WizardStep; title: string; subtitle: string }[] = [
  { step: 1, title: '业务与需求规模', subtitle: 'AI 分析 / 场景与并发' },
  { step: 2, title: '选芯片与调度', subtitle: '散热 / 各卡台数对比' },
  { step: 3, title: '确认台数与安全', subtitle: '自动或微调 / DMZ' },
  { step: 4, title: '生成方案总览', subtitle: '一键看懂并导出' },
];

const SCENARIO_ICON: Record<WizardScenarioId, React.ComponentType<{ className?: string }>> = {
  llm: MessageSquareCode,
  rag: Database,
  video: Film,
  image: ImageIcon,
  audio: Mic,
  mixed: Sparkles,
};

const SCENARIO_ACCENT: Record<WizardScenarioId, { ring: string; bg: string; icon: string }> = {
  llm: {
    ring: 'ring-2 ring-blue-500 border-blue-500/70',
    bg: 'bg-blue-500/12 text-blue-600 dark:text-blue-300',
    icon: 'text-blue-600 dark:text-blue-400',
  },
  rag: {
    ring: 'ring-2 ring-cyan-500 border-cyan-500/70',
    bg: 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300',
    icon: 'text-cyan-600 dark:text-cyan-400',
  },
  video: {
    ring: 'ring-2 ring-purple-500 border-purple-500/70',
    bg: 'bg-purple-500/12 text-purple-600 dark:text-purple-300',
    icon: 'text-purple-600 dark:text-purple-400',
  },
  image: {
    ring: 'ring-2 ring-pink-500 border-pink-500/70',
    bg: 'bg-pink-500/12 text-pink-600 dark:text-pink-300',
    icon: 'text-pink-600 dark:text-pink-400',
  },
  audio: {
    ring: 'ring-2 ring-teal-500 border-teal-500/70',
    bg: 'bg-teal-500/12 text-teal-600 dark:text-teal-300',
    icon: 'text-teal-600 dark:text-teal-400',
  },
  mixed: {
    ring: 'ring-2 ring-amber-500 border-amber-500/70',
    bg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    icon: 'text-amber-600 dark:text-amber-400',
  },
};

export const GuidedWizardView: React.FC<GuidedWizardViewProps> = React.memo(({
  step,
  onStepChange,
  input,
  solution,
  catalog,
  priceBook,
  theme,
  animateFlow,
  onUpdate,
  onOpenExport,
  onOpenPriceBook,
  onOpenModelCatalog,
  onEnterProMode,
  aiSettings,
  aiMessages,
  onAiMessagesChange,
  aiRecommendation,
  onApplyAiRecommendation,
}) => {
  const { compute, dcInfra, tco, bom, diagnostics } = solution;
  const [previewTab, setPreviewTab] = useState<'arch' | 'network' | 'exploded' | 'bom'>('arch');

  const activeScenarioId = detectWizardScenario(input, compute.model.modality);
  const activeScenario = WIZARD_SCENARIOS.find((s) => s.id === activeScenarioId) ?? WIZARD_SCENARIOS[0];
  const activeScaleId = detectWizardScale(input);
  const activeHardwareId = detectWizardHardwareStyle(input.serverId, compute.server.ecosystem);
  const activeReliabilityId = detectWizardReliability(input);

  const errCount = diagnostics.filter((d) => d.level === 'error').length;
  const warnCount = diagnostics.filter((d) => d.level === 'warn').length;
  const autoFixPatch = useMemo(() => buildAutoFixPatch(solution), [solution]);
  const hardwareEstimates = useMemo(
    () => (step === 2 ? estimateHardwareStyleCards(input, catalog, priceBook) : ({} as ReturnType<typeof estimateHardwareStyleCards>)),
    [step, input, catalog, priceBook]
  );
  const anyHardwareHasPrice = Object.values(hardwareEstimates).some((e) => e.hasPricing);

  const scenarioDefaultTab: PickerTabId =
    activeScenarioId === 'rag' || activeScenarioId === 'mixed'
      ? 'all'
      : activeScenarioId === 'audio'
      ? 'audio'
      : activeScenarioId;

  const scenarioRecommendedIds = useMemo(
    () => activeScenario.curatedModelIds.map((m) => m.id),
    [activeScenario]
  );

  const applyCooling = (cooling: 'air' | 'liquid') => {
    const style = WIZARD_HARDWARE_STYLES.find((s) => s.id === activeHardwareId) ?? WIZARD_HARDWARE_STYLES[0];
    const nextServerId = style.pickServerId(cooling);
    const srv = catalog.servers.find((s) => s.id === nextServerId);
    onUpdate({
      coolingType: cooling,
      serverId: srv ? srv.id : input.serverId,
      rackPowerLimitKw: cooling === 'liquid' ? 50 : 26,
      pue: cooling === 'liquid' ? 1.18 : 1.38,
      sizingMode: 'forward',
      manualServerCount: null,
    });
  };

  const handleSelectHardware = (styleId: typeof activeHardwareId) => {
    const style = WIZARD_HARDWARE_STYLES.find((s) => s.id === styleId)!;
    const nextServerId = style.pickServerId(input.coolingType);
    const srv = catalog.servers.find((s) => s.id === nextServerId);
    const patch: Partial<SolutionInput> = {
      serverId: nextServerId,
      sizingMode: 'forward',
      manualServerCount: null,
    };
    if (srv) {
      patch.coolingType = srv.cooling;
      patch.rackPowerLimitKw = srv.cooling === 'liquid' ? Math.max(48, input.rackPowerLimitKw) : Math.min(30, Math.max(22, input.rackPowerLimitKw));
      patch.pue = srv.cooling === 'liquid' ? 1.18 : 1.38;
      if (srv.ecosystem === 'Domestic' && input.rdmaFabric === 'IB-NDR-400G') {
        patch.rdmaFabric = 'RoCE-400G';
      }
      if (!srv.supportsNativeFp4 && input.precision === 'FP4') {
        patch.precision = 'FP8';
      }
      if (srv.ecosystem === 'Domestic') {
        patch.inferenceEngine = 'MindIE';
        if (input.clusterOrchestrator === 'nvidia_dynamo') {
          patch.clusterOrchestrator = 'mindie_motor';
        }
      } else if (input.clusterOrchestrator === 'mindie_motor') {
        patch.clusterOrchestrator = 'gpustack';
      }
    }
    onUpdate(patch);
  };

  return (
    <div data-parallax-scroller className="h-full overflow-y-auto px-4 sm:px-6 pt-4 pb-28">
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Top 4-Step Progress Bar */}
        <div data-parallax-hero className="parallax-hero neu-capsule rounded-2xl p-2 flex items-center gap-1 sm:gap-2 overflow-x-auto">
          {STEP_META.map((item, idx) => {
            const active = step === item.step;
            const done = step > item.step;
            return (
              <React.Fragment key={item.step}>
                <button
                  type="button"
                  onClick={() => onStepChange(item.step)}
                  className={`flex-1 min-w-[120px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-all cursor-pointer ${
                    active
                      ? 'neu-pill-active'
                      : done
                      ? 'text-slate-700 dark:text-slate-200 hover:bg-white/40 dark:hover:bg-white/5'
                      : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-bold font-mono flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-rose-500 text-white dark:bg-amber-400 dark:text-slate-950'
                        : done
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-200/80 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {done ? <Check className="w-3.5 h-3.5" /> : item.step}
                  </span>
                  <span className="min-w-0 leading-tight">
                    <span className="block text-xs font-bold truncate">{item.title}</span>
                    <span className="hidden sm:block text-[10px] opacity-70 truncate mt-0.5">{item.subtitle}</span>
                  </span>
                </button>
                {idx < STEP_META.length - 1 && (
                  <div
                    className={`hidden md:block w-5 h-px shrink-0 ${
                      step > item.step ? 'bg-emerald-500/60' : 'bg-slate-300/60 dark:bg-white/10'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* ================= PAGE 1: 选业务场景 ================= */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-600 dark:bg-amber-400/15 dark:text-amber-300">
                <Sparkles className="w-3.5 h-3.5" /> 第 1 步 · AI 智能业务分析或手动选场景
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                告诉 AI 你想做什么，自动配好整套方案
              </h1>
            </div>

            {/* Embedded AI Business Scenario Advisor Chat */}
            <AiAdvisorPanel
              messages={aiMessages}
              onMessagesChange={onAiMessagesChange}
              aiSettings={aiSettings}
              catalog={catalog}
              currentInput={input}
              onApplyRecommendation={onApplyAiRecommendation}
              onUndoApply={(prevSnap) => onUpdate(prevSnap)}
            />

            {/* Compact Manual Scenario Picker */}
            <div className="space-y-2 pt-1">
              <div className="text-xs font-bold text-slate-600 dark:text-slate-300 px-1">
                不想打字？手动点选常见场景：
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {WIZARD_SCENARIOS.map((sc) => {
                  const Icon = SCENARIO_ICON[sc.id];
                  const acc = SCENARIO_ACCENT[sc.id];
                  const selected = activeScenarioId === sc.id;
                  return (
                    <AuroraTiltCard
                      key={sc.id}
                      as="button"
                      accent={selected ? 'amber' : 'blue'}
                      maxTiltDeg={4.5}
                      onClick={() =>
                        onUpdate({
                          ...sc.buildPatch(input),
                          sizingMode: 'forward',
                          manualServerCount: null,
                        })
                      }
                      className={`neural-card rounded-2xl p-3 text-left cursor-pointer flex flex-col gap-1.5 ${
                        selected ? acc.ring : 'hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${acc.bg}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                              {sc.title}
                              {selected && (
                                <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-rose-500 dark:bg-amber-400 text-white dark:text-slate-950 shrink-0">
                                  <Check className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">{sc.subtitle}</div>
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold shrink-0 ${acc.bg}`}>
                          {sc.badge}
                        </span>
                      </div>
                      <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                        默认：<span className={`font-semibold ${acc.icon}`}>{sc.recommendedModelLabel}</span>
                      </div>
                    </AuroraTiltCard>
                  );
                })}
              </div>
            </div>

            {/* Full-Catalog Multi-Select Model Picker */}
            <div className="neural-card rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <span>选择要部署的模型（支持全量 {catalog.models.length} 款多选 · 选 ≥2 款自动开启混部）</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    涵盖 LLM、Embedding 向量、Rerank 重排、OCR 文档解析、安全护栏、视频/图像 DiT、TTS/ASR 语音与全模态；可自由组合多主力模型。
                  </div>
                </div>
                {onOpenModelCatalog && (
                  <button
                    type="button"
                    onClick={onOpenModelCatalog}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-indigo-500/35 bg-indigo-500/10 hover:bg-indigo-500/20 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 transition cursor-pointer shrink-0"
                  >
                    <span>查看全量模型百科</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
              <ModelMultiPicker
                models={catalog.models}
                primaryModelId={input.modelId}
                primaryPrecision={input.precision}
                additionalModels={input.additionalModels ?? []}
                defaultTab={scenarioDefaultTab}
                recommendedIds={scenarioRecommendedIds}
                onChange={(patch) => {
                  onUpdate({
                    ...patch,
                    sizingMode: 'forward',
                    manualServerCount: null,
                  });
                }}
              />
            </div>

            {/* Pure Business Demand Scale Strip (NO hardcoded server counts!) */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  业务负载规模（仅按并发与人效，下一步选完芯片后自动推算各机型所需台数）：
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {WIZARD_SCALES.map((sc) => {
                  const selected = activeScaleId === sc.id;
                  const aiScale = aiRecommendation
                    ? detectWizardScale({
                        ...input,
                        targetConcurrency: aiRecommendation.targetConcurrency,
                      })
                    : null;
                  const isAiPick = aiScale === sc.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() =>
                        onUpdate({
                          sizingMode: 'forward',
                          manualServerCount: null,
                          targetConcurrency: sc.targetConcurrency,
                          dutyCycleHoursPerDay: sc.dutyCycleHoursPerDay,
                        })
                      }
                      className={`neural-card rounded-2xl p-3 text-left transition-all cursor-pointer flex flex-col gap-1 ${
                        selected
                          ? 'ring-2 ring-rose-500 dark:ring-amber-400 border-transparent'
                          : 'hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">{sc.title}</span>
                        {isAiPick ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-700 dark:text-amber-300 text-[9px] font-bold shrink-0">
                            ✨ AI 推荐
                          </span>
                        ) : (
                          selected && <CheckCircle2 className="w-4 h-4 text-rose-500 dark:text-amber-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] font-mono font-semibold text-blue-600 dark:text-sky-300">
                        {sc.audience}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        目标并发 ~{sc.targetConcurrency} · 日跑 {sc.dutyCycleHoursPerDay}h
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================= PAGE 2: 选芯片与调度（每张卡实时测算所需台数） ================= */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-600 dark:bg-amber-400/15 dark:text-amber-300">
                <Cpu className="w-3.5 h-3.5" /> 第 2 步 · 先选机房散热、芯片与调度平台（实时对比各卡台数）
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                同一个业务需求，不同芯片需要几台服务器？
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                当前目标并发 <strong className="font-mono text-slate-800 dark:text-slate-100">{input.targetConcurrency}</strong> · 切换散热或调度平台，下方每张芯片卡的推荐台数与总价都会自动重算！
              </p>
            </div>

            {/* 2 Plain Cooling Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {[
                {
                  id: 'air' as const,
                  title: '普通风冷机房（推荐）',
                  badge: '90% 企业首选',
                  desc: '常规 IDC / 企业机房直接上架，无需改造水管与 CDU，施工周期短。',
                  icon: Wind,
                },
                {
                  id: 'liquid' as const,
                  title: '高密液冷机房',
                  badge: '低 PUE 节能',
                  desc: '适合新建智算中心或 B200 等高功率旗舰卡，PUE 更优（约 1.18），需液冷管路。',
                  icon: Droplets,
                },
              ].map((c) => {
                const Icon = c.icon;
                const selected = input.coolingType === c.id;
                const isAiPick = aiRecommendation?.coolingType === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => applyCooling(c.id)}
                    className={`neural-card rounded-2xl p-4 text-left transition-all cursor-pointer flex items-start gap-3.5 ${
                      selected
                        ? 'ring-2 ring-rose-500 dark:ring-amber-400 border-rose-500/80 dark:border-amber-400/80 bg-rose-500/8 dark:bg-amber-400/10'
                        : 'hover:border-slate-300 dark:hover:border-white/20'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        c.id === 'air'
                          ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                          : 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="space-y-0.5 flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {c.title}
                          {selected && <CheckCircle2 className="w-4 h-4 text-rose-500 dark:text-amber-400 shrink-0" />}
                        </span>
                        {isAiPick ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-700 dark:text-amber-300 text-[9.5px] font-bold shrink-0">
                            ✨ AI 推荐
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300 shrink-0">
                            {c.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-snug">{c.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 4 Hardware Ecosystem Cards with LIVE Auto-Calculated Server Count (& CAPEX only if priced) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  算力芯片生态对比（基于当前需求自动推算所需台数{anyHardwareHasPrice ? '与总价' : ''}）
                </div>
                <button
                  type="button"
                  onClick={onOpenPriceBook}
                  className="text-[11px] font-semibold text-blue-600 dark:text-sky-300 hover:underline cursor-pointer"
                >
                  {anyHardwareHasPrice ? '管理价格表' : '录入/上传价格表'}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {WIZARD_HARDWARE_STYLES.map((hw) => {
                  const selected = activeHardwareId === hw.id;
                  const est = hardwareEstimates[hw.id];
                  const isAiPick = aiRecommendation?.serverId === hw.pickServerId(input.coolingType);
                  return (
                    <button
                      key={hw.id}
                      type="button"
                      onClick={() => handleSelectHardware(hw.id)}
                      className={`neural-card rounded-2xl p-4 text-left transition-all cursor-pointer flex flex-col gap-2 ${
                        selected
                          ? 'ring-2 ring-rose-500 dark:ring-amber-400 border-transparent'
                          : 'hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                          {hw.badge}
                        </span>
                        {isAiPick ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-700 dark:text-amber-300 text-[9px] font-bold">
                            ✨ AI 推荐
                          </span>
                        ) : (
                          selected && <CheckCircle2 className="w-4 h-4 text-rose-500 dark:text-amber-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">{hw.title}</div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug flex-1">
                        {hw.plainDesc}
                      </p>
                      <div className="rounded-xl bg-blue-500/8 dark:bg-white/6 border border-blue-200/60 dark:border-white/10 px-2.5 py-2 space-y-0.5">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          满足当前需求自动测算：
                        </div>
                        <div className="text-sm font-bold font-mono text-rose-600 dark:text-amber-300">
                          需 {est.serverCount} 台 <span className="text-[11px] font-medium opacity-80">({est.totalGpus} 卡)</span>
                        </div>
                        {est.hasPricing && est.capexWan !== null && (
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-600 dark:text-slate-300">
                            <span>约 ¥{est.capexWan.toLocaleString()} 万</span>
                            {est.unitCostText && <span>{est.unitCostText}</span>}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Cluster Orchestrator Quick Strip (switching updates per-chip counts live!) */}
            <div className="neural-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  推理集群调度平台（切换实时刷新各芯片所需台数）
                </div>
                <div className="text-[10.5px] font-mono text-emerald-700 dark:text-emerald-300">
                  {compute.orchestratorGainSummary}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {BUILTIN_ORCHESTRATORS.map((o) => {
                  const selected = compute.orchestrator.id === o.id;
                  const isAiPick = aiRecommendation?.clusterOrchestrator === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => onUpdate({ clusterOrchestrator: o.id, sizingMode: 'forward', manualServerCount: null })}
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition-all cursor-pointer flex items-center gap-1 ${
                        selected
                          ? 'border-rose-500 bg-rose-500 text-white dark:border-amber-400 dark:bg-amber-400/20 dark:text-amber-200'
                          : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      <span>{o.shortName}</span>
                      {isAiPick && <span className="text-[9px]">✨</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================= PAGE 3: 确认台数与安全组网 ================= */}
        {step === 3 && (
          <div className="space-y-3.5">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-600 dark:bg-amber-400/15 dark:text-amber-300">
                <Zap className="w-3.5 h-3.5" /> 第 3 步 · 确认台数与安全合规边界
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                按已选「{compute.server.gpuModel}」确认台数与安全策略
              </h1>
            </div>

            {/* Server Count Auto / Manual Confirmation Card */}
            <div className="neural-card rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    服务器台数确认（基于已选 {compute.server.name.split('(')[0].trim()}）
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    已按你的业务并发与调度平台自动算出合理台数；若有固定预算或采购数量，也可切换手动调整（支持 1–256 台）。
                  </div>
                </div>
                <div className="inline-flex p-0.5 rounded-full neu-capsule text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => onUpdate({ sizingMode: 'forward', manualServerCount: null })}
                    className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                      input.sizingMode === 'forward'
                        ? 'neu-pill-active text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    按已选芯片自动推算
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        sizingMode: 'reverse',
                        manualServerCount: input.manualServerCount ?? compute.totalGpuServers,
                      })
                    }
                    className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                      input.sizingMode === 'reverse'
                        ? 'neu-pill-active text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    按台数/预算微调
                  </button>
                </div>
              </div>

              {input.sizingMode === 'reverse' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-600 dark:text-slate-300 font-medium">服务器台数：</span>
                      <input
                        type="number"
                        id="input-wizard-server-count"
                        min={1}
                        max={256}
                        value={compute.totalGpuServers}
                        onChange={(e) =>
                          onUpdate({
                            manualServerCount: Math.max(1, Math.min(256, Number(e.target.value) || 1)),
                          })
                        }
                        className="w-20 rounded-lg border border-slate-300 dark:border-white/20 bg-white dark:bg-slate-900 px-2.5 py-1 font-mono font-bold text-rose-600 dark:text-amber-300 text-center"
                      />
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        台（共 {compute.totalGpus} 卡）
                      </span>
                    </div>
                    {tco.hasPricing && (
                      <span className="font-mono text-slate-700 dark:text-slate-200 font-semibold">
                        估算总价：约 ¥{tco.capexWan.toLocaleString()} 万
                      </span>
                    )}
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={64}
                    step={1}
                    value={Math.min(64, compute.totalGpuServers)}
                    onChange={(e) => onUpdate({ manualServerCount: Number(e.target.value) })}
                    className="w-full accent-rose-500 dark:accent-amber-400"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-slate-400">
                    <span>1 台</span>
                    <span>8 台</span>
                    <span>16 台</span>
                    <span>32 台</span>
                    <span>64+ 台（可直输至256台）</span>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-blue-500/8 dark:bg-sky-500/10 border border-blue-200/70 dark:border-sky-500/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-blue-800 dark:text-sky-200 font-medium">
                    自动推演结果：已选 <strong>{compute.server.gpuModel}</strong> + <strong>{compute.orchestrator.shortName}</strong>，建议配置 <strong>{compute.totalGpuServers} 台</strong>（共 {compute.totalGpus} 卡）
                  </span>
                  {tco.hasPricing && (
                    <span className="font-mono font-bold text-blue-700 dark:text-sky-300">
                      约 ¥{tco.capexWan.toLocaleString()} 万
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Security Boundary */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-600 dark:text-slate-300 px-1">访问方式与安全合规（DMZ / 堡垒机）</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {WIZARD_SECURITY_BOUNDARIES.map((sec) => {
                  const selected = solution.network.security.boundaryMode === sec.id;
                  const isAiPick = aiRecommendation?.networkBoundaryMode === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => onUpdate(sec.buildPatch())}
                      className={`neural-card rounded-2xl p-3.5 text-left transition-all cursor-pointer flex flex-col gap-1 ${
                        selected
                          ? 'ring-2 ring-rose-500 dark:ring-amber-400 border-rose-500/80 dark:border-amber-400/80 bg-rose-500/8 dark:bg-amber-400/10'
                          : 'hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {sec.title}
                          {selected && <CheckCircle2 className="w-4 h-4 text-rose-500 dark:text-amber-400 shrink-0" />}
                        </span>
                        {isAiPick ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-700 dark:text-amber-300 text-[9px] font-bold shrink-0">
                            ✨ AI 推荐
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-rose-500/12 text-rose-600 dark:text-rose-300 shrink-0">
                            {sec.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {sec.plainDesc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Reliability Tier */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-600 dark:text-slate-300 px-1">网络与高可用档位</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {WIZARD_RELIABILITY_TIERS.map((tier) => {
                  const selected = activeReliabilityId === tier.id;
                  const isAiPick = aiRecommendation?.reliabilityTier === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() =>
                        onUpdate(
                          tier.buildPatch(
                            compute.server.ecosystem,
                            (compute.model.modality ?? 'llm') === 'llm'
                          )
                        )
                      }
                      className={`neural-card rounded-2xl p-3.5 text-left transition-all cursor-pointer flex flex-col gap-1 ${
                        selected
                          ? 'ring-2 ring-rose-500 dark:ring-amber-400 border-rose-500/80 dark:border-amber-400/80 bg-rose-500/8 dark:bg-amber-400/10'
                          : 'hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          {tier.title}
                          {selected && <CheckCircle2 className="w-4 h-4 text-rose-500 dark:text-amber-400 shrink-0" />}
                        </span>
                        {isAiPick ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-700 dark:text-amber-300 text-[9px] font-bold shrink-0">
                            ✨ AI 推荐
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            {tier.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {tier.plainDesc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Customer / Title */}
            <div className="neural-card rounded-2xl px-4 py-3 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  客户名称（选填 · 用于导出封面）
                </span>
                <input
                  type="text"
                  value={input.customerName}
                  onChange={(e) => onUpdate({ customerName: e.target.value })}
                  placeholder="例如：XX 集团数字化中心"
                  className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white/80 dark:bg-slate-950/60 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40 dark:focus:ring-amber-400/40"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  方案标题（选填 · 用于 PPT 首页）
                </span>
                <input
                  type="text"
                  value={input.projectTitle}
                  onChange={(e) => onUpdate({ projectTitle: e.target.value, name: e.target.value || input.name })}
                  placeholder="例如：企业私有化 AI 工厂建设方案"
                  className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white/80 dark:bg-slate-950/60 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40 dark:focus:ring-amber-400/40"
                />
              </label>
            </div>
          </div>
        )}

        {/* ================= PAGE 4: 生成方案总览 ================= */}
        {step === 4 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" /> 方案已自动生成
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                  {input.projectTitle || input.name}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {compute.isMultiModel
                    ? `同框架混部 ${compute.deployedModels.length} 款模型（${compute.multiModelMode === 'dedicated_pools' ? '独立算力池' : '分时显存混部'}）`
                    : `${compute.model.name} (${compute.precision})`}
                  {' · '}
                  {compute.server.name}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => onStepChange(1)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-full neu-capsule text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  重新配置
                </button>
                <button
                  type="button"
                  id="btn-wizard-enter-pro"
                  onClick={onEnterProMode}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-full neu-capsule text-xs font-bold text-indigo-700 dark:text-amber-300 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  进入专业工作台精调
                </button>
                <button
                  type="button"
                  id="btn-wizard-export"
                  onClick={onOpenExport}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-600 text-white dark:bg-white dark:hover:bg-amber-50 dark:text-slate-950 text-xs font-bold shadow-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  一键导出 Word / PPT / Excel
                </button>
              </div>
            </div>

            {/* AI Reasoning Banner on Step 4 */}
            {aiRecommendation && (
              <div className="rounded-2xl border border-indigo-200/90 dark:border-indigo-500/35 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-800 dark:text-indigo-200">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  AI 业务场景分析依据（{aiRecommendation.source === 'cloud' ? '云端大模型' : '本地规则分析'}）
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {aiRecommendation.analysisSummary}
                </p>
                {aiRecommendation.reasoningBullets.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {aiRecommendation.reasoningBullets.map((b, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/60 text-[10.5px] text-slate-600 dark:text-slate-300 border border-indigo-200/60 dark:border-indigo-500/20"
                      >
                        • {b}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 4 Executive Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <AuroraTiltCard accent="blue" className="neural-card rounded-2xl p-4 space-y-1">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">硬件规模</div>
                <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
                  {compute.totalGpuServers} <span className="text-sm font-medium text-slate-500">台</span> · {compute.totalGpus} <span className="text-sm font-medium text-slate-500">卡</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {compute.server.gpuModel} · 共 {(compute.totalVramGB / 1024).toFixed(1)} TB 显存
                </div>
              </AuroraTiltCard>
              <AuroraTiltCard accent="emerald" className="neural-card rounded-2xl p-4 space-y-1">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {compute.isMultiModel ? '主模型基准日产出' : '每天大概能产出'}
                </div>
                <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-300">
                  {compute.workload.dailyCapacityValue}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {compute.workload.primaryThroughputValue} · {compute.workload.latencyValue}
                </div>
              </AuroraTiltCard>
              {tco.hasPricing ? (
                <AuroraTiltCard accent="amber" className="neural-card rounded-2xl p-4 space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">预估投资与单价</div>
                  <div className="text-2xl font-bold font-mono text-blue-700 dark:text-sky-300">
                    ¥{tco.capexWan.toLocaleString()} <span className="text-sm font-medium">万</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tco.softwareCapexWan > 0
                      ? `硬件 ¥${tco.hardwareCapexWan.toLocaleString()}万 + 软件 ¥${tco.softwareCapexWan.toLocaleString()}万`
                      : `自建 ¥${tco.selfUnitCostRmb.toFixed(2)}/${tco.unitCostUnit} · ${tco.savingsPct >= 0 ? `较云端省 ${tco.savingsPct}%` : `高于云端 ${Math.abs(tco.savingsPct)}%`}`}
                  </div>
                </AuroraTiltCard>
              ) : (
                <AuroraTiltCard accent="indigo" className="neural-card rounded-2xl p-4 space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">组网与存储配套</div>
                  <div className="text-2xl font-bold font-mono text-blue-700 dark:text-sky-300">
                    {solution.network.totalSwitches} <span className="text-sm font-medium">交换机</span> · {solution.storage.totalUsableTB} <span className="text-sm font-medium">TB</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {solution.network.computePlane.fabricLabel} · 冷启动 ~{solution.storage.modelColdStartSec}s
                  </div>
                </AuroraTiltCard>
              )}
              <AuroraTiltCard accent="rose" className="neural-card rounded-2xl p-4 space-y-1">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">机房配套需求</div>
                <div className="text-2xl font-bold font-mono text-indigo-700 dark:text-violet-300">
                  {dcInfra.totalRacks} <span className="text-sm font-medium">柜</span> · {dcInfra.totalItTypicalPowerKw} <span className="text-sm font-medium">kW</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {dcInfra.coolingType === 'liquid' ? '液冷' : '风冷'} · 占地约 {dcInfra.estimatedAreaSqm} m²
                </div>
              </AuroraTiltCard>
            </div>

            {/* Traffic-Light Health Card */}
            <div
              className={`rounded-2xl border p-4 flex flex-wrap items-start justify-between gap-3 ${
                errCount > 0
                  ? 'border-rose-300/80 bg-rose-50/70 dark:border-rose-500/40 dark:bg-rose-950/30'
                  : warnCount > 0
                  ? 'border-amber-300/80 bg-amber-50/70 dark:border-amber-500/40 dark:bg-amber-950/25'
                  : 'border-emerald-300/80 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-950/25'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                {errCount > 0 ? (
                  <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                ) : warnCount > 0 ? (
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {errCount > 0
                      ? `方案体检发现 ${errCount} 个需要处理的问题`
                      : warnCount > 0
                      ? `方案整体可用（有 ${warnCount} 条优化提示）`
                      : '方案体检全部通过，可以直接拿去汇报！'}
                  </div>
                  <div className="space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {diagnostics
                      .filter((d) => d.level !== 'pass')
                      .slice(0, 3)
                      .map((d) => (
                        <div key={d.id}>
                          • <strong>{d.title}</strong>：{d.detail}
                        </div>
                      ))}
                    {errCount === 0 && warnCount === 0 && (
                      <div>显存余量、机房散热、组网带宽与存储冷启动均处于健康区间。</div>
                    )}
                  </div>
                </div>
              </div>
              {errCount > 0 && autoFixPatch && (
                <button
                  type="button"
                  onClick={() => onUpdate(autoFixPatch)}
                  className="px-3.5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs shrink-0 cursor-pointer"
                >
                  一键帮我自动优化
                </button>
              )}
            </div>

            {/* Co-Deployed Multi-Model Summary Strip */}
            {compute.isMultiModel && (
              <div className="neural-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    同框架混部模型清单（{compute.deployedModels.length} 款模型共享 {compute.totalGpus} 卡）
                  </span>
                  <span className="text-[10.5px] font-mono text-indigo-600 dark:text-indigo-300">
                    {compute.multiModelMode === 'dedicated_pools' ? '独立算力池' : '分时显存混部'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {compute.deployedModels.map((dm) => (
                    <div
                      key={dm.entryId}
                      className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-slate-900/50 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {dm.model.name.split('(')[0].trim()}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold shrink-0 ${
                            dm.vramFits
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          }`}
                        >
                          {dm.vramFits ? '充足' : '不足'}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300">
                        {dm.allocatedGpus} 卡 · {dm.sharePct}% · {dm.precision}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        {dm.dailyCapacityValue}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Embedded Visual Preview Tabs */}
            <div className="neural-card border-beam rounded-2xl overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200/70 dark:border-white/10">
                <div className="text-sm font-bold text-slate-900 dark:text-white">直观方案预览</div>
                <div className="inline-flex p-0.5 rounded-full neu-capsule text-xs font-semibold">
                  {[
                    { id: 'arch' as const, label: '架构全景图', icon: Layers },
                    { id: 'network' as const, label: '组网安全图', icon: Network },
                    { id: 'exploded' as const, label: '服务器解剖图', icon: Box },
                    { id: 'bom' as const, label: tco.hasPricing ? '精简报价单' : '硬件与软件清单', icon: FileSpreadsheet },
                  ].map((t) => {
                    const Icon = t.icon;
                    const active = previewTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setPreviewTab(t.id)}
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-full transition-all cursor-pointer ${
                          active ? 'neu-pill-active text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 bg-white/60 dark:bg-slate-950/40">
                {previewTab === 'arch' && (
                  <OverallArchitectureSvg solution={solution} theme={theme} animateFlow={animateFlow} />
                )}
                {previewTab === 'network' && (
                  <NetworkTopologySvg solution={solution} theme={theme} animateFlow={animateFlow} />
                )}
                {previewTab === 'exploded' && (
                  <ServerExplodedSvg solution={solution} theme={theme} explodeRatio={0.85} />
                )}
                {previewTab === 'bom' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {tco.hasPricing
                          ? `已填报 ${tco.pricedItemCount}/${tco.totalItemCount} 项价格（软件按计算节点计价）`
                          : '当前未填写价格，仅展示硬件与软件数量清单'}
                      </span>
                      <button
                        type="button"
                        onClick={onOpenPriceBook}
                        className="px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {tco.hasPricing ? '编辑 / 上传价格表' : '录入 / 上传价格表'}
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-100/80 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                            <th className="py-2.5 px-4 font-semibold">类别</th>
                            <th className="py-2.5 px-3 font-semibold">设备 / 软件名称</th>
                            <th className="py-2.5 px-3 font-semibold text-right">数量</th>
                            {tco.hasPricing && (
                              <th className="py-2.5 px-4 font-semibold text-right">小计(万元)</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {bom.map((row) => (
                            <tr key={row.key}>
                              <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {row.categoryLabel}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                                {row.name}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {row.quantity} {row.unit}
                              </td>
                              {tco.hasPricing && (
                                <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                  {row.subtotalWan !== null
                                    ? `¥${row.subtotalWan.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                                    : '未填价'}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                        {tco.hasPricing && (
                          <tfoot>
                            <tr className="bg-slate-50 dark:bg-slate-800/80 border-t-2 border-slate-200 dark:border-slate-700">
                              <td colSpan={3} className="py-3 px-4 text-right font-bold text-slate-700 dark:text-slate-200">
                                总投资估算（CAPEX）
                                {tco.softwareCapexWan > 0 && (
                                  <span className="ml-2 text-[11px] font-normal text-slate-500">
                                    硬件 ¥{tco.hardwareCapexWan.toLocaleString()}万 + 软件 ¥{tco.softwareCapexWan.toLocaleString()}万
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-base font-bold text-rose-600 dark:text-amber-300 whitespace-nowrap">
                                ¥{tco.capexWan.toLocaleString(undefined, { minimumFractionDigits: 2 })} 万
                              </td>
                            </tr>
                          </tfoot>
                        )}
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Persistent Bottom Navigation Bar on Steps 1–3 */}
      {step < 4 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[min(94%,980px)] z-30">
          <div className="neu-capsule rounded-2xl px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-slate-300 min-w-0 truncate">
              {step === 1 ? (
                <span className="text-slate-500 dark:text-slate-400">
                  先确定业务场景与需求规模，下一步按所选芯片自动测算台数
                </span>
              ) : (
                <>
                  <span className="text-slate-400 hidden sm:inline">当前预估：</span>
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {compute.totalGpuServers} 台 · {compute.totalGpus} 卡
                  </strong>
                  {tco.hasPricing && (
                    <>
                      <span className="mx-1.5 opacity-40">|</span>
                      <strong className="font-mono text-rose-600 dark:text-amber-300">
                        约 ¥{tco.capexWan.toLocaleString()} 万
                      </strong>
                    </>
                  )}
                  {compute.isMultiModel && (
                    <span className="ml-2 px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                      {compute.deployedModels.length}款混部
                    </span>
                  )}
                </>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {step > 1 && (
                <button
                  type="button"
                  id="btn-wizard-prev"
                  onClick={() => onStepChange((step - 1) as WizardStep)}
                  className="flex items-center gap-1 px-3.5 py-2 rounded-full border border-slate-300/80 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>上一步</span>
                </button>
              )}
              <button
                type="button"
                id="btn-wizard-next"
                onClick={() => onStepChange((step + 1) as WizardStep)}
                className="flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-full bg-rose-500 hover:bg-rose-600 text-white dark:bg-amber-400 dark:hover:bg-amber-300 dark:text-slate-950 text-xs font-bold shadow-md transition-colors cursor-pointer"
              >
                <span>{step === 3 ? '生成专属方案' : '下一步'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
