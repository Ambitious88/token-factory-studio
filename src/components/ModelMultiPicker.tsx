import React, { useMemo, useState } from 'react';
import {
  Check,
  Database,
  Equal,
  Film,
  Image as ImageIcon,
  Layers,
  ListFilter,
  MessageSquareCode,
  Mic,
  Radio,
  ScanText,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { PRECISION_BYTES } from '../data/catalog';
import type { ModelModality, ModelSpec, Precision, SecondaryModelEntry, SolutionInput } from '../types';
import { PrismSplitAllocator } from './ui/PrismSplitAllocator';

export type PickerTabId = 'all' | ModelModality | 'custom';

export interface ModelMultiPickerProps {
  models: ModelSpec[];
  primaryModelId: string;
  primaryPrecision: Precision;
  additionalModels: SecondaryModelEntry[];
  onChange: (patch: Partial<SolutionInput>) => void;
  defaultTab?: PickerTabId;
  recommendedIds?: string[];
  compact?: boolean;
}

export const MODALITY_META: Record<
  ModelModality,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    dotColor: string;
    defaultConcurrency: number;
    defaultWeightPct: number;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  llm: {
    label: '大语言 LLM',
    shortLabel: 'LLM',
    badgeClass: 'bg-blue-500/12 text-blue-600 dark:text-blue-300 border-blue-500/25',
    dotColor: '#3b82f6',
    defaultConcurrency: 128,
    defaultWeightPct: 35,
    icon: MessageSquareCode,
  },
  omni: {
    label: '全模态 Omni',
    shortLabel: '全模态',
    badgeClass: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 border-indigo-500/25',
    dotColor: '#818cf8',
    defaultConcurrency: 64,
    defaultWeightPct: 25,
    icon: Sparkles,
  },
  embedding: {
    label: '向量 Embedding',
    shortLabel: '向量',
    badgeClass: 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/25',
    dotColor: '#06b6d4',
    defaultConcurrency: 256,
    defaultWeightPct: 10,
    icon: Database,
  },
  rerank: {
    label: '重排 Rerank',
    shortLabel: '重排',
    badgeClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
    dotColor: '#8b5cf6',
    defaultConcurrency: 256,
    defaultWeightPct: 10,
    icon: ListFilter,
  },
  ocr: {
    label: '文档 OCR',
    shortLabel: 'OCR',
    badgeClass: 'bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/25',
    dotColor: '#f97316',
    defaultConcurrency: 64,
    defaultWeightPct: 15,
    icon: ScanText,
  },
  guard: {
    label: '安全护栏',
    shortLabel: '护栏',
    badgeClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
    dotColor: '#f43f5e',
    defaultConcurrency: 256,
    defaultWeightPct: 10,
    icon: ShieldAlert,
  },
  video: {
    label: '视频 DiT',
    shortLabel: '视频',
    badgeClass: 'bg-purple-500/12 text-purple-700 dark:text-purple-300 border-purple-500/25',
    dotColor: '#a855f7',
    defaultConcurrency: 16,
    defaultWeightPct: 30,
    icon: Film,
  },
  image: {
    label: '图像 DiT',
    shortLabel: '图像',
    badgeClass: 'bg-pink-500/12 text-pink-700 dark:text-pink-300 border-pink-500/25',
    dotColor: '#ec4899',
    defaultConcurrency: 32,
    defaultWeightPct: 20,
    icon: ImageIcon,
  },
  audio: {
    label: '语音 TTS',
    shortLabel: 'TTS',
    badgeClass: 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25',
    dotColor: '#14b8a6',
    defaultConcurrency: 64,
    defaultWeightPct: 10,
    icon: Mic,
  },
  asr: {
    label: '语音识别 ASR',
    shortLabel: 'ASR',
    badgeClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
    dotColor: '#0ea5e9',
    defaultConcurrency: 64,
    defaultWeightPct: 10,
    icon: Radio,
  },
};

