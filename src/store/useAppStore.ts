import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BUILTIN_MODELS, BUILTIN_SERVERS, BUILTIN_STORAGES, BUILTIN_SWITCHES } from '../data/catalog';
import { BUILTIN_TEMPLATES, createInputFromTemplate } from '../data/templates';
import { calculateSolution, type CatalogData } from '../engine/calculator';
import { DEFAULT_WORKSTATION_CONFIG } from '../engine/workstationCalculator';
import { DEFAULT_TOKEN_RELAY_CONFIG } from '../engine/tokenRelayCalculator';
import { DEFAULT_FACTORY_ROI_CONFIG } from '../engine/roiCalculator';
import type {
  AppUiMode,
  FactoryRoiConfig,
  ModelSpec,
  ServerSpec,
  SolutionInput,
  SolutionTemplate,
  ThemeMode,
  TokenRelayConfig,
  WorkstationConfig,
} from '../types';

const STORAGE_KEY = 'token_factory_studio_v2';
const LEGACY_STORAGE_KEY = 'token_factory_studio_v1';

interface PersistedState {
  projects: SolutionInput[];
  activeProjectId: string;
  customModels: ModelSpec[];
  customServers: ServerSpec[];
  priceBook: Record<string, number>;
  workstationConfig: WorkstationConfig;
  tokenRelayConfig: TokenRelayConfig;
  factoryRoiConfig: FactoryRoiConfig;
  theme: ThemeMode;
  uiMode: AppUiMode;
  particlesEnabled: boolean;
  parallaxEnabled: boolean;
  animateFlow: boolean;
}

function normalizeCustomServer(srv: ServerSpec): ServerSpec {
  return {
    ...srv,
    formFactor: srv.formFactor ?? (srv.interconnect?.toLowerCase().includes('pcie') ? 'PCIe' : 'SXM/OAM'),
    hasNvlinkOrHccs: srv.hasNvlinkOrHccs ?? !srv.interconnect?.toLowerCase().includes('无'),
  };
}

function getHashUiMode(): AppUiMode | null {
  if (typeof window === 'undefined') return null;
  const h = window.location.hash;
  if (h === '#workstation') return 'workstation';
  if (h === '#token-relay') return 'token_relay';
  if (h === '#roi') return 'roi';
  if (h === '#models') return 'models';
  if (h === '#pro') return 'pro';
  if (h.startsWith('#wizard/')) return 'wizard';
  return null;
}

function loadInitialState(): PersistedState {
  const hashMode = getHashUiMode();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
        return {
          projects: parsed.projects,
          activeProjectId: parsed.activeProjectId ?? parsed.projects[0].id,
          customModels: Array.isArray(parsed.customModels) ? parsed.customModels : [],
          customServers: Array.isArray(parsed.customServers)
            ? parsed.customServers.map(normalizeCustomServer)
            : [],
          priceBook: parsed.priceBook && typeof parsed.priceBook === 'object' ? parsed.priceBook : {},
          workstationConfig: {
            ...DEFAULT_WORKSTATION_CONFIG,
            ...(parsed.workstationConfig && typeof parsed.workstationConfig === 'object'
              ? parsed.workstationConfig
              : {}),
          },
          tokenRelayConfig: {
            ...DEFAULT_TOKEN_RELAY_CONFIG,
            ...(parsed.tokenRelayConfig && typeof parsed.tokenRelayConfig === 'object'
              ? parsed.tokenRelayConfig
              : {}),
          },
          factoryRoiConfig: {
            ...DEFAULT_FACTORY_ROI_CONFIG,
            ...(parsed.factoryRoiConfig && typeof parsed.factoryRoiConfig === 'object'
              ? parsed.factoryRoiConfig
              : {}),
          },
          theme: parsed.theme === 'light' ? 'light' : 'dark',
          uiMode:
            hashMode ??
            (parsed.uiMode === 'pro' ||
            parsed.uiMode === 'workstation' ||
            parsed.uiMode === 'token_relay' ||
            parsed.uiMode === 'roi' ||
            parsed.uiMode === 'models'
              ? parsed.uiMode
              : 'wizard'),
          particlesEnabled: parsed.particlesEnabled ?? true,
          parallaxEnabled: parsed.parallaxEnabled ?? true,
          animateFlow: parsed.animateFlow ?? true,
        };
      }
    }
    // Migrate custom SKUs from v1 while loading the latest DeepSeek-V4.1-Flash template
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    const legacy = legacyRaw ? (JSON.parse(legacyRaw) as Partial<PersistedState>) : null;
    const initialProject = createInputFromTemplate(BUILTIN_TEMPLATES[0]);
    return {
      projects: [initialProject],
      activeProjectId: initialProject.id,
      customModels: Array.isArray(legacy?.customModels) ? legacy.customModels : [],
      customServers: Array.isArray(legacy?.customServers)
        ? legacy.customServers.map(normalizeCustomServer)
        : [],
      priceBook: {},
      workstationConfig: { ...DEFAULT_WORKSTATION_CONFIG },
      tokenRelayConfig: { ...DEFAULT_TOKEN_RELAY_CONFIG },
      factoryRoiConfig: { ...DEFAULT_FACTORY_ROI_CONFIG },
      theme: legacy?.theme === 'light' ? 'light' : 'dark',
      uiMode: hashMode ?? 'wizard',
      particlesEnabled: legacy?.particlesEnabled ?? true,
      parallaxEnabled: true,
      animateFlow: legacy?.animateFlow ?? true,
    };
  } catch {
    // ignore corrupt localStorage
  }
  const initialProject = createInputFromTemplate(BUILTIN_TEMPLATES[0]);
  return {
    projects: [initialProject],
    activeProjectId: initialProject.id,
    customModels: [],
    customServers: [],
    priceBook: {},
    workstationConfig: { ...DEFAULT_WORKSTATION_CONFIG },
    tokenRelayConfig: { ...DEFAULT_TOKEN_RELAY_CONFIG },
    factoryRoiConfig: { ...DEFAULT_FACTORY_ROI_CONFIG },
    theme: 'dark', // Neural Obsidian default aesthetic
    uiMode: hashMode ?? 'wizard',
    particlesEnabled: !(
      typeof window !== 'undefined' &&
      (Boolean((window as unknown as { __TOKEN_FACTORY_DESKTOP__?: unknown }).__TOKEN_FACTORY_DESKTOP__) ||
        /Electron/i.test(navigator.userAgent))
    ),
    parallaxEnabled: !(
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ),
    animateFlow: true,
  };
}

