import type {
  AiProviderConfig,
  AiSettingsState,
  CalculatedSolution,
  ExportFormat,
  ExportRecord,
} from '../types';

export interface DesktopProxyRequest {
  targetUrl: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
}

export interface DesktopProxyResponse {
  ok: boolean;
  status: number;
  text: string;
}

/**
 * Contract injected by future Electron/Tauri `.exe` preload scripts so the React app
 * automatically upgrades from IndexedDB / local Vite proxy to native SQLite / IPC fetch
 * with ZERO UI code changes.
 */
export interface DesktopBridge {
  db?: {
    listExports: () => Promise<ExportRecord[]>;
    addExport: (record: ExportRecord) => Promise<void>;
    deleteExport: (id: string) => Promise<void>;
    clearExports: () => Promise<void>;
  };
  llm?: {
    proxyRequest: (req: DesktopProxyRequest) => Promise<DesktopProxyResponse>;
  };
}

declare global {
  interface Window {
    __TOKEN_FACTORY_DESKTOP__?: DesktopBridge;
  }
}

export const AI_SETTINGS_STORAGE_KEY = 'token_factory_ai_settings_v1';
const DB_NAME = 'TokenFactoryStudioDB';
const DB_VERSION = 1;
const STORE_EXPORTS = 'export_records';
const FALLBACK_EXPORTS_KEY = 'token_factory_export_records_fallback_v1';

// In-memory fallback for Node/Vitest environments where neither indexedDB nor window exists
let memoryFallbackRecords: ExportRecord[] = [];

function getDesktopBridge(): DesktopBridge | undefined {
  if (typeof window !== 'undefined' && window.__TOKEN_FACTORY_DESKTOP__) {
    return window.__TOKEN_FACTORY_DESKTOP__;
  }
  return undefined;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_EXPORTS)) {
        const store = db.createObjectStore(STORE_EXPORTS, { keyPath: 'id' });
        store.createIndex('exportedAt', 'exportedAt', { unique: false });
        store.createIndex('format', 'format', { unique: false });
        store.createIndex('customerName', 'customerName', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function readFallbackStorage(): ExportRecord[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(FALLBACK_EXPORTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ExportRecord[];
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch {
    // ignore
  }
  return memoryFallbackRecords;
}

function writeFallbackStorage(records: ExportRecord[]): void {
  memoryFallbackRecords = records;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FALLBACK_EXPORTS_KEY, JSON.stringify(records));
    }
  } catch {
    // ignore quota errors
  }
}

export interface ExportQuery {
  search?: string;
  format?: ExportFormat | 'all';
}

export async function listExportRecords(query?: ExportQuery): Promise<ExportRecord[]> {
  const bridge = getDesktopBridge();
  let rows: ExportRecord[];

  if (bridge?.db?.listExports) {
    rows = await bridge.db.listExports();
  } else if (hasIndexedDb()) {
    try {
      const db = await openDatabase();
      try {
        rows = await new Promise<ExportRecord[]>((resolve, reject) => {
          const tx = db.transaction(STORE_EXPORTS, 'readonly');
          const store = tx.objectStore(STORE_EXPORTS);
          const req = store.getAll();
          req.onsuccess = () => resolve((req.result as ExportRecord[]) ?? []);
          req.onerror = () => reject(req.error);
        });
      } finally {
        db.close();
      }
    } catch {
      rows = readFallbackStorage();
    }
  } else {
    rows = readFallbackStorage();
  }

  // Sort newest first
  rows = [...rows].sort((a, b) => b.exportedAt.localeCompare(a.exportedAt));

  if (query?.format && query.format !== 'all') {
    rows = rows.filter((r) => r.format === query.format);
  }
  const kw = query?.search?.trim().toLowerCase();
  if (kw) {
    rows = rows.filter((r) =>
      [r.customerName, r.projectName, r.fileName, r.modelSummary, r.serverSummary, r.boundaryLabel]
        .join(' ')
        .toLowerCase()
        .includes(kw)
    );
  }
  return rows;
}

export async function saveExportRecord(record: ExportRecord): Promise<void> {
  const bridge = getDesktopBridge();
  if (bridge?.db?.addExport) {
    await bridge.db.addExport(record);
    return;
  }
  if (hasIndexedDb()) {
    try {
      const db = await openDatabase();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_EXPORTS, 'readwrite');
          tx.objectStore(STORE_EXPORTS).put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
      return;
    } catch {
      // fall through to localStorage fallback
    }
  }
  const prev = readFallbackStorage().filter((r) => r.id !== record.id);
  writeFallbackStorage([record, ...prev]);
}

