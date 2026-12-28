import React from 'react';
import { Keyboard } from 'lucide-react';

interface ShortcutRevealHudProps {
  visible: boolean;
}

const SHORTCUT_LIST = [
  { keys: 'Ctrl + K', label: '聚光命令面板' },
  { keys: 'Ctrl + 1~6', label: '秒切 6 大工作台' },
  { keys: 'Ctrl + E', label: '导出方案交付物' },
  { keys: 'Ctrl + Shift + L', label: '圆形涟漪换肤' },
  { keys: 'Ctrl + Shift + P', label: '六叶光圈脱敏' },
  { keys: '按住 Alt', label: '架构图光学放大镜' },
];

export const ShortcutRevealHud: React.FC<ShortcutRevealHudProps> = ({ visible }) => {
  return (
    <div
      id="hud-shortcut-reveal"
      aria-hidden={!visible}
      className={`no-print pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-50 transition-all duration-200 ease-out ${
        visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-95'
      }`}
    >
      <div className="flex flex-wrap items-center justify-center gap-2.5 px-4 py-2 rounded-2xl border border-slate-300/80 dark:border-amber-400/35 bg-white/95 dark:bg-slate-950/92 shadow-2xl text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-bold text-rose-600 dark:text-amber-300 pr-1 border-r border-slate-200 dark:border-white/15">
          <Keyboard className="w-3.5 h-3.5" />
          <span>快捷键浮现</span>
        </span>
        {SHORTCUT_LIST.map((sc) => (
          <span key={sc.keys} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <kbd className="px-1.5 py-0.5 rounded-md border border-slate-300 dark:border-white/20 bg-slate-100 dark:bg-white/10 font-mono text-[10px] font-bold text-slate-900 dark:text-amber-200 shadow-2xs">
              {sc.keys}
            </kbd>
            <span>{sc.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
};