export function useAppStore() {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  // Debounce synchronous localStorage serialization to eliminate UI click/slider lag
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(latestStateRef.current));
      } catch {
        // ignore quota errors
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const flush = () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(latestStateRef.current));
      } catch {
        // ignore quota errors
      }
    };
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  const catalog: CatalogData = useMemo(
    () => ({
      models: [...BUILTIN_MODELS, ...state.customModels],
      servers: [...BUILTIN_SERVERS, ...state.customServers],
      switches: BUILTIN_SWITCHES,
      storages: BUILTIN_STORAGES,
    }),
    [state.customModels, state.customServers]
  );

  const activeInput = useMemo(
    () => state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0],
    [state.projects, state.activeProjectId]
  );

  const solution = useMemo(
    () => calculateSolution(activeInput, catalog, state.priceBook),
    [activeInput, catalog, state.priceBook]
  );

  const resolveActiveId = (prev: PersistedState): string | undefined =>
    prev.projects.find((p) => p.id === prev.activeProjectId)?.id ?? prev.projects[0]?.id;

  const updateActiveInput = useCallback((patch: Partial<SolutionInput>) => {
    setState((prev) => {
      const targetId = resolveActiveId(prev);
      return {
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === targetId ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
        ),
      };
    });
  }, []);

  const updatePriceOverride = useCallback((key: string, price: number | null) => {
    setState((prev) => {
      const targetId = resolveActiveId(prev);
      return {
        ...prev,
        projects: prev.projects.map((p) => {
          if (p.id !== targetId) return p;
          const nextOverrides = { ...p.priceOverrides };
          if (price === null) {
            delete nextOverrides[key];
          } else {
            nextOverrides[key] = price;
          }
          return { ...p, priceOverrides: nextOverrides, updatedAt: new Date().toISOString() };
        }),
      };
    });
  }, []);

  const resetAllPrices = useCallback(() => {
    setState((prev) => {
      const targetId = resolveActiveId(prev);
      return {
        ...prev,
        priceBook: {},
        projects: prev.projects.map((p) =>
          p.id === targetId ? { ...p, priceOverrides: {}, updatedAt: new Date().toISOString() } : p
        ),
      };
    });
  }, []);

  const updatePriceBookEntry = useCallback((key: string, price: number | null) => {
    setState((prev) => {
      const targetId = resolveActiveId(prev);
      const nextBook = { ...prev.priceBook };
      if (price === null) {
        delete nextBook[key];
      } else {
        nextBook[key] = price;
      }
      return {
        ...prev,
        priceBook: nextBook,
        // Keep active project override in sync when clearing or editing from modal
        projects: prev.projects.map((p) => {
          if (p.id !== targetId) return p;
          if (!Object.prototype.hasOwnProperty.call(p.priceOverrides, key)) return p;
          const nextOverrides = { ...p.priceOverrides };
          delete nextOverrides[key];
          return { ...p, priceOverrides: nextOverrides, updatedAt: new Date().toISOString() };
        }),
      };
    });
  }, []);

  const mergePriceBook = useCallback((entries: Record<string, number>) => {
    setState((prev) => {
      const targetId = resolveActiveId(prev);
      return {
        ...prev,
        priceBook: { ...prev.priceBook, ...entries },
        projects: prev.projects.map((p) => {
          if (p.id !== targetId) return p;
          const nextOverrides = { ...p.priceOverrides };
          let changed = false;
          for (const k of Object.keys(entries)) {
            if (Object.prototype.hasOwnProperty.call(nextOverrides, k)) {
              delete nextOverrides[k];
              changed = true;
            }
          }
          return changed ? { ...p, priceOverrides: nextOverrides, updatedAt: new Date().toISOString() } : p;
        }),
      };
    });
  }, []);

  const setActiveProject = useCallback((id: string) => {
    setState((prev) => (prev.activeProjectId === id ? prev : { ...prev, activeProjectId: id }));
  }, []);

  const createFromTemplate = useCallback((tpl: SolutionTemplate) => {
    const proj = createInputFromTemplate(tpl);
    setState((prev) => ({
      ...prev,
      projects: [proj, ...prev.projects],
      activeProjectId: proj.id,
    }));
  }, []);

  const duplicateActiveProject = useCallback(() => {
    setState((prev) => {
      const cur = prev.projects.find((p) => p.id === prev.activeProjectId) ?? prev.projects[0];
      const copy: SolutionInput = {
        ...structuredClone(cur),
        id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${cur.name} (副本)`,
        updatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        projects: [copy, ...prev.projects],
        activeProjectId: copy.id,
      };
    });
  }, []);

  const deleteProject = useCallback((id: string) => {
    setState((prev) => {
      if (prev.projects.length <= 1) return prev;
      const next = prev.projects.filter((p) => p.id !== id);
      const nextActive = prev.activeProjectId === id ? next[0].id : prev.activeProjectId;
      return { ...prev, projects: next, activeProjectId: nextActive };
    });
  }, []);

  const importProjectJson = useCallback((jsonText: string): { ok: boolean; message: string } => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<SolutionInput>;
      if (!parsed.modelId || !parsed.serverId || !parsed.name) {
        return { ok: false, message: 'JSON 格式不完整，缺少 name / modelId / serverId 字段' };
      }
      const imported: SolutionInput = {
        ...structuredClone(createInputFromTemplate(BUILTIN_TEMPLATES[0])),
        ...parsed,
        id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        projects: [imported, ...prev.projects],
        activeProjectId: imported.id,
      }));
      return { ok: true, message: `已成功导入方案「${imported.name}」` };
    } catch {
      return { ok: false, message: 'JSON 解析失败，请检查文件内容' };
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  }, []);

  const setUiMode = useCallback((uiMode: AppUiMode) => {
    setState((prev) => (prev.uiMode === uiMode ? prev : { ...prev, uiMode }));
  }, []);

  const toggleParticles = useCallback(() => {
    setState((prev) => ({ ...prev, particlesEnabled: !prev.particlesEnabled }));
  }, []);

  const toggleParallax = useCallback(() => {
    setState((prev) => ({ ...prev, parallaxEnabled: !prev.parallaxEnabled }));
  }, []);

  const toggleAnimateFlow = useCallback(() => {
    setState((prev) => ({ ...prev, animateFlow: !prev.animateFlow }));
  }, []);

  const updateWorkstationConfig = useCallback((patch: Partial<WorkstationConfig>) => {
    setState((prev) => ({
      ...prev,
      workstationConfig: { ...prev.workstationConfig, ...patch },
    }));
  }, []);

  const updateTokenRelayConfig = useCallback((patch: Partial<TokenRelayConfig>) => {
    setState((prev) => ({
      ...prev,
      tokenRelayConfig: { ...prev.tokenRelayConfig, ...patch },
    }));
  }, []);

  const updateFactoryRoiConfig = useCallback((patch: Partial<FactoryRoiConfig>) => {
    setState((prev) => ({
      ...prev,
      factoryRoiConfig: { ...prev.factoryRoiConfig, ...patch },
    }));
  }, []);

  const resetFactoryRoiConfig = useCallback(() => {
    setState((prev) => ({
      ...prev,
      factoryRoiConfig: { ...DEFAULT_FACTORY_ROI_CONFIG },
    }));
  }, []);

  const saveCustomModel = useCallback((model: ModelSpec) => {
    const clean: ModelSpec = { ...model, isCustom: true };
    setState((prev) => {
      const exists = prev.customModels.some((m) => m.id === clean.id);
      return {
        ...prev,
        customModels: exists
          ? prev.customModels.map((m) => (m.id === clean.id ? clean : m))
          : [...prev.customModels, clean],
      };
    });
  }, []);

  const deleteCustomModel = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      customModels: prev.customModels.filter((m) => m.id !== id),
      projects: prev.projects.map((p) => {
        const nextPrimary = p.modelId === id ? BUILTIN_MODELS[0].id : p.modelId;
        const nextAdditional = p.additionalModels?.filter((m) => m.modelId !== id);
        if (nextPrimary === p.modelId && nextAdditional?.length === p.additionalModels?.length) {
          return p;
        }
        return {
          ...p,
          modelId: nextPrimary,
          ...(p.additionalModels ? { additionalModels: nextAdditional } : {}),
        };
      }),
    }));
  }, []);

  const saveCustomServer = useCallback((server: ServerSpec) => {
    const clean: ServerSpec = normalizeCustomServer({ ...server, isCustom: true });
    setState((prev) => {
      const exists = prev.customServers.some((s) => s.id === clean.id);
      return {
        ...prev,
        customServers: exists
          ? prev.customServers.map((s) => (s.id === clean.id ? clean : s))
          : [...prev.customServers, clean],
      };
    });
  }, []);

  const deleteCustomServer = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      customServers: prev.customServers.filter((s) => s.id !== id),
      projects: prev.projects.map((p) => (p.serverId === id ? { ...p, serverId: BUILTIN_SERVERS[0].id } : p)),
    }));
  }, []);

  const importCatalogPatch = useCallback((
    models: ModelSpec[],
    servers: ServerSpec[]
  ): { addedModels: number; updatedModels: number; addedServers: number; updatedServers: number } => {
    const existingModelIds = new Set(latestStateRef.current.customModels.map((m) => m.id));
    const existingServerIds = new Set(latestStateRef.current.customServers.map((s) => s.id));
    const seenModelIds = new Set<string>();
    const seenServerIds = new Set<string>();

    let addedModels = 0;
    let updatedModels = 0;
    for (const m of models) {
      if (seenModelIds.has(m.id)) continue;
      seenModelIds.add(m.id);
      if (existingModelIds.has(m.id)) {
        updatedModels += 1;
      } else {
        addedModels += 1;
      }
    }

    let addedServers = 0;
    let updatedServers = 0;
    for (const s of servers) {
      if (seenServerIds.has(s.id)) continue;
      seenServerIds.add(s.id);
      if (existingServerIds.has(s.id)) {
        updatedServers += 1;
      } else {
        addedServers += 1;
      }
    }

    setState((prev) => {
      const nextModels = [...prev.customModels];
      for (const m of models) {
        const clean: ModelSpec = { ...m, isCustom: true };
        const idx = nextModels.findIndex((item) => item.id === clean.id);
        if (idx >= 0) {
          nextModels[idx] = clean;
        } else {
          nextModels.push(clean);
        }
      }

      const nextServers = [...prev.customServers];
      for (const s of servers) {
        const clean: ServerSpec = normalizeCustomServer({ ...s, isCustom: true });
        const idx = nextServers.findIndex((item) => item.id === clean.id);
        if (idx >= 0) {
          nextServers[idx] = clean;
        } else {
          nextServers.push(clean);
        }
      }

      return {
        ...prev,
        customModels: nextModels,
        customServers: nextServers,
      };
    });

    return { addedModels, updatedModels, addedServers, updatedServers };
  }, []);

  return {
    projects: state.projects,
    activeProjectId: state.activeProjectId,
    activeInput,
    solution,
    catalog,
    customModels: state.customModels,
    customServers: state.customServers,
    priceBook: state.priceBook,
    workstationConfig: state.workstationConfig,
    tokenRelayConfig: state.tokenRelayConfig,
    factoryRoiConfig: state.factoryRoiConfig,
    theme: state.theme,
    uiMode: state.uiMode,
    particlesEnabled: state.particlesEnabled,
    parallaxEnabled: state.parallaxEnabled,
    animateFlow: state.animateFlow,
    toggleTheme,
    setUiMode,
    toggleParticles,
    toggleParallax,
    toggleAnimateFlow,
    updateWorkstationConfig,
    updateTokenRelayConfig,
    updateFactoryRoiConfig,
    resetFactoryRoiConfig,
    updateActiveInput,
    updatePriceOverride,
    updatePriceBookEntry,
    mergePriceBook,
    resetAllPrices,
    setActiveProject,
    createFromTemplate,
    duplicateActiveProject,
    deleteProject,
    importProjectJson,
    saveCustomModel,
    deleteCustomModel,
    saveCustomServer,
    deleteCustomServer,
    importCatalogPatch,
  };
}
