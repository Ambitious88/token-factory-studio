import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Film,
  HardDrive,
  Loader2,
  MemoryStick,
  Sparkles,
  TrendingUp,
  Wallet,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  analyzeWorkstationWithAi,
  calculateWorkstation,
  getDitWeightGB,
  H3_VARIANTS,
  NVME_CAPACITY_STEPS,
  RAM_CAPACITY_STEPS,
  VL_SIZE_GB,
  WORKSTATION_CPUS,
  WORKSTATION_GPUS,
  WORKSTATION_PRECISIONS,
  WORKSTATION_RAM_TYPES,
  type MatrixVramStatus,
} from '../../engine/workstationCalculator';
import type {
  AiSettingsState,
  H3VariantId,
  WorkstationConfig,
  WorkstationCpuCategory,
  WorkstationPrecision,
  WorkstationRamTypeId,
  WorkstationVlPrecision,
} from '../../types';

interface WorkstationConfiguratorViewProps {
  config: WorkstationConfig;
  onUpdate: (patch: Partial<WorkstationConfig>) => void;
  aiSettings: AiSettingsState;
}

const CPU_CATEGORIES: { id: WorkstationCpuCategory; label: string }[] = [
  { id: 'consumer_value', label: '消费级 · 高性价比入门' },
  { id: 'consumer_flagship', label: '消费级 · 桌面旗舰' },
  { id: 'workstation_pro', label: '专业工作站 · HEDT / 多卡直连' },
  { id: 'server_epyc', label: '服务器级 · 12通道高带宽' },
];

const GROUPED_WORKSTATION_CPUS = CPU_CATEGORIES.map((cat) => ({
  ...cat,
  cpus: WORKSTATION_CPUS.filter((c) => c.category === cat.id),
}));

function formatLatency(sec: number): string {
  if (sec < 60) return `${sec.toFixed(1)} 秒`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return s > 0 ? `${m} 分 ${s} 秒` : `${m} 分钟`;
}

function statusBadge(status: MatrixVramStatus) {
  if (status === 'full_vram') {
    return {
      label: '显存直跑',
      cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300/60 dark:border-emerald-700/60',
    };
  }
  if (status === 'block_swap') {
    return {
      label: 'BlockSwap卸载',
      cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300/60 dark:border-amber-700/60',
    };
  }
  return {
    label: 'OOM不足',
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-300/60 dark:border-rose-700/60',
  };
}

