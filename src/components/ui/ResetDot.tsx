import React from 'react';
import { RotateCcw } from 'lucide-react';

interface ResetDotProps {
  modified: boolean;
  defaultHint?: string;
  syncedLabel?: string;
  onReset: () => void;
}

export const ResetDot: React.FC<ResetDotProps> = ({
  modified,
  defaultHint,
  syncedLabel = '随方案',
  onReset,
}) => {
  if (!modified) {
    return (
      <span className="text-[9.5px] font-medium text-emerald-600/80 dark:text-emerald-400/80 select-none">
        {syncedLabel}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onReset();
      }}
      title={defaultHint ? `已手动修改 · 点击恢复方案值（${defaultHint}）` : '已手动修改 · 点击恢复方案默认值'}
      className="group inline-flex items-center gap-1 px-1.5 py-0.5 -my-0.5 rounded-full text-[9.5px] font-semibold text-blue-600 dark:text-amber-300 bg-blue-500/10 dark:bg-amber-400/12 hover:bg-blue-500/20 dark:hover:bg-amber-400/25 transition-all cursor-pointer"
    >
      <span className="relative flex items-center justify-center w-2.5 h-2.5">
        <span className="w-1.5 h-1.5 rounded-full bg-blue-500 dark:bg-amber-400 group-hover:scale-0 transition-transform duration-150" />
        <RotateCcw className="w-2.5 h-2.5 absolute inset-0 scale-0 group-hover:scale-100 group-hover:-rotate-45 transition-transform duration-150" />
      </span>
      <span>{defaultHint ? `回 ${defaultHint}` : '恢复'}</span>
    </button>
  );
};
