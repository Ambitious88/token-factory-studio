import type { ModelSpec, ServerSpec } from '../types';

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.3.2';
export const BUILD_DATE: string =
  typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '2026-12-23';

export const UPDATER_SETTINGS_KEY = 'token_factory_updater_v1';
export const DEFAULT_UPDATE_URL = './version.json';
export const GITHUB_RELEASES_API_URL =
  'https://api.github.com/repos/Ambitious88/token-factory-studio/releases/latest';
export const DEFAULT_CATALOG_SYNC_URL_WEB = './catalog-latest.json';
export const DEFAULT_CATALOG_SYNC_URL_DESKTOP =
  'https://ambitious88.github.io/token-factory-studio/catalog-latest.json';

export interface RemoteVersionManifest {
  version: string;
  releaseDate?: string;
  minSupportedVersion?: string;
  releaseNotes: string[];
  webUrl?: string;
  windowsExeUrl?: string;
  macDmgUrl?: string;
  macArm64DmgUrl?: string;
  macX64DmgUrl?: string;
  catalogPatchUrl?: string;
  sha256?: string;
  sourceType: 'manifest' | 'github';
}

export interface UpdateSettings {
  updateUrl: string;
  autoCheckOnStart: boolean;
  lastCheckedAt?: string;
  skippedVersion?: string;
  autoSyncCatalog: boolean;
  catalogSyncIntervalHours: 24 | 168;
  catalogSyncUrl: string;
  lastCatalogSyncedAt?: number;
  lastCatalogSyncedLabel?: string;
  lastCatalogPatchVersion?: string;
}

export interface CatalogPatchPayload {
  patchVersion?: string;
  models: ModelSpec[];
  servers: ServerSpec[];
}

export interface UpdateCheckResult {
  status: 'up_to_date' | 'update_available' | 'error';
  currentVersion: string;
  remote?: RemoteVersionManifest;
  error?: string;
  checkedAt: string;
}

export function detectClientOs(): 'win' | 'mac' | 'other' {
  if (typeof window === 'undefined') return 'other';
  const bridgePlatform = (window as unknown as { tokenFactoryDesktop?: { platform?: string } }).tokenFactoryDesktop?.platform;
  if (bridgePlatform === 'darwin') return 'mac';
  if (bridgePlatform === 'win32') return 'win';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'mac';
  if (/Windows/i.test(ua)) return 'win';
  return 'other';
}

export function detectClientArch(): 'arm64' | 'x64' | 'unknown' {
  if (typeof window === 'undefined') return 'unknown';
  const bridgeArch = (window as unknown as { tokenFactoryDesktop?: { arch?: string } }).tokenFactoryDesktop?.arch;
  if (bridgeArch === 'arm64' || bridgeArch === 'aarch64') return 'arm64';
  if (bridgeArch === 'x64' || bridgeArch === 'x86_64') return 'x64';
  return 'unknown';
}

