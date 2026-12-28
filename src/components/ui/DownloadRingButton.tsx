import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';

interface DownloadRingButtonProps {
  onClick: () => void | Promise<void>;
  busy?: boolean;
  disabled?: boolean;
  id?: string;
  title?: string;
  label: string;
  busyLabel?: string;
  doneLabel?: string;
  icon: React.ReactNode;
  className?: string;
}

export const DownloadRingButton: React.FC<DownloadRingButtonProps> = ({
  onClick,
  busy = false,
  disabled = false,
  id,
  title,
  label,
  busyLabel = '生成中',
  doneLabel = '已下载',
  icon,
  className = '',
}) => {
  const [internalBusy, setInternalBusy] = useState(false);
  const [done, setDone] = useState(false);

  const isBusy = busy || internalBusy;

  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setDone(false), 1600);
    return () => window.clearTimeout(t);
  }, [done]);

  const handleClick = async () => {
    if (disabled || isBusy) return;
    setInternalBusy(true);
    setDone(false);
    try {
      await onClick();
      setDone(true);
    } finally {
      setInternalBusy(false);
    }
  };

  return (
    <button
      type="button"
      id={id}
      title={title}
      disabled={disabled || isBusy}
      onClick={() => void handleClick()}
      className={`relative overflow-hidden inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-65 ${className}`}
    >
      <span className="relative flex items-center justify-center w-4 h-4 shrink-0">
        {isBusy ? (
          <svg viewBox="0 0 20 20" className="w-4 h-4 animate-spin">
            <circle
              cx="10"
              cy="10"
              r="7.5"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.25"
              strokeWidth="2.2"
            />
            <circle
              cx="10"
              cy="10"
              r="7.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeDasharray="34"
              strokeDashoffset="12"
              strokeLinecap="round"
            />
          </svg>
        ) : done ? (
          <Check className="w-3.5 h-3.5 text-emerald-300 scale-110 transition-transform" />
        ) : (
          icon
        )}
      </span>
      <span>{isBusy ? busyLabel : done ? doneLabel : label}</span>
    </button>
  );
};