export const MODALITY_ORDER: ModelModality[] = [
  'llm',
  'embedding',
  'rerank',
  'ocr',
  'guard',
  'video',
  'image',
  'audio',
  'asr',
  'omni',
];

function getModality(m: ModelSpec): ModelModality {
  return m.modality ?? 'llm';
}

export function estimateModelWeightGB(m: ModelSpec, precision?: Precision): number {
  const prec = precision ?? m.defaultPrecision;
  const bpp = PRECISION_BYTES[prec];
  const extra = m.baseVramExtraGB ?? 0;
  return Math.round((m.totalParamsB * bpp * 1.07 + extra) * 10) / 10;
}

const PRISM_BEAM_PALETTE = [
  '#f59e0b',
  '#3b82f6',
  '#10b981',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#f97316',
  '#6366f1',
  '#14b8a6',
  '#e11d48',
  '#84cc16',
  '#0ea5e9',
];

export function rebalanceSharesEvenly(
  additionalModels: SecondaryModelEntry[]
): SecondaryModelEntry[] {
  const count = additionalModels.length + 1;
  if (count <= 1) return [];
  const floorMin = Math.max(1, Math.min(5, Math.floor(100 / count)));
  const base = Math.max(floorMin, Math.floor(100 / count));
  return additionalModels.map((entry, idx) => ({
    ...entry,
    gpuSharePct: idx === additionalModels.length - 1 ? Math.max(floorMin, Math.min(80, base)) : base,
  }));
}