export function loadUpdateSettings(): UpdateSettings {
  const isDesktop = Boolean(getDesktopUpdaterBridge());
  const defaultUrl = isDesktop ? GITHUB_RELEASES_API_URL : DEFAULT_UPDATE_URL;
  const defaultCatalogUrl = isDesktop ? DEFAULT_CATALOG_SYNC_URL_DESKTOP : DEFAULT_CATALOG_SYNC_URL_WEB;
  try {
    const raw = localStorage.getItem(UPDATER_SETTINGS_KEY);
    if (!raw) {
      return {
        updateUrl: defaultUrl,
        autoCheckOnStart: true,
        autoSyncCatalog: true,
        catalogSyncIntervalHours: 24,
        catalogSyncUrl: defaultCatalogUrl,
      };
    }
    const parsed = JSON.parse(raw) as Partial<UpdateSettings>;
    return {
      updateUrl: typeof parsed.updateUrl === 'string' && parsed.updateUrl.trim() ? parsed.updateUrl.trim() : defaultUrl,
      autoCheckOnStart: typeof parsed.autoCheckOnStart === 'boolean' ? parsed.autoCheckOnStart : true,
      lastCheckedAt: typeof parsed.lastCheckedAt === 'string' ? parsed.lastCheckedAt : undefined,
      skippedVersion: typeof parsed.skippedVersion === 'string' ? parsed.skippedVersion : undefined,
      autoSyncCatalog: typeof parsed.autoSyncCatalog === 'boolean' ? parsed.autoSyncCatalog : true,
      catalogSyncIntervalHours: parsed.catalogSyncIntervalHours === 168 ? 168 : 24,
      catalogSyncUrl:
        typeof parsed.catalogSyncUrl === 'string' && parsed.catalogSyncUrl.trim()
          ? parsed.catalogSyncUrl.trim()
          : defaultCatalogUrl,
      lastCatalogSyncedAt: typeof parsed.lastCatalogSyncedAt === 'number' ? parsed.lastCatalogSyncedAt : undefined,
      lastCatalogSyncedLabel:
        typeof parsed.lastCatalogSyncedLabel === 'string' ? parsed.lastCatalogSyncedLabel : undefined,
      lastCatalogPatchVersion:
        typeof parsed.lastCatalogPatchVersion === 'string' ? parsed.lastCatalogPatchVersion : undefined,
    };
  } catch {
    return {
      updateUrl: defaultUrl,
      autoCheckOnStart: true,
      autoSyncCatalog: true,
      catalogSyncIntervalHours: 24,
      catalogSyncUrl: defaultCatalogUrl,
    };
  }
}

export function shouldRunScheduledCatalogSync(
  settings: UpdateSettings,
  nowMs: number = Date.now()
): boolean {
  if (!settings.autoSyncCatalog || !settings.catalogSyncUrl.trim()) return false;
  if (!settings.lastCatalogSyncedAt) return true;
  const intervalMs = settings.catalogSyncIntervalHours * 60 * 60 * 1000;
  return nowMs - settings.lastCatalogSyncedAt >= intervalMs;
}

