import React, { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopyDoneButtonProps {
  onCopy: () => boolean | void | Promise<boolean | void>;
  label?: string;
  doneLabel?: string;
  id?: string;
  title?: string;
  className?: string;
  compactText?: boolean;
}

export const CopyDoneButton: React.FC<CopyDoneButtonProps> = ({
  onCopy,
  label = '复制',
  doneLabel = '已复制',
  id,
  title = '复制到剪贴板',
  className = '',
  compactText = false,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(t);
  }, [copied]);

  const handleClick = async () => {
    const res = await onCopy();
    if (res !== false) {
      setCopied(true);
    }
  };

  return (
    <button
      type="button"
      id={id}
      title={title}
      onClick={() => void handleClick()}
      className={`inline-flex items-center gap-1 overflow-hidden transition-colors cursor-pointer ${
        copied ? 'border-emerald-400/70 dark:border-emerald-500/60 text-emerald-600 dark:text-emerald-300' : ''
      } ${className}`}
    >
      <span className="relative inline-block w-3.5 h-3.5 overflow-hidden shrink-0">
        <span
          className="flex flex-col transition-transform duration-250 ease-out motion-reduce:transition-none"
          style={{ transform: copied ? 'translateY(-50%)' : 'translateY(0)' }}
        >
          <span className="flex items-center justify-center w-3.5 h-3.5">
            <Copy className="w-3.5 h-3.5" />
          </span>
          <span className="flex items-center justify-center w-3.5 h-3.5 text-emerald-500">
            <Check className="w-3.5 h-3.5" />
          </span>
        </span>
      </span>
      <span
        className={`relative inline-block h-[1.25em] overflow-hidden leading-[1.25em] ${
          compactText ? 'hidden sm:inline-block' : ''
        }`}
      >
        <span
          className="flex flex-col transition-transform duration-250 ease-out motion-reduce:transition-none"
          style={{ transform: copied ? 'translateY(-50%)' : 'translateY(0)' }}
        >
          <span className="block h-[1.25em]">{label}</span>
          <span className="block h-[1.25em] font-semibold text-emerald-600 dark:text-emerald-300">
            {doneLabel}
          </span>
        </span>
      </span>
    </button>
  );
};