export const ModelMultiPicker: React.FC<ModelMultiPickerProps> = React.memo(({
  models,
  primaryModelId,
  primaryPrecision,
  additionalModels,
  onChange,
  defaultTab = 'all',
  recommendedIds = [],
  compact = false,
}) => {
  const [activeTab, setActiveTab] = useState<PickerTabId>(defaultTab);
  const [query, setQuery] = useState('');

  React.useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  const modelMap = useMemo(() => {
    const map = new Map<string, ModelSpec>();
    models.forEach((m) => map.set(m.id, m));
    return map;
  }, [models]);

  const selectedIds = useMemo(() => {
    const set = new Set<string>([primaryModelId]);
    additionalModels.forEach((e) => set.add(e.modelId));
    return set;
  }, [primaryModelId, additionalModels]);

  const tabCounts = useMemo(() => {
    const counts: Record<PickerTabId, number> = {
      all: models.length,
      llm: 0,
      omni: 0,
      embedding: 0,
      rerank: 0,
      ocr: 0,
      guard: 0,
      video: 0,
      image: 0,
      audio: 0,
      asr: 0,
      custom: 0,
    };
    for (const m of models) {
      counts[getModality(m)] += 1;
      if (m.isCustom) counts.custom += 1;
    }
    return counts;
  }, [models]);

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models.filter((m) => {
      if (activeTab === 'custom' && !m.isCustom) return false;
      if (activeTab !== 'all' && activeTab !== 'custom' && getModality(m) !== activeTab) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.vendor.toLowerCase().includes(q) ||
        (m.category ?? '').toLowerCase().includes(q) ||
        (m.releaseTag ?? '').toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        MODALITY_META[getModality(m)].label.toLowerCase().includes(q)
      );
    });
  }, [models, activeTab, query]);

  const recommendedModels = useMemo(
    () => recommendedIds.map((id) => modelMap.get(id)).filter((m): m is ModelSpec => Boolean(m)),
    [recommendedIds, modelMap]
  );

  const primaryModel = modelMap.get(primaryModelId);

  const handleToggleModel = (model: ModelSpec) => {
    const isPrimary = model.id === primaryModelId;
    const existingIdx = additionalModels.findIndex((e) => e.modelId === model.id);

    if (isPrimary) {
      if (additionalModels.length === 0) return; // keep at least 1 model selected
      const [promoted, ...rest] = additionalModels;
      const promotedModel = modelMap.get(promoted.modelId);
      const nextRest =
        rest.length === 0 ? [] : rebalanceSharesEvenly(rest);
      onChange({
        modelId: promoted.modelId,
        precision: promoted.precision ?? promotedModel?.defaultPrecision ?? 'FP8',
        additionalModels: nextRest,
        multiModelMode: nextRest.length > 0 ? 'dedicated_pools' : 'dedicated_pools',
      });
      return;
    }

    if (existingIdx >= 0) {
      const nextAdditional = additionalModels.filter((_, idx) => idx !== existingIdx);
      onChange({
        additionalModels: nextAdditional,
      });
      return;
    }

    // Add new model
    const mod = getModality(model);
    const meta = MODALITY_META[mod];
    const currentSecondarySum = additionalModels.reduce((s, e) => s + e.gpuSharePct, 0);
    const isLightweight =
      mod === 'embedding' || mod === 'rerank' || mod === 'guard' || mod === 'asr' || mod === 'audio';
    const preferredShare = isLightweight ? meta.defaultWeightPct : Math.min(meta.defaultWeightPct, 30);

    let nextAdditional: SecondaryModelEntry[];
    const newEntry: SecondaryModelEntry = {
      id: `mm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      modelId: model.id,
      precision: model.defaultPrecision,
      gpuSharePct: preferredShare,
      targetConcurrency: meta.defaultConcurrency,
    };

    if (currentSecondarySum + preferredShare <= 80) {
      nextAdditional = [...additionalModels, newEntry];
    } else {
      nextAdditional = rebalanceSharesEvenly([...additionalModels, newEntry]);
    }

    onChange({
      additionalModels: nextAdditional,
      multiModelMode: 'dedicated_pools',
    });
  };

  const handlePromoteToPrimary = (entry: SecondaryModelEntry) => {
    const oldPrimaryModel = modelMap.get(primaryModelId);
    const promotedModel = modelMap.get(entry.modelId);
    const rest = additionalModels.filter((e) => e.id !== entry.id);
    const demotedEntry: SecondaryModelEntry = {
      id: `mm-${Date.now()}-lead`,
      modelId: primaryModelId,
      precision: primaryPrecision,
      gpuSharePct: entry.gpuSharePct,
      targetConcurrency: MODALITY_META[oldPrimaryModel ? getModality(oldPrimaryModel) : 'llm'].defaultConcurrency,
    };
    onChange({
      modelId: entry.modelId,
      precision: entry.precision ?? promotedModel?.defaultPrecision ?? 'FP8',
      additionalModels: [demotedEntry, ...rest],
    });
  };

  const handleEvenSplit = () => {
    if (additionalModels.length === 0) return;
    onChange({ additionalModels: rebalanceSharesEvenly(additionalModels) });
  };

  const activeEntries = useMemo(() => {
    const list: {
      key: string;
      modelId: string;
      model: ModelSpec | undefined;
      isPrimary: boolean;
      entry?: SecondaryModelEntry;
      precision: Precision;
      sharePct?: number;
    }[] = [
      {
        key: `primary-${primaryModelId}`,
        modelId: primaryModelId,
        model: primaryModel,
        isPrimary: true,
        precision: primaryPrecision,
      },
    ];
    additionalModels.forEach((e) => {
      list.push({
        key: e.id,
        modelId: e.modelId,
        model: modelMap.get(e.modelId),
        isPrimary: false,
        entry: e,
        precision: e.precision,
        sharePct: e.gpuSharePct,
      });
    });
    return list;
  }, [primaryModelId, primaryModel, primaryPrecision, additionalModels, modelMap]);

  const secondarySum = additionalModels.reduce((s, e) => s + e.gpuSharePct, 0);
  const minPrimaryFloor = Math.max(1, Math.min(5, Math.floor(100 / Math.max(1, activeEntries.length))));
  const primaryShare = Math.max(minPrimaryFloor, 100 - secondarySum);

  return (
    <div className="space-y-3">
      {/* Selected models bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-900/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Layers className="w-3.5 h-3.5 text-amber-500" />
            <span>已选部署模型</span>
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono text-[10px]">
              {activeEntries.length} 款
            </span>
            {activeEntries.length >= 2 && (
              <span className="text-[10px] font-normal text-emerald-600 dark:text-emerald-400">
                已自动开启多模型独立池混部
              </span>
            )}
          </div>
          {activeEntries.length >= 2 && (
            <button
              type="button"
              onClick={handleEvenSplit}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:border-amber-500/60 text-[10px] font-medium text-slate-700 dark:text-slate-200 transition cursor-pointer"
            >
              <Equal className="w-3 h-3" />
              均分算力占比
            </button>
          )}
        </div>

        {/* Optical Prism Beam Split Allocator (supports ALL co-deployed models without cap) */}
        {activeEntries.length >= 2 && (
          <div className="mb-2.5">
            <PrismSplitAllocator
              id="prism-model-gpu-split"
              title="多模型算力池棱镜分光分配器"
              inputLabel="100% 集群卡数"
              items={activeEntries.map((item, idx) => {
                const m = item.model;
                const mod = m ? getModality(m) : 'llm';
                const meta = MODALITY_META[mod];
                const shortName = (m?.name ?? item.modelId).split('(')[0].trim();
                const share = item.isPrimary ? primaryShare : item.sharePct ?? 10;
                return {
                  id: item.key,
                  label: shortName,
                  sharePct: share,
                  color: item.isPrimary
                    ? '#f59e0b'
                    : PRISM_BEAM_PALETTE[idx % PRISM_BEAM_PALETTE.length],
                  sublabel: item.isPrimary ? '主基准' : meta.shortLabel,
                };
              })}
              onChangeShares={(nextShares) => {
                const updatedAdditional = additionalModels.map((entry, idx) => {
                  const beamVal = nextShares[idx + 1];
                  return beamVal !== undefined ? { ...entry, gpuSharePct: beamVal } : entry;
                });
                onChange({ additionalModels: updatedAdditional });
              }}
            />
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {activeEntries.map((item) => {
            const m = item.model;
            const mod = m ? getModality(m) : 'llm';
            const meta = MODALITY_META[mod];
            const shortName = (m?.name ?? item.modelId).split('(')[0].trim();
            const shareDisplay = item.isPrimary ? primaryShare : item.sharePct ?? 0;
            return (
              <div
                key={item.key}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] transition ${
                  item.isPrimary
                    ? 'bg-amber-500/12 border-amber-500/45 text-amber-800 dark:text-amber-200'
                    : 'bg-white dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: meta.dotColor }}
                />
                <span className="font-semibold max-w-[140px] truncate">{shortName}</span>
                <span className="text-[9.5px] opacity-75 font-mono">
                  {meta.shortLabel} · {item.precision}
                  {activeEntries.length >= 2 ? ` · ${shareDisplay}%` : ''}
                </span>
                {item.isPrimary ? (
                  <span className="px-1 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[9px] font-bold">
                    主基准
                  </span>
                ) : (
                  <button
                    type="button"
                    title="设为主基准模型"
                    onClick={() => item.entry && handlePromoteToPrimary(item.entry)}
                    className="p-0.5 rounded hover:bg-amber-500/20 text-slate-400 hover:text-amber-500 transition cursor-pointer"
                  >
                    <Star className="w-3 h-3" />
                  </button>
                )}
                {activeEntries.length > 1 && (
                  <button
                    type="button"
                    title="移除该模型"
                    onClick={() => m && handleToggleModel(m)}
                    className="p-0.5 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Optional quick-pick recommended strip */}
      {recommendedModels.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
            场景高频推荐：
          </span>
          {recommendedModels.map((m) => {
            const isSelected = selectedIds.has(m.id);
            const shortName = m.name.split('(')[0].trim();
            return (
              <button
                key={`rec-${m.id}`}
                type="button"
                onClick={() => handleToggleModel(m)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                  isSelected
                    ? 'bg-amber-500 text-slate-950 border-amber-500 font-semibold'
                    : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400'
                }`}
              >
                {isSelected && <Check className="w-3 h-3" />}
                <span>{shortName}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Search + Modality Tabs */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索模型名称、厂商、参数规模或能力（如 DeepSeek、BGE、Rerank、OCR、Guard、Whisper、MiniMax）..."
            className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
              activeTab === 'all'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-400'
            }`}
          >
            全部 <span className="opacity-70 font-mono">{tabCounts.all}</span>
          </button>
          {MODALITY_ORDER.map((mod) => {
            const count = tabCounts[mod];
            if (count === 0) return null;
            const meta = MODALITY_META[mod];
            const active = activeTab === mod;
            return (
              <button
                key={mod}
                type="button"
                onClick={() => setActiveTab(mod)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                    : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-400'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: active ? 'currentColor' : meta.dotColor }}
                />
                <span>{meta.label}</span>
                <span className="opacity-70 font-mono">{count}</span>
              </button>
            );
          })}
          {tabCounts.custom > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('custom')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                activeTab === 'custom'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                  : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-400'
              }`}
            >
              自定义 <span className="opacity-70 font-mono">{tabCounts.custom}</span>
            </button>
          )}
        </div>
      </div>

      {/* Model Card Grid */}
      <div
        className={`grid gap-2 overflow-y-auto pr-1 ${
          compact
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-h-[380px]'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-h-[320px]'
        }`}
      >
        {filteredModels.map((m) => {
          const mod = getModality(m);
          const meta = MODALITY_META[mod];
          const isPrimary = m.id === primaryModelId;
          const isSelected = selectedIds.has(m.id);
          const shortName = m.name.split('(')[0].trim();
          const estVram = estimateModelWeightGB(m);

          return (
            <button
              key={m.id}
              type="button"
              onClick={() => handleToggleModel(m)}
              className={`cv-auto group text-left rounded-xl border p-2.5 transition cursor-pointer flex flex-col justify-between gap-1.5 ${
                isPrimary
                  ? 'bg-amber-500/10 border-amber-500/60 ring-1 ring-amber-500/40'
                  : isSelected
                  ? 'bg-blue-500/8 border-blue-500/50 ring-1 ring-blue-500/30'
                  : 'bg-white dark:bg-slate-900/55 border-slate-200 dark:border-slate-700/80 hover:border-amber-400/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1 mb-1">
                    <span className={`px-1.5 py-0.2 rounded border text-[9.5px] font-semibold ${meta.badgeClass}`}>
                      {meta.shortLabel}
                    </span>
                    {m.releaseTag && (
                      <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9.5px]">
                        {m.releaseTag}
                      </span>
                    )}
                    {isPrimary && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[9.5px] font-bold">
                        主基准
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {shortName}
                  </div>
                </div>
                <div
                  className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition ${
                    isSelected
                      ? isPrimary
                        ? 'bg-amber-500 border-amber-500 text-slate-950'
                        : 'bg-blue-500 border-blue-500 text-white'
                      : 'border-slate-300 dark:border-slate-600 bg-transparent group-hover:border-amber-400'
                  }`}
                >
                  {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                </div>
              </div>

              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 line-clamp-1">
                {m.description}
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-100 dark:border-slate-800">
                <span>
                  {m.vendor} · {m.totalParamsB}B
                </span>
                <span>
                  {m.defaultPrecision} · ~{estVram}GB
                </span>
              </div>
            </button>
          );
        })}
        {filteredModels.length === 0 && (
          <div className="col-span-full py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            没有找到匹配的模型，试试更换关键词或切换到「全部」分类。
          </div>
        )}
      </div>
    </div>
  );
});