export function saveUpdateSettings(settings: UpdateSettings): void {
  try {
    localStorage.setItem(UPDATER_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Compare two SemVer strings (e.g. "v1.2.0" vs "1.1.9").
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const norm = (s: string) => {
    const cleaned = s.trim().replace(/^v/i, '').split('-')[0];
    return cleaned.split('.').map((p) => {
      const n = Number.parseInt(p, 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
  };
  const pa = norm(a);
  const pb = norm(b);
  const maxLen = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < maxLen; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

/**
 * Parse either a static `version.json` manifest or a GitHub Releases API response.
 */
export function parseRemoteRelease(raw: unknown): RemoteVersionManifest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('更新清单格式无效：需要 JSON 对象');
  }
  const obj = raw as Record<string, unknown>;

  // GitHub Releases API format (`tag_name`, `assets`, `body`)
  if (typeof obj.tag_name === 'string') {
    const version = obj.tag_name.trim().replace(/^v/i, '');
    if (!version) throw new Error('GitHub Release 缺少有效版本号 tag_name');
    const bodyText = typeof obj.body === 'string' ? obj.body : '';
    const releaseNotes = bodyText
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•\s]+/, '').trim())
      .filter(Boolean)
      .slice(0, 12);

    let windowsExeUrl = '';
    let macArm64DmgUrl = '';
    let macX64DmgUrl = '';
    let macFallbackDmgUrl = '';
    let catalogPatchUrl = '';
    if (Array.isArray(obj.assets)) {
      for (const asset of obj.assets) {
        if (!asset || typeof asset !== 'object') continue;
        const a = asset as Record<string, unknown>;
        const name = typeof a.name === 'string' ? a.name.toLowerCase() : '';
        const dlUrl = typeof a.browser_download_url === 'string' ? a.browser_download_url : '';
        if (!dlUrl) continue;
        if (!windowsExeUrl && (name.endsWith('.exe') || name.endsWith('.msi'))) {
          windowsExeUrl = dlUrl;
        }
        if (name.endsWith('.dmg')) {
          if (name.includes('arm64') || name.includes('aarch64')) {
            macArm64DmgUrl = dlUrl;
          } else if (name.includes('x64') || name.includes('intel') || name.includes('amd64')) {
            macX64DmgUrl = dlUrl;
          } else if (!macFallbackDmgUrl) {
            macFallbackDmgUrl = dlUrl;
          }
        }
        if (!catalogPatchUrl && name.includes('catalog') && name.endsWith('.json')) {
          catalogPatchUrl = dlUrl;
        }
      }
    }

    const clientArch = detectClientArch();
    const resolvedMacDmgUrl =
      clientArch === 'x64'
        ? macX64DmgUrl || macFallbackDmgUrl || macArm64DmgUrl
        : macArm64DmgUrl || macFallbackDmgUrl || macX64DmgUrl;

    return {
      version,
      releaseDate: typeof obj.published_at === 'string' ? obj.published_at.slice(0, 10) : undefined,
      releaseNotes: releaseNotes.length > 0 ? releaseNotes : ['详见 GitHub Release 发布说明'],
      webUrl: typeof obj.html_url === 'string' ? obj.html_url : undefined,
      windowsExeUrl: windowsExeUrl || undefined,
      macDmgUrl: resolvedMacDmgUrl || undefined,
      macArm64DmgUrl: macArm64DmgUrl || undefined,
      macX64DmgUrl: macX64DmgUrl || undefined,
      catalogPatchUrl: catalogPatchUrl || undefined,
      sourceType: 'github',
    };
  }

  // Standard `version.json` manifest format
  if (typeof obj.version !== 'string' || !obj.version.trim()) {
    throw new Error('更新清单缺少有效的 version 字段');
  }
  const releaseNotes = Array.isArray(obj.releaseNotes)
    ? obj.releaseNotes.filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    : typeof obj.releaseNotes === 'string'
    ? obj.releaseNotes
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  return {
    version: obj.version.trim().replace(/^v/i, ''),
    releaseDate: typeof obj.releaseDate === 'string' ? obj.releaseDate : undefined,
    minSupportedVersion: typeof obj.minSupportedVersion === 'string' ? obj.minSupportedVersion : undefined,
    releaseNotes,
    webUrl: typeof obj.webUrl === 'string' && obj.webUrl.trim() ? obj.webUrl.trim() : undefined,
    windowsExeUrl:
      typeof obj.windowsExeUrl === 'string' && obj.windowsExeUrl.trim()
        ? obj.windowsExeUrl.trim()
        : undefined,
    macDmgUrl:
      typeof obj.macDmgUrl === 'string' && obj.macDmgUrl.trim()
        ? obj.macDmgUrl.trim()
        : undefined,
    catalogPatchUrl:
      typeof obj.catalogPatchUrl === 'string' && obj.catalogPatchUrl.trim()
        ? obj.catalogPatchUrl.trim()
        : undefined,
    sha256: typeof obj.sha256 === 'string' && obj.sha256.trim() ? obj.sha256.trim() : undefined,
    sourceType: 'manifest',
  };
}

export async function checkForUpdates(
  updateUrl: string,
  currentVersion: string = APP_VERSION
): Promise<UpdateCheckResult> {
  const checkedAt = new Date().toLocaleString('zh-CN');
  const trimmed = updateUrl.trim() || DEFAULT_UPDATE_URL;
  const isGithubApi = /api\.github\.com/i.test(trimmed);
  const fetchUrl = isGithubApi
    ? trimmed
    : `${trimmed}${trimmed.includes('?') ? '&' : '?'}_t=${Date.now()}`;

  try {
    const res = await fetch(fetchUrl, {
      method: 'GET',
      cache: 'no-store',
      headers: isGithubApi ? { Accept: 'application/vnd.github+json' } : undefined,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const json: unknown = await res.json();
    const remote = parseRemoteRelease(json);
    const cmp = compareSemver(remote.version, currentVersion);
    return {
      status: cmp > 0 ? 'update_available' : 'up_to_date',
      currentVersion,
      remote,
      checkedAt,
    };
  } catch (err) {
    return {
      status: 'error',
      currentVersion,
      error: err instanceof Error ? err.message : String(err),
      checkedAt,
    };
  }
}

export function parseCatalogPatchJson(text: string): CatalogPatchPayload {
  const parsed = JSON.parse(text) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('目录热更新包必须是 JSON 对象');
  }
  const rawModels = Array.isArray(parsed.models) ? parsed.models : [];
  const rawServers = Array.isArray(parsed.servers) ? parsed.servers : [];

  const models: ModelSpec[] = rawModels
    .filter((m): m is ModelSpec => Boolean(m && typeof m === 'object' && typeof (m as ModelSpec).id === 'string' && typeof (m as ModelSpec).name === 'string'))
    .map((m) => ({ ...m, isCustom: true }));

  const servers: ServerSpec[] = rawServers
    .filter((s): s is ServerSpec => Boolean(s && typeof s === 'object' && typeof (s as ServerSpec).id === 'string' && typeof (s as ServerSpec).name === 'string'))
    .map((s) => ({ ...s, isCustom: true }));

  const patchVersion = typeof parsed.patchVersion === 'string' ? parsed.patchVersion : undefined;
  if (models.length === 0 && servers.length === 0 && !patchVersion) {
    throw new Error('热更新包中未发现有效的 models 或 servers 条目');
  }

  return {
    patchVersion,
    models,
    servers,
  };
}

export async function fetchCatalogPatch(patchUrl: string): Promise<CatalogPatchPayload> {
  const url = patchUrl.trim();
  if (!url) throw new Error('请输入有效的模型/机型热更新包 URL');
  const fetchUrl = `${url}${url.includes('?') ? '&' : '?'}_t=${Date.now()}`;
  const res = await fetch(fetchUrl, { method: 'GET', cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`拉取热更新包失败：HTTP ${res.status}`);
  }
  const text = await res.text();
  return parseCatalogPatchJson(text);
}

export interface DesktopUpdaterBridge {
  installUpdate: (remote: RemoteVersionManifest) => Promise<void>;
}

export function getDesktopUpdaterBridge(): DesktopUpdaterBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { tokenFactoryDesktop?: DesktopUpdaterBridge };
  if (win.tokenFactoryDesktop && typeof win.tokenFactoryDesktop.installUpdate === 'function') {
    return win.tokenFactoryDesktop;
  }
  return null;
}

export async function applyWebHardRefresh(): Promise<void> {
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    // ignore cache API errors
  }
  const url = new URL(window.location.href);
  url.searchParams.set('_v', String(Date.now()));
  window.location.replace(url.toString());
}

function bumpPatchVersion(version: string): string {
  const parts = version
    .trim()
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((p) => {
      const n = Number.parseInt(p, 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
  while (parts.length < 3) parts.push(0);
  parts[2] += 1;
  return `${parts[0]}.${parts[1]}.${parts[2]}`;
}

export function createMockUpdateResult(currentVersion: string = APP_VERSION): UpdateCheckResult {
  return {
    status: 'update_available',
    currentVersion,
    checkedAt: new Date().toLocaleString('zh-CN'),
    remote: {
      version: bumpPatchVersion(currentVersion),
      releaseDate: '2026-12-28',
      releaseNotes: [
        '新增最新开源旗舰模型与显卡参数热更新包',
        '优化导出 PPTX / PDF 图表清晰度与多模型排版',
        '（此条为模拟预览，不会覆盖您的本地数据）',
      ],
      sourceType: 'manifest',
    },
  };
}
