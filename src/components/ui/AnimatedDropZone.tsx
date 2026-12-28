import React, { useRef, useState } from 'react';
import { CheckCircle2, Loader2, Upload } from 'lucide-react';

interface AnimatedDropZoneProps {
  accept: string;
  onFileSelected: (file: File) => void | Promise<void>;
  busy?: boolean;
  disabled?: boolean;
  title: string;
  subtitle: string;
  badgeText?: string;
  tone?: 'orange' | 'emerald';
  id?: string;
}

export const AnimatedDropZone: React.FC<AnimatedDropZoneProps> = ({
  accept,
  onFileSelected,
  busy = false,
  disabled = false,
  title,
  subtitle,
  badgeText,
  tone = 'emerald',
  id,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [justDropped, setJustDropped] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file || busy || disabled) return;
    setJustDropped(true);
    try {
      await onFileSelected(file);
    } finally {
      window.setTimeout(() => setJustDropped(false), 1200);
    }
  };

  const accentBorder = dragOver
    ? tone === 'orange'
      ? 'border-orange-500 bg-orange-500/12 scale-[1.01]'
      : 'border-emerald-500 bg-emerald-500/12 scale-[1.01]'
    : justDropped
    ? 'border-solid border-emerald-500 bg-emerald-500/10'
    : tone === 'orange'
    ? 'border-dashed border-orange-300/90 dark:border-orange-500/45 hover:border-orange-500 bg-white/70 dark:bg-slate-900/45'
    : 'border-dashed border-emerald-300/90 dark:border-emerald-500/45 hover:border-emerald-500 bg-emerald-50/35 dark:bg-emerald-950/15';

  const iconBg =
    tone === 'orange'
      ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400'
      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400';

  return (
    <div
      id={id}
      role="button"
      tabIndex={disabled ? -1 : 0}
      onClick={() => !disabled && !busy && inputRef.current?.click()}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !disabled && !busy) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled && !busy) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        void handleFile(file);
      }}
      className={`relative rounded-xl border-2 px-3.5 py-2.5 flex items-center justify-between gap-3 transition-all duration-200 cursor-pointer select-none ${accentBorder} ${
        dragOver ? 'dawn-drop-active' : ''
      } ${disabled ? 'opacity-50 pointer-events-none' : ''}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void handleFile(f);
        }}
      />

      <div className="flex items-center gap-2.5 min-w-0">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-transform ${dragOver ? 'scale-110' : ''} ${iconBg}`}>
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : justDropped ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          ) : (
            <Upload className={`w-4 h-4 transition-transform ${dragOver ? '-translate-y-0.5' : ''}`} />
          )}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
            {busy ? '正在解析文件…' : dragOver ? '松开鼠标立即导入文件' : title}
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
            {subtitle}
          </div>
        </div>
      </div>

      {badgeText && (
        <span className="shrink-0 px-2.5 py-1 rounded-full bg-white/90 dark:bg-slate-800 border border-slate-200/80 dark:border-white/10 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200">
          {badgeText}
        </span>
      )}
    </div>
  );
};
