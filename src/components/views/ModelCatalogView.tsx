import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Compass,
  Cpu,
  Download,
  Layers,
  LayoutGrid,
  List,
  Lock,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { CLOSED_SOURCE_MODELS } from '../../data/closedSourceModels';
import type { ModelModality, ModelSpec, Precision, SecondaryModelEntry, ServerSpec, SolutionInput } from '../../types';
import { buildCatalogExportJson, getModelProfile } from '../../utils/modelInsights';
import { fetchCatalogPatch, loadUpdateSettings, parseCatalogPatchJson, saveUpdateSettings } from '../../utils/updater';
import {
  estimateModelWeightGB,
  MODALITY_META,
  MODALITY_ORDER,
  rebalanceSharesEvenly,
  type PickerTabId,
} from '../ModelMultiPicker';
import { findSimilarModelSuggestions } from '../../utils/uiMicroMath';

interface ModelCatalogViewProps {
  models: ModelSpec[];
  servers: ServerSpec[];
  primaryModelId: string;
  primaryPrecision: Precision;
  additionalModels: SecondaryModelEntry[];
  onUpdateSolution: (patch: Partial<SolutionInput>) => void;
  onNavigateToDesign: (mode: 'wizard' | 'pro') => void;
  onNavigateToTokenRelay?: () => void;
  externalSelectedModelId?: string | null;
  onConsumeExternalModel?: () => void;
  onOpenCustomCatalogModal: () => void;
  onImportCatalogPatch: (
    models: ModelSpec[],
    servers: ServerSpec[]
  ) => { addedModels: number; updatedModels: number; addedServers: number; updatedServers: number };
}

function getModality(m: ModelSpec): ModelModality {
  return m.modality ?? 'llm';
}

