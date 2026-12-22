import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpCircle, Download, RefreshCw, X } from 'lucide-react';
import {
  APP_VERSION,
  applyWebHardRefresh,
  detectClientOs,
  getDesktopUpdaterBridge,
  type UpdateCheckResult,
} from '../utils/updater';

interface UpdateToastBannerProps {
  result: UpdateCheckResult | null;
  dismissed: boolean;
  isPreview?: boolean;
  skippedVersion?: string;
  onUpgradeNow?: () => void;
  onOpenDetails: () => void;
  onRemindLater: () => void;
  onSkipVersion: (version: string) => void;
}

export const UpdateToastBanner: React.FC<UpdateToastBannerProps> = ({
  result,
  dismissed,
  isPreview = false,
  skippedVersion,
  onUpgradeNow,
  onOpenDetails,
  onRemindLater,
  onSkipVersion,
}) => {
  if (!result || result.status !== 'update_available' || !result.remote) return null;
  if (dismissed) return null;
  if (!isPreview && skippedVersion === result.remote.version) return null;

  const remote = result.remote;
  const desktopBridge = getDesktopUpdaterBridge();
  const os = detectClientOs();
  const preferredDownloadUrl = os === 'mac' ? remote.macDmgUrl || remote.windowsExeUrl : remote.windowsExeUrl || remote.macDmgUrl;

  const handleUpgrade = () => {
    if (isPreview) {
      onUpgradeNow?.();
      onRemindLater();
      return;
    }
    if (desktopBridge) {
      void desktopBridge.installUpdate(remote);
      return;
    }
    if (preferredDownloadUrl) {
      window.open(preferredDownloadUrl, '_blank', 'noreferrer');
      return;
    }
    void applyWebHardRefresh();
  };

  return createPortal(
    <div
      id="update-toast-banner"
      role="alertdialog"
      aria-label="发现新版本"
      className="fixed bottom-5 right-5 z-50 w-[390px] max-w-[calc(100vw-2rem)] rounded-2xl border border-amber-500/45 bg-white/98 dark:bg-slate-950/98 shadow-2xl shadow-slate-950/30 backdrop-blur-md overflow-hidden"
    >
      <div className="h-1 w-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500" />
      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
              <ArrowUpCircle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                <span>发现新版本 v{remote.version}，是否立即升级？</span>
                {isPreview && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[9.5px] font-semibold">
                    预览模式
                  </span>
                )}
              </div>
              <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                v{APP_VERSION} → v{remote.version}
                {remote.releaseDate ? ` · ${remote.releaseDate}` : ''}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onRemindLater}
            aria-label="关闭升级提示"
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {remote.releaseNotes.length > 0 && (
          <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-disc pl-4 bg-slate-50/80 dark:bg-slate-900/60 rounded-xl py-2 pr-3">
            {remote.releaseNotes.slice(0, 2).map((note, idx) => (
              <li key={idx} className="leading-snug">
                {note}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUpgrade}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition cursor-pointer"
          >
            {desktopBridge || remote.windowsExeUrl ? (
              <Download className="w-3.5 h-3.5" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>立即升级</span>
          </button>
          <button
            type="button"
            onClick={onOpenDetails}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-amber-400 text-xs font-medium text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            查看详情
          </button>
          <div className="flex-1" />
          <button
            type="button"
            onClick={onRemindLater}
            className="text-[11px] text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
          >
            稍后提醒
          </button>
          <button
            type="button"
            onClick={() => onSkipVersion(remote.version)}
            className="text-[11px] text-slate-400 hover:text-rose-500 cursor-pointer"
          >
            跳过此版本
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
