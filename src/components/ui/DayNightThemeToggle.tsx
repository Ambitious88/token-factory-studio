import React, { useRef } from 'react';
import type { ThemeMode } from '../../types';

interface DayNightThemeToggleProps {
  theme: ThemeMode;
  onToggleWithOrigin: (originEl: HTMLElement | null) => void;
  id?: string;
  className?: string;
}

export const DayNightThemeToggle: React.FC<DayNightThemeToggleProps> = ({
  theme,
  onToggleWithOrigin,
  id = 'btn-theme-ripple-toggle',
  className = '',
}) => {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const isDark = theme === 'dark';

  return (
    <button
      ref={btnRef}
      type="button"
      id={id}
      onClick={() => onToggleWithOrigin(btnRef.current)}
      role="switch"
      aria-checked={!isDark}
      aria-label={isDark ? '切换到商务白纸皮肤' : '切换到神经暗夜皮肤'}
      title={isDark ? '切换为商务白纸皮肤（Ctrl+Shift+L · 圆形涟漪换肤）' : '切换为神经暗夜皮肤（Ctrl+Shift+L · 圆形涟漪换肤）'}
      className={`group relative inline-flex items-center w-[58px] h-[30px] p-[3px] rounded-full border transition-all duration-500 cursor-pointer shrink-0 overflow-hidden ${
        isDark
          ? 'bg-gradient-to-r from-[#0b1022] via-[#131b36] to-[#1e2948] border-amber-400/35 shadow-[inset_0_1px_6px_rgba(0,0,0,0.65),0_0_14px_rgba(255,184,77,0.18)]'
          : 'bg-gradient-to-r from-[#bae6fd] via-[#e0f2fe] to-[#fef3c7] border-sky-300/90 shadow-[inset_0_1px_4px_rgba(14,116,144,0.18),0_2px_8px_rgba(56,189,248,0.22)]'
      } ${className}`}
    >
      <svg
        viewBox="0 0 58 30"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 w-full h-full transition-all duration-500 ${
          isDark ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
        }`}
      >
        <circle cx="35" cy="9" r="1.2" fill="#fde68a" className="animate-pulse" />
        <circle cx="44" cy="14" r="0.9" fill="#fef3c7" />
        <circle cx="39" cy="21" r="1.1" fill="#93c5fd" />
        <path d="M48 8 L48.8 10 L50.8 10.8 L48.8 11.6 L48 13.6 L47.2 11.6 L45.2 10.8 L47.2 10 Z" fill="#fcd34d" />
      </svg>

      <svg
        viewBox="0 0 58 30"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 w-full h-full transition-all duration-500 ${
          !isDark ? 'opacity-95 translate-y-0' : 'opacity-0 translate-y-2'
        }`}
      >
        <circle cx="13" cy="21" r="5" fill="#ffffff" fillOpacity="0.82" />
        <circle cx="19" cy="19" r="6" fill="#ffffff" fillOpacity="0.9" />
        <circle cx="25" cy="22" r="4.5" fill="#ffffff" fillOpacity="0.8" />
      </svg>

      <span
        aria-hidden="true"
        className="relative z-10 flex items-center justify-center w-[22px] h-[22px] rounded-full transition-transform duration-500 ease-[cubic-bezier(0.34,1.35,0.64,1)] motion-reduce:transition-none"
        style={{
          transform: isDark ? 'translateX(0px)' : 'translateX(28px)',
          background: isDark
            ? 'radial-gradient(circle at 35% 35%, #fef08a 0%, #f59e0b 100%)'
            : 'radial-gradient(circle at 35% 35%, #fffbeb 0%, #fbbf24 60%, #f97316 100%)',
          boxShadow: isDark
            ? '0 0 10px rgba(251, 191, 36, 0.65)'
            : '0 0 12px rgba(245, 158, 11, 0.75)',
        }}
      >
        <span
          className="absolute rounded-full transition-all duration-500 ease-out"
          style={{
            width: '16px',
            height: '16px',
            top: '-2px',
            right: '-3px',
            backgroundColor: '#131b36',
            transform: isDark ? 'scale(1)' : 'scale(0)',
            opacity: isDark ? 1 : 0,
          }}
        />
      </span>
    </button>
  );
};
