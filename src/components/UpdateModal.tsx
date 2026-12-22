import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Package,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import type { ModelSpec, ServerSpec } from '../types';
import {
  APP_VERSION,
  applyWebHardRefresh,
  BUILD_DATE,
  checkForUpdates,
  DEFAULT_UPDATE_URL,
  fetchCatalogPatch,
  getDesktopUpdaterBridge,
  GITHUB_RELEASES_API_URL,
  loadUpdateSettings,
  parseCatalogPatchJson,
  saveUpdateSettings,
  type UpdateCheckResult,
} from '../utils/updater';

interface UpdateModalProps {
  open: boolean;
  onClose: () => void;
  latestResult: UpdateCheckResult | null;
  onResultChange: (res: UpdateCheckResult) => void;
  onPreviewPrompt?: () => void;
  onImportCatalogPatch: (
    models: ModelSpec[],
    servers: ServerSpec[]
  ) => { addedModels: number; updatedModels: number; addedServers: number; updatedServers: number };
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  onClose,
  latestResult,
  onResultChange,
  onPreviewPrompt,
  onImportCatalogPatch,
}) => {
  const [settings, setSettings] = useState(() => loadUpdateSettings());
  const [checking, setChecking] = useState(false);
  const [patchUrl, setPatchUrl] = useState('');
  const [patchBusy, setPatchBusy] = useState(false);
  const [patchMessage, setPatchMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (latestResult?.remote?.catalogPatchUrl && !patchUrl) {
      setPatchUrl(latestResult.remote.catalogPatchUrl);
    }
  }, [latestResult, patchUrl]);

  if (!open) return null;

  const desktopBridge = getDesktopUpdaterBridge();

  const handleSaveSettings = (next: typeof settings) => {
    setSettings(next);
    saveUpdateSettings(next);
  };

  const handleCheck = async () => {
    setChecking(true);
    const res = await checkForUpdates(settings.updateUrl, APP_VERSION);
    onResultChange(res);
    handleSaveSettings({ ...settings, lastCheckedAt: res.checkedAt });
    setChecking(false);
  };

  const handleRemotePatch = async () => {
    const targetUrl = patchUrl.trim() || latestResult?.remote?.catalogPatchUrl || '';
    if (!targetUrl) {
      setPatchMessage({ kind: 'err', text: '请先填写 catalog-patch.json 的 URL，或上传本地 JSON 增量包。' });
      return;
    }
    setPatchBusy(true);
    setPatchMessage(null);
    try {
      const payload = await fetchCatalogPatch(targetUrl);
      const stats = onImportCatalogPatch(payload.models, payload.servers);
      setPatchMessage({
        kind: 'ok',
        text: `热更新成功${payload.patchVersion ? ` (${payload.patchVersion})` : ''}：模型新增 ${stats.addedModels} / 更新 ${stats.updatedModels}，机型新增 ${stats.addedServers} / 更新 ${stats.updatedServers}。`,
      });
    } catch (err) {
      setPatchMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setPatchBusy(false);
    }
  };

  const handleLocalPatchFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPatchBusy(true);
    setPatchMessage(null);
    try {
      const text = await file.text();
      const payload = parseCatalogPatchJson(text);
      const stats = onImportCatalogPatch(payload.models, payload.servers);
      setPatchMessage({
        kind: 'ok',
        text: `本地导入成功：模型新增 ${stats.addedModels} / 更新 ${stats.updatedModels}，机型新增 ${stats.addedServers} / 更新 ${stats.updatedServers}。`,
      });
    } catch (err) {
      setPatchMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setPatchBusy(false);
    }
  };

  const hasUpdate = latestResult?.status === 'update_available' && Boolean(latestResult.remote);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-sm">
              <ArrowUpCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                版本更新中心
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                当前版本 v{APP_VERSION} · 构建日期 {BUILD_DATE}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Status Banner */}
          <div
            className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
              hasUpdate
                ? 'border-amber-500/40 bg-amber-500/10'
                : latestResult?.status === 'error'
                ? 'border-rose-500/40 bg-rose-500/10'
                : 'border-emerald-500/35 bg-emerald-500/10'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {hasUpdate ? (
                <ArrowUpCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              ) : latestResult?.status === 'error' ? (
                <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              )}
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {hasUpdate
                    ? `发现新版本 v${latestResult?.remote?.version}`
                    : latestResult?.status === 'error'
                    ? '检查更新失败'
                    : latestResult?.status === 'up_to_date'
                    ? `已是最新版本 v${APP_VERSION}`
                    : '尚未检查更新'}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  {latestResult?.status === 'error'
                    ? latestResult.error
                    : latestResult?.checkedAt
                    ? `最近检查：${latestResult.checkedAt}${latestResult.remote?.releaseDate ? ` · 发布日期：${latestResult.remote.releaseDate}` : ''}`
                    : '点击右侧按钮从更新源检查最新应用版本与模型目录'}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onPreviewPrompt && (
                <button
                  type="button"
                  id="btn-preview-update-toast"
                  onClick={onPreviewPrompt}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold text-[11px] cursor-pointer"
                >
                  <ArrowUpCircle className="w-3.5 h-3.5" />
                  预览升级提示弹窗
                </button>
              )}
              <button
                type="button"
                onClick={handleCheck}
                disabled={checking}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-semibold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                {checking ? '检查中...' : '立即检查更新'}
              </button>
            </div>
          </div>

          {/* Release Notes & Actions */}
          {latestResult?.remote && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  v{latestResult.remote.version} 更新日志
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                  {latestResult.remote.sourceType === 'github' ? 'GitHub Releases' : 'version.json'}
                </span>
              </div>
              <ul className="space-y-1 text-[11.5px] text-slate-600 dark:text-slate-300 list-disc pl-4">
                {latestResult.remote.releaseNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 pt-1">
                {hasUpdate && (
                  <button
                    type="button"
                    onClick={() => void applyWebHardRefresh()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    一键清缓存升级（Web 版）
                  </button>
                )}
                {desktopBridge && hasUpdate && latestResult.remote && (
                  <button
                    type="button"
                    onClick={() => void desktopBridge.installUpdate(latestResult.remote!)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    静默安装并重启 (.exe)
                  </button>
                )}
                {latestResult.remote.windowsExeUrl && (
                  <a
                    href={latestResult.remote.windowsExeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:border-blue-400 text-slate-800 dark:text-slate-100 font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    下载 Windows 安装包 (.exe)
                  </a>
                )}
                {latestResult.remote.macDmgUrl && (
                  <a
                    href={latestResult.remote.macDmgUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:border-blue-400 text-slate-800 dark:text-slate-100 font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    下载 macOS 安装包 (.dmg)
                  </a>
                )}
                {latestResult.remote.webUrl && (
                  <a
                    href={latestResult.remote.webUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:border-blue-400 text-slate-700 dark:text-slate-200 font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    查看发布详情
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Update Source Settings */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 p-3.5 space-y-2.5">
            <div className="font-bold text-slate-800 dark:text-slate-100">
              在线更新源配置
            </div>
            <input
              type="text"
              value={settings.updateUrl}
              onChange={(e) => handleSaveSettings({ ...settings, updateUrl: e.target.value })}
              placeholder="./version.json 或 GitHub Releases API / 内网服务器地址"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-[11px] text-slate-800 dark:text-slate-100"
            />
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
              <button
                type="button"
                onClick={() => handleSaveSettings({ ...settings, updateUrl: DEFAULT_UPDATE_URL })}
                className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                默认同源 (./version.json)
              </button>
              <button
                type="button"
                onClick={() =>
                  handleSaveSettings({
                    ...settings,
                    updateUrl: GITHUB_RELEASES_API_URL,
                  })
                }
                className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                GitHub Releases (Ambitious88)
              </button>
              <button
                type="button"
                onClick={() =>
                  handleSaveSettings({
                    ...settings,
                    updateUrl: 'https://your-intranet-server/token-factory/version.json',
                  })
                }
                className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                内网 Nginx 模板
              </button>
            </div>
            <label className="flex items-center gap-2 pt-1 cursor-pointer select-none text-[11.5px] text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={settings.autoCheckOnStart}
                onChange={(e) => handleSaveSettings({ ...settings, autoCheckOnStart: e.target.checked })}
                className="accent-blue-600"
              />
              <span>每次启动软件时静默检查更新</span>
            </label>
          </div>

          {/* Model / Server Catalog Hot Update */}
          <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
              <Package className="w-4 h-4 text-indigo-500" />
              <span>模型 / 硬件库在线热更新（免重新打包）</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              有新模型或新显卡上市时，直接拉取轻量 <code className="font-mono">catalog-patch.json</code> 或导入本地 JSON，即可立即合并至当前自定义目录。
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={patchUrl}
                onChange={(e) => setPatchUrl(e.target.value)}
                placeholder="catalog-patch.json 地址（可留空自动取更新源里的链接）"
                className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-[11px]"
              />
              <button
                type="button"
                onClick={handleRemotePatch}
                disabled={patchBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                拉取热更包
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleLocalPatchFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={patchBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-400/50 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                导入本地 JSON
              </button>
            </div>
            {patchMessage && (
              <div
                className={`text-[11px] font-medium px-2.5 py-1.5 rounded-lg ${
                  patchMessage.kind === 'ok'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                }`}
              >
                {patchMessage.text}
              </div>
            )}
          </div>

          {/* Collapsible Quick Release Guide */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900/50 cursor-pointer"
            >
              <span>后续如何发布新版本？（3 步速查 · 完整手册见 ONLINE_UPDATE_GUIDE.md）</span>
              {showGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showGuide && (
              <div className="px-3.5 pb-3.5 pt-1 text-[11px] text-slate-600 dark:text-slate-300 space-y-1.5 border-t border-slate-200/70 dark:border-slate-800">
                <div><strong>1. Web / GitHub Pages 版：</strong>修改 <code className="font-mono">package.json</code> 与 <code className="font-mono">public/version.json</code> 的版本号和更新日志 → 执行 <code className="font-mono">git add . && git commit && git push</code>，GitHub Actions 自动构建发布。</div>
                <div><strong>2. 仅更新模型/显卡：</strong>维护一份轻量 <code className="font-mono">catalog-patch.json</code> 放到服务器或 Release 附件，用户点击上方「拉取热更包」即可生效，免重打包。</div>
                <div><strong>3. Windows .exe 桌面版：</strong>将新版安装包上传至 GitHub Releases 或内网文件服务器，客户端自动检测到新版并提供下载 / 静默安装。</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