export async function deleteExportRecord(id: string): Promise<void> {
  const bridge = getDesktopBridge();
  if (bridge?.db?.deleteExport) {
    await bridge.db.deleteExport(id);
    return;
  }
  if (hasIndexedDb()) {
    try {
      const db = await openDatabase();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_EXPORTS, 'readwrite');
          tx.objectStore(STORE_EXPORTS).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
      return;
    } catch {
      // fallback
    }
  }
  writeFallbackStorage(readFallbackStorage().filter((r) => r.id !== id));
}

export async function clearExportRecords(): Promise<void> {
  const bridge = getDesktopBridge();
  if (bridge?.db?.clearExports) {
    await bridge.db.clearExports();
    return;
  }
  if (hasIndexedDb()) {
    try {
      const db = await openDatabase();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_EXPORTS, 'readwrite');
          tx.objectStore(STORE_EXPORTS).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
      return;
    } catch {
      // fallback
    }
  }
  writeFallbackStorage([]);
}

export function buildExportRecord(
  solution: CalculatedSolution,
  format: ExportFormat,
  fileName: string
): ExportRecord {
  const { input, compute, network, tco } = solution;
  const modelSummary = compute.isMultiModel
    ? `${compute.model.name.split('(')[0].trim()} + ${compute.deployedModels.length - 1}款混部`
    : `${compute.model.name.split('(')[0].trim()} (${compute.precision})`;
  return {
    id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    exportedAt: new Date().toISOString(),
    format,
    fileName,
    projectId: input.id,
    projectName: input.name,
    customerName: input.customerName,
    modelSummary,
    serverSummary: `${compute.totalGpuServers}台 × ${compute.server.gpuCount}×${compute.server.gpuModel}`,
    totalGpus: compute.totalGpus,
    capexWan: tco.hasPricing ? tco.capexWan : null,
    boundaryLabel: network.security.boundaryLabel,
    snapshotInput: structuredClone(input),
  };
}

export function exportRecordsLedgerCsv(records: ExportRecord[]): string {
  const fileName = `Token工厂方案导出台账_${new Date().toISOString().slice(0, 10)}.csv`;
  const header = ['导出时间', '格式', '文件名', '客户名称', '方案名称', '模型配置', '算力规格', '总卡数', 'CAPEX(万元)', '安全边界'];
  const lines = records.map((r) =>
    [
      new Date(r.exportedAt).toLocaleString('zh-CN'),
      r.format.toUpperCase(),
      r.fileName,
      r.customerName,
      r.projectName,
      r.modelSummary,
      r.serverSummary,
      r.totalGpus,
      r.capexWan !== null && r.capexWan > 0 ? r.capexWan : '纯技术方案',
      r.boundaryLabel,
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',')
  );
  const csv = '\uFEFF' + [header.join(','), ...lines].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return fileName;
}

// === Separate AI Provider Settings Storage (NEVER exported in project JSON!) ===
export function loadAiSettings(defaultProviders: AiProviderConfig[]): AiSettingsState {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AiSettingsState>;
        if (Array.isArray(parsed.providers) && parsed.providers.length > 0) {
          // Ensure newly added built-in presets are always present without losing user API keys
          const existingMap = new Map(parsed.providers.map((p) => [p.id, p]));
          const mergedPresets = defaultProviders.map((preset) => existingMap.get(preset.id) ?? preset);
          const customOnes = parsed.providers.filter((p) => !p.isPreset);
          const merged = [...mergedPresets, ...customOnes];
          const activeExists = merged.some((p) => p.id === parsed.activeProviderId);
          return {
            activeProviderId: activeExists ? parsed.activeProviderId! : merged[0].id,
            useLocalProxy: parsed.useLocalProxy ?? true,
            providers: merged,
          };
        }
      }
    }
  } catch {
    // ignore corrupt settings
  }
  return {
    activeProviderId: defaultProviders[0].id,
    useLocalProxy: true,
    providers: defaultProviders.map((p) => ({ ...p })),
  };
}

export function saveAiSettings(settings: AiSettingsState): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    }
  } catch {
    // ignore quota errors
  }
}
