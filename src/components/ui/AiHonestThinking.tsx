import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Loader2, Square } from 'lucide-react';

export interface ThinkingStepItem {
  id: string;
  label: string;
  status: 'pending' | 'active' | 'done';
  durationMs?: number;
}

interface AiHonestThinkingProps {
  active: boolean;
  steps: ThinkingStepItem[];
  totalMs: number;
  providerLabel: string;
  onStop?: () => void;
}

export const AiHonestThinking: React.FC<AiHonestThinkingProps> = ({
  active,
  steps,
  totalMs,
  providerLabel,
  onStop,
}) => {
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (active) {
      setExpanded(true);
    } else if (steps.length > 0) {
      const timer = window.setTimeout(() => setExpanded(false), 650);
      return () => window.clearTimeout(timer);
    }
  }, [active, steps.length]);

  if (steps.length === 0) return null;

  const doneCount = steps.filter((s) => s.status === 'done').length;
  const activeStep = steps.find((s) => s.status === 'active');
  const secStr = `${(totalMs / 1000).toFixed(1)}s`;

  return (
    <div
      id="panel-ai-honest-thinking"
      className={`rounded-xl border text-xs overflow-hidden transition-colors ${
        active
          ? 'border-amber-300/80 dark:border-amber-500/40 bg-amber-50/60 dark:bg-amber-950/20'
          : 'border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/55'
      }`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
        >
          {active ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500 dark:text-amber-400 shrink-0" />
          ) : (
            <span className="w-4 h-4 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Check className="w-2.5 h-2.5" />
            </span>
          )}
          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
            {active
              ? activeStep?.label ?? '正在推理架构配置…'
              : `已完成思考 · ${doneCount} 步 · 用时 ${secStr}`}
          </span>
          <span className="hidden sm:inline text-[10px] font-mono text-slate-400 shrink-0">
            {providerLabel} · {secStr}
          </span>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          )}
        </button>

        {active && onStop && (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-rose-300 dark:border-rose-700 bg-white/80 dark:bg-slate-900 text-[10px] font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0 cursor-pointer"
          >
            <Square className="w-2.5 h-2.5 fill-current" />
            <span>停止</span>
          </button>
        )}
      </div>

      {expanded && (
        <div className="px-3 pb-2.5 pt-1 border-t border-slate-200/60 dark:border-white/8 space-y-1.5">
          {steps.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="flex items-center gap-2 min-w-0">
                {s.status === 'done' ? (
                  <Check className="w-3 h-3 text-emerald-500 shrink-0" />
                ) : s.status === 'active' ? (
                  <Loader2 className="w-3 h-3 animate-spin text-amber-500 shrink-0" />
                ) : (
                  <span className="w-2 h-2 ml-0.5 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0" />
                )}
                <span
                  className={`truncate ${
                    s.status === 'pending'
                      ? 'text-slate-400 dark:text-slate-500'
                      : s.status === 'active'
                      ? 'font-semibold text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {s.label}
                </span>
              </span>
              {s.durationMs !== undefined && (
                <span className="font-mono text-[10px] text-slate-400 shrink-0">
                  {(s.durationMs / 1000).toFixed(2)}s
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
