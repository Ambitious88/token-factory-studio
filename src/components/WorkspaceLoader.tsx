import React from 'react';
import { Activity } from 'lucide-react';

interface WorkspaceLoaderProps {
  title: string;
  subtitle?: string;
  compact?: boolean;
}

export const WorkspaceLoader: React.FC<WorkspaceLoaderProps> = ({
  title,
  subtitle = '首次进入正在初始化组件与数据画布，请稍候…',
  compact = false,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`w-full flex flex-col items-center justify-center select-none ${
        compact ? 'min-h-[380px] h-full py-12' : 'h-full py-16'
      }`}
    >
      <div className="neural-card rounded-2xl px-8 py-7 flex flex-col items-center gap-4 max-w-xs w-full mx-4">
        {/* Dual Orbital Spinner */}
        <div className="relative w-14 h-14 flex items-center justify-center">
          <div
            className="absolute inset-0 rounded-full border-2 border-transparent border-t-rose-500 dark:border-t-amber-400 border-r-rose-400/35 dark:border-r-amber-300/35 animate-spin"
            style={{ animationDuration: '1.15s' }}
          />
          <div
            className="absolute inset-2 rounded-full border-2 border-transparent border-b-sky-500 dark:border-b-sky-400 border-l-indigo-400/40 animate-spin"
            style={{ animationDuration: '1.6s', animationDirection: 'reverse' }}
          />
          <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-rose-500 via-amber-500 to-orange-500 dark:from-amber-400 dark:to-orange-500 text-white dark:text-slate-950 flex items-center justify-center shadow-sm">
            <Activity className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* Text */}
        <div className="text-center space-y-1">
          <div className="text-xs font-bold text-slate-900 dark:text-white tracking-wide">
            {title}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {subtitle}
          </div>
        </div>

        {/* Smooth GPU-composited indeterminate progress bar */}
        <div className="w-44 h-1 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
          <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-sky-400 loader-bar-anim" />
        </div>
      </div>
    </div>
  );
};
