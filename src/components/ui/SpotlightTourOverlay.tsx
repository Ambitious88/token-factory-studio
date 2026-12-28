import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Presentation, X } from 'lucide-react';

export interface TourStepDef {
  id: string;
  targetSelector: string;
  title: string;
  desc: string;
  tip?: string;
}

interface SpotlightTourOverlayProps {
  open: boolean;
  steps: TourStepDef[];
  onClose: () => void;
}

interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const SpotlightTourOverlay: React.FC<SpotlightTourOverlayProps> = ({
  open,
  steps,
  onClose,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<RectBox | null>(null);
  const [vp, setVp] = useState({ w: 1280, h: 720 });

  useEffect(() => {
    if (open) setStepIdx(0);
  }, [open]);

  const currentStep = steps[stepIdx] ?? steps[0];

  useEffect(() => {
    if (!open || !currentStep) return;

    const measure = () => {
      setVp({ w: window.innerWidth, h: window.innerHeight });
      const el = document.querySelector<HTMLElement>(currentStep.targetSelector);
      if (!el) {
        setRect({
          x: window.innerWidth / 2 - 180,
          y: window.innerHeight / 2 - 70,
          w: 360,
          h: 140,
        });
        return;
      }
      const r = el.getBoundingClientRect();
      const pad = 8;
      setRect({
        x: Math.max(6, r.left - pad),
        y: Math.max(6, r.top - pad),
        w: Math.max(40, r.width + pad * 2),
        h: Math.max(28, r.height + pad * 2),
      });
    };

    measure();
    window.addEventListener('resize', measure);
    const timer = window.setInterval(measure, 350);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setStepIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('keydown', onKey);
      window.clearInterval(timer);
    };
  }, [open, currentStep, steps.length, onClose]);

  if (!open || !currentStep || !rect) return null;

  const isLast = stepIdx === steps.length - 1;
  const placeAbove = rect.y > vp.h * 0.56;
  const cardLeft = Math.max(16, Math.min(vp.w - 360, rect.x + rect.w / 2 - 172));
  const cardTop = placeAbove
    ? Math.max(16, rect.y - 188)
    : Math.min(vp.h - 196, rect.y + rect.h + 16);

  return (
    <div id="overlay-spotlight-tour" className="no-print fixed inset-0 z-50 pointer-events-none">
      <svg
        width={vp.w}
        height={vp.h}
        className="fixed inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          <mask id="spotlight-tour-mask">
            <rect x="0" y="0" width={vp.w} height={vp.h} fill="#ffffff" />
            <rect
              x={rect.x}
              y={rect.y}
              width={rect.w}
              height={rect.h}
              rx="14"
              fill="#000000"
              style={{ transition: 'all 360ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={vp.w}
          height={vp.h}
          fill="rgba(5, 8, 18, 0.68)"
          mask="url(#spotlight-tour-mask)"
        />
        <rect
          x={rect.x}
          y={rect.y}
          width={rect.w}
          height={rect.h}
          rx="14"
          fill="none"
          stroke="#fbbf24"
          strokeWidth="2.2"
          style={{ transition: 'all 360ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>

      <div
        className="pointer-events-auto fixed w-[344px] rounded-2xl border border-amber-400/55 bg-white/97 dark:bg-[#0d111d]/97 shadow-[0_24px_60px_rgba(0,0,0,0.5)] p-4 space-y-2.5 text-xs transition-all duration-350 ease-out"
        style={{ left: `${cardLeft}px`, top: `${cardTop}px` }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono font-bold text-amber-600 dark:text-amber-300">
            <Presentation className="w-3.5 h-3.5" />
            <span>舞台追光导览 · {stepIdx + 1} / {steps.length}</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            title="退出演示导览 (Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="text-sm font-bold text-slate-900 dark:text-white">
          {currentStep.title}
        </div>
        <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
          {currentStep.desc}
        </p>
        {currentStep.tip && (
          <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 px-2.5 py-1.5 text-[10.5px] text-amber-800 dark:text-amber-200">
            💡 {currentStep.tip}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-white/10">
          <div className="flex items-center gap-1">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === stepIdx ? 'w-5 bg-amber-500' : 'w-1.5 bg-slate-300 dark:bg-slate-600'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-slate-200 dark:border-white/15 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>上一步</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) onClose();
                else setStepIdx((i) => i + 1);
              }}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-[11px] font-bold cursor-pointer"
            >
              <span>{isLast ? '完成导览' : '下一步'}</span>
              {isLast ? <Check className="w-3 h-3" /> : <ArrowRight className="w-3 h-3" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