export const ModelCatalogView: React.FC<ModelCatalogViewProps> = React.memo(({
  models,
  servers,
  primaryModelId,
  additionalModels,
  onUpdateSolution,
  onNavigateToDesign,
  onNavigateToTokenRelay,
  externalSelectedModelId,
  onConsumeExternalModel,
  onOpenCustomCatalogModal,
  onImportCatalogPatch,
}) => {
  const [activeTab, setActiveTab] = useState<PickerTabId>('all');
  const [accessFilter, setAccessFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [vendorFilter, setVendorFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [viewFormation, setViewFormation] = useState<'grid' | 'table'>('grid');

  useEffect(() => {
    if (externalSelectedModelId) {
      setSelectedModelId(externalSelectedModelId);
      onConsumeExternalModel?.();
    }
  }, [externalSelectedModelId, onConsumeExternalModel]);
  const [hoverPreview, setHoverPreview] = useState<
    | { kind: 'access'; value: 'all' | 'open' | 'closed' }
    | { kind: 'tab'; value: PickerTabId }
    | null
  >(null);

  // Sync / scheduled auto-update settings
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncSettings, setSyncSettings] = useState(() => loadUpdateSettings());
  const [patchUrl, setPatchUrl] = useState(() => loadUpdateSettings().catalogSyncUrl);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Merge open-source deployable models + closed-source API-only encyclopedia models (dedup by id)
  const allDisplayModels = useMemo(() => {
    const map = new Map<string, ModelSpec>();
    for (const m of CLOSED_SOURCE_MODELS) map.set(m.id, m);
    for (const m of models) map.set(m.id, m);
    return Array.from(map.values());
  }, [models]);

  const modelMap = useMemo(() => {
    const map = new Map<string, ModelSpec>();
    allDisplayModels.forEach((m) => map.set(m.id, m));
    return map;
  }, [allDisplayModels]);

  const { profileMap, vramMap } = useMemo(() => {
    const pMap = new Map<string, ReturnType<typeof getModelProfile>>();
    const vMap = new Map<string, number>();
    for (const m of allDisplayModels) {
      pMap.set(m.id, getModelProfile(m));
      vMap.set(m.id, estimateModelWeightGB(m));
    }
    return { profileMap: pMap, vramMap: vMap };
  }, [allDisplayModels]);

  const selectedIds = useMemo(() => {
    const set = new Set<string>([primaryModelId]);
    additionalModels.forEach((e) => set.add(e.modelId));
    return set;
  }, [primaryModelId, additionalModels]);

  const vendors = useMemo(() => {
    const set = new Set<string>();
    allDisplayModels.forEach((m) => set.add(m.vendor));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allDisplayModels]);

  const accessCounts = useMemo(() => {
    let closed = 0;
    allDisplayModels.forEach((m) => {
      if (m.isClosedSource) closed += 1;
    });
    return {
      all: allDisplayModels.length,
      open: allDisplayModels.length - closed,
      closed,
    };
  }, [allDisplayModels]);

  const tabCounts = useMemo(() => {
    const counts: Record<PickerTabId, number> = {
      all: allDisplayModels.length,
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
    allDisplayModels.forEach((m) => {
      counts[getModality(m)] += 1;
      if (m.isCustom) counts.custom += 1;
    });
    return counts;
  }, [allDisplayModels]);

  const matchesQuery = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (m: ModelSpec): boolean => {
      if (!q) return true;
      const profile = profileMap.get(m.id) ?? getModelProfile(m);
      return (
        m.name.toLowerCase().includes(q) ||
        m.vendor.toLowerCase().includes(q) ||
        (m.category ?? '').toLowerCase().includes(q) ||
        (m.releaseTag ?? '').toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        profile.scenarios.some((s) => s.toLowerCase().includes(q)) ||
        profile.modalityLabel.toLowerCase().includes(q)
      );
    };
  }, [profileMap, query]);

  const contextualAccessCounts = useMemo(() => {
    let all = 0;
    let open = 0;
    let closed = 0;
    for (const m of allDisplayModels) {
      if (activeTab === 'custom' && !m.isCustom) continue;
      if (activeTab !== 'all' && activeTab !== 'custom' && getModality(m) !== activeTab) continue;
      if (vendorFilter !== 'all' && m.vendor !== vendorFilter) continue;
      if (!matchesQuery(m)) continue;
      all += 1;
      if (m.isClosedSource) closed += 1;
      else open += 1;
    }
    return { all, open, closed };
  }, [allDisplayModels, activeTab, vendorFilter, matchesQuery]);

  const contextualTabCounts = useMemo(() => {
    const counts: Record<PickerTabId, number> = {
      all: 0,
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
    for (const m of allDisplayModels) {
      if (accessFilter === 'open' && m.isClosedSource) continue;
      if (accessFilter === 'closed' && !m.isClosedSource) continue;
      if (vendorFilter !== 'all' && m.vendor !== vendorFilter) continue;
      if (!matchesQuery(m)) continue;
      counts.all += 1;
      counts[getModality(m)] += 1;
      if (m.isCustom) counts.custom += 1;
    }
    return counts;
  }, [allDisplayModels, accessFilter, vendorFilter, matchesQuery]);

  const filteredModels = useMemo(() => {
    return allDisplayModels.filter((m) => {
      if (accessFilter === 'open' && m.isClosedSource) return false;
      if (accessFilter === 'closed' && !m.isClosedSource) return false;
      if (activeTab === 'custom' && !m.isCustom) return false;
      if (activeTab !== 'all' && activeTab !== 'custom' && getModality(m) !== activeTab) return false;
      if (vendorFilter !== 'all' && m.vendor !== vendorFilter) return false;
      return matchesQuery(m);
    });
  }, [allDisplayModels, accessFilter, activeTab, vendorFilter, matchesQuery]);

  const recoveryInfo = useMemo(() => {
    if (filteredModels.length > 0) return null;
    const withoutAccess = accessFilter !== 'all'
      ? allDisplayModels.filter((m) => {
          if (activeTab === 'custom' && !m.isCustom) return false;
          if (activeTab !== 'all' && activeTab !== 'custom' && getModality(m) !== activeTab) return false;
          if (vendorFilter !== 'all' && m.vendor !== vendorFilter) return false;
          return matchesQuery(m);
        }).length
      : 0;
    const withoutTab = activeTab !== 'all'
      ? allDisplayModels.filter((m) => {
          if (accessFilter === 'open' && m.isClosedSource) return false;
          if (accessFilter === 'closed' && !m.isClosedSource) return false;
          if (vendorFilter !== 'all' && m.vendor !== vendorFilter) return false;
          return matchesQuery(m);
        }).length
      : 0;
    const withoutVendor = vendorFilter !== 'all'
      ? allDisplayModels.filter((m) => {
          if (accessFilter === 'open' && m.isClosedSource) return false;
          if (accessFilter === 'closed' && !m.isClosedSource) return false;
          if (activeTab === 'custom' && !m.isCustom) return false;
          if (activeTab !== 'all' && activeTab !== 'custom' && getModality(m) !== activeTab) return false;
          return matchesQuery(m);
        }).length
      : 0;
    const fuzzySuggestions = query.trim()
      ? findSimilarModelSuggestions(
          query,
          allDisplayModels.map((m) => {
            const p = profileMap.get(m.id) ?? getModelProfile(m);
            return {
              id: m.id,
              name: m.name,
              vendor: m.vendor,
              model: m,
              searchBlob: `${m.name} ${m.vendor} ${m.category ?? ''} ${m.description} ${p.modalityLabel} ${p.scenarios.join(' ')}`,
            };
          }),
          4
        )
      : [];
    return { withoutAccess, withoutTab, withoutVendor, fuzzySuggestions };
  }, [filteredModels.length, accessFilter, activeTab, vendorFilter, query, allDisplayModels, matchesQuery, profileMap]);

  const activeModel = selectedModelId ? modelMap.get(selectedModelId) ?? null : null;
  const activeIdxInFiltered = activeModel ? filteredModels.findIndex((m) => m.id === activeModel.id) : -1;

  const handleAddToSolution = (model: ModelSpec) => {
    if (selectedIds.has(model.id)) return;
    const mod = getModality(model);
    const meta = MODALITY_META[mod];
    const currentSecondarySum = additionalModels.reduce((s, e) => s + e.gpuSharePct, 0);
    const isLightweight =
      mod === 'embedding' || mod === 'rerank' || mod === 'guard' || mod === 'asr' || mod === 'audio';
    const preferredShare = isLightweight ? meta.defaultWeightPct : Math.min(meta.defaultWeightPct, 30);

    const newEntry: SecondaryModelEntry = {
      id: `mm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      modelId: model.id,
      precision: model.defaultPrecision,
      gpuSharePct: preferredShare,
      targetConcurrency: meta.defaultConcurrency,
    };
    const nextAdditional =
      currentSecondarySum + preferredShare <= 80
        ? [...additionalModels, newEntry]
        : rebalanceSharesEvenly([...additionalModels, newEntry]);

    onUpdateSolution({
      additionalModels: nextAdditional,
      multiModelMode: 'dedicated_pools',
      sizingMode: 'forward',
      manualServerCount: null,
    });
  };

  const handleRemoveSecondary = (modelId: string) => {
    onUpdateSolution({
      additionalModels: additionalModels.filter((e) => e.modelId !== modelId),
      sizingMode: 'forward',
      manualServerCount: null,
    });
  };

  const handleUseAsPrimary = (model: ModelSpec, targetMode: 'wizard' | 'pro') => {
    const nextAdditional = additionalModels.filter((e) => e.modelId !== model.id);
    onUpdateSolution({
      modelId: model.id,
      precision: model.defaultPrecision,
      additionalModels: nextAdditional,
      sizingMode: 'forward',
      manualServerCount: null,
    });
    onNavigateToDesign(targetMode);
  };

  const updateSyncSettings = (patch: Partial<typeof syncSettings>) => {
    const next = { ...syncSettings, ...patch };
    setSyncSettings(next);
    saveUpdateSettings(next);
  };

  const handlePullRemotePatch = async () => {
    const url = patchUrl.trim() || syncSettings.catalogSyncUrl.trim();
    if (!url) {
      setSyncMessage({ kind: 'err', text: '请输入有效的 catalog-latest.json / catalog-patch.json 地址，或点击「导入本地 JSON」上传增量包。' });
      return;
    }
    setSyncBusy(true);
    setSyncMessage(null);
    try {
      const payload = await fetchCatalogPatch(url);
      const stats = onImportCatalogPatch(payload.models, payload.servers);
      const nowLabel = new Date().toLocaleString('zh-CN');
      updateSyncSettings({
        catalogSyncUrl: url,
        lastCatalogSyncedAt: Date.now(),
        lastCatalogSyncedLabel: nowLabel,
        lastCatalogPatchVersion: payload.patchVersion,
      });
      if (payload.models.length === 0 && payload.servers.length === 0) {
        setSyncMessage({
          kind: 'ok',
          text: `同步完成：当前模型目录已是最新状态${payload.patchVersion ? `（清单版本 ${payload.patchVersion}）` : ''}。`,
        });
      } else {
        setSyncMessage({
          kind: 'ok',
          text: `更新成功${payload.patchVersion ? ` (${payload.patchVersion})` : ''}：模型新增 ${stats.addedModels} / 更新 ${stats.updatedModels}，机型新增 ${stats.addedServers} / 更新 ${stats.updatedServers}。`,
        });
      }
    } catch (err) {
      setSyncMessage({ kind: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleImportLocalJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSyncBusy(true);
    setSyncMessage(null);
    try {
      const text = await file.text();
      const payload = parseCatalogPatchJson(text);
      const stats = onImportCatalogPatch(payload.models, payload.servers);
      setSyncMessage({
        kind: 'ok',
        text: `导入成功：模型新增 ${stats.addedModels} / 更新 ${stats.updatedModels}，机型新增 ${stats.addedServers} / 更新 ${stats.updatedServers}。`,
      });
    } catch (err) {
      setSyncMessage({ kind: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleExportTemplate = () => {
    const json = buildCatalogExportJson(models, servers);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TokenFactory_模型库_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSyncMessage({ kind: 'ok', text: `已导出全量模型库 JSON（共 ${models.length} 款模型），可修改后重新导入或托管为在线热更包。` });
  };

  // ===================== DETAIL PAGE VIEW =====================
  if (activeModel) {
    const profile = getModelProfile(activeModel);
    const mod = profile.modality;
    const meta = MODALITY_META[mod];
    const isPrimary = activeModel.id === primaryModelId;
    const isSelected = selectedIds.has(activeModel.id);
    const shortName = activeModel.name.split('(')[0].trim();
    const companions = profile.recommendedCompanionIds
      .map((id) => modelMap.get(id))
      .filter((m): m is ModelSpec => Boolean(m));

    const prevModel = activeIdxInFiltered > 0 ? filteredModels[activeIdxInFiltered - 1] : null;
    const nextModel =
      activeIdxInFiltered >= 0 && activeIdxInFiltered < filteredModels.length - 1
        ? filteredModels[activeIdxInFiltered + 1]
        : null;

    return (
      <div data-parallax-scroller className="h-full overflow-y-auto px-4 sm:px-6 py-4">
        <div className="max-w-6xl mx-auto space-y-4">
          {/* Top Navigation Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                id="btn-back-model-list"
                onClick={() => setSelectedModelId(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full neu-capsule text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-400 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>返回全部模型</span>
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!prevModel}
                  onClick={() => prevModel && setSelectedModelId(prevModel.id)}
                  className="p-1.5 rounded-full neu-capsule text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  title="上一款模型"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={!nextModel}
                  onClick={() => nextModel && setSelectedModelId(nextModel.id)}
                  className="p-1.5 rounded-full neu-capsule text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  title="下一款模型"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeModel.isClosedSource ? (
                <>
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-purple-500/15 border border-purple-500/40 text-purple-700 dark:text-purple-200 text-xs font-bold">
                    <Lock className="w-3.5 h-3.5" />
                    闭源 · 仅云端 API
                  </span>
                  {onNavigateToTokenRelay && (
                    <button
                      type="button"
                      id="btn-goto-token-relay-from-detail"
                      onClick={onNavigateToTokenRelay}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold cursor-pointer shadow-sm"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>去「Token 算账」测算云端费用</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  {isPrimary ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-bold">
                      <Check className="w-3.5 h-3.5" />
                      当前方案主基准模型
                    </span>
                  ) : isSelected ? (
                    <button
                      type="button"
                      onClick={() => handleRemoveSecondary(activeModel.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 text-xs font-semibold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>移出当前方案</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      id="btn-add-model-from-detail"
                      onClick={() => handleAddToSolution(activeModel)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>加入当前方案（混部）</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleUseAsPrimary(activeModel, 'wizard')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold cursor-pointer shadow-sm"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>设为主力并去向导</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleUseAsPrimary(activeModel, 'pro')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-amber-400 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>去专业工作台</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Hero Card */}
          <div className="neural-card rounded-2xl p-6 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold ${meta.badgeClass}`}>
                {profile.modalityLabel}
              </span>
              {activeModel.isClosedSource ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/35 text-purple-700 dark:text-purple-200 text-xs font-bold">
                  <Lock className="w-3 h-3" />
                  闭源商用 · 仅云端 API
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                  开源 · 可本地私有部署
                </span>
              )}
              {activeModel.releaseTag && (
                <span className="px-2.5 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium">
                  {activeModel.releaseTag}
                </span>
              )}
              {activeModel.isCustom && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                  自定义 / 热更新模型
                </span>
              )}
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 ml-auto">
                厂商：{activeModel.vendor} · ID: {activeModel.id}
              </span>
            </div>

            {activeModel.isClosedSource && (
              <div className="rounded-xl border border-purple-500/35 bg-purple-500/8 px-3.5 py-2.5 text-xs text-purple-800 dark:text-purple-200 flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  该模型为<strong>闭源商用模型（未开放权重）</strong>，无法部署在本地 GPU 服务器，仅支持通过官方 API 或中转 Token 网关调用。
                </span>
              </div>
            )}

            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {activeModel.name}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {activeModel.description}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
              {(activeModel.isClosedSource
                ? [
                    { label: '授权与部署方式', value: '闭源商用 · 仅云端 API' },
                    { label: '计费口径', value: activeModel.apiPricingHint || '按调用量计费' },
                    { label: '最大上下文', value: activeModel.maxContextK >= 1000 ? `${activeModel.maxContextK / 1000}M Tokens` : `${activeModel.maxContextK}K Tokens` },
                    { label: '官方/生态接入', value: activeModel.recommendedEngine.split('/')[0].trim() },
                  ]
                : [
                    { label: '参数规模', value: activeModel.isMoE ? `${activeModel.totalParamsB}B (${activeModel.activeParamsB}B激活)` : `${activeModel.totalParamsB}B Dense` },
                    { label: '架构 / KV 类型', value: `${activeModel.isMoE ? 'MoE' : 'Dense'} · ${activeModel.kvType}` },
                    { label: '最大上下文', value: activeModel.maxContextK >= 1000 ? `${activeModel.maxContextK / 1000}M Tokens` : `${activeModel.maxContextK}K Tokens` },
                    { label: '默认推荐精度', value: `${activeModel.defaultPrecision} (~${estimateModelWeightGB(activeModel)} GB)` },
                  ]
              ).map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-slate-900/60 px-3 py-2"
                >
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400">{kpi.label}</div>
                  <div className="text-xs sm:text-sm font-bold font-mono text-slate-900 dark:text-white mt-0.5 truncate">
                    {kpi.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2-Column Content Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Main Column */}
            <div className="lg:col-span-7 space-y-4">
              {/* Scenarios */}
              <div className="neural-card rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  典型应用场景
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {profile.scenarios.map((sc) => (
                    <div
                      key={sc}
                      className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-slate-900/50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: meta.dotColor }}
                      />
                      <span>{sc}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Technical Highlights & Deployment Advice */}
              <div className="neural-card rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-blue-500" />
                  核心能力亮点与部署建议
                </h2>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200 list-disc pl-4">
                  {profile.highlights.map((h, i) => (
                    <li key={i} className="leading-relaxed">
                      {h}
                    </li>
                  ))}
                </ul>
                <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/8 px-3.5 py-2.5 text-xs leading-relaxed text-indigo-800 dark:text-indigo-200">
                  <strong className="font-bold">工程选型建议：</strong>
                  {profile.deploymentAdvice}
                </div>
              </div>
            </div>

            {/* Right Specs Column */}
            <div className="lg:col-span-5 space-y-4">
              {activeModel.isClosedSource ? (
                <div className="neural-card rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Cloud className="w-4 h-4 text-purple-500" />
                    云端 API 计费口径与调用方式
                  </h2>
                  <div className="space-y-2 text-xs">
                    <div className="rounded-xl border border-purple-500/30 bg-purple-500/8 px-3.5 py-2.5">
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">参考计费模式</div>
                      <div className="font-bold text-purple-700 dark:text-purple-200 mt-0.5">
                        {activeModel.apiPricingHint || '按调用量计费（官方 / 中转 API）'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 px-3.5 py-2.5">
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">推荐接入通道</div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                        {activeModel.recommendedEngine}
                      </div>
                    </div>
                  </div>
                  {onNavigateToTokenRelay && (
                    <button
                      type="button"
                      onClick={onNavigateToTokenRelay}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>测算月度 Token 账单与云端/本地盈亏平衡</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="neural-card rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-teal-500" />
                    各精度权重显存与起步硬件建议
                  </h2>
                  <div className="space-y-2">
                    {profile.vramTable.map((row) => (
                      <div
                        key={row.precision}
                        className={`rounded-xl border px-3.5 py-2.5 space-y-1 ${
                          row.isDefault
                            ? 'border-amber-500/50 bg-amber-500/10'
                            : 'border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                              {row.precision}
                            </span>
                            {row.isDefault && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[9.5px] font-bold">
                                推荐默认
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs font-bold text-blue-600 dark:text-sky-300">
                            ~{row.weightVramGB} GB
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                          {row.minHardwareHint}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    注：显存为单实例权重 + 基础激活估算，实际高并发部署还需预留 KV Cache 空间。
                  </p>
                </div>
              )}

              {/* Recommended Companion / Open-Source Alternative Models */}
              {companions.length > 0 && (
                <div className="neural-card rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-purple-500" />
                    {activeModel.isClosedSource
                      ? `本地私有化最佳开源平替（替代 ${shortName}）`
                      : `推荐配套混部模型（点击查看 ${shortName} 黄金组合）`}
                  </h2>
                  <div className="space-y-2">
                    {companions.map((cm) => {
                      const cMeta = MODALITY_META[getModality(cm)];
                      const cShort = cm.name.split('(')[0].trim();
                      const cInPlan = selectedIds.has(cm.id);
                      return (
                        <div
                          key={cm.id}
                          className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-slate-900/50 px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedModelId(cm.id)}
                            className="text-left min-w-0 flex-1 cursor-pointer group"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className={`px-1.5 py-0.2 rounded border text-[9px] font-semibold ${cMeta.badgeClass}`}>
                                {cMeta.shortLabel}
                              </span>
                              <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate group-hover:text-amber-500 transition">
                                {cShort}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {cm.vendor} · {cm.totalParamsB}B · {cm.defaultPrecision}
                            </div>
                          </button>
                          {cInPlan ? (
                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                              已在方案
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddToSolution(cm)}
                              className="px-2 py-1 rounded-lg bg-indigo-500/12 hover:bg-indigo-500/22 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold shrink-0 cursor-pointer"
                            >
                              + 加入
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===================== LIST GRID VIEW =====================
  return (
    <div data-parallax-scroller className="h-full overflow-y-auto px-4 sm:px-6 py-4">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Header Bar */}
        <div data-parallax-hero className="parallax-hero neural-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm">
                <BookOpen className="w-4 h-4" />
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                全量模型百科与选型中心
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10.5px] font-mono font-bold">
                {allDisplayModels.length} 款模型（开源 {accessCounts.open} · 闭源 {accessCounts.closed}）
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              点击任意圆角卡片查看完整能力介绍、应用场景、各精度显存与起步硬件建议；也可在线更新模型列表数据。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="btn-toggle-catalog-sync"
              onClick={() => setSyncOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                syncOpen
                  ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>在线热更新 / 定期自动更新</span>
            </button>
            <button
              type="button"
              onClick={onOpenCustomCatalogModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>管理自定义模型</span>
            </button>
          </div>
        </div>

        {/* Collapsible Hot-Update / Import / Export Bar */}
        {syncOpen && (
          <div className="neural-card rounded-2xl p-4 space-y-2.5 border-indigo-500/35">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-bold text-slate-800 dark:text-slate-100">
                模型库数据更新与定期自动同步（免重新打包 · 支持远程 JSON / 本地文件）
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={syncSettings.autoSyncCatalog}
                    onChange={(e) => updateSyncSettings({ autoSyncCatalog: e.target.checked })}
                    className="accent-indigo-600"
                  />
                  <span>定期自动更新模型库</span>
                </label>
                <select
                  value={syncSettings.catalogSyncIntervalHours}
                  onChange={(e) =>
                    updateSyncSettings({ catalogSyncIntervalHours: Number(e.target.value) === 168 ? 168 : 24 })
                  }
                  className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-[11px]"
                >
                  <option value={24}>每天自动同步 (24h)</option>
                  <option value={168}>每周自动同步 (7天)</option>
                </select>
                {syncSettings.lastCatalogSyncedLabel && (
                  <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                    最近同步：{syncSettings.lastCatalogSyncedLabel}
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={patchUrl}
                onChange={(e) => setPatchUrl(e.target.value)}
                placeholder="输入远程 catalog-patch.json URL 地址（例如内网服务器或 GitHub Release 附件）"
                className="flex-1 min-w-[240px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handlePullRemotePatch}
                disabled={syncBusy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>拉取在线更新</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportLocalJson}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={syncBusy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-400/50 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>导入本地 JSON</span>
              </button>
              <button
                type="button"
                onClick={handleExportTemplate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-amber-400 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>导出当前模型库模板</span>
              </button>
            </div>
            {syncMessage && (
              <div
                className={`text-xs font-medium px-3 py-2 rounded-xl ${
                  syncMessage.kind === 'ok'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                }`}
              >
                {syncMessage.text}
              </div>
            )}
          </div>
        )}

        {/* Search + Vendor + Modality Tabs */}
        <div className="neural-card rounded-2xl p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Open-source / Closed-source filter pills */}
            <div
              className="inline-flex items-center p-0.5 rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
              onMouseLeave={() => setHoverPreview(null)}
            >
              {[
                { id: 'all' as const, label: '全部', count: contextualAccessCounts.all },
                { id: 'open' as const, label: '开源可部署', count: contextualAccessCounts.open },
                { id: 'closed' as const, label: '闭源仅API', count: contextualAccessCounts.closed },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  id={`btn-filter-access-${opt.id}`}
                  onClick={() => {
                    setAccessFilter(opt.id);
                    setHoverPreview(null);
                  }}
                  onMouseEnter={() => {
                    if (accessFilter !== opt.id) setHoverPreview({ kind: 'access', value: opt.id });
                  }}
                  className={`px-2.5 py-1 rounded-full transition cursor-pointer whitespace-nowrap ${
                    accessFilter === opt.id
                      ? opt.id === 'closed'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : opt.count === 0
                      ? 'text-slate-400/70 dark:text-slate-600'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                  title={`筛选后将保留 ${opt.count} 款模型（悬停可预览）`}
                >
                  {opt.label} <span className="font-mono opacity-80">({opt.count})</span>
                </button>
              ))}
            </div>
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索模型名称、厂商、参数规模或应用场景（如 RAG、编程、短剧、OCR、安全护栏、Whisper）..."
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <select
              value={vendorFilter}
              onChange={(e) => setVendorFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">全部厂商 ({vendors.length})</option>
              {vendors.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>

            {/* Formation Switch: Card Grid <-> High-Density Spec Table */}
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold">
              <button
                type="button"
                id="btn-models-formation-grid"
                onClick={() => setViewFormation('grid')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                  viewFormation === 'grid'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
                title="圆角卡片队形"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">卡片</span>
              </button>
              <button
                type="button"
                id="btn-models-formation-table"
                onClick={() => setViewFormation('table')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                  viewFormation === 'table'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
                title="高密参数表队形（波浪重组）"
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">参数表</span>
              </button>
            </div>
          </div>

          <div
            className="flex flex-wrap gap-1.5"
            onMouseLeave={() => setHoverPreview(null)}
          >
            <button
              type="button"
              onClick={() => {
                setActiveTab('all');
                setHoverPreview(null);
              }}
              onMouseEnter={() => {
                if (activeTab !== 'all') setHoverPreview({ kind: 'tab', value: 'all' });
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                  : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-400'
              }`}
            >
              全部 <span className="opacity-75 font-mono">{contextualTabCounts.all}</span>
            </button>
            {MODALITY_ORDER.map((mod) => {
              const totalInMod = tabCounts[mod];
              if (totalInMod === 0) return null;
              const liveCount = contextualTabCounts[mod];
              const meta = MODALITY_META[mod];
              const active = activeTab === mod;
              return (
                <button
                  key={mod}
                  type="button"
                  onClick={() => {
                    setActiveTab(mod);
                    setHoverPreview(null);
                  }}
                  onMouseEnter={() => {
                    if (!active) setHoverPreview({ kind: 'tab', value: mod });
                  }}
                  title={`当前条件下「${meta.label}」有 ${liveCount} 款模型（悬停预览将暗化不匹配卡片）`}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                      : liveCount === 0
                      ? 'bg-white/50 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800 text-slate-400 dark:text-slate-600'
                      : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-400'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: active ? 'currentColor' : meta.dotColor }}
                  />
                  <span>{meta.label}</span>
                  <span className="opacity-75 font-mono">{liveCount}</span>
                </button>
              );
            })}
            {tabCounts.custom > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('custom');
                  setHoverPreview(null);
                }}
                onMouseEnter={() => {
                  if (activeTab !== 'custom') setHoverPreview({ kind: 'tab', value: 'custom' });
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                  activeTab === 'custom'
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                    : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-400'
                }`}
              >
                自定义 <span className="opacity-75 font-mono">{contextualTabCounts.custom}</span>
              </button>
            )}
          </div>
        </div>

        {/* Formation Switch View: High-Density Spec Table OR Staggered Wave Card Grid */}
        {viewFormation === 'table' && filteredModels.length > 0 ? (
          <div id="table-models-formation" className="neural-card rounded-2xl overflow-hidden mb-6">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 dark:bg-slate-900/90 border-b border-slate-200 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-3.5 font-semibold">模型名称</th>
                    <th className="py-2.5 px-2.5 font-semibold">厂商</th>
                    <th className="py-2.5 px-2.5 font-semibold">模态</th>
                    <th className="py-2.5 px-2.5 font-semibold">开源/闭源</th>
                    <th className="py-2.5 px-2.5 font-semibold text-right">参数 / 精度</th>
                    <th className="py-2.5 px-2.5 font-semibold text-right">权重显存 / API 价格</th>
                    <th className="py-2.5 px-3.5 font-semibold text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/6">
                  {filteredModels.map((m, idx) => {
                    const mod = getModality(m);
                    const meta = MODALITY_META[mod];
                    const shortName = m.name.split('(')[0].trim();
                    const estVram = vramMap.get(m.id) ?? estimateModelWeightGB(m);
                    const dimmedByHover =
                      hoverPreview !== null &&
                      ((hoverPreview.kind === 'access' &&
                        ((hoverPreview.value === 'open' && m.isClosedSource) ||
                          (hoverPreview.value === 'closed' && !m.isClosedSource))) ||
                        (hoverPreview.kind === 'tab' &&
                          hoverPreview.value !== 'all' &&
                          ((hoverPreview.value === 'custom' && !m.isCustom) ||
                            (hoverPreview.value !== 'custom' && mod !== hoverPreview.value))));
                    return (
                      <tr
                        key={m.id}
                        onClick={() => setSelectedModelId(m.id)}
                        style={{ animationDelay: `${Math.min(idx, 16) * 20}ms` }}
                        className={`dawn-formation-item hover:bg-amber-50/50 dark:hover:bg-white/6 transition cursor-pointer ${
                          dimmedByHover ? 'opacity-25' : ''
                        }`}
                      >
                        <td className="py-2.5 px-3.5 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {shortName}
                        </td>
                        <td className="py-2.5 px-2.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {m.vendor}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${meta.badgeClass}`}>
                            {meta.shortLabel}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          {m.isClosedSource ? (
                            <span className="text-[10.5px] font-semibold text-purple-600 dark:text-purple-300">闭源 API</span>
                          ) : (
                            <span className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-300">开源可部署</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono text-[11px] text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {m.isClosedSource ? '云端托管' : `${m.totalParamsB}B · ${m.defaultPrecision}`}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {m.isClosedSource ? m.apiPricingHint || '按量计费' : `~${estVram} GB`}
                        </td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600 dark:text-amber-300">
                            详情 <ArrowRight className="w-3 h-3" />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 pb-6">
          {filteredModels.map((m, idx) => {
            const mod = getModality(m);
            const meta = MODALITY_META[mod];
            const profile = profileMap.get(m.id) ?? getModelProfile(m);
            const isPrimary = m.id === primaryModelId;
            const isSelected = selectedIds.has(m.id);
            const shortName = m.name.split('(')[0].trim();
            const estVram = vramMap.get(m.id) ?? estimateModelWeightGB(m);
            const dimmedByHover =
              hoverPreview !== null &&
              ((hoverPreview.kind === 'access' &&
                ((hoverPreview.value === 'open' && m.isClosedSource) ||
                  (hoverPreview.value === 'closed' && !m.isClosedSource))) ||
                (hoverPreview.kind === 'tab' &&
                  hoverPreview.value !== 'all' &&
                  ((hoverPreview.value === 'custom' && !m.isCustom) ||
                    (hoverPreview.value !== 'custom' && mod !== hoverPreview.value))));

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedModelId(m.id)}
                style={{ animationDelay: `${Math.min(idx, 12) * 18}ms` }}
                className={`dawn-formation-item neural-card cv-auto group rounded-2xl p-4 text-left transition-all duration-200 cursor-pointer flex flex-col justify-between gap-2.5 hover:-translate-y-0.5 ${
                  dimmedByHover
                    ? 'opacity-25 scale-[0.98] grayscale-[40%]'
                    : hoverPreview !== null
                    ? 'ring-1 ring-amber-400/60'
                    : ''
                } ${
                  isPrimary
                    ? 'ring-2 ring-amber-500/70 border-amber-500/50'
                    : isSelected
                    ? 'ring-1 ring-indigo-500/60 border-indigo-500/40'
                    : 'hover:border-amber-400/70'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`px-2 py-0.5 rounded-full border text-[9.5px] font-semibold ${meta.badgeClass}`}>
                      {meta.shortLabel}
                    </span>
                    {m.releaseTag && (
                      <span className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9.5px]">
                        {m.releaseTag}
                      </span>
                    )}
                    {m.isClosedSource ? (
                      <span className="ml-auto inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/35 text-purple-700 dark:text-purple-200 text-[9.5px] font-bold">
                        <Lock className="w-2.5 h-2.5" />
                        闭源·仅API
                      </span>
                    ) : isPrimary ? (
                      <span className="ml-auto px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[9.5px] font-bold">
                        主基准
                      </span>
                    ) : isSelected ? (
                      <span className="ml-auto px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[9.5px] font-semibold">
                        已在方案
                      </span>
                    ) : (
                      <span className="ml-auto px-1.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-semibold">
                        开源·可部署
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-300 transition truncate">
                      {shortName}
                    </div>
                    <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {m.isClosedSource
                        ? `${m.vendor} · 云端闭源商用`
                        : `${m.vendor} · ${m.totalParamsB}B${m.isMoE ? ` (${m.activeParamsB}B激活)` : ''}`}
                    </div>
                  </div>

                  <p className="text-[11.5px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {m.description}
                  </p>

                  <div className="flex flex-wrap gap-1">
                    {profile.scenarios.slice(0, 2).map((sc) => (
                      <span
                        key={sc}
                        className="px-2 py-0.5 rounded-md bg-slate-100/90 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-[10px]"
                      >
                        {sc}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/8 flex items-center justify-between text-[10.5px]">
                  <span className={`font-mono truncate max-w-[165px] ${m.isClosedSource ? 'text-purple-700 dark:text-purple-300' : 'text-slate-600 dark:text-slate-300'}`}>
                    {m.isClosedSource
                      ? m.apiPricingHint || '按调用量计费'
                      : `${m.defaultPrecision} · ~${estVram}GB`}
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-semibold text-blue-600 dark:text-amber-300 group-hover:translate-x-0.5 transition">
                    查看详情
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>
            );
          })}
          {filteredModels.length === 0 && (
            <div
              id="panel-no-dead-end-search"
              className="col-span-full neural-card rounded-2xl p-6 text-center space-y-3.5"
            >
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                当前组合筛选下暂无模型{query.trim() ? `（关键词：“${query.trim()}”）` : ''}
              </div>
              {recoveryInfo &&
                (recoveryInfo.withoutTab > 0 ||
                  recoveryInfo.withoutAccess > 0 ||
                  recoveryInfo.withoutVendor > 0) && (
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">发现被筛选隐藏的匹配项：</span>
                    {recoveryInfo.withoutTab > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('all')}
                        className="px-3 py-1 rounded-full bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer"
                      >
                        放开模态限制（找到 {recoveryInfo.withoutTab} 款）
                      </button>
                    )}
                    {recoveryInfo.withoutAccess > 0 && (
                      <button
                        type="button"
                        onClick={() => setAccessFilter('all')}
                        className="px-3 py-1 rounded-full bg-purple-500/15 hover:bg-purple-500/25 text-purple-700 dark:text-purple-300 font-semibold cursor-pointer"
                      >
                        包含全部开源/闭源（找到 {recoveryInfo.withoutAccess} 款）
                      </button>
                    )}
                    {recoveryInfo.withoutVendor > 0 && (
                      <button
                        type="button"
                        onClick={() => setVendorFilter('all')}
                        className="px-3 py-1 rounded-full bg-blue-500/15 hover:bg-blue-500/25 text-blue-700 dark:text-sky-300 font-semibold cursor-pointer"
                      >
                        切换全部厂商（找到 {recoveryInfo.withoutVendor} 款）
                      </button>
                    )}
                  </div>
                )}

              {recoveryInfo && recoveryInfo.fuzzySuggestions.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    您是不是在找以下相近模型？（点击直达详情）
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {recoveryInfo.fuzzySuggestions.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedModelId(s.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-amber-400 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                      >
                        <span>{s.name.split('(')[0].trim()}</span>
                        <span className="text-[10px] font-mono text-slate-400">{s.vendor}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setAccessFilter('all');
                    setActiveTab('all');
                    setVendorFilter('all');
                  }}
                  className="px-4 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
                >
                  一键重置全部筛选
                </button>
              </div>
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
});
