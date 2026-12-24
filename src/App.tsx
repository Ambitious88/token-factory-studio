import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  Activity,
  ArrowLeftRight,
  ArrowUpCircle,
  BookOpen,
  Bot,
  Box,
  Calculator,
  ChevronDown,
  Compass,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FolderOpen,
  History,
  Layers,
  Moon,
  Network,
  Orbit,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Server,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  TrendingUp,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { BUILTIN_TEMPLATES } from './data/templates';
import {
  BUILTIN_AI_PROVIDERS,
  isProviderConfigured,
  recommendationToInputPatch,
} from './engine/aiAdvisor';
import {
  buildExportRecord,
  clearExportRecords,
  deleteExportRecord,
  listExportRecords,
  loadAiSettings,
  saveAiSettings,
  saveExportRecord,
} from './services/storageRepository';
import { useAppStore } from './store/useAppStore';
import type {
  AiChatMessage,
  AiRecommendation,
  AiSettingsState,
  AppUiMode,
  ExportFormat,
  ExportRecord,
  MainTab,
  PptTemplateApplyOptions,
  PptTemplateProfile,
  SolutionInput,
} from './types';
import {
  DEFAULT_PPT_TEMPLATE_OPTIONS,
  loadSavedPptTemplate,
  savePptTemplate,
} from './utils/pptTemplate';
import { DiagramViewport } from './components/diagrams/DiagramViewport';
import { OverallArchitectureSvg } from './components/diagrams/OverallArchitectureSvg';
import {
  NetworkTopologySvg,
  type NetworkPlaneVisibility,
} from './components/diagrams/NetworkTopologySvg';
import { RackElevationSvg } from './components/diagrams/RackElevationSvg';
import { StorageDataflowSvg } from './components/diagrams/StorageDataflowSvg';
import { ServerExplodedSvg } from './components/diagrams/ServerExplodedSvg';
import { NeuralBackground } from './components/NeuralBackground';
import { WorkspaceLoader } from './components/WorkspaceLoader';
import { AiSettingsModal } from './components/AiSettingsModal';
import { UpdateToastBanner } from './components/UpdateToastBanner';
import {
  APP_VERSION,
  checkForUpdates,
  createMockUpdateResult,
  fetchCatalogPatch,
  loadUpdateSettings,
  saveUpdateSettings,
  shouldRunScheduledCatalogSync,
  type UpdateCheckResult,
} from './utils/updater';
import { AiAdvisorPanel } from './components/wizard/AiAdvisorPanel';
import { GuidedWizardView, type WizardStep } from './components/wizard/GuidedWizardView';
import type { ExportSvgRefs } from './utils/exporters';

const loadParameterSidebar = () =>
  import('./components/ParameterSidebar').then((m) => ({ default: m.ParameterSidebar }));
const loadNeuralConstellationView = () =>
  import('./components/views/NeuralConstellationView').then((m) => ({ default: m.NeuralConstellationView }));
const loadServerExplodedView = () =>
  import('./components/views/ServerExplodedView').then((m) => ({ default: m.ServerExplodedView }));
const loadBomAndInfraView = () =>
  import('./components/views/BomAndInfraView').then((m) => ({ default: m.BomAndInfraView }));
const loadTcoAnalysisView = () =>
  import('./components/views/TcoAnalysisView').then((m) => ({ default: m.TcoAnalysisView }));
const loadComparisonView = () =>
  import('./components/views/ComparisonView').then((m) => ({ default: m.ComparisonView }));
const loadWorkstationConfiguratorView = () =>
  import('./components/views/WorkstationConfiguratorView').then((m) => ({ default: m.WorkstationConfiguratorView }));
const loadTokenRelayEconomicsView = () =>
  import('./components/views/TokenRelayEconomicsView').then((m) => ({ default: m.TokenRelayEconomicsView }));
const loadFactoryRoiView = () =>
  import('./components/views/FactoryRoiView').then((m) => ({ default: m.FactoryRoiView }));
const loadModelCatalogView = () =>
  import('./components/views/ModelCatalogView').then((m) => ({ default: m.ModelCatalogView }));

const ParameterSidebar = lazy(loadParameterSidebar);
const NeuralConstellationView = lazy(loadNeuralConstellationView);
const ServerExplodedView = lazy(loadServerExplodedView);
const BomAndInfraView = lazy(loadBomAndInfraView);
const TcoAnalysisView = lazy(loadTcoAnalysisView);
const ComparisonView = lazy(loadComparisonView);
const WorkstationConfiguratorView = lazy(loadWorkstationConfiguratorView);
const TokenRelayEconomicsView = lazy(loadTokenRelayEconomicsView);
const FactoryRoiView = lazy(loadFactoryRoiView);
const ModelCatalogView = lazy(loadModelCatalogView);
const CatalogModal = lazy(() =>
  import('./components/CatalogModal').then((m) => ({ default: m.CatalogModal }))
);
const ExportModal = lazy(() =>
  import('./components/ExportModal').then((m) => ({ default: m.ExportModal }))
);
const UpdateModal = lazy(() =>
  import('./components/UpdateModal').then((m) => ({ default: m.UpdateModal }))
);
const ExportHistoryModal = lazy(() =>
  import('./components/ExportHistoryModal').then((m) => ({ default: m.ExportHistoryModal }))
);
const PriceBookModal = lazy(() =>
  import('./components/PriceBookModal').then((m) => ({ default: m.PriceBookModal }))
);

const TABS: {
  id: MainTab;
  label: string;
  en: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'constellation', label: '全景星图', en: 'ORBIT', icon: Orbit },
  { id: 'overall', label: '总体架构', en: 'ARCH', icon: Layers },
  { id: 'network', label: '组网拓扑', en: 'NET', icon: Network },
  { id: 'rack', label: '机柜布局', en: 'RACK', icon: Server },
  { id: 'storage', label: '存储流转', en: 'STORE', icon: Database },
  { id: 'exploded', label: '爆炸解剖', en: 'ANATOMY', icon: Box },
  { id: 'bom', label: '清单诊断', en: 'BOM', icon: FileSpreadsheet },
  { id: 'tco', label: '经济测算', en: 'TCO', icon: Calculator },
  { id: 'compare', label: '方案对比', en: 'DIFF', icon: ArrowLeftRight },
];

const MODE_LOADING_META: Record<AppUiMode, { title: string; subtitle: string }> = {
  wizard: {
    title: '正在加载极简向导…',
    subtitle: '正在准备场景模板与 AI 智能顾问',
  },
  pro: {
    title: '正在加载专业工作台…',
    subtitle: '首次进入正在初始化参数侧边栏与 9 大架构视图',
  },
  workstation: {
    title: '正在加载创作一体机配置器…',
    subtitle: '首次进入正在初始化硬件规格库与 ComfyUI 耗时矩阵',
  },
  token_relay: {
    title: '正在加载 Token 算账工作台…',
    subtitle: '首次进入正在初始化多场景用量与 36 个月成本模型',
  },
  roi: {
    title: '正在加载 Token 工厂投入产出比工作台…',
    subtitle: '首次进入正在初始化折旧率、电费、NPV/IRR 与敏感性分析模型',
  },
  models: {
    title: '正在加载全量模型百科…',
    subtitle: '首次进入正在索引 98 款开源与闭源模型规格档案',
  },
};

