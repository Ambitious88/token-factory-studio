import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type { CatalogData } from '../../engine/calculator';
import type { AiRecommendation, SolutionInput } from '../../types';
import { buildRecommendationDiffs } from '../../utils/uiMicroMath';

interface AiApprovalGateProps {
  recommendation: AiRecommendation;
  currentInput: SolutionInput;
  catalog: CatalogData;
  onApprove: (rec: AiRecommendation, target: 'summary' | 'step2') => void;
  onUndoApply?: (previousSnapshot: SolutionInput) => void;
}

export const AiApprovalGate: React.FC<AiApprovalGateProps> = ({
  recommendation,
  currentInput,
  catalog,
  onApprove,
  onUndoApply,
}) => {
  const [status, setStatus] = useState<'pending' | 'approved' | 'dismissed'>('pending');
  const [undoSnapshot, setUndoSnapshot] = useState<SolutionInput | null>(null);
  const [undoSecondsLeft, setUndoSecondsLeft] = useState<number>(0);

  const diffs = useMemo(
    () => buildRecommendationDiffs(currentInput, recommendation, catalog),
    [currentInput, recommendation, catalog]
  );
  const changedCount = diffs.filter((d) => d.changed).length;

  useEffect(() => {
    if (undoSecondsLeft <= 0) return;
    const timer = window.setTimeout(() => {
      setUndoSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [undoSecondsLeft]);

  const handleApprove = (target: 'summary' | 'step2') => {
    setUndoSnapshot({ ...currentInput });
    setStatus('approved');
    setUndoSecondsLeft(6);
    onApprove(recommendation, target);
  };

  if (status === 'dismissed') {
    return (
      <div className="w-full max-w-[96%] rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span>已暂缓应用此 AI 配置建议（当前方案参数未变动）</span>
        <button
          type="button"
          onClick={() => setStatus('pending')}
          className="text-blue-600 dark:text-amber-300 font-semibold hover:underline cursor-pointer shrink-0"
        >
          重新查看
        </button>
      </div>
    );
  }

  return (
    <div
      id="card-ai-approval-gate"
      className="w-full max-w-[96%] rounded-xl border border-indigo-200/90 dark:border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-950/35 p-3 space-y-2.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
          {status === 'approved' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
          )}
          <span>{status === 'approved' ? '已批准并写入当前方案' : 'AI 配置变更审批门控'}</span>
        </span>
        <div className="flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9.5px] font-semibold">
            {changedCount} 项变更
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 text-[9.5px] font-mono text-indigo-700 dark:text-indigo-300">
            <Sparkles className="w-2.5 h-2.5 inline mr-1" />
            {recommendation.source === 'cloud' ? '云端大模型' : '本地规则引擎'}
          </span>
        </div>
      </div>

      <div className="rounded-lg bg-white/80 dark:bg-slate-900/65 border border-indigo-100 dark:border-white/8 divide-y divide-slate-100 dark:divide-white/8">
        {diffs.map((row) => (
          <div key={row.field} className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]">
            <span className="text-slate-500 dark:text-slate-400 shrink-0 w-14">{row.field}</span>
            <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-end font-mono">
              {row.changed ? (
                <>
                  <span className="text-[10px] text-slate-400 line-through truncate max-w-[110px]">
                    {row.before}
                  </span>
                  <ArrowRight className="w-3 h-3 text-amber-500 shrink-0" />
                  <span className="font-bold text-indigo-900 dark:text-amber-300 truncate">
                    {row.after}
                  </span>
                </>
              ) : (
                <span className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                  {row.after}（不变）
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {status === 'approved' ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
          <span className="text-emerald-700 dark:text-emerald-300 font-medium">
            新架构参数已生效，可随时继续微调。
          </span>
          {onUndoApply && undoSnapshot && undoSecondsLeft > 0 && (
            <button
              type="button"
              onClick={() => {
                onUndoApply(undoSnapshot);
                setStatus('pending');
                setUndoSecondsLeft(0);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-amber-400/70 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>撤回刚才改动 ({undoSecondsLeft}s)</span>
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="btn-ai-apply-summary"
              onClick={() => handleApprove('summary')}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white dark:bg-amber-400 dark:hover:bg-amber-300 dark:text-slate-950 text-[11px] font-bold shadow-xs cursor-pointer"
            >
              <span>批准并直达总览</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              id="btn-ai-apply-step"
              onClick={() => handleApprove('step2')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-indigo-300 dark:border-indigo-600 bg-white/80 dark:bg-slate-900/60 text-[11px] font-semibold text-indigo-700 dark:text-indigo-200 hover:opacity-90 cursor-pointer"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>批准并逐步微调</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setStatus('dismissed')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>暂不应用</span>
          </button>
        </div>
      )}
    </div>
  );
};
