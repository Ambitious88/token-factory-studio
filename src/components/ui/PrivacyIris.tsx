import React, { createContext, useContext, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PrivacyContextValue {
  privacyMode: boolean;
  togglePrivacyMode: () => void;
}

const PrivacyModeContext = createContext<PrivacyContextValue>({
  privacyMode: false,
  togglePrivacyMode: () => {},
});

export const PrivacyModeProvider: React.FC<{
  privacyMode: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ privacyMode, onToggle, children }) => {
  return (
    <PrivacyModeContext.Provider value={{ privacyMode, togglePrivacyMode: onToggle }}>
      {children}
    </PrivacyModeContext.Provider>
  );
};

export function usePrivacyMode(): PrivacyContextValue {
  return useContext(PrivacyModeContext);
}

const BLADE_ANGLES = [0, 60, 120, 180, 240, 300];

const IrisApertureSvg: React.FC<{ closed: boolean; peeking?: boolean; size?: number }> = ({
  closed,
  peeking = false,
  size = 18,
}) => {
  const rotOffset = closed ? (peeking ? 22 : 44) : 0;
  const bladeShift = closed ? (peeking ? 3.2 : 0.6) : 7.5;

  return (
    <svg viewBox="0 0 36 36" width={size} height={size} className="shrink-0 overflow-visible">
      <defs>
        <clipPath id="iris-clip-circle">
          <circle cx="18" cy="18" r="15" />
        </clipPath>
      </defs>
      <circle
        cx="18"
        cy="18"
        r="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeOpacity="0.85"
      />
      <g clipPath="url(#iris-clip-circle)">
        {BLADE_ANGLES.map((ang) => (
          <g
            key={ang}
            style={{
              transformOrigin: '18px 18px',
              transform: `rotate(${ang + rotOffset}deg)`,
              transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <path
              d={`M 18 ${18 - bladeShift} L 34 6 L 34 26 Z`}
              fill="currentColor"
              fillOpacity={closed ? 0.88 : 0.25}
              stroke="#0f172a"
              strokeWidth="0.9"
              style={{ transition: 'all 380ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          </g>
        ))}
      </g>
    </svg>
  );
};

interface PrivacyIrisToggleProps {
  active: boolean;
  onToggle: () => void;
  shortcutHint?: boolean;
}

export const PrivacyIrisToggle: React.FC<PrivacyIrisToggleProps> = ({
  active,
  onToggle,
  shortcutHint = false,
}) => {
  return (
    <button
      type="button"
      id="btn-toggle-privacy-iris"
      onClick={onToggle}
      title={
        active
          ? '投屏脱敏已开启（Ctrl+Shift+P）：敏感毛利、内部底价与单价已被六叶光圈遮蔽，悬停可窥看'
          : '开启「投屏脱敏」（Ctrl+Shift+P）：用六叶机械光圈一键遮蔽内部毛利、上游成本与底价'
      }
      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full neu-capsule text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
        active
          ? 'ring-1 ring-amber-400/70 text-amber-700 dark:text-amber-300 bg-amber-500/12'
          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
      }`}
    >
      <IrisApertureSvg closed={active} size={15} />
      <span className="hidden xl:inline">{active ? '已脱敏' : '脱敏'}</span>
      {shortcutHint && (
        <kbd className="px-1 rounded bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 font-mono text-[9px] font-bold">
          P
        </kbd>
      )}
    </button>
  );
};

interface PrivacyIrisMaskProps {
  label?: string;
  className?: string;
  children: React.ReactNode;
}

export const PrivacyIrisMask: React.FC<PrivacyIrisMaskProps> = ({
  label = '内部敏感财务已光圈脱敏',
  className = '',
  children,
}) => {
  const { privacyMode } = usePrivacyMode();
  const [peeking, setPeeking] = useState(false);

  if (!privacyMode) {
    return <>{children}</>;
  }

  return (
    <div
      className={`relative rounded-2xl overflow-hidden ${className}`}
      onMouseEnter={() => setPeeking(true)}
      onMouseLeave={() => setPeeking(false)}
    >
      <div
        className="transition-all duration-300"
        style={{
          filter: peeking ? 'blur(1.5px)' : 'blur(10px)',
          opacity: peeking ? 0.82 : 0.25,
        }}
      >
        {children}
      </div>

      <div
        className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-3 text-center transition-all duration-300 ${
          peeking
            ? 'bg-slate-950/15 dark:bg-slate-950/20'
            : 'bg-slate-900/55 dark:bg-slate-950/75'
        }`}
      >
        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border shadow-lg transition-all duration-300 ${
            peeking
              ? 'border-amber-400/70 bg-slate-950/80 text-amber-300 scale-90 -translate-y-1 opacity-80'
              : 'border-white/20 bg-slate-950/90 text-white scale-100'
          }`}
        >
          <IrisApertureSvg closed={true} peeking={peeking} size={18} />
          <span className="text-[11px] font-bold">
            {peeking ? '光圈微启 · 演讲者窥看中' : label}
          </span>
          {peeking ? <Eye className="w-3.5 h-3.5 text-amber-300" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
        </div>
        {!peeking && (
          <span className="text-[10px] text-slate-200/80 font-medium">
            鼠标悬停可开缝预览 · 顶部点「已脱敏」恢复显示
          </span>
        )}
      </div>
    </div>
  );
};
