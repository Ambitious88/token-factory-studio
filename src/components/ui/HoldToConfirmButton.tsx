import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';

interface HoldToConfirmButtonProps {
  onConfirm: () => void;
  durationMs?: number;
  disabled?: boolean;
  id?: string;
  title?: string;
  className?: string;
  tone?: 'danger' | 'amber' | 'neutral';
  iconOnly?: boolean;
  label?: string;
  holdingLabel?: string;
  confirmedLabel?: string;
  icon?: React.ReactNode;
}

export const HoldToConfirmButton: React.FC<HoldToConfirmButtonProps> = ({
  onConfirm,
  durationMs = 720,
  disabled = false,
  id,
  title,
  className = '',
  tone = 'danger',
  iconOnly = false,
  label,
  holdingLabel = '继续按住…',
  confirmedLabel = '已执行',
  icon,
}) => {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const rafRef = useRef<number>(0);
  const startRef = useRef<number>(0);
  const doneTimerRef = useRef<number>(0);
  const triggeredRef = useRef<boolean>(false);

  const cancelHold = () => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    setHolding(false);
    if (!triggeredRef.current) {
      setProgress(0);
    }
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (doneTimerRef.current) window.clearTimeout(doneTimerRef.current);
    };
  }, []);

  const startHold = () => {
    if (disabled || confirmed) return;
    triggeredRef.current = false;
    setHolding(true);
    startRef.current = performance.now();

    const step = (now: number) => {
      const elapsed = now - startRef.current;
      const ratio = Math.min(1, elapsed / durationMs);
      setProgress(ratio);
      if (ratio >= 1) {
        triggeredRef.current = true;
        rafRef.current = 0;
        setHolding(false);
        setConfirmed(true);
        onConfirm();
        doneTimerRef.current = window.setTimeout(() => {
          setConfirmed(false);
          setProgress(0);
          triggeredRef.current = false;
        }, 1200);
        return;
      }
      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
  };

  const fillClass =
    tone === 'danger'
      ? 'bg-rose-500/25 dark:bg-rose-500/35'
      : tone === 'amber'
      ? 'bg-amber-500/25 dark:bg-amber-400/30'
      : 'bg-blue-500/20 dark:bg-sky-400/25';

  const barClass =
    tone === 'danger'
      ? 'bg-rose-500'
      : tone === 'amber'
      ? 'bg-amber-500 dark:bg-amber-400'
      : 'bg-blue-600 dark:bg-sky-400';

  return (
    <button
      type="button"
      id={id}
      disabled={disabled}
      title={title ?? (label ? `按住 ${(durationMs / 1000).toFixed(1)} 秒确认：${label}` : '长按确认')}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        startHold();
      }}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          cancelHold();
        }
      }}
      className={`relative overflow-hidden select-none touch-none ${className}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 origin-left ${fillClass} ${
          holding ? '' : 'transition-transform duration-200 ease-out'
        }`}
        style={{ transform: `scaleX(${progress.toFixed(4)})` }}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 right-0 bottom-0 h-[2px] origin-left ${barClass} ${
          holding ? '' : 'transition-transform duration-200 ease-out'
        }`}
        style={{ transform: `scaleX(${progress.toFixed(4)})` }}
      />
      <span className="relative z-10 inline-flex items-center justify-center gap-1">
        {confirmed ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : icon}
        {!iconOnly && (
          <span>{confirmed ? confirmedLabel : holding ? holdingLabel : label}</span>
        )}
      </span>
    </button>
  );
};