export const WorkstationConfiguratorView: React.FC<WorkstationConfiguratorViewProps> = React.memo(({
  config,
  onUpdate,
  aiSettings,
}) => {
  const result = useMemo(() => calculateWorkstation(config), [config]);
  const [aiLoading, setAiLoading] = useState(false);
  const [showBenchmarkDetail, setShowBenchmarkDetail] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<{
    source: 'cloud' | 'local_fallback';
    providerName: string;
    content: string;
  } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const ramIdx = Math.max(
    0,
    RAM_CAPACITY_STEPS.indexOf(config.ramCapacityGB as (typeof RAM_CAPACITY_STEPS)[number])
  );
  const nvmeIdx = Math.max(
    0,
    NVME_CAPACITY_STEPS.indexOf(config.nvmeCapacityTB as (typeof NVME_CAPACITY_STEPS)[number])
  );

  const maxCompareLatency = Math.max(...result.precisionComparison.map((p) => p.clipLatencySec), 1);

  const handleRunAiAnalysis = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await analyzeWorkstationWithAi(config, result, aiSettings);
      setAiAnalysis(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 分析请求失败，请检查模型 URL / API Key 设置。');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div data-parallax-scroller className="h-full overflow-y-auto px-4 pb-8 pt-2">
      <div className="max-w-[1440px] mx-auto space-y-4">
        {/* Top Title Strip */}
        <div data-parallax-hero className="parallax-hero flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-indigo-500/15 text-indigo-700 dark:text-amber-300">
              <Film className="w-3.5 h-3.5" />
              MiniMax H3（海螺 3.0）· ComfyUI 专属推理配置器
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-1">
              创作一体机工作站硬件配置器
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              自由选配 CPU、内存、显卡与 MiniMax H3 社区剪枝/量化精度，实时评估生成耗时、瓶颈诊断与回报周期
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="px-3 py-1.5 rounded-full neu-capsule text-slate-700 dark:text-slate-200">
              整机峰值 <strong className="text-amber-600 dark:text-amber-300">{result.peakPowerKw} kW</strong> · 建议{' '}
              <strong>{result.recommendedPsuW}W</strong> 电源
            </span>
            <span className="px-3 py-1.5 rounded-full neu-capsule text-slate-700 dark:text-slate-200">
              内存带宽 <strong className="text-blue-600 dark:text-sky-300">{result.memoryBandwidthGBps} GB/s</strong>
            </span>
          </div>
        </div>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 xl:grid-cols-[410px_1fr] gap-4 items-start">
          {/* ==================== LEFT: FREE-FORM HARDWARE & COMFYUI CONFIG ==================== */}
          <div className="space-y-3.5">
            {/* CPU Selection */}
            <section className="neural-card rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Cpu className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  处理器（CPU · 型号类别与代系）
                </span>
                <span className="text-[10px] font-mono text-slate-400">{result.cpu.socket}</span>
              </div>
              <select
                id="select-ws-cpu"
                value={config.cpuId}
                onChange={(e) => onUpdate({ cpuId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              >
                {GROUPED_WORKSTATION_CPUS.map((cat) => (
                  <optgroup key={cat.id} label={cat.label}>
                    {cat.cpus.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.generation} ({c.cores}核)
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-mono text-slate-600 dark:text-slate-300">
                <div className="rounded-lg bg-slate-100/80 dark:bg-white/5 px-2 py-1 text-center">
                  {result.cpu.cores}核 / {result.cpu.threads}线程
                </div>
                <div className="rounded-lg bg-slate-100/80 dark:bg-white/5 px-2 py-1 text-center">
                  {result.cpu.pcieLanes} 条 PCIe {result.cpu.pcieGen}.0
                </div>
                <div className="rounded-lg bg-slate-100/80 dark:bg-white/5 px-2 py-1 text-center">
                  {result.cpu.memoryChannels} 通道内存
                </div>
              </div>
            </section>

            {/* RAM Selection */}
            <section className="neural-card rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <MemoryStick className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  系统内存（RAM · 类型代系与容量）
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                    result.ramCompatible
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {result.ramCompatible ? '平台兼容' : '不兼容'}
                </span>
              </div>
              <select
                id="select-ws-ram-type"
                value={config.ramTypeId}
                onChange={(e) => onUpdate({ ramTypeId: e.target.value as WorkstationRamTypeId })}
                className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              >
                {WORKSTATION_RAM_TYPES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-500 dark:text-slate-400">内存容量</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {config.ramCapacityGB} GB · 带宽 ~{result.memoryBandwidthGBps} GB/s
                  </span>
                </div>
                <input
                  id="slider-ws-ram"
                  type="range"
                  min={0}
                  max={RAM_CAPACITY_STEPS.length - 1}
                  step={1}
                  value={ramIdx}
                  onChange={(e) => onUpdate({ ramCapacityGB: RAM_CAPACITY_STEPS[Number(e.target.value)] })}
                  className="w-full accent-emerald-500"
                />
                <div className="flex justify-between text-[9.5px] font-mono text-slate-400">
                  <span>32GB</span>
                  <span>64GB</span>
                  <span>128GB</span>
                  <span>256GB</span>
                  <span>512GB</span>
                  <span>1TB</span>
                </div>
              </div>
            </section>

            {/* GPU & NVMe */}
            <section className="neural-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Zap className="w-4 h-4 text-amber-500" />
                  显卡（GPU）与高速存储（NVMe）
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  每卡 ~PCIe x{result.pcieLanesPerGpu}
                </span>
              </div>
              <select
                id="select-ws-gpu"
                value={config.gpuId}
                onChange={(e) => onUpdate({ gpuId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              >
                {WORKSTATION_GPUS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} · {g.vramType} · {g.tdpW}W
                  </option>
                ))}
              </select>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-500 dark:text-slate-400">显卡数量</span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-300">
                    {config.gpuCount} 张（单卡可用 {result.usableVramPerCardGB} GB / 共 {result.gpu.vramGB * config.gpuCount} GB）
                  </span>
                </div>
                <input
                  id="slider-ws-gpu-count"
                  type="range"
                  min={1}
                  max={4}
                  step={1}
                  value={config.gpuCount}
                  onChange={(e) => onUpdate({ gpuCount: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
                {config.gpuCount > 1 && (
                  <div className="grid grid-cols-2 gap-1.5 mt-2">
                    {[
                      { id: 'multi_worker' as const, label: '多队列并行出片' },
                      { id: 'usp_parallel' as const, label: '多卡协同缩短耗时' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onUpdate({ multiGpuMode: m.id })}
                        className={`py-1.5 rounded-lg border text-[10.5px] font-semibold cursor-pointer ${
                          config.multiGpuMode === m.id
                            ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-200'
                            : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium">
                    <HardDrive className="w-3.5 h-3.5 text-indigo-500" />
                    NVMe 固态硬盘
                  </span>
                  <div className="flex gap-1">
                    {(['pcie4', 'pcie5'] as const).map((gen) => (
                      <button
                        key={gen}
                        type="button"
                        onClick={() => onUpdate({ nvmeGen: gen })}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer ${
                          config.nvmeGen === gen
                            ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-white/10 text-slate-400'
                        }`}
                      >
                        PCIe {gen === 'pcie5' ? '5.0' : '4.0'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-slate-500 dark:text-slate-400">容量：{config.nvmeCapacityTB} TB</span>
                  <span className="text-slate-500 dark:text-slate-400">模型冷加载 ~{result.coldLoadSec}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={NVME_CAPACITY_STEPS.length - 1}
                  step={1}
                  value={nvmeIdx}
                  onChange={(e) => onUpdate({ nvmeCapacityTB: NVME_CAPACITY_STEPS[Number(e.target.value)] })}
                  className="w-full accent-indigo-500"
                />
              </div>
            </section>

            {/* MiniMax H3 Community Model & ComfyUI Stack */}
            <section className="neural-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Film className="w-4 h-4 text-rose-500 dark:text-amber-400" />
                  MiniMax H3 社区版本与 ComfyUI 参数
                </span>
                <span className="px-1.5 py-0.5 rounded bg-rose-500/12 text-rose-600 dark:text-amber-300 text-[9.5px] font-mono font-bold">
                  ComfyUI
                </span>
              </div>

              <div className="space-y-1.5">
                {H3_VARIANTS.map((v) => {
                  const selected = config.h3VariantId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onUpdate({ h3VariantId: v.id as H3VariantId, steps: v.recommendedSteps })}
                      className={`w-full rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-rose-500 bg-rose-500/8 dark:border-amber-400 dark:bg-amber-400/10'
                          : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">{v.shortName}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 text-[9.5px] font-mono font-bold">
                            约 {getDitWeightGB(v, result.precisionSpec)} GB
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-white/10 text-[9.5px] font-semibold text-slate-700 dark:text-slate-200">
                            {v.badge}
                          </span>
                        </div>
                      </div>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {v.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  DiT 量化精度（含当前版本实际权重容量）
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {WORKSTATION_PRECISIONS.map((p) => {
                    const sizeGB = getDitWeightGB(result.variant, p);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onUpdate({ h3Precision: p.id as WorkstationPrecision })}
                        className={`py-1.5 px-1 rounded-lg border text-[10.5px] font-mono cursor-pointer flex flex-col items-center leading-tight gap-0.5 ${
                          config.h3Precision === p.id
                            ? 'border-rose-500 bg-rose-500 text-white dark:border-amber-400 dark:bg-amber-400/20 dark:text-amber-200'
                            : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <span className="font-bold">
                          {p.id === 'Q4_K_M' ? 'GGUF Q4' : p.id === 'Q6_K' ? 'GGUF Q6' : p.id}
                        </span>
                        <span className="text-[9px] opacity-80">约 {sizeGB} GB</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  配套 VL 编码器精度（MiniMax-VL / Qwen2.5-VL-7B）
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['BF16', 'FP8', 'INT8', 'INT4'] as WorkstationVlPrecision[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onUpdate({ vlPrecision: p })}
                      className={`py-1 rounded-lg border text-[10px] font-mono cursor-pointer flex flex-col items-center leading-tight ${
                        config.vlPrecision === p
                          ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                          : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <span className="font-bold">{p}</span>
                      <span className="text-[8.5px] opacity-80">{VL_SIZE_GB[p]}G</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">采样步数</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{config.steps} 步</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={50}
                    step={2}
                    value={config.steps}
                    onChange={(e) => onUpdate({ steps: Number(e.target.value) })}
                    className="w-full accent-rose-500 dark:accent-amber-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">日均工作</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{config.dailyHours} h/天</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={24}
                    step={1}
                    value={config.dailyHours}
                    onChange={(e) => onUpdate({ dailyHours: Number(e.target.value) })}
                    className="w-full accent-rose-500 dark:accent-amber-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-2 border-t border-slate-200/70 dark:border-white/10 text-[11px]">
                {[
                  { key: 'vlOffloadAfterEncode' as const, label: 'VL 编码后卸载内存' },
                  { key: 'enableTiledVae' as const, label: 'Tiled VAE 分块解码' },
                  { key: 'enableSageAttention' as const, label: 'SageAttention 加速' },
                  { key: 'enableTeaCache' as const, label: 'TeaCache 跳步缓存' },
                  { key: 'enableTorchCompile' as const, label: 'torch.compile 编译' },
                  { key: 'enableBlockSwap' as const, label: 'Block Swap 卸载兜底' },
                  { key: 'enableCfg' as const, label: config.h3VariantId === 'h3_33b_turbo' ? 'CFG (Turbo免双倍)' : 'CFG 双倍引导 (2×)' },
                ].map((opt) => (
                  <label key={opt.key} className={`flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-200 ${opt.key === 'enableCfg' && config.h3VariantId === 'h3_33b_turbo' ? 'opacity-50' : ''}`}>
                    <input
                      type="checkbox"
                      disabled={opt.key === 'enableCfg' && config.h3VariantId === 'h3_33b_turbo'}
                      checked={opt.key === 'enableCfg' && config.h3VariantId === 'h3_33b_turbo' ? false : config[opt.key]}
                      onChange={(e) => onUpdate({ [opt.key]: e.target.checked })}
                      className="w-3.5 h-3.5 accent-blue-600 rounded"
                    />
                    <span className="truncate">{opt.label}</span>
                  </label>
                ))}
              </div>
            </section>
          </div>

          {/* ==================== RIGHT: LIVE DIAGNOSTICS, MATRIX, COMPANION STACK, ROI ==================== */}
          <div className="space-y-4">
            {/* 1. Built-in Hardware Rationality & Bottleneck Diagnostics + AI Analyze Button */}
            <section
              className={`rounded-2xl border p-4 space-y-3 ${
                result.overallHealth === 'error'
                  ? 'border-rose-300 dark:border-rose-500/40 bg-rose-50/70 dark:bg-rose-950/25'
                  : result.overallHealth === 'bottleneck'
                  ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/20'
                  : 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/20'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  {result.overallHealth === 'error' ? (
                    <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                  ) : result.overallHealth === 'bottleneck' ? (
                    <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {result.overallHealth === 'error'
                        ? '配置存在不兼容或 OOM 风险（请查看下方红项）'
                        : result.overallHealth === 'bottleneck'
                        ? '配置可运行，但存在性能瓶颈可优化'
                        : '配置均衡合理，ComfyUI 运行流畅'}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      内置算法实时诊断 · 随滑块与选项即时刷新
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    id="btn-workstation-ai-analyze"
                    disabled={aiLoading}
                    onClick={() => void handleRunAiAnalysis()}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs disabled:opacity-60 cursor-pointer"
                  >
                    {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{aiLoading ? 'AI 分析中…' : 'AI 最新分析'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {result.diagnostics.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-white/60 dark:border-white/10 bg-white/75 dark:bg-slate-900/60 p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center gap-1.5">
                      {d.level === 'pass' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : d.level === 'warn' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                      )}
                      <span className="font-bold text-slate-900 dark:text-white">{d.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">{d.detail}</p>
                    {d.suggestion && (
                      <p className="text-[10.5px] font-medium text-indigo-700 dark:text-amber-300">
                        建议：{d.suggestion}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {aiError && (
                <div className="rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                  {aiError}
                </div>
              )}

              {aiAnalysis && (
                <div
                  id="panel-workstation-ai-result"
                  className="rounded-xl border border-indigo-300/80 dark:border-indigo-500/40 bg-white/90 dark:bg-slate-950/75 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1.5 font-bold text-indigo-700 dark:text-amber-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      AI 深度分析结果 · {aiAnalysis.providerName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAiAnalysis(null)}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      收起
                    </button>
                  </div>
                  <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {aiAnalysis.content}
                  </div>
                </div>
              )}
            </section>

            {/* 2. 3×3 Video Generation Time Matrix */}
            <section className="neural-card rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    ComfyUI 视频生成耗时矩阵（分辨率 × 时长 · 按实测基准校准）
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    点击格子设为 ROI 基准 · 当前 {result.variant.shortName} ({result.precisionSpec.label}) · {config.steps} 步
                    {result.isCalibrated && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono font-bold">
                        已按实机校准 ({result.calibrationFactor.toFixed(2)}×)
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 dark:text-slate-400">实机校准(720P·5s):</span>
                    <input
                      id="input-ws-calibrate-sit"
                      type="number"
                      min="0.2"
                      step="0.1"
                      placeholder="实测 s/it"
                      value={config.measured720p5sSecPerIt ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          onUpdate({ measured720p5sSecPerIt: null });
                        } else {
                          const num = Number(raw);
                          if (Number.isFinite(num) && num > 0) {
                            onUpdate({ measured720p5sSecPerIt: num });
                          }
                        }
                      }}
                      className="w-24 rounded-lg border border-slate-300 dark:border-white/20 bg-white dark:bg-slate-950 px-2 py-1 text-right font-mono text-[11px] text-slate-900 dark:text-white"
                    />
                    {result.isCalibrated && (
                      <button
                        type="button"
                        onClick={() => onUpdate({ measured720p5sSecPerIt: null })}
                        className="text-[10.5px] text-rose-500 hover:underline cursor-pointer"
                      >
                        重置
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    id="btn-ws-benchmark-detail"
                    onClick={() => setShowBenchmarkDetail((v) => !v)}
                    className="px-2.5 py-1 rounded-full neu-capsule text-[10.5px] font-semibold text-indigo-700 dark:text-amber-300 cursor-pointer"
                  >
                    {showBenchmarkDetail ? '收起拆解' : '核实基准与耗时拆解'}
                  </button>
                </div>
              </div>

              {showBenchmarkDetail && (() => {
                const bench =
                  result.matrix.find(
                    (m) => m.resolution === config.roiBenchmarkRes && m.durationSec === config.roiBenchmarkDurSec
                  ) ?? result.matrix[4];
                return (
                  <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-950/25 p-3 text-[11px] space-y-1.5">
                    <div className="font-bold text-indigo-900 dark:text-indigo-200">
                      社区实测锚点与 {bench.resolution}·{bench.durationSec}s 耗时拆解（预估误差带 ±15%~20%）
                    </div>
                    <div className="font-mono text-slate-700 dark:text-slate-200">
                      VL 编码 <strong>{bench.vlEncodeSec}s</strong> + DiT 采样{' '}
                      <strong>{bench.samplingSec}s</strong> ({config.steps}步 × {bench.secPerIt.toFixed(2)} s/it) + 3D VAE/音频解码{' '}
                      <strong>{bench.vaeDecodeSec}s</strong> = <strong>{formatLatency(bench.clipLatencySec)}</strong>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      • <strong>实测锚点</strong>：MiniMax H3 剪枝版 INT8 (20步 · SageAttention · CFG) 在 RTX 4090 上约 640×960·5s≈4.15 s/it（~91s）、1MP·15s≈49.3 s/it（~17min）；RTX 5090 实测快约 26%–34%。<br />
                      • <strong>误差来源</strong>：受 ComfyUI 节点版本、PyTorch/CUDA、显存换页带宽与散热影响；填入你本机实测的 720P·5s <span className="font-mono">s/it</span> 后，全表可收敛至 ±5% 内。
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {result.matrix.map((cell) => {
                  const badge = statusBadge(cell.vramStatus);
                  const isBench =
                    cell.resolution === config.roiBenchmarkRes && cell.durationSec === config.roiBenchmarkDurSec;
                  return (
                    <button
                      key={`${cell.resolution}-${cell.durationSec}`}
                      type="button"
                      onClick={() =>
                        onUpdate({ roiBenchmarkRes: cell.resolution, roiBenchmarkDurSec: cell.durationSec })
                      }
                      className={`rounded-xl border p-3 text-left transition-colors cursor-pointer space-y-1 ${
                        isBench
                          ? 'border-blue-500 bg-blue-500/8 ring-1 ring-blue-500/40 dark:border-amber-400 dark:bg-amber-400/10 dark:ring-amber-400/40'
                          : 'border-slate-200 dark:border-white/10 bg-white/60 dark:bg-slate-900/40 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                          {cell.resolution} · {cell.durationSec}秒
                        </span>
                        <span className={`px-1.5 py-0.5 rounded border text-[9px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="text-lg font-bold font-mono text-blue-700 dark:text-amber-300">
                          {cell.vramStatus === 'oom' ? '无法运行' : formatLatency(cell.clipLatencySec)}
                        </div>
                        {cell.vramStatus !== 'oom' && (
                          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            {cell.secPerIt.toFixed(2)} s/it
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        <span>{cell.vramStatus === 'oom' ? '需降配或加内存' : `日产 ~${cell.dailyClips.toLocaleString()} 条`}</span>
                        <span>需 {cell.neededVramGB}GB</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Companion Model Stack + 6-Precision Horizontal Comparison */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="neural-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    MiniMax H3 配套模型栈（ComfyUI）
                  </h2>
                  <span className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                    总磁盘 {result.totalModelDiskGB} GB
                  </span>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
                  {result.companionModels.map((m) => (
                    <div key={m.role} className="py-2 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-100">{m.role}</span>
                        <span className="font-mono text-[10.5px] text-indigo-700 dark:text-amber-300">
                          {m.precisionLabel} · 磁盘 {m.diskGB}G / 驻留 {m.residentVramGB}G
                        </span>
                      </div>
                      <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {m.fileName}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">{m.loadingPolicy}</div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="neural-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    6 精度横向耗时对比（720P · 5秒）
                  </h2>
                  <span className="text-[10.5px] font-mono text-slate-400">{result.variant.shortName}</span>
                </div>
                <div className="space-y-2">
                  {result.precisionComparison.map((p) => {
                    const active = p.precision === config.h3Precision;
                    const widthPct = Math.max(8, (p.clipLatencySec / maxCompareLatency) * 100);
                    return (
                      <button
                        key={p.precision}
                        type="button"
                        onClick={() => onUpdate({ h3Precision: p.precision })}
                        className="w-full text-left space-y-1 cursor-pointer group"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className={`font-mono font-bold ${active ? 'text-rose-600 dark:text-amber-300' : 'text-slate-700 dark:text-slate-200'}`}>
                            {p.label} {active ? '• 当前' : ''}
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            {p.vramStatus === 'oom' ? 'OOM' : formatLatency(p.clipLatencySec)} · 权重 {p.ditWeightGB}G
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-slate-200/70 dark:bg-white/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-colors ${
                              p.vramStatus === 'oom'
                                ? 'bg-rose-500'
                                : p.vramStatus === 'block_swap'
                                ? 'bg-amber-500'
                                : active
                                ? 'bg-blue-600 dark:bg-amber-400'
                                : 'bg-emerald-500/75 group-hover:bg-emerald-500'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* 4. Manual Price -> ROI / Payback Period Estimator */}
            <section className="neural-card rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      回报周期推算（手动填价启用）
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      未填价时不显示任何金额与成本；输入一体机总价后自动按 {config.roiBenchmarkRes}·{config.roiBenchmarkDurSec}s 基准推算
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="input-workstation-price" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    一体机总价：
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="input-workstation-price"
                      type="number"
                      min="0"
                      step="0.1"
                      placeholder="留空不显示"
                      value={config.workstationPriceWan ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          onUpdate({ workstationPriceWan: null });
                        } else {
                          const num = Number(raw);
                          if (Number.isFinite(num) && num >= 0) {
                            onUpdate({ workstationPriceWan: num === 0 ? null : num });
                          }
                        }
                      }}
                      className="w-36 rounded-lg border border-slate-300 dark:border-white/20 bg-white dark:bg-slate-950 px-2.5 py-1.5 pr-12 text-right font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                    <span className="absolute right-2.5 text-[10.5px] text-slate-400 pointer-events-none">万元</span>
                  </div>
                </div>
              </div>

              {result.roi && (
                <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-white/10">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-300/60 dark:border-emerald-700/50 p-3">
                      <div className="flex items-center gap-1 text-[10.5px] text-emerald-700 dark:text-emerald-300">
                        <TrendingUp className="w-3.5 h-3.5" />
                        静态回本周期
                      </div>
                      <div className="text-lg font-bold font-mono text-emerald-800 dark:text-emerald-200 mt-0.5">
                        {result.roi.paybackMonths !== null ? `${result.roi.paybackMonths} 个月` : '暂不可回本'}
                      </div>
                      <div className="text-[10px] font-mono text-emerald-700/80 dark:text-emerald-300/80">
                        {result.roi.paybackDays !== null ? `约 ${result.roi.paybackDays} 天` : '需提高利用率或单价'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-blue-500/8 border border-blue-200/70 dark:border-blue-800/50 p-3">
                      <div className="text-[10.5px] text-blue-700 dark:text-sky-300">自建单条视频成本</div>
                      <div className="text-lg font-bold font-mono text-blue-800 dark:text-sky-200 mt-0.5">
                        ¥{result.roi.selfCostPerClipRmb.toFixed(2)} <span className="text-xs font-normal">/条</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {result.roi.savingsPct >= 0 ? `较云端省 ${result.roi.savingsPct}%` : `高于云端`}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3">
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">月均净节省（扣电费）</div>
                      <div className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                        ¥{result.roi.monthlyNetSavingsWan.toLocaleString()} <span className="text-xs font-normal">万/月</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        月电费约 ¥{result.roi.monthlyElectricityRmb.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3">
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">有效月产视频条数</div>
                      <div className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                        {result.roi.monthlyClips.toLocaleString()} <span className="text-xs font-normal">条/月</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        按 {config.utilizationPct}% 有效利用率
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">对标云端/外包单价 (元/条)</span>
                      <input
                        type="number"
                        min="0.1"
                        step="0.2"
                        value={config.cloudPricePerClipRmb}
                        onChange={(e) => onUpdate({ cloudPricePerClipRmb: Math.max(0.1, Number(e.target.value) || 1.8) })}
                        className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        有效利用率 ({config.utilizationPct}%)
                      </span>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={config.utilizationPct}
                        onChange={(e) => onUpdate({ utilizationPct: Number(e.target.value) })}
                        className="w-full accent-emerald-500 mt-2"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">电价 (元/kWh)</span>
                      <input
                        type="number"
                        min="0.2"
                        step="0.1"
                        value={config.electricityPriceRmb}
                        onChange={(e) => onUpdate({ electricityPriceRmb: Math.max(0.2, Number(e.target.value) || 0.8) })}
                        className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                      />
                    </label>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
});