export function App() {
  const store = useAppStore();
  const { solution, activeInput, catalog, theme, toggleTheme, uiMode, setUiMode } = store;

  const parseHashStep = (): WizardStep => {
    const m = window.location.hash.match(/^#wizard\/([1-4])$/);
    return m ? (Number(m[1]) as WizardStep) : 1;
  };

  const [activeTab, setActiveTab] = useState<MainTab>('constellation');
  const [wizardStep, setWizardStep] = useState<WizardStep>(parseHashStep);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [updateToastDismissed, setUpdateToastDismissed] = useState(false);
  const [isPreviewUpdate, setIsPreviewUpdate] = useState(false);
  const [skippedVersion, setSkippedVersion] = useState<string | undefined>(() => loadUpdateSettings().skippedVersion);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);

  // Silent update check & scheduled catalog auto-sync on startup
  useEffect(() => {
    const s = loadUpdateSettings();
    let cancelled = false;
    if (s.autoCheckOnStart) {
      void checkForUpdates(s.updateUrl, APP_VERSION).then((res) => {
        if (cancelled) return;
        setUpdateResult(res);
        saveUpdateSettings({ ...loadUpdateSettings(), lastCheckedAt: res.checkedAt });
      });
    }
    if (shouldRunScheduledCatalogSync(s)) {
      void fetchCatalogPatch(s.catalogSyncUrl)
        .then((payload) => {
          if (cancelled) return;
          if (payload.models.length > 0 || payload.servers.length > 0) {
            store.importCatalogPatch(payload.models, payload.servers);
          }
          saveUpdateSettings({
            ...loadUpdateSettings(),
            lastCatalogSyncedAt: Date.now(),
            lastCatalogSyncedLabel: new Date().toLocaleString('zh-CN'),
            lastCatalogPatchVersion: payload.patchVersion,
          });
        })
        .catch(() => {
          // silent background sync failure should never interrupt user workflow
        });
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync URL hash with uiMode & wizardStep so browser Back/Forward navigates wizard pages naturally
  useEffect(() => {
    const onHashChange = () => {
      const h = window.location.hash;
      if (h === '#pro') {
        setUiMode('pro');
      } else if (h === '#workstation') {
        setUiMode('workstation');
      } else if (h === '#token-relay') {
        setUiMode('token_relay');
      } else if (h === '#roi') {
        setUiMode('roi');
      } else if (h === '#models') {
        setUiMode('models');
      } else {
        const m = h.match(/^#wizard\/([1-4])$/);
        if (m) {
          setUiMode('wizard');
          setWizardStep(Number(m[1]) as WizardStep);
        }
      }
    };
    onHashChange();
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const desired =
      uiMode === 'pro'
        ? '#pro'
        : uiMode === 'workstation'
        ? '#workstation'
        : uiMode === 'token_relay'
        ? '#token-relay'
        : uiMode === 'roi'
        ? '#roi'
        : uiMode === 'models'
        ? '#models'
        : `#wizard/${wizardStep}`;
    if (window.location.hash !== desired) {
      window.history.pushState(null, '', desired);
    }
  }, [uiMode, wizardStep]);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [pptTemplate, setPptTemplate] = useState<PptTemplateProfile | null>(loadSavedPptTemplate);
  const [pptTemplateOptions, setPptTemplateOptions] = useState<PptTemplateApplyOptions>(
    DEFAULT_PPT_TEMPLATE_OPTIONS
  );

  const handlePptTemplateChange = useCallback((tpl: PptTemplateProfile | null) => {
    setPptTemplate(tpl);
    savePptTemplate(tpl);
  }, []);

  // Track visited top-level modes for Keep-Alive (lazy-mounted after 1 painted loader frame, then hidden via CSS)
  const [mountedModes, setMountedModes] = useState<Record<AppUiMode, boolean>>(() => ({
    wizard: uiMode === 'wizard',
    pro: uiMode === 'pro',
    workstation: uiMode === 'workstation',
    token_relay: uiMode === 'token_relay',
    roi: uiMode === 'roi',
    models: uiMode === 'models',
  }));

  // Track visited Pro tabs so first-time heavy tab opens paint a smooth loader before mounting
  const [mountedProTabs, setMountedProTabs] = useState<Partial<Record<MainTab, boolean>>>({
    constellation: true,
  });

  const preloadMode = useCallback((mode: AppUiMode) => {
    if (mode === 'pro') {
      void loadParameterSidebar();
      void loadNeuralConstellationView();
    } else if (mode === 'workstation') {
      void loadWorkstationConfiguratorView();
    } else if (mode === 'token_relay') {
      void loadTokenRelayEconomicsView();
    } else if (mode === 'roi') {
      void loadFactoryRoiView();
    } else if (mode === 'models') {
      void loadModelCatalogView();
    }
  }, []);

  const preloadTab = useCallback((tab: MainTab) => {
    if (tab === 'constellation') void loadNeuralConstellationView();
    else if (tab === 'exploded') void loadServerExplodedView();
    else if (tab === 'bom') void loadBomAndInfraView();
    else if (tab === 'tco') void loadTcoAnalysisView();
    else if (tab === 'compare') void loadComparisonView();
  }, []);

  // Defer first-time heavy workspace mount by 2 animation frames so the loading UI paints immediately on click
  useEffect(() => {
    if (mountedModes[uiMode]) return;
    preloadMode(uiMode);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setMountedModes((prev) => (prev[uiMode] ? prev : { ...prev, [uiMode]: true }));
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [uiMode, mountedModes, preloadMode]);

  // Defer first-time Pro tab mount by 2 animation frames so tab pill + loading spinner render immediately
  useEffect(() => {
    if (uiMode !== 'pro' || !mountedModes.pro || mountedProTabs[activeTab]) return;
    preloadTab(activeTab);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setMountedProTabs((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: true }));
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [uiMode, mountedModes.pro, activeTab, mountedProTabs, preloadTab]);

  const switchUiMode = useCallback(
    (mode: AppUiMode) => {
      if (!mountedModes[mode]) {
        preloadMode(mode);
      }
      setUiMode(mode);
    },
    [mountedModes, preloadMode, setUiMode]
  );

  const switchTab = useCallback(
    (tab: MainTab) => {
      if (!mountedProTabs[tab]) {
        preloadTab(tab);
      }
      setActiveTab(tab);
    },
    [mountedProTabs, preloadTab]
  );

  const openExportModal = useCallback(() => setExportOpen(true), []);
  const openPriceBookModal = useCallback(() => setPriceBookOpen(true), []);
  const openCatalogModal = useCallback(() => setCatalogOpen(true), []);
  const openModelsMode = useCallback(() => switchUiMode('models'), [switchUiMode]);
  const openProMode = useCallback(() => switchUiMode('pro'), [switchUiMode]);
  const openTokenRelayMode = useCallback(() => switchUiMode('token_relay'), [switchUiMode]);
  const openRoiMode = useCallback(() => switchUiMode('roi'), [switchUiMode]);
  const navigateToDesign = useCallback(
    (mode: 'wizard' | 'pro') => {
      switchUiMode(mode);
      if (mode === 'wizard') setWizardStep(1);
    },
    [switchUiMode]
  );

  // Mount print-only SVG report lazily only when printing (Ctrl+P or ExportModal PDF)
  useEffect(() => {
    const handleBeforePrint = () => {
      flushSync(() => setIsPrinting(true));
    };
    const handleAfterPrint = () => {
      setIsPrinting(false);
    };
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);
  const [exportHistoryOpen, setExportHistoryOpen] = useState(false);
  const [priceBookOpen, setPriceBookOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);

  // Embedded AI Agent settings & shared chat state (Wizard + Pro Drawer)
  const [aiSettings, setAiSettings] = useState<AiSettingsState>(() =>
    loadAiSettings(BUILTIN_AI_PROVIDERS)
  );
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([]);
  const [aiRecommendation, setAiRecommendation] = useState<AiRecommendation | null>(null);

  // Export History Ledger (IndexedDB in browser, SQLite IPC bridge in future EXE)
  const [exportRecords, setExportRecords] = useState<ExportRecord[]>([]);

  useEffect(() => {
    void listExportRecords().then(setExportRecords);
  }, []);

  const handleSaveAiSettings = (next: AiSettingsState) => {
    setAiSettings(next);
    saveAiSettings(next);
  };

  const stableAdditionalModels = useMemo(
    () => activeInput.additionalModels ?? [],
    [activeInput.additionalModels]
  );

  const handleApplyAiRecommendation = useCallback(
    (rec: AiRecommendation, target: 'summary' | 'step2') => {
      const patch = recommendationToInputPatch(rec, catalog);
      store.updateActiveInput(patch);
      setAiRecommendation(rec);
      if (uiMode === 'wizard') {
        setWizardStep(target === 'summary' ? 4 : 2);
      } else {
        setAiDrawerOpen(false);
      }
    },
    [catalog, store.updateActiveInput, uiMode]
  );

  const handleRecordExport = async (format: ExportFormat, fileName: string) => {
    const record = buildExportRecord(solution, format, fileName);
    await saveExportRecord(record);
    const refreshed = await listExportRecords();
    setExportRecords(refreshed);
  };

  const handleDeleteExportRecord = async (id: string) => {
    await deleteExportRecord(id);
    setExportRecords(await listExportRecords());
  };

  const handleClearExportRecords = async () => {
    await clearExportRecords();
    setExportRecords([]);
  };

  const handleRestoreSnapshot = (snapshot: SolutionInput) => {
    const restored: SolutionInput = {
      ...structuredClone(snapshot),
      id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${snapshot.name} (还原)`,
      updatedAt: new Date().toISOString(),
    };
    store.importProjectJson(JSON.stringify(restored));
  };

  const activeAiProvider =
    aiSettings.providers.find((p) => p.id === aiSettings.activeProviderId) ?? aiSettings.providers[0];
  const aiCloudReady = isProviderConfigured(activeAiProvider);

  // Network plane toggles
  const [visiblePlanes, setVisiblePlanes] = useState<NetworkPlaneVisibility>({
    compute: true,
    storage: true,
    business: true,
    oob: true,
    security: true,
  });

  // Rack deduplication & pagination
  const [dedupeRacks, setDedupeRacks] = useState(true);
  const [rackPage, setRackPage] = useState(0);

  // Offscreen light-theme SVG refs for reliable 1-click PPTX export
  const exportOverallRef = useRef<SVGSVGElement | null>(null);
  const exportNetworkRef = useRef<SVGSVGElement | null>(null);
  const exportRackRef = useRef<SVGSVGElement | null>(null);
  const exportStorageRef = useRef<SVGSVGElement | null>(null);
  const exportExplodedRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { repRacks, repCounts } = useMemo(() => {
    const counts = new Map<string, number>();
    const uniques = [];
    for (const r of solution.racks) {
      counts.set(r.signature, (counts.get(r.signature) ?? 0) + 1);
      if (counts.get(r.signature) === 1) {
        uniques.push(r);
      }
    }
    return { repRacks: uniques, repCounts: counts };
  }, [solution.racks]);

  const displayedRackList = dedupeRacks ? repRacks : solution.racks;
  const totalRackPages = Math.max(1, Math.ceil(displayedRackList.length / 5));
  const safeRackPage = Math.min(rackPage, totalRackPages - 1);
  const pagedRacks = displayedRackList.slice(safeRackPage * 5, safeRackPage * 5 + 5);

  const getExportSvgRefs = (): ExportSvgRefs => ({
    overall: exportOverallRef.current,
    network: exportNetworkRef.current,
    rack: exportRackRef.current,
    storage: exportStorageRef.current,
    exploded: exportExplodedRef.current,
  });

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = store.importProjectJson(String(reader.result ?? ''));
      alert(res.message);
      setProjectMenuOpen(false);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const errCount = solution.diagnostics.filter((d) => d.level === 'error').length;
  const warnCount = solution.diagnostics.filter((d) => d.level === 'warn').length;
  const hasAvailableUpdate =
    updateResult?.status === 'update_available' &&
    Boolean(updateResult.remote) &&
    (isPreviewUpdate || skippedVersion !== updateResult.remote?.version);

  return (
    <div className="relative h-screen flex flex-col bg-transparent text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Living Neural Particle Mesh Background */}
      <NeuralBackground enabled={store.particlesEnabled} theme={theme} />

      {/* Top Studio Header (XUAN / NEURAL inspired minimal floating bar) */}
      <header className="no-print relative h-14 shrink-0 border-b border-slate-200/70 dark:border-white/8 neural-glass px-4 flex items-center justify-between gap-3 z-30">
        <div className="flex items-center gap-2 min-w-0">
          {/* Sidebar collapse toggle (Pro mode only) */}
          {uiMode === 'pro' && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              className="hidden lg:flex items-center justify-center w-8 h-8 rounded-full neu-capsule text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
              title={sidebarCollapsed ? '展开左侧参数栏' : '收起左侧参数栏（沉浸演示）'}
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          )}

          {/* Brand Logo */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-rose-500 via-amber-500 to-orange-500 dark:from-amber-400 dark:to-orange-500 text-white dark:text-slate-950 flex items-center justify-center shadow-[0_0_16px_rgba(255,158,44,0.38)]">
              <Activity className="w-4 h-4" />
            </div>
            <div className="hidden xl:block leading-tight">
              <div className="text-[12.5px] font-bold tracking-wider text-slate-900 dark:text-white whitespace-nowrap">
                TOKEN <span className="text-rose-500 dark:text-amber-400">/</span> NEURAL
              </div>
              <div className="text-[9.5px] font-mono tracking-wider text-slate-500 dark:text-slate-400 hidden 2xl:block">
                TokenFactory Studio
              </div>
            </div>
          </div>

          <div className="h-5 w-px bg-slate-300/60 dark:bg-white/10 hidden sm:block" />

          {/* Top UI Mode Switcher (6 modes) */}
          <div className="flex items-center p-0.5 rounded-full neu-capsule text-[11px] font-semibold shrink min-w-0 overflow-x-auto">
            <button
              type="button"
              id="btn-mode-wizard"
              onClick={() => switchUiMode('wizard')}
              className={`flex items-center gap-1 px-2 2xl:px-2.5 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer ${
                uiMode === 'wizard'
                  ? 'neu-pill-active text-slate-900 dark:text-amber-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="极简多页向导（小白友好 · 4步出方案）"
            >
              <Compass className="w-3 h-3 shrink-0" />
              <span>极简向导</span>
            </button>
            <button
              type="button"
              id="btn-mode-pro"
              onMouseEnter={() => preloadMode('pro')}
              onFocus={() => preloadMode('pro')}
              onClick={() => switchUiMode('pro')}
              className={`flex items-center gap-1 px-2 2xl:px-2.5 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer ${
                uiMode === 'pro'
                  ? 'neu-pill-active text-slate-900 dark:text-amber-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="完整专业工作台（全参数精调与 9 大专业视图）"
            >
              <SlidersHorizontal className="w-3 h-3 shrink-0" />
              <span>专业工作台</span>
            </button>
            <button
              type="button"
              id="btn-mode-workstation"
              onMouseEnter={() => preloadMode('workstation')}
              onFocus={() => preloadMode('workstation')}
              onClick={() => switchUiMode('workstation')}
              className={`flex items-center gap-1 px-2 2xl:px-2.5 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer ${
                uiMode === 'workstation'
                  ? 'neu-pill-active text-slate-900 dark:text-amber-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="创作一体机工作站硬件配置器（MiniMax H3 · ComfyUI）"
            >
              <Box className="w-3 h-3 shrink-0" />
              <span>创作一体机</span>
            </button>
            <button
              type="button"
              id="btn-mode-token-relay"
              onMouseEnter={() => preloadMode('token_relay')}
              onFocus={() => preloadMode('token_relay')}
              onClick={() => switchUiMode('token_relay')}
              className={`flex items-center gap-1 px-2 2xl:px-2.5 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer ${
                uiMode === 'token_relay'
                  ? 'neu-pill-active text-slate-900 dark:text-amber-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="中转 Token 用量评估、三方账单对比与本地/云端决策器"
            >
              <Calculator className="w-3 h-3 shrink-0" />
              <span>Token 算账</span>
            </button>
            <button
              type="button"
              id="btn-mode-roi"
              onMouseEnter={() => preloadMode('roi')}
              onFocus={() => preloadMode('roi')}
              onClick={() => switchUiMode('roi')}
              className={`flex items-center gap-1 px-2 2xl:px-2.5 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer ${
                uiMode === 'roi'
                  ? 'neu-pill-active text-slate-900 dark:text-amber-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Token 工厂投入产出比测算（联动当前方案与价格表，含折旧率/电费/OPEX/NPV/IRR/敏感性矩阵）"
            >
              <TrendingUp className="w-3 h-3 shrink-0" />
              <span>投入产出比</span>
            </button>
            <button
              type="button"
              id="btn-mode-models"
              onMouseEnter={() => preloadMode('models')}
              onFocus={() => preloadMode('models')}
              onClick={() => switchUiMode('models')}
              className={`flex items-center gap-1 px-2 2xl:px-2.5 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer ${
                uiMode === 'models'
                  ? 'neu-pill-active text-slate-900 dark:text-amber-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="全量模型百科（圆角卡片列表、完整能力与场景详情、模型库热更新）"
            >
              <BookOpen className="w-3 h-3 shrink-0" />
              <span>模型百科</span>
            </button>
          </div>

          {/* Project & Template Switcher */}
          <div className="relative min-w-0">
            <button
              type="button"
              onClick={() => setProjectMenuOpen((v) => !v)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full neu-capsule text-xs font-semibold max-w-[135px] xl:max-w-[165px] 2xl:max-w-[200px] text-slate-800 dark:text-slate-100 hover:opacity-90 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-rose-500 dark:text-amber-400 shrink-0" />
              <span className="truncate">{activeInput.name}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            {projectMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setProjectMenuOpen(false)} />
                <div className="absolute left-0 mt-1.5 w-80 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl z-50 overflow-hidden text-xs">
                  <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between font-semibold text-slate-600 dark:text-slate-300">
                    <span>本地已保存方案 ({store.projects.length})</span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          store.duplicateActiveProject();
                          setProjectMenuOpen(false);
                        }}
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                        title="复制当前方案"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                        title="导入 JSON 方案"
                      >
                        <Upload className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {store.projects.map((p) => (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between px-3 py-2 hover:bg-blue-50/50 dark:hover:bg-slate-800 ${
                          p.id === activeInput.id ? 'bg-blue-50/70 dark:bg-blue-950/30 font-semibold text-blue-700 dark:text-blue-300' : ''
                        }`}
                      >
                        <button
                          onClick={() => {
                            store.setActiveProject(p.id);
                            setProjectMenuOpen(false);
                          }}
                          className="text-left flex-1 truncate"
                        >
                          <div>{p.name}</div>
                          <div className="text-[10px] font-normal text-slate-500 truncate">{p.customerName}</div>
                        </button>
                        {store.projects.length > 1 && (
                          <button
                            onClick={() => store.deleteProject(p.id)}
                            className="p-1 text-slate-400 hover:text-rose-500 ml-1"
                            title="删除方案"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border-y border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5 text-blue-600" /> 从经典参考模板新建
                  </div>
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {BUILTIN_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        onClick={() => {
                          store.createFromTemplate(tpl);
                          setRackPage(0);
                          setProjectMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">{tpl.name}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] shrink-0 ${tpl.ecosystem === 'Domestic' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'}`}>
                            {tpl.tag}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{tpl.summary}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
          <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleImportFile} />
        </div>

        {/* Right Actions: Responsive (inline on 2xl+, compact 工具 dropdown below 2xl) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {uiMode === 'pro' && (
            <button
              type="button"
              id="btn-open-ai-drawer"
              onClick={() => setAiDrawerOpen(true)}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-full neu-capsule text-[11px] font-semibold text-indigo-700 dark:text-amber-300 cursor-pointer whitespace-nowrap"
              title="打开内嵌 AI 架构师助手"
            >
              <Bot className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden 2xl:inline">AI 助手</span>
            </button>
          )}

          {/* Full inline tool pills on 2xl+ screens */}
          <button
            type="button"
            id="btn-open-price-book"
            onClick={() => setPriceBookOpen(true)}
            className="hidden 2xl:flex items-center gap-1 px-2.5 py-1.5 rounded-full neu-capsule text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            title="手动填报或批量上传硬件与软件集群价格表"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${solution.tco.hasPricing ? 'bg-emerald-500' : 'bg-slate-400'}`} />
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>价格表</span>
          </button>

          <button
            type="button"
            id="btn-open-export-history"
            onClick={() => setExportHistoryOpen(true)}
            className="hidden 2xl:flex items-center gap-1 px-2.5 py-1.5 rounded-full neu-capsule text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            title="查询导出历史台账与还原历史版本"
          >
            <History className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>台账</span>
            {exportRecords.length > 0 && (
              <span className="px-1.5 rounded-full bg-indigo-500 text-white text-[9px] font-mono">
                {exportRecords.length}
              </span>
            )}
          </button>

          {hasAvailableUpdate && updateResult?.remote && (
            <button
              type="button"
              id="btn-open-updater"
              onClick={() => setUpdateModalOpen(true)}
              className="relative flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[10.5px] font-mono font-semibold cursor-pointer transition-all whitespace-nowrap bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-sm shadow-amber-500/30"
              title="发现新版本，点击查看更新详情与升级"
            >
              <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>有新版 v{updateResult.remote.version}</span>
            </button>
          )}

          {/* Compact Tools Dropdown for small/medium laptop screens (< 2xl) */}
          <div className="relative 2xl:hidden">
            <button
              type="button"
              id="btn-open-tools-menu"
              onClick={() => setToolsMenuOpen((v) => !v)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full neu-capsule text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
              title="更多工具：价格表、台账、版本更新、粒子与皮肤"
            >
              {hasAvailableUpdate && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              )}
              <Wrench className="w-3.5 h-3.5 text-slate-500 dark:text-amber-300" />
              <span>工具</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {toolsMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setToolsMenuOpen(false)} />
                <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl z-50 p-1.5 text-xs space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      setPriceBookOpen(true);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                      <span>价格表</span>
                    </span>
                    <span className={`w-1.5 h-1.5 rounded-full ${solution.tco.hasPricing ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      setExportHistoryOpen(true);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <History className="w-3.5 h-3.5 text-indigo-500" />
                      <span>导出台账</span>
                    </span>
                    {exportRecords.length > 0 && (
                      <span className="px-1.5 rounded-full bg-indigo-500 text-white text-[9.5px] font-mono">
                        {exportRecords.length}
                      </span>
                    )}
                  </button>
                  {hasAvailableUpdate && updateResult?.remote && (
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setUpdateModalOpen(true);
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <ArrowUpCircle className="w-3.5 h-3.5 text-amber-500" />
                        <span>发现新版本</span>
                      </span>
                      <span className="text-[10px] font-mono text-amber-600 dark:text-amber-300 font-semibold">
                        v{updateResult.remote.version}
                      </span>
                    </button>
                  )}
                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                  <button
                    type="button"
                    onClick={() => {
                      store.toggleParticles();
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-rose-500 dark:text-amber-400" />
                      <span>粒子特效</span>
                    </span>
                    <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                      {store.particlesEnabled ? '已开启' : '已关闭'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
                      <span>切换皮肤</span>
                    </span>
                    <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                      {theme === 'dark' ? '深色' : '白纸'}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            id="btn-open-ai-settings"
            onClick={() => setAiSettingsOpen(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full neu-capsule text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
            title="配置云端模型供应商 URL / API Key / 自定义供应商"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${aiCloudReady ? 'bg-emerald-500' : 'bg-slate-400'}`} />
            <Settings className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            id="btn-toggle-particles"
            onClick={store.toggleParticles}
            className={`hidden 2xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full neu-capsule text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
              store.particlesEnabled
                ? 'text-rose-600 dark:text-amber-300'
                : 'text-slate-400 opacity-75'
            }`}
            title="开启/关闭神经网络粒子背景特效"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                store.particlesEnabled
                  ? 'bg-rose-500 dark:bg-amber-400'
                  : 'bg-slate-400'
              }`}
            />
            <Sparkles className="w-3.5 h-3.5" />
            <span>{store.particlesEnabled ? '粒子开' : '粒子关'}</span>
          </button>

          {/* Dual Skin Switcher Pill (inline on 2xl+) */}
          <div className="hidden 2xl:flex items-center p-0.5 rounded-full neu-capsule text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => {
                if (theme !== 'dark') toggleTheme();
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full transition-all cursor-pointer whitespace-nowrap ${
                theme === 'dark'
                  ? 'bg-white/15 text-amber-300 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="神经暗色皮肤 (Dark)"
            >
              <Moon className="w-3 h-3" />
              <span>深色</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (theme !== 'light') toggleTheme();
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full transition-all cursor-pointer whitespace-nowrap ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="白纸新拟物皮肤 (Paper / PPT直贴)"
            >
              <Sun className="w-3 h-3" />
              <span>白纸</span>
            </button>
          </div>

          <button
            type="button"
            id="btn-open-export-modal"
            onClick={() => setExportOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white dark:bg-white dark:hover:bg-amber-50 dark:text-slate-950 text-xs font-bold shadow-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>导出方案</span>
          </button>
        </div>
      </header>

      {/* Immediate loading overlay on first-time mode open (paints before synchronous heavy React mount) */}
      {!mountedModes[uiMode] && (
        <main className="no-print relative z-10 flex-1 min-h-0 overflow-hidden">
          <WorkspaceLoader
            title={MODE_LOADING_META[uiMode].title}
            subtitle={MODE_LOADING_META[uiMode].subtitle}
          />
        </main>
      )}

      {/* Main Workspaces: Lazy-mounted on first visit & kept alive (CSS hidden when inactive) for instant <2ms switching */}
      {mountedModes.models && (
        <main className={`no-print relative z-10 flex-1 min-h-0 overflow-hidden ${uiMode === 'models' ? '' : 'hidden'}`}>
          <Suspense
            fallback={
              <WorkspaceLoader
                title={MODE_LOADING_META.models.title}
                subtitle={MODE_LOADING_META.models.subtitle}
              />
            }
          >
            <ModelCatalogView
              models={catalog.models}
              servers={catalog.servers}
              primaryModelId={activeInput.modelId}
              primaryPrecision={activeInput.precision}
              additionalModels={stableAdditionalModels}
              onUpdateSolution={store.updateActiveInput}
              onNavigateToDesign={navigateToDesign}
              onNavigateToTokenRelay={openTokenRelayMode}
              onOpenCustomCatalogModal={openCatalogModal}
              onImportCatalogPatch={store.importCatalogPatch}
            />
          </Suspense>
        </main>
      )}

      {mountedModes.token_relay && (
        <main className={`no-print relative z-10 flex-1 min-h-0 overflow-hidden ${uiMode === 'token_relay' ? '' : 'hidden'}`}>
          <Suspense
            fallback={
              <WorkspaceLoader
                title={MODE_LOADING_META.token_relay.title}
                subtitle={MODE_LOADING_META.token_relay.subtitle}
              />
            }
          >
            <TokenRelayEconomicsView
              config={store.tokenRelayConfig}
              onUpdate={store.updateTokenRelayConfig}
              proCapexWan={solution.tco.hasPricing ? solution.tco.capexWan : null}
              aiSettings={aiSettings}
            />
          </Suspense>
        </main>
      )}

      {mountedModes.roi && (
        <main className={`no-print relative z-10 flex-1 min-h-0 overflow-hidden ${uiMode === 'roi' ? '' : 'hidden'}`}>
          <Suspense
            fallback={
              <WorkspaceLoader
                title={MODE_LOADING_META.roi.title}
                subtitle={MODE_LOADING_META.roi.subtitle}
              />
            }
          >
            <FactoryRoiView
              solution={solution}
              config={store.factoryRoiConfig}
              onUpdate={store.updateFactoryRoiConfig}
              onReset={store.resetFactoryRoiConfig}
              onOpenPriceBook={openPriceBookModal}
              onNavigateToTokenRelay={openTokenRelayMode}
              aiSettings={aiSettings}
            />
          </Suspense>
        </main>
      )}

      {mountedModes.workstation && (
        <main className={`no-print relative z-10 flex-1 min-h-0 overflow-hidden ${uiMode === 'workstation' ? '' : 'hidden'}`}>
          <Suspense
            fallback={
              <WorkspaceLoader
                title={MODE_LOADING_META.workstation.title}
                subtitle={MODE_LOADING_META.workstation.subtitle}
              />
            }
          >
            <WorkstationConfiguratorView
              config={store.workstationConfig}
              onUpdate={store.updateWorkstationConfig}
              aiSettings={aiSettings}
            />
          </Suspense>
        </main>
      )}

      {mountedModes.wizard && (
        <main className={`no-print relative z-10 flex-1 min-h-0 overflow-hidden ${uiMode === 'wizard' ? '' : 'hidden'}`}>
          <GuidedWizardView
            step={wizardStep}
            onStepChange={setWizardStep}
            input={activeInput}
            solution={solution}
            catalog={catalog}
            priceBook={store.priceBook}
            theme={theme}
            animateFlow={store.animateFlow && uiMode === 'wizard'}
            onUpdate={store.updateActiveInput}
            onOpenExport={openExportModal}
            onOpenPriceBook={openPriceBookModal}
            onOpenModelCatalog={openModelsMode}
            onEnterProMode={openProMode}
            aiSettings={aiSettings}
            aiMessages={aiMessages}
            onAiMessagesChange={setAiMessages}
            aiRecommendation={aiRecommendation}
            onApplyAiRecommendation={handleApplyAiRecommendation}
          />
        </main>
      )}

      {mountedModes.pro && (
      <div className={`no-print flex-1 flex-col lg:flex-row min-h-0 overflow-hidden ${uiMode === 'pro' ? 'flex' : 'hidden'}`}>
      <Suspense
        fallback={
          <WorkspaceLoader
            title={MODE_LOADING_META.pro.title}
            subtitle={MODE_LOADING_META.pro.subtitle}
          />
        }
      >
        {!sidebarCollapsed && (
          <ParameterSidebar
            input={activeInput}
            solution={solution}
            catalog={catalog}
            onUpdate={store.updateActiveInput}
            onOpenCatalog={openCatalogModal}
          />
        )}

        {/* Right Stage */}
        <main className="relative z-10 flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* Sculpted Floating Bilingual Capsule Nav + Optional KPI Ribbon */}
          <div className="no-print shrink-0 px-4 pt-3 pb-2 space-y-2.5">
            {/* Centered Bilingual Floating Capsule Navigation */}
            <div className="flex justify-center overflow-x-auto pb-0.5">
              <nav className="inline-flex items-center gap-0.5 p-1 rounded-full neu-capsule">
                {TABS.map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onMouseEnter={() => preloadTab(t.id)}
                      onClick={() => switchTab(t.id)}
                      className={`relative flex items-center gap-1 px-2.5 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer ${
                        active
                          ? 'neu-pill-active font-bold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="flex flex-col items-start leading-none">
                        <span className="text-[11px]">{t.label}</span>
                        <span className={`text-[7.5px] font-mono tracking-widest mt-0.5 ${active ? 'text-rose-500 dark:text-amber-400' : 'opacity-60'}`}>
                          {t.en}
                        </span>
                      </span>
                      {t.id === 'bom' && (errCount > 0 || warnCount > 0) && (
                        <span
                          className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                            errCount > 0 ? 'bg-rose-500 text-white' : 'bg-amber-400 text-slate-900'
                          }`}
                        >
                          {errCount > 0 ? errCount : warnCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Live KPI Ribbon (shown on technical views; hides price cards when no prices are entered) */}
            {activeTab !== 'constellation' && (
              <div className={`grid grid-cols-2 sm:grid-cols-3 ${solution.tco.hasPricing ? 'xl:grid-cols-6' : 'xl:grid-cols-4'} gap-2`}>
                {[
                  {
                    lbl: '集群算力规模',
                    val: `${solution.compute.totalGpuServers}台 / ${solution.compute.totalGpus}卡`,
                    sub: `${solution.compute.totalVramGB} GB · ${solution.compute.workload.modalityLabel}`,
                    accent: 'text-blue-700 dark:text-sky-300',
                  },
                  {
                    lbl: solution.compute.workload.dailyCapacityLabel,
                    val: solution.compute.workload.dailyCapacityValue,
                    sub: solution.compute.workload.primaryThroughputValue,
                    accent: 'text-emerald-700 dark:text-emerald-300',
                  },
                  {
                    lbl: solution.compute.workload.latencyLabel,
                    val: solution.compute.workload.latencyValue,
                    sub: `${solution.compute.workload.secondaryMetricLabel} ${solution.compute.workload.secondaryMetricValue}`,
                    accent: 'text-cyan-700 dark:text-cyan-300',
                  },
                  {
                    lbl: '机柜与功耗',
                    val: `${solution.dcInfra.totalRacks} 柜 · ${solution.dcInfra.totalItTypicalPowerKw} kW`,
                    sub: `PUE ${solution.dcInfra.pue} · ${solution.dcInfra.coolingLoadRT} RT`,
                    accent: 'text-indigo-700 dark:text-violet-300',
                  },
                  ...(solution.tco.hasPricing
                    ? [
                        {
                          lbl: 'CAPEX 估算',
                          val: `¥${solution.tco.capexWan.toLocaleString()} 万`,
                          sub:
                            solution.tco.softwareCapexWan > 0
                              ? `硬件¥${solution.tco.hardwareCapexWan.toLocaleString()} / 软件¥${solution.tco.softwareCapexWan.toLocaleString()}万`
                              : `${solution.tco.depreciationYears}年TCO ¥${solution.tco.totalTcoWan.toLocaleString()}万`,
                          accent: 'text-slate-900 dark:text-white',
                        },
                        {
                          lbl: solution.tco.unitCostLabel,
                          val: `¥${solution.tco.selfUnitCostRmb.toFixed(2)}/${solution.tco.unitCostUnit}`,
                          sub:
                            solution.tco.savingsPct >= 0
                              ? `较云端省 ${solution.tco.savingsPct}%`
                              : `高于云端 ${Math.abs(solution.tco.savingsPct)}%`,
                          accent:
                            solution.tco.savingsPct >= 0
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-rose-500 dark:text-amber-400',
                        },
                      ]
                    : []),
                ].map((k, i) => (
                  <div
                    key={i}
                    className="neural-card rounded-xl px-3 py-2"
                  >
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">{k.lbl}</div>
                    <div className={`text-sm font-bold font-mono truncate ${k.accent}`}>{k.val}</div>
                    <div className="text-[10px] text-slate-400 font-mono truncate">{k.sub}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Active Stage Body (isolated Suspense so sidebar & tab bar stay mounted while switching tabs) */}
          <div className="no-print flex-1 min-h-0 overflow-y-auto px-4 pb-4 pt-1">
            {!mountedProTabs[activeTab] ? (
              <WorkspaceLoader
                compact
                title={`正在加载${TABS.find((t) => t.id === activeTab)?.label ?? '视图'}…`}
                subtitle="首次打开正在渲染架构图纸与数据面板"
              />
            ) : (
            <Suspense
              fallback={
                <WorkspaceLoader
                  compact
                  title={`正在加载${TABS.find((t) => t.id === activeTab)?.label ?? '视图'}…`}
                  subtitle="首次打开正在渲染架构图纸与数据面板"
                />
              }
            >
            {activeTab === 'constellation' && (
              <NeuralConstellationView
                solution={solution}
                theme={theme}
                animateFlow={store.animateFlow && uiMode === 'pro'}
                onToggleAnimateFlow={store.toggleAnimateFlow}
                particlesEnabled={store.particlesEnabled}
                onToggleParticles={store.toggleParticles}
                onNavigateTab={switchTab}
              />
            )}
            {activeTab === 'overall' && (
              <DiagramViewport
                title="View 1 · Token工厂总体分层逻辑架构图"
                filePrefix={`${activeInput.name}_总体架构图`}
                theme={theme}
                onToggleTheme={toggleTheme}
                animateFlow={store.animateFlow}
                onToggleAnimateFlow={store.toggleAnimateFlow}
              >
                {(svgRef, onHover) => (
                  <OverallArchitectureSvg
                    solution={solution}
                    theme={theme}
                    animateFlow={store.animateFlow && uiMode === 'pro'}
                    svgRef={svgRef}
                    onHover={onHover}
                  />
                )}
              </DiagramViewport>
            )}

            {activeTab === 'network' && (
              <DiagramViewport
                title="View 2 · 多平面高速组网拓扑图"
                filePrefix={`${activeInput.name}_组网拓扑图`}
                theme={theme}
                onToggleTheme={toggleTheme}
                animateFlow={store.animateFlow}
                onToggleAnimateFlow={store.toggleAnimateFlow}
                toolbarExtras={
                  <div className="flex items-center gap-1 flex-wrap">
                    {[
                      { k: 'compute' as const, lbl: '计算面', color: 'bg-blue-600' },
                      { k: 'storage' as const, lbl: '存储面', color: 'bg-indigo-600' },
                      { k: 'business' as const, lbl: '业务面', color: 'bg-emerald-600' },
                      { k: 'security' as const, lbl: '安全与运维', color: 'bg-rose-500' },
                      { k: 'oob' as const, lbl: '带外OOB', color: 'bg-slate-600' },
                    ].map((pl) => {
                      const on = visiblePlanes[pl.k];
                      return (
                        <button
                          key={pl.k}
                          onClick={() => setVisiblePlanes((v) => ({ ...v, [pl.k]: !v[pl.k] }))}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium border transition-colors ${
                            on
                              ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100'
                              : 'border-transparent bg-slate-200/60 dark:bg-slate-800 text-slate-400 line-through'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full ${pl.color} ${on ? 'opacity-100' : 'opacity-30'}`} />
                          {pl.lbl}
                        </button>
                      );
                    })}
                  </div>
                }
              >
                {(svgRef, onHover) => (
                  <NetworkTopologySvg
                    solution={solution}
                    theme={theme}
                    animateFlow={store.animateFlow && uiMode === 'pro'}
                    visiblePlanes={visiblePlanes}
                    svgRef={svgRef}
                    onHover={onHover}
                  />
                )}
              </DiagramViewport>
            )}

            {activeTab === 'rack' && (
              <DiagramViewport
                title="View 3 · 服务器机柜 U 位布局与功耗视图"
                filePrefix={`${activeInput.name}_机柜U位布局图`}
                theme={theme}
                onToggleTheme={toggleTheme}
                animateFlow={store.animateFlow}
                onToggleAnimateFlow={store.toggleAnimateFlow}
                toolbarExtras={
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => {
                        setDedupeRacks((d) => !d);
                        setRackPage(0);
                      }}
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium border ${
                        dedupeRacks
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-950/60 dark:border-indigo-700 dark:text-indigo-300'
                          : 'bg-white border-slate-300 text-slate-600 dark:bg-slate-900 dark:border-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {dedupeRacks ? `典型机柜视图 (${repRacks.length}/${solution.racks.length})` : `全部机柜视图 (${solution.racks.length})`}
                    </button>
                    {totalRackPages > 1 && (
                      <div className="flex items-center gap-1 text-[10.5px]">
                        <button
                          disabled={safeRackPage === 0}
                          onClick={() => setRackPage((p) => Math.max(0, p - 1))}
                          className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 disabled:opacity-40"
                        >
                          上一组
                        </button>
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          {safeRackPage + 1}/{totalRackPages}
                        </span>
                        <button
                          disabled={safeRackPage >= totalRackPages - 1}
                          onClick={() => setRackPage((p) => Math.min(totalRackPages - 1, p + 1))}
                          className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 disabled:opacity-40"
                        >
                          下一组
                        </button>
                      </div>
                    )}
                  </div>
                }
              >
                {(svgRef, onHover) => (
                  <RackElevationSvg
                    solution={solution}
                    theme={theme}
                    animateFlow={store.animateFlow && uiMode === 'pro'}
                    racksToDisplay={pagedRacks}
                    representativeCounts={dedupeRacks ? repCounts : undefined}
                    svgRef={svgRef}
                    onHover={onHover}
                  />
                )}
              </DiagramViewport>
            )}

            {activeTab === 'storage' && (
              <DiagramViewport
                title="View 4 · 分级存储架构与数据流视图"
                filePrefix={`${activeInput.name}_存储数据流图`}
                theme={theme}
                onToggleTheme={toggleTheme}
                animateFlow={store.animateFlow}
                onToggleAnimateFlow={store.toggleAnimateFlow}
              >
                {(svgRef, onHover) => (
                  <StorageDataflowSvg
                    solution={solution}
                    theme={theme}
                    animateFlow={store.animateFlow && uiMode === 'pro'}
                    svgRef={svgRef}
                    onHover={onHover}
                  />
                )}
              </DiagramViewport>
            )}

            {activeTab === 'exploded' && (
              <ServerExplodedView
                solution={solution}
                theme={theme}
                onToggleTheme={toggleTheme}
                animateFlow={store.animateFlow && uiMode === 'pro'}
                onToggleAnimateFlow={store.toggleAnimateFlow}
              />
            )}

            {activeTab === 'bom' && (
              <BomAndInfraView
                solution={solution}
                onUpdatePriceOverride={store.updatePriceOverride}
                onResetAllPrices={store.resetAllPrices}
                onOpenPriceBook={openPriceBookModal}
                onRecordExport={handleRecordExport}
              />
            )}

            {activeTab === 'tco' && (
              <TcoAnalysisView
                solution={solution}
                onUpdateInput={store.updateActiveInput}
                onOpenPriceBook={openPriceBookModal}
                onOpenFactoryRoi={openRoiMode}
              />
            )}

            {activeTab === 'compare' && (
              <ComparisonView
                currentSolution={solution}
                savedProjects={store.projects}
                catalog={catalog}
                priceBook={store.priceBook}
              />
            )}
            </Suspense>
            )}
          </div>
        </main>
      </Suspense>
      </div>
      )}

      {/* Offscreen Light-Theme SVG Container — mounted ONLY when ExportModal is open */}
      {exportOpen && (
        <div
          aria-hidden="true"
          className="no-print"
          style={{ position: 'fixed', left: '-12000px', top: 0, width: '1400px', pointerEvents: 'none', opacity: 0 }}
        >
          <OverallArchitectureSvg solution={solution} theme="light" svgRef={exportOverallRef} />
          <NetworkTopologySvg solution={solution} theme="light" svgRef={exportNetworkRef} />
          <RackElevationSvg
            solution={solution}
            theme="light"
            racksToDisplay={repRacks.slice(0, 5)}
            representativeCounts={repCounts}
            svgRef={exportRackRef}
          />
          <StorageDataflowSvg solution={solution} theme="light" svgRef={exportStorageRef} />
          <ServerExplodedSvg solution={solution} theme="light" explodeRatio={0.88} svgRef={exportExplodedRef} />
        </div>
      )}

      {/* Print-Only Complete PDF Report Layout — mounted ONLY while printing */}
      {isPrinting && (
      <div className="print-only p-6 space-y-6 bg-white text-slate-900">
        <div className="border-b-2 border-blue-600 pb-4">
          <h1 className="text-2xl font-bold">{activeInput.projectTitle || activeInput.name}</h1>
          <p className="text-sm text-slate-600 mt-1">
            客户：{activeInput.customerName} · 汇报品牌：{activeInput.brandName} · 日期：{new Date().toLocaleDateString('zh-CN')}
          </p>
        </div>
        <div className="print-avoid-break">
          <OverallArchitectureSvg solution={solution} theme="light" />
        </div>
        <div className="print-break-before print-avoid-break">
          <NetworkTopologySvg solution={solution} theme="light" />
        </div>
        <div className="print-break-before print-avoid-break">
          <RackElevationSvg solution={solution} theme="light" racksToDisplay={repRacks.slice(0, 5)} representativeCounts={repCounts} />
        </div>
        <div className="print-break-before print-avoid-break">
          <StorageDataflowSvg solution={solution} theme="light" />
        </div>
        <div className="print-break-before print-avoid-break">
          <ServerExplodedSvg solution={solution} theme="light" explodeRatio={0.88} />
        </div>
        <div className="print-break-before">
          <h2 className="text-lg font-bold mb-3">
            {solution.tco.hasPricing
              ? `硬件与软件 BOM 清单（CAPEX 合计：¥${solution.tco.capexWan.toLocaleString()} 万元）`
              : '硬件与软件 BOM 配置清单'}
          </h2>
          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 p-1.5 text-left">类别</th>
                <th className="border border-slate-300 p-1.5 text-left">设备 / 软件</th>
                <th className="border border-slate-300 p-1.5 text-left">规格</th>
                <th className="border border-slate-300 p-1.5 text-right">数量</th>
                {solution.tco.hasPricing && (
                  <>
                    <th className="border border-slate-300 p-1.5 text-right">单价(万)</th>
                    <th className="border border-slate-300 p-1.5 text-right">小计(万)</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {solution.bom.map((b) => (
                <tr key={b.key}>
                  <td className="border border-slate-300 p-1.5">{b.categoryLabel}</td>
                  <td className="border border-slate-300 p-1.5">{b.name}</td>
                  <td className="border border-slate-300 p-1.5">{b.spec}</td>
                  <td className="border border-slate-300 p-1.5 text-right">{b.quantity} {b.unit}</td>
                  {solution.tco.hasPricing && (
                    <>
                      <td className="border border-slate-300 p-1.5 text-right">{b.unitPriceWan ?? '未填'}</td>
                      <td className="border border-slate-300 p-1.5 text-right font-semibold">{b.subtotalWan ?? '未填'}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Modals (lazy-loaded & mounted only when opened for fast startup) */}
      <Suspense fallback={null}>
        {catalogOpen && (
          <CatalogModal
            open={catalogOpen}
            onClose={() => setCatalogOpen(false)}
            catalog={catalog}
            onSaveModel={store.saveCustomModel}
            onDeleteModel={store.deleteCustomModel}
            onSaveServer={store.saveCustomServer}
            onDeleteServer={store.deleteCustomServer}
          />
        )}
        {exportOpen && (
          <ExportModal
            open={exportOpen}
            onClose={() => setExportOpen(false)}
            solution={solution}
            getExportSvgRefs={getExportSvgRefs}
            onRecordExport={handleRecordExport}
            onPreparePrint={() => flushSync(() => setIsPrinting(true))}
            exportHistoryCount={exportRecords.length}
            onOpenHistory={() => setExportHistoryOpen(true)}
            pptTemplate={pptTemplate}
            pptTemplateOptions={pptTemplateOptions}
            onPptTemplateChange={handlePptTemplateChange}
            onPptTemplateOptionsChange={setPptTemplateOptions}
          />
        )}
      </Suspense>
      <AiSettingsModal
        open={aiSettingsOpen}
        onClose={() => setAiSettingsOpen(false)}
        settings={aiSettings}
        onSaveSettings={handleSaveAiSettings}
      />
      <Suspense fallback={null}>
        {exportHistoryOpen && (
          <ExportHistoryModal
            open={exportHistoryOpen}
            onClose={() => setExportHistoryOpen(false)}
            records={exportRecords}
            onDeleteRecord={handleDeleteExportRecord}
            onClearAll={handleClearExportRecords}
            onRestoreSnapshot={handleRestoreSnapshot}
          />
        )}
        {priceBookOpen && (
          <PriceBookModal
            open={priceBookOpen}
            onClose={() => setPriceBookOpen(false)}
            solution={solution}
            catalog={catalog}
            priceBook={store.priceBook}
            onUpdatePriceBookEntry={store.updatePriceBookEntry}
            onMergePriceBook={store.mergePriceBook}
            onClearAllPricing={store.resetAllPrices}
          />
        )}
        {updateModalOpen && (
          <UpdateModal
            open={updateModalOpen}
            onClose={() => setUpdateModalOpen(false)}
            latestResult={updateResult}
            onResultChange={(res) => {
              setIsPreviewUpdate(false);
              setUpdateToastDismissed(false);
              setUpdateResult(res);
            }}
            onPreviewPrompt={() => {
              setUpdateModalOpen(false);
              setIsPreviewUpdate(true);
              setUpdateToastDismissed(false);
              setUpdateResult(createMockUpdateResult(APP_VERSION));
            }}
            onImportCatalogPatch={store.importCatalogPatch}
          />
        )}
      </Suspense>
      <UpdateToastBanner
        result={updateResult}
        dismissed={updateToastDismissed}
        isPreview={isPreviewUpdate}
        skippedVersion={skippedVersion}
        onOpenDetails={() => setUpdateModalOpen(true)}
        onRemindLater={() => setUpdateToastDismissed(true)}
        onSkipVersion={(ver) => {
          const s = loadUpdateSettings();
          saveUpdateSettings({ ...s, skippedVersion: ver });
          setSkippedVersion(ver);
          setUpdateToastDismissed(true);
        }}
      />

      {/* Pro Studio Slide-Over AI Advisor Drawer */}
      {aiDrawerOpen && (
        <div className="no-print fixed inset-0 z-40 flex justify-end bg-slate-950/40 backdrop-blur-xs">
          <div className="flex-1" onClick={() => setAiDrawerOpen(false)} />
          <div className="w-full max-w-md h-full bg-white/95 dark:bg-slate-950/95 border-l border-slate-200 dark:border-slate-700 shadow-2xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between px-1 shrink-0">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                专业工作台 · AI 智能体辅助调参
              </span>
              <button
                type="button"
                onClick={() => setAiDrawerOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <AiAdvisorPanel
                compact
                messages={aiMessages}
                onMessagesChange={setAiMessages}
                aiSettings={aiSettings}
                catalog={catalog}
                currentInput={activeInput}
                onApplyRecommendation={handleApplyAiRecommendation}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
