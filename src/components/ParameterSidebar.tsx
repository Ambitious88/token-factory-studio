import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Cpu,
  Equal,
  HardDrive,
  Layers,
  Network,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  X,
} from 'lucide-react';
import { MODALITY_META, ModelMultiPicker, rebalanceSharesEvenly } from './ModelMultiPicker';
import { BUILTIN_ORCHESTRATORS } from '../data/catalog';
import type { CatalogData } from '../engine/calculator';
import type {
  CalculatedSolution,
  ClusterOrchestratorId,
  ModelModality,
  MultiModelMode,
  NetworkBoundaryMode,
  Precision,
  RdmaFabric,
  SecondaryModelEntry,
  SolutionInput,
} from '../types';

interface ParameterSidebarProps {
  input: SolutionInput;
  solution: CalculatedSolution;
  catalog: CatalogData;
  onUpdate: (patch: Partial<SolutionInput>) => void;
  onOpenCatalog: () => void;
}

type SideTab = 'model' | 'hardware' | 'network' | 'brand';

export const ParameterSidebar: React.FC<ParameterSidebarProps> = React.memo(({
  input,
  solution,
  catalog,
  onUpdate,
  onOpenCatalog,
}) => {
  const [tab, setTab] = useState<SideTab>('model');
  const [modalityFilter, setModalityFilter] = useState<'all' | ModelModality>('all');
  const [multiPickerOpen, setMultiPickerOpen] = useState(false);
  const { compute } = solution;

  const selectedModel = catalog.models.find((m) => m.id === input.modelId) ?? catalog.models[0];
  const selectedServer = catalog.servers.find((s) => s.id === input.serverId) ?? catalog.servers[0];
  const activeModality: ModelModality = selectedModel.modality ?? 'llm';

  const handleModelChange = (modelId: string) => {
    const nextModel = catalog.models.find((m) => m.id === modelId);
    if (!nextModel) return;
    const prevMod = selectedModel.modality ?? 'llm';
    const nextMod = nextModel.modality ?? 'llm';
    const patch: Partial<SolutionInput> = {
      modelId,
      precision: nextModel.defaultPrecision,
      diffusionSteps: nextModel.defaultSteps ?? (nextMod === 'video' ? 30 : 24),
    };
    if (prevMod !== nextMod) {
      patch.cloudApiPricePerMTokens =
        nextMod === 'video' ? 1.8 : nextMod === 'image' ? 35 : nextMod === 'audio' ? 6.0 : 5.5;
      const hasSecondaryLlm = (input.additionalModels ?? []).some((e) => {
        const m = catalog.models.find((x) => x.id === e.modelId);
        const mod = m?.modality ?? 'llm';
        return mod === 'llm' || mod === 'omni';
      });
      if ((nextMod === 'video' || nextMod === 'image') && !hasSecondaryLlm) {
        patch.enablePdDisagg = false;
        patch.enableKvOffload = false;
      }
    }
    onUpdate(patch);
  };

  const modalityCounts = useMemo(() => {
    const counts: Record<string, number> = { all: catalog.models.length };
    for (const m of catalog.models) {
      const mod = m.modality ?? 'llm';
      counts[mod] = (counts[mod] ?? 0) + 1;
    }
    return counts;
  }, [catalog.models]);

  const filteredModels = useMemo(() => {
    if (modalityFilter === 'all') return catalog.models;
    return catalog.models.filter((m) => (m.modality ?? 'llm') === modalityFilter);
  }, [catalog.models, modalityFilter]);

  const groupedServers = useMemo(() => ({
    nvSxm: catalog.servers.filter((s) => s.ecosystem === 'NVIDIA' && s.formFactor === 'SXM/OAM'),
    nvPciePro: catalog.servers.filter((s) => s.ecosystem === 'NVIDIA' && s.formFactor === 'PCIe' && !s.isConsumerGpu),
    nvPcieConsumer: catalog.servers.filter((s) => s.ecosystem === 'NVIDIA' && s.formFactor === 'PCIe' && Boolean(s.isConsumerGpu)),
    dmOam: catalog.servers.filter((s) => s.ecosystem === 'Domestic' && s.formFactor === 'SXM/OAM'),
    dmPcie: catalog.servers.filter((s) => s.ecosystem === 'Domestic' && s.formFactor === 'PCIe'),
  }), [catalog.servers]);

  const handleServerChange = (serverId: string) => {
    const srv = catalog.servers.find((s) => s.id === serverId);
    if (!srv) return;
    const patch: Partial<SolutionInput> = {
      serverId,
      coolingType: srv.cooling,
      rackPowerLimitKw: srv.cooling === 'liquid' ? Math.max(45, input.rackPowerLimitKw) : Math.min(35, Math.max(22, input.rackPowerLimitKw)),
    };
    // Auto align RDMA fabric speed gently if incompatible
    if (srv.ecosystem === 'Domestic' && input.rdmaFabric === 'IB-NDR-400G') {
      patch.rdmaFabric = srv.rdmaNicSpeedGbps >= 400 ? 'RoCE-400G' : 'RoCE-200G';
    } else if (srv.rdmaNicSpeedGbps === 200 && input.rdmaFabric === 'RoCE-400G') {
      patch.rdmaFabric = 'RoCE-200G';
    }
    onUpdate(patch);
  };

  return (
    <aside className="no-print w-full lg:w-[326px] shrink-0 flex flex-col border-r border-slate-200/80 dark:border-slate-700/50 neural-glass overflow-hidden z-10">
      {/* Bidirectional Sizing Mode Switch */}
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
            推演模式（双向实时联动）
          </span>
          <button
            onClick={onOpenCatalog}
            className="text-[10.5px] font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5"
          >
            <Settings2 className="w-3 h-3" />
            自定义模型/机型
          </button>
        </div>
        <div className="grid grid-cols-2 p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-[11.5px] font-medium">
          <button
            onClick={() => onUpdate({ sizingMode: 'forward', manualServerCount: null })}
            className={`py-1.5 px-2 rounded-md transition-all ${
              input.sizingMode === 'forward'
                ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-xs font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            需求 → 推硬件
          </button>
          <button
            onClick={() =>
              onUpdate({
                sizingMode: 'reverse',
                manualServerCount: input.manualServerCount ?? compute.totalGpuServers,
              })
            }
            className={`py-1.5 px-2 rounded-md transition-all ${
              input.sizingMode === 'reverse'
                ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-xs font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            硬件 → 算产能
          </button>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium">
        {[
          { id: 'model' as const, label: '业务模型', icon: Sparkles },
          { id: 'hardware' as const, label: '算力机柜', icon: Cpu },
          { id: 'network' as const, label: '组网存储', icon: Network },
          { id: 'brand' as const, label: '品牌商务', icon: Tag },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex flex-col items-center gap-1 py-2.5 border-b-2 transition-colors ${
                active
                  ? 'border-blue-600 text-blue-700 dark:text-blue-400 bg-blue-50/40 dark:bg-blue-950/20'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Form Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        {tab === 'model' && (
          <>
            {/* Modality Filter Pills */}
            <div className="flex items-center gap-1 flex-wrap">
              {[
                { id: 'all' as const, lbl: '全部', count: modalityCounts.all ?? 0 },
                { id: 'llm' as const, lbl: 'LLM', count: modalityCounts.llm ?? 0 },
                { id: 'embedding' as const, lbl: '向量', count: modalityCounts.embedding ?? 0 },
                { id: 'rerank' as const, lbl: '重排', count: modalityCounts.rerank ?? 0 },
                { id: 'ocr' as const, lbl: 'OCR', count: modalityCounts.ocr ?? 0 },
                { id: 'guard' as const, lbl: '护栏', count: modalityCounts.guard ?? 0 },
                { id: 'video' as const, lbl: '视频', count: modalityCounts.video ?? 0 },
                { id: 'image' as const, lbl: '图像', count: modalityCounts.image ?? 0 },
                { id: 'audio' as const, lbl: 'TTS', count: modalityCounts.audio ?? 0 },
                { id: 'asr' as const, lbl: 'ASR', count: modalityCounts.asr ?? 0 },
                { id: 'omni' as const, lbl: '全模态', count: modalityCounts.omni ?? 0 },
              ].filter((p) => p.id === 'all' || p.count > 0).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setModalityFilter(pill.id)}
                  className={`px-2 py-1 rounded-full text-[10px] font-semibold border transition-all cursor-pointer ${
                    modalityFilter === pill.id
                      ? 'border-rose-500 bg-rose-500 text-white dark:border-amber-400 dark:bg-amber-400/20 dark:text-amber-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                  }`}
                >
                  {pill.lbl} <span className="opacity-70 font-mono">{pill.count}</span>
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  主基准模型（{filteredModels.length} 款）
                </span>
                <button
                  type="button"
                  onClick={() => setMultiPickerOpen(true)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-500/12 hover:bg-indigo-500/20 border border-indigo-500/35 text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-300 transition cursor-pointer"
                >
                  <Layers className="w-3 h-3" />
                  多选 / 管理 ({compute.deployedModels.length})
                </button>
              </div>
              <select
                value={input.modelId}
                onChange={(e) => handleModelChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {[
                  { label: 'DeepSeek V4.1 / V4 最新系列', filter: (m: typeof catalog.models[0]) => m.category === 'DeepSeek' },
                  { label: 'Qwen4 / Qwen3.8 / Qwen3.5 系列', filter: (m: typeof catalog.models[0]) => m.category === 'Qwen' },
                  { label: '专用代码模型 (Code)', filter: (m: typeof catalog.models[0]) => m.category === 'Code' },
                  { label: 'Kimi K3 / GLM-5.3 / MiniMax M3.1', filter: (m: typeof catalog.models[0]) => m.category === 'Kimi' || m.category === 'GLM' || m.category === 'MiniMax' },
                  { label: '混元 Hy4 / MiMo / Mistral 4 / Llama 4 等开源主力', filter: (m: typeof catalog.models[0]) => m.category === 'Llama' || m.category === 'Other' },
                  { label: '向量嵌入 (Embedding)', filter: (m: typeof catalog.models[0]) => m.modality === 'embedding' },
                  { label: '精排重排 (Reranker)', filter: (m: typeof catalog.models[0]) => m.modality === 'rerank' },
                  { label: '文档解析 / OCR', filter: (m: typeof catalog.models[0]) => m.modality === 'ocr' },
                  { label: '内容安全护栏 (Guardrail)', filter: (m: typeof catalog.models[0]) => m.modality === 'guard' },
                  { label: '开源视频生成 Video DiT', filter: (m: typeof catalog.models[0]) => m.category === 'Video' || (!m.category && m.modality === 'video') },
                  { label: '开源图像生成 Image DiT', filter: (m: typeof catalog.models[0]) => m.category === 'Image' || (!m.category && m.modality === 'image') },
                  { label: '全模态 Omni / 视觉理解 VLM', filter: (m: typeof catalog.models[0]) => m.category === 'Omni' || (!m.category && m.modality === 'omni') },
                  { label: '语音合成 TTS', filter: (m: typeof catalog.models[0]) => m.modality === 'audio' },
                  { label: '语音识别 ASR', filter: (m: typeof catalog.models[0]) => m.modality === 'asr' },
                  { label: '自定义模型', filter: (m: typeof catalog.models[0]) => Boolean(m.isCustom) },
                ].map((grp) => {
                  const list = filteredModels.filter(grp.filter);
                  if (list.length === 0) return null;
                  return (
                    <optgroup key={grp.label} label={grp.label}>
                      {list.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.kvType})
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                <span className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${MODALITY_META[activeModality].badgeClass}`}>
                  {compute.workload.modalityLabel}
                </span>
                {selectedModel.releaseTag && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9.5px] font-semibold">
                    {selectedModel.releaseTag}
                  </span>
                )}
                {selectedModel.nativeAudio && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-semibold">
                    原生音画
                  </span>
                )}
                {activeModality === 'llm' && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9.5px] font-mono">
                    {selectedModel.kvType} · {selectedModel.maxContextK >= 1000 ? '1M CTX' : `${selectedModel.maxContextK}K CTX`}
                  </span>
                )}
                {selectedModel.prefillActiveParamsB && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[9.5px] font-mono">
                    {selectedModel.prefillActiveParamsB}B预填充/{selectedModel.activeParamsB}B解码
                  </span>
                )}
              </div>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                {selectedModel.description}
              </p>
            </div>

            <div>
              <span className="font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">量化精度</span>
              <div className="grid grid-cols-4 gap-1.5">
                {(['FP4', 'FP8', 'BF16', 'INT4'] as Precision[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => onUpdate({ precision: p })}
                    className={`py-1.5 rounded-lg border font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                      input.precision === p
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-amber-400/70 dark:bg-amber-500/15 dark:text-amber-200'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* Cluster Orchestration Platform */}
            <label className="block">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-200">推理集群调度平台</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold ${
                    compute.orchestrator.id === 'bare_baseline'
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {compute.orchestrator.id === 'bare_baseline'
                    ? '1.0× 基线'
                    : `吞吐 +${Math.round((compute.orchestrator.decodeThroughputMult - 1) * 100)}%`}
                </span>
              </div>
              <select
                id="select-cluster-orchestrator"
                value={compute.orchestrator.id}
                onChange={(e) => onUpdate({ clusterOrchestrator: e.target.value as ClusterOrchestratorId })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {BUILTIN_ORCHESTRATORS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              <div className="mt-1 text-[10px] font-mono text-emerald-700 dark:text-emerald-300">
                {compute.orchestratorGainSummary}
              </div>
            </label>

            {activeModality === 'video' ? (
              /* === Video DiT Workload Controls === */
              <div className="space-y-3">
                <div>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">视频输出分辨率</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['480P', '720P', '1080P'] as const).map((r) => (
                      <button
                        key={r}
                        onClick={() => onUpdate({ videoResolution: r })}
                        className={`py-1.5 rounded-lg border font-mono text-[11px] font-semibold cursor-pointer ${
                          (input.videoResolution ?? '720P') === r
                            ? 'border-purple-500 bg-purple-500/15 text-purple-700 dark:text-purple-200'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">单条时长 (秒)</span>
                    <select
                      value={input.videoDurationSec ?? 5}
                      onChange={(e) => onUpdate({ videoDurationSec: Number(e.target.value) })}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                    >
                      <option value={5}>5 秒 (标准)</option>
                      <option value={10}>10 秒 (长镜头)</option>
                      <option value={15}>15 秒 (电影级)</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">DiT 去噪步数</span>
                    <select
                      value={input.diffusionSteps ?? selectedModel.defaultSteps ?? 30}
                      onChange={(e) => onUpdate({ diffusionSteps: Number(e.target.value) })}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                    >
                      <option value={20}>20 步 (极速)</option>
                      <option value={25}>25 步 (平衡)</option>
                      <option value={30}>30 步 (标准)</option>
                      <option value={50}>50 步 (影视高质)</option>
                    </select>
                  </label>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">目标并发生成任务</span>
                    <span className="font-mono text-purple-600 dark:text-purple-300 font-semibold">{input.targetConcurrency} 路</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={256}
                    step={4}
                    value={Math.min(256, input.targetConcurrency)}
                    onChange={(e) => onUpdate({ targetConcurrency: Number(e.target.value) })}
                    className="w-full accent-purple-500"
                  />
                </div>
              </div>
            ) : activeModality === 'image' ? (
              /* === Image DiT Workload Controls === */
              <div className="space-y-3">
                <div>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">出图分辨率</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['1K', '2K', '4K'] as const).map((r) => (
                      <button
                        key={r}
                        onClick={() => onUpdate({ imageResolution: r })}
                        className={`py-1.5 rounded-lg border font-mono text-[11px] font-semibold cursor-pointer ${
                          (input.imageResolution ?? '1K') === r
                            ? 'border-pink-500 bg-pink-500/15 text-pink-700 dark:text-pink-200'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block">
                  <div className="flex justify-between">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">采样步数 (NFE)</span>
                    <span className="font-mono text-pink-600 dark:text-pink-300 font-semibold">
                      {input.diffusionSteps ?? selectedModel.defaultSteps ?? 28} 步
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={50}
                    step={2}
                    value={input.diffusionSteps ?? selectedModel.defaultSteps ?? 28}
                    onChange={(e) => onUpdate({ diffusionSteps: Number(e.target.value) })}
                    className="w-full accent-pink-500 mt-1"
                  />
                </label>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">并发出图任务</span>
                    <span className="font-mono text-pink-600 dark:text-pink-300 font-semibold">{input.targetConcurrency} 路</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={256}
                    step={4}
                    value={Math.min(256, input.targetConcurrency)}
                    onChange={(e) => onUpdate({ targetConcurrency: Number(e.target.value) })}
                    className="w-full accent-pink-500"
                  />
                </div>
              </div>
            ) : activeModality === 'audio' ? (
              /* === Audio TTS Workload Controls === */
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">目标并发语音流</span>
                    <span className="font-mono text-teal-600 dark:text-teal-300 font-semibold">{input.targetConcurrency} 路</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={512}
                    step={8}
                    value={Math.min(512, input.targetConcurrency)}
                    onChange={(e) => onUpdate({ targetConcurrency: Number(e.target.value) })}
                    className="w-full accent-teal-500"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  语音 TTS 自动按实时率（RTF）评估单实例并发与日产音频小时数。
                </p>
              </div>
            ) : (
              /* === LLM / Omni Workload Controls === */
              <>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {input.sizingMode === 'forward' ? '目标并发路数' : '参考并发基准'}
                    </span>
                    <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">{input.targetConcurrency}</span>
                  </div>
                  <input
                    type="range"
                    min={16}
                    max={2048}
                    step={16}
                    value={input.targetConcurrency}
                    onChange={(e) => onUpdate({ targetConcurrency: Number(e.target.value) })}
                    className="w-full accent-blue-600"
                  />
                  <div className="flex gap-1.5 mt-1.5">
                    {[64, 128, 256, 512, 1024].map((v) => (
                      <button
                        key={v}
                        onClick={() => onUpdate({ targetConcurrency: v })}
                        className="flex-1 py-1 rounded border border-slate-200 dark:border-slate-700 text-[10px] font-mono text-slate-600 dark:text-slate-400 hover:border-blue-400 hover:text-blue-600"
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">平均输入 (Tokens)</span>
                    <input
                      type="number"
                      step={256}
                      min={128}
                      value={input.avgPromptTokens}
                      onChange={(e) => onUpdate({ avgPromptTokens: Math.max(128, Number(e.target.value) || 2048) })}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">平均输出 (Tokens)</span>
                    <input
                      type="number"
                      step={128}
                      min={64}
                      value={input.avgOutputTokens}
                      onChange={(e) => onUpdate({ avgOutputTokens: Math.max(64, Number(e.target.value) || 512) })}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>
                <div className="flex gap-1.5">
                  {[
                    { lbl: '短对话 2K/512', p: 2048, o: 512 },
                    { lbl: '标准 4K/1K', p: 4096, o: 1024 },
                    { lbl: '长文 16K/2K', p: 16384, o: 2048 },
                  ].map((pre) => (
                    <button
                      key={pre.lbl}
                      onClick={() => onUpdate({ avgPromptTokens: pre.p, avgOutputTokens: pre.o })}
                      className="flex-1 py-1 rounded border border-slate-200 dark:border-slate-700 text-[10px] text-slate-600 dark:text-slate-400 hover:border-blue-400 hover:text-blue-600"
                    >
                      {pre.lbl}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">目标 TTFT (ms)</span>
                    <input
                      type="number"
                      step={100}
                      min={200}
                      value={input.targetTtftMs}
                      onChange={(e) => onUpdate({ targetTtftMs: Math.max(200, Number(e.target.value) || 1200) })}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">目标 TPOT (ms)</span>
                    <input
                      type="number"
                      step={5}
                      min={10}
                      value={input.targetTpotMs}
                      onChange={(e) => onUpdate({ targetTpotMs: Math.max(10, Number(e.target.value) || 35) })}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>
              </>
            )}

            <label className="block">
              <div className="flex justify-between">
                <span className="text-[11px] text-slate-600 dark:text-slate-400">日均有效满载时长</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">{input.dutyCycleHoursPerDay} h/天</span>
              </div>
              <input
                type="range"
                min={4}
                max={24}
                step={1}
                value={input.dutyCycleHoursPerDay}
                onChange={(e) => onUpdate({ dutyCycleHoursPerDay: Number(e.target.value) })}
                className="w-full accent-blue-600 mt-1"
              />
            </label>

            <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">开启 PD 分离架构</span>
                <input
                  type="checkbox"
                  checked={input.enablePdDisagg}
                  onChange={(e) => onUpdate({ enablePdDisagg: e.target.checked })}
                  className="w-4 h-4 accent-blue-600 rounded"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">开启 KV Cache 多级卸载</span>
                <input
                  type="checkbox"
                  checked={input.enableKvOffload}
                  onChange={(e) => onUpdate({ enableKvOffload: e.target.checked })}
                  className="w-4 h-4 accent-blue-600 rounded"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">开启 N+1 高可用冗余</span>
                <input
                  type="checkbox"
                  checked={input.enableHaRedundancy}
                  onChange={(e) => onUpdate({ enableHaRedundancy: e.target.checked })}
                  className="w-4 h-4 accent-blue-600 rounded"
                />
              </label>
            </div>

            {/* === Multi-Model Co-Deployment Card === */}
            <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  同框架多模型混部
                </span>
                <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-mono font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                  {compute.deployedModels.length} 款模型
                </span>
              </div>

              {/* Mode Toggle */}
              {(input.additionalModels?.length ?? 0) > 0 && (
                <div className="grid grid-cols-2 p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-[10.5px] font-medium">
                  {(
                    [
                      { id: 'dedicated_pools' as MultiModelMode, lbl: '独立算力池' },
                      { id: 'shared_colocation' as MultiModelMode, lbl: '分时显存混部' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onUpdate({ multiModelMode: mode.id })}
                      className={`py-1 px-1.5 rounded-md transition-all cursor-pointer ${
                        (input.multiModelMode ?? 'dedicated_pools') === mode.id
                          ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs font-semibold'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {mode.lbl}
                    </button>
                  ))}
                </div>
              )}

              {/* Full-Catalog Multi-Select Actions */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setMultiPickerOpen(true)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold transition cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  从全量模型库多选 ({catalog.models.length} 款)
                </button>
                {(input.additionalModels?.length ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdate({ additionalModels: rebalanceSharesEvenly(input.additionalModels ?? []) })}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:border-indigo-400 text-[10.5px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    title="将所有已选模型均分 GPU 占比"
                  >
                    <Equal className="w-3 h-3" />
                    均分
                  </button>
                )}
              </div>

              {/* Stacked GPU% Allocation Bar & Per-Model Cards */}
              {compute.isMultiModel && (
                <div className="space-y-2">
                  {/* Stacked Bar */}
                  <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
                    {compute.deployedModels.map((dm, idx) => {
                      const barColors = ['#6366f1', '#f59e0b', '#ec4899', '#14b8a6', '#3b82f6', '#a855f7'];
                      return (
                        <div
                          key={dm.entryId}
                          style={{
                            width: `${dm.sharePct}%`,
                            backgroundColor: barColors[idx % barColors.length],
                          }}
                          title={`${dm.model.name.split('(')[0].trim()} · ${dm.sharePct}% (${dm.allocatedGpus}卡)`}
                        />
                      );
                    })}
                  </div>

                  {/* Primary summary badge */}
                  {(() => {
                    const primaryAlloc = compute.deployedModels[0];
                    return (
                      <div className="px-2.5 py-1.5 rounded-lg border border-indigo-200/80 dark:border-indigo-800/70 bg-indigo-50/40 dark:bg-indigo-950/30 flex items-center justify-between text-[10.5px]">
                        <div className="min-w-0">
                          <span className="inline-block w-2 h-2 rounded-full bg-indigo-500 mr-1.5" />
                          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                            主：{primaryAlloc.model.name.split('(')[0].trim()}
                          </span>
                        </div>
                        <span className="font-mono text-indigo-700 dark:text-indigo-300 shrink-0 ml-1">
                          {primaryAlloc.sharePct}% · {primaryAlloc.allocatedGpus}卡
                        </span>
                      </div>
                    );
                  })()}

                  {/* Secondary model cards */}
                  {(input.additionalModels ?? []).map((entry, idx) => {
                    const alloc = compute.deployedModels[idx + 1];
                    const dotColors = ['#f59e0b', '#ec4899', '#14b8a6', '#3b82f6', '#a855f7'];
                    const dotColor = dotColors[idx % dotColors.length];
                    return (
                      <div
                        key={entry.id}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 space-y-1.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: dotColor }}
                          />
                          <select
                            value={entry.modelId}
                            onChange={(e) => {
                              const m = catalog.models.find((item) => item.id === e.target.value);
                              const next = (input.additionalModels ?? []).map((item) =>
                                item.id === entry.id
                                  ? { ...item, modelId: e.target.value, precision: m?.defaultPrecision ?? item.precision }
                                  : item
                              );
                              onUpdate({ additionalModels: next });
                            }}
                            className="flex-1 min-w-0 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-1.5 py-1 text-[10.5px] font-medium text-slate-800 dark:text-slate-100"
                          >
                            {catalog.models.map((m) => (
                              <option key={m.id} value={m.id} className="bg-white dark:bg-slate-900">
                                {m.name.split('(')[0].trim()} ({m.kvType})
                              </option>
                            ))}
                          </select>
                          <select
                            value={entry.precision}
                            onChange={(e) => {
                              const next = (input.additionalModels ?? []).map((item) =>
                                item.id === entry.id ? { ...item, precision: e.target.value as Precision } : item
                              );
                              onUpdate({ additionalModels: next });
                            }}
                            className="w-14 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-1 py-1 font-mono text-[10px] text-slate-700 dark:text-slate-200"
                          >
                            {(['FP4', 'FP8', 'BF16', 'INT4'] as Precision[]).map((p) => (
                              <option key={p} value={p} className="bg-white dark:bg-slate-900">
                                {p}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            title="设为主基准模型"
                            onClick={() => {
                              const rest = (input.additionalModels ?? []).filter((item) => item.id !== entry.id);
                              const demoted: SecondaryModelEntry = {
                                id: `mm-${Date.now()}-lead`,
                                modelId: input.modelId,
                                precision: input.precision,
                                gpuSharePct: entry.gpuSharePct,
                                targetConcurrency: input.targetConcurrency,
                              };
                              onUpdate({
                                modelId: entry.modelId,
                                precision: entry.precision,
                                additionalModels: [demoted, ...rest],
                              });
                            }}
                            className="p-0.5 rounded hover:bg-amber-500/20 text-slate-400 hover:text-amber-500 cursor-pointer"
                          >
                            <Star className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label="移除混部模型"
                            onClick={() => {
                              const next = (input.additionalModels ?? []).filter((item) => item.id !== entry.id);
                              onUpdate({ additionalModels: next });
                            }}
                            className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-bold cursor-pointer"
                            title="移除此混部模型"
                          >
                            ×
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={5}
                            max={60}
                            step={5}
                            value={entry.gpuSharePct}
                            onChange={(e) => {
                              const next = (input.additionalModels ?? []).map((item) =>
                                item.id === entry.id ? { ...item, gpuSharePct: Number(e.target.value) } : item
                              );
                              onUpdate({ additionalModels: next });
                            }}
                            className="flex-1 accent-indigo-500"
                          />
                          <span className="text-[10px] font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {alloc ? `${alloc.sharePct}% · ${alloc.allocatedGpus}卡` : `${entry.gpuSharePct}%`}
                          </span>
                        </div>

                        {alloc && (
                          <div className="flex items-center justify-between text-[9.5px] font-mono">
                            <span className="text-slate-500 dark:text-slate-400 truncate">
                              {alloc.primaryThroughputValue} · {alloc.dailyCapacityValue}
                            </span>
                            <span
                              className={`shrink-0 ml-1 px-1.5 py-0.5 rounded font-bold ${
                                alloc.vramFits
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                              }`}
                            >
                              {alloc.vramFits ? '显存充足' : '显存不足'}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'hardware' && (
          <>
            <label className="block">
              <span className="font-semibold text-slate-700 dark:text-slate-200">算力服务器机型</span>
              <select
                value={input.serverId}
                onChange={(e) => handleServerChange(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <optgroup label="NVIDIA SXM / HGX 旗舰">
                  {groupedServers.nvSxm.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </optgroup>
                <optgroup label="NVIDIA 企业级 PCIe (RTX PRO 6000 / NVL / L40S)">
                  {groupedServers.nvPciePro.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </optgroup>
                <optgroup label="NVIDIA 消费级 PCIe (RTX 5090 / 4090 / 4090 48G)">
                  {groupedServers.nvPcieConsumer.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </optgroup>
                <optgroup label="国产信创 OAM / 超密">
                  {groupedServers.dmOam.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </optgroup>
                <optgroup label="国产信创 PCIe">
                  {groupedServers.dmPcie.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </optgroup>
              </select>
              <div className="mt-1.5 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-[10.5px] text-slate-600 dark:text-slate-300 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold ${selectedServer.formFactor === 'PCIe' ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300' : 'bg-blue-500/20 text-blue-700 dark:text-blue-300'}`}>
                    {selectedServer.formFactor}
                  </span>
                  {selectedServer.supportsNativeFp4 && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-bold">
                      原生 FP4
                    </span>
                  )}
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {selectedServer.hasNvlinkOrHccs ? 'NVLink/HCCS' : `PCIe ${selectedServer.pcieGen ?? 5}.0 P2P`}
                  </span>
                </div>
                <div>{selectedServer.referenceModel}</div>
                <div className="font-mono text-slate-700 dark:text-slate-200">
                  {selectedServer.gpuCount}×{selectedServer.vramPerGpuGB}GB · {selectedServer.unitHeightU}U · 典型 {selectedServer.typicalPowerKw}kW · {selectedServer.cooling === 'liquid' ? '液冷' : '风冷'}
                </div>
              </div>
            </label>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  服务器台数
                  {compute.isServerCountOverridden && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 text-[9.5px]">
                      手动
                    </span>
                  )}
                </span>
                {input.sizingMode === 'forward' && input.manualServerCount !== null && (
                  <button
                    onClick={() => onUpdate({ manualServerCount: null })}
                    className="text-[10px] text-blue-600 dark:text-blue-400 flex items-center gap-0.5 hover:underline"
                  >
                    <RotateCcw className="w-2.5 h-2.5" /> 恢复自动
                  </button>
                )}
              </div>
              <input
                type="number"
                min={1}
                max={256}
                value={input.sizingMode === 'reverse' ? (input.manualServerCount ?? compute.totalGpuServers) : compute.totalGpuServers}
                onChange={(e) => onUpdate({ manualServerCount: Math.max(1, Number(e.target.value) || 1) })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100"
              />
              <div className="flex gap-1.5 mt-1.5">
                {[1, 2, 4, 8, 16, 32].map((n) => (
                  <button
                    key={n}
                    onClick={() => onUpdate({ manualServerCount: n })}
                    className={`flex-1 py-1 rounded border text-[10px] font-mono ${
                      compute.totalGpuServers === n
                        ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {n}台
                  </button>
                ))}
              </div>
            </div>

            {compute.enablePdDisagg && (() => {
              const pdModels = compute.deployedModels.filter((dm) => dm.pdEnabled);
              const totalPdPrefillGpus = pdModels.reduce((s, dm) => s + dm.prefillGpus, 0);
              const totalPdDecodeGpus = pdModels.reduce((s, dm) => s + dm.decodeGpus, 0);
              const defaultRatio = compute.isMultiModel && totalPdPrefillGpus + totalPdDecodeGpus > 0
                ? totalPdPrefillGpus / (totalPdPrefillGpus + totalPdDecodeGpus)
                : compute.prefillServers / Math.max(1, compute.totalGpuServers);
              const activeRatio = input.manualPrefillRatio ?? defaultRatio;
              return (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      Prefill 占比 ({Math.round(activeRatio * 100)}%)
                    </span>
                    {input.manualPrefillRatio !== null && (
                      <button
                        onClick={() => onUpdate({ manualPrefillRatio: null })}
                        className="text-[10px] text-blue-600 hover:underline cursor-pointer"
                      >
                        自动
                      </button>
                    )}
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={0.7}
                    step={0.05}
                    value={activeRatio}
                    onChange={(e) => onUpdate({ manualPrefillRatio: Number(e.target.value) })}
                    className="w-full accent-amber-500"
                  />
                  <div className="text-[10.5px] text-slate-500 font-mono">
                    {compute.isMultiModel
                      ? `LLM池拆分：Prefill ${totalPdPrefillGpus}卡 / Decode ${totalPdDecodeGpus}卡`
                      : `当前拆分：Prefill ${compute.prefillServers}台 / Decode ${compute.decodeServers}台`}
                  </div>
                </div>
              );
            })()}

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="font-semibold text-slate-700 dark:text-slate-200">机柜与制冷规格</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">机柜高度</span>
                  <select
                    value={input.rackHeightU}
                    onChange={(e) => onUpdate({ rackHeightU: Number(e.target.value) as 42 | 48 })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono"
                  >
                    <option value={42}>42U 标准柜</option>
                    <option value={48}>48U 加高柜</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">制冷方式</span>
                  <select
                    value={input.coolingType}
                    onChange={(e) => onUpdate({ coolingType: e.target.value as 'air' | 'liquid' })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value="air">风冷机柜</option>
                    <option value="liquid">液冷机柜</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">单柜限功率 (kW)</span>
                  <input
                    type="number"
                    min={8}
                    max={120}
                    step={2}
                    value={input.rackPowerLimitKw}
                    onChange={(e) => onUpdate({ rackPowerLimitKw: Math.max(8, Number(e.target.value) || 28) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">机房 PUE</span>
                  <input
                    type="number"
                    min={1.05}
                    max={2.2}
                    step={0.05}
                    value={input.pue}
                    onChange={(e) => onUpdate({ pue: Math.max(1.05, Number(e.target.value) || 1.38) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
              </div>
            </div>
          </>
        )}

        {tab === 'network' && (
          <>
            <div className="space-y-2.5">
              <div className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Network className="w-3.5 h-3.5 text-cyan-600" /> 计算平面组网 (RDMA)
              </div>
              <label className="block">
                <span className="text-[11px] text-slate-600 dark:text-slate-400">互联协议与速率</span>
                <select
                  value={input.rdmaFabric}
                  onChange={(e) => onUpdate({ rdmaFabric: e.target.value as RdmaFabric })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                >
                  <option value="IB-NDR-400G">InfiniBand NDR 400G</option>
                  <option value="RoCE-400G">RoCEv2 400G 无损以太</option>
                  <option value="RoCE-200G">RoCEv2 200G 无损以太</option>
                  <option value="none">不启用跨机 RDMA</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-600 dark:text-slate-400">拓扑形态</span>
                <select
                  value={input.topology}
                  onChange={(e) => onUpdate({ topology: e.target.value as SolutionInput['topology'] })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                >
                  <option value="rail_optimized">Rail-Optimized (大模型推荐)</option>
                  <option value="spine_leaf">标准 Spine-Leaf Fat-Tree</option>
                  <option value="single_leaf">单层 Leaf 汇聚 (小集群)</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-600 dark:text-slate-400">Leaf↔Spine 收敛比</span>
                <select
                  value={input.oversubscription}
                  onChange={(e) => onUpdate({ oversubscription: Number(e.target.value) as 1 | 2 | 3 })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                >
                  <option value={1}>1:1 无阻塞 (推荐)</option>
                  <option value={2}>1:2 轻度收敛</option>
                  <option value={3}>1:3 经济收敛</option>
                </select>
              </label>
              <label className="flex items-center justify-between cursor-pointer pt-1">
                <span className="text-slate-700 dark:text-slate-200">独立高速存储网络平面</span>
                <input
                  type="checkbox"
                  checked={input.enableDedicatedStoragePlane}
                  onChange={(e) => onUpdate({ enableDedicatedStoragePlane: e.target.checked })}
                  className="w-4 h-4 accent-blue-600"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">独立带外管理网 (OOB)</span>
                <input
                  type="checkbox"
                  checked={input.enableOobPlane}
                  onChange={(e) => onUpdate({ enableOobPlane: e.target.checked })}
                  className="w-4 h-4 accent-blue-600"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Network className="w-3.5 h-3.5 text-rose-500" /> 安全边界 / Token 网关 / 堡垒机
                </span>
                <span className="text-[10px] font-mono text-rose-600 dark:text-rose-300">
                  {solution.network.security.tokenGatewayCount +
                    solution.network.security.firewallCount +
                    solution.network.security.bastionCount +
                    solution.network.security.nmsNodeCount}{' '}
                  台
                </span>
              </div>
              <label className="block">
                <span className="text-[11px] text-slate-600 dark:text-slate-400">内外网安全边界模式</span>
                <select
                  value={solution.network.security.boundaryMode}
                  onChange={(e) => {
                    const mode = e.target.value as NetworkBoundaryMode;
                    onUpdate({
                      networkBoundaryMode: mode,
                      enablePerimeterFirewall: mode !== 'intranet_only',
                      enableBastionHost: mode === 'air_gapped' ? true : input.enableBastionHost ?? true,
                    });
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                >
                  <option value="dmz_hybrid">内外网混合 (DMZ 隔离 · 推荐)</option>
                  <option value="intranet_only">纯内网私有化 (无公网暴露)</option>
                  <option value="air_gapped">物理气隙 / 信创等保三级专网</option>
                </select>
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">独立 Token 网关节点 (HA)</span>
                <input
                  type="checkbox"
                  checked={solution.network.security.tokenGatewayCount > 0}
                  onChange={(e) => onUpdate({ enableTokenGatewayHa: e.target.checked })}
                  className="w-4 h-4 accent-rose-500"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">边界防火墙 NGFW / WAF</span>
                <input
                  type="checkbox"
                  checked={solution.network.security.firewallCount > 0}
                  onChange={(e) => onUpdate({ enablePerimeterFirewall: e.target.checked })}
                  className="w-4 h-4 accent-rose-500"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">运维安全审计堡垒机 (Bastion)</span>
                <input
                  type="checkbox"
                  checked={solution.network.security.bastionCount > 0}
                  onChange={(e) => onUpdate({ enableBastionHost: e.target.checked })}
                  className="w-4 h-4 accent-rose-500"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">独立网管监控节点 (NMS / UFM)</span>
                <input
                  type="checkbox"
                  checked={solution.network.security.nmsNodeCount > 0}
                  onChange={(e) => onUpdate({ enableNetworkMgmtNode: e.target.checked })}
                  className="w-4 h-4 accent-rose-500"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-indigo-600" /> 分级存储规划
              </div>
              <label className="block">
                <span className="text-[11px] text-slate-600 dark:text-slate-400">L3 共享存储节点类型</span>
                <select
                  value={input.storageId}
                  onChange={(e) => onUpdate({ storageId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                >
                  {catalog.storages.filter((s) => s.tier !== 'hybrid_archive').map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">模型版本数</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={input.modelVersionsCount}
                    onChange={(e) => onUpdate({ modelVersionsCount: Math.max(1, Number(e.target.value) || 2) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">KV卸载池 (TB)</span>
                  <input
                    type="number"
                    min={0}
                    step={8}
                    value={input.kvOffloadCapacityTB}
                    onChange={(e) => onUpdate({ kvOffloadCapacityTB: Math.max(0, Number(e.target.value) || 0) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <div className="flex justify-between">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">并行节点数</span>
                    {input.manualStorageNodes !== null && (
                      <button
                        onClick={() => onUpdate({ manualStorageNodes: null })}
                        className="text-[9.5px] text-blue-600"
                      >
                        自动
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={32}
                    value={input.manualStorageNodes ?? solution.storage.parallelNodes}
                    onChange={(e) => onUpdate({ manualStorageNodes: Math.max(0, Number(e.target.value) || 0) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">归档节点数</span>
                  <input
                    type="number"
                    min={0}
                    max={16}
                    value={input.archiveNodes}
                    onChange={(e) => onUpdate({ archiveNodes: Math.max(0, Number(e.target.value) || 0) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-[11px] text-slate-600 dark:text-slate-400">审计日志保留天数</span>
                <input
                  type="number"
                  min={7}
                  max={1095}
                  value={input.auditRetentionDays}
                  onChange={(e) => onUpdate({ auditRetentionDays: Math.max(7, Number(e.target.value) || 90) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                />
              </label>
            </div>
          </>
        )}

        {tab === 'brand' && (
          <div className="space-y-3">
            <label className="block">
              <span className="font-semibold text-slate-700 dark:text-slate-200">方案名称（列表显示）</span>
              <input
                type="text"
                value={input.name}
                onChange={(e) => onUpdate({ name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-700 dark:text-slate-200">客户名称（带入图纸/PPTX）</span>
              <input
                type="text"
                value={input.customerName}
                onChange={(e) => onUpdate({ customerName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-700 dark:text-slate-200">汇报标题（图纸顶部主标题）</span>
              <input
                type="text"
                value={input.projectTitle}
                onChange={(e) => onUpdate({ projectTitle: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-700 dark:text-slate-200">我方品牌标识（角标水印）</span>
              <input
                type="text"
                value={input.brandName}
                onChange={(e) => onUpdate({ brandName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-700 dark:text-slate-200">方案备注</span>
              <textarea
                rows={4}
                value={input.notes}
                onChange={(e) => onUpdate({ notes: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs resize-none"
              />
            </label>
          </div>
        )}
      </div>

      {/* Full-Catalog Multi-Model Picker Modal (portaled to document.body to escape sidebar containing block) */}
      {multiPickerOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
            onClick={() => setMultiPickerOpen(false)}
          >
            <div
              className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-indigo-500" />
                    集群部署模型库 · 全量多选（{catalog.models.length} 款）
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    支持同时部署多款主力 LLM 与配套 Embedding / Rerank / OCR / 安全护栏 / 视频 / 图像 / 语音模型
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMultiPickerOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 overflow-y-auto flex-1">
                <ModelMultiPicker
                  models={catalog.models}
                  primaryModelId={input.modelId}
                  primaryPrecision={input.precision}
                  additionalModels={input.additionalModels ?? []}
                  onChange={onUpdate}
                  compact
                />
              </div>
              <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/50">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  点击模型卡片即可即时加入或移除；更改已实时同步至架构图与算力估算。
                </span>
                <button
                  type="button"
                  onClick={() => setMultiPickerOpen(false)}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                >
                  完成
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </aside>
  );
});
