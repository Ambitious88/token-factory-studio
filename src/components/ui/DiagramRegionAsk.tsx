import React, { useMemo, useRef, useState } from 'react';
import { Bot, Loader2, Send, Sparkles, X } from 'lucide-react';
import { isProviderConfigured, sendLlmRequest } from '../../engine/aiAdvisor';
import type { AiSettingsState, CalculatedSolution } from '../../types';
import { resolveDiagramRegionContext, type NormalizedRegion } from '../../utils/stage23Effects';

interface DiagramRegionAskProps {
  active: boolean;
  diagramTitle: string;
  solution?: CalculatedSolution;
  aiSettings?: AiSettingsState;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onCloseMode: () => void;
}

interface BoxPx {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const DiagramRegionAsk: React.FC<DiagramRegionAskProps> = ({
  active,
  diagramTitle,
  solution,
  aiSettings,
  containerRef,
  onCloseMode,
}) => {
  const [drawing, setDrawing] = useState(false);
  const [boxPx, setBoxPx] = useState<BoxPx | null>(null);
  const [normRegion, setNormRegion] = useState<NormalizedRegion | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [answerSource, setAnswerSource] = useState<'cloud' | 'local' | null>(null);
  const [busy, setBusy] = useState(false);

  const startRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const activeProvider = useMemo(() => {
    if (!aiSettings) return undefined;
    return aiSettings.providers.find((p) => p.id === aiSettings.activeProviderId) ?? aiSettings.providers[0];
  }, [aiSettings]);
  const cloudReady = isProviderConfigured(activeProvider);

  const regionCtx = useMemo(() => {
    if (!normRegion) return null;
    return resolveDiagramRegionContext(diagramTitle, normRegion, solution);
  }, [diagramTitle, normRegion, solution]);

  if (!active) return null;

  const clearSelection = () => {
    setBoxPx(null);
    setNormRegion(null);
    setQuestion('');
    setAnswer(null);
    setAnswerSource(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const container = containerRef.current;
    if (!container) return;
    e.stopPropagation();
    const rect = container.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    startRef.current = { x, y };
    setDrawing(true);
    setAnswer(null);
    setAnswerSource(null);
    setBoxPx({ x, y, w: 0, h: 0 });
    setNormRegion(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawing) return;
    const container = containerRef.current;
    if (!container) return;
    e.stopPropagation();
    const rect = container.getBoundingClientRect();
    const cx = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const cy = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    const sx = startRef.current.x;
    const sy = startRef.current.y;
    setBoxPx({
      x: Math.min(sx, cx),
      y: Math.min(sy, cy),
      w: Math.abs(cx - sx),
      h: Math.abs(cy - sy),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawing) return;
    e.stopPropagation();
    setDrawing(false);
    const container = containerRef.current;
    if (!container || !boxPx) return;
    const rect = container.getBoundingClientRect();
    const finalBox: BoxPx =
      boxPx.w < 24 || boxPx.h < 24
        ? {
            x: Math.max(12, Math.min(rect.width - 172, boxPx.x - 80)),
            y: Math.max(12, Math.min(rect.height - 112, boxPx.y - 50)),
            w: 160,
            h: 100,
          }
        : boxPx;
    setBoxPx(finalBox);
    setNormRegion({
      x: finalBox.x / Math.max(1, rect.width),
      y: finalBox.y / Math.max(1, rect.height),
      w: finalBox.w / Math.max(1, rect.width),
      h: finalBox.h / Math.max(1, rect.height),
    });
  };

  const runAsk = async (rawQ?: string) => {
    const q = (rawQ ?? question).trim();
    if (!q || !regionCtx || busy) return;
    setQuestion(q);
    setBusy(true);

    if (cloudReady && activeProvider && aiSettings) {
      try {
        const reply = await sendLlmRequest(
          activeProvider,
          [
            {
              role: 'system',
              content:
                '你是企业级 AI 算力与 Token 工厂架构师。请针对用户在架构图上框选的特定模块，用简洁、专业、带工程数据依据的中文给出 3-4 条可执行分析（控制在 220 字以内）。',
            },
            {
              role: 'user',
              content: `图纸：${diagramTitle}\n框选子系统：${regionCtx.zoneName}\n当前方案概况：${
                solution
                  ? `${solution.compute.totalGpuServers}台/${solution.compute.totalGpus}卡 ${solution.compute.server.gpuModel}，网络 ${solution.network.computePlane.fabricLabel}，存储 ${solution.storage.totalUsableTB}TB (${solution.storage.aggregateReadGBps}GB/s)，${solution.dcInfra.totalRacks}柜 ${solution.dcInfra.totalItTypicalPowerKw}kW`
                  : '标准架构'
              }\n用户提问：${q}`,
            },
          ],
          aiSettings.useLocalProxy
        );
        setAnswer(reply);
        setAnswerSource('cloud');
        setBusy(false);
        return;
      } catch {
        // Fall back to grounded local engine
      }
    }

    setAnswer(regionCtx.localAnswer(q));
    setAnswerSource('local');
    setBusy(false);
  };

  const containerW = containerRef.current?.clientWidth ?? 900;
  const containerH = containerRef.current?.clientHeight ?? 540;
  const popoverOnLeft = boxPx ? boxPx.x + boxPx.w > containerW * 0.56 : false;
  const popoverTop = boxPx ? Math.max(12, Math.min(containerH - 270, boxPx.y)) : 20;

  return (
    <div
      id="overlay-diagram-region-ask"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="no-print absolute inset-0 z-30 cursor-crosshair select-none"
    >
      {!boxPx && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-950/88 text-amber-300 border border-amber-400/45 text-[11px] font-bold shadow-xl">
          <Sparkles className="w-3.5 h-3.5" />
          <span>按住鼠标左键在架构图上框选任意区域，即刻针对该模块向 AI 提问</span>
        </div>
      )}

      {boxPx ? (
        <>
          <div className="pointer-events-none absolute left-0 right-0 top-0 bg-slate-950/55 transition-opacity" style={{ height: `${boxPx.y}px` }} />
          <div className="pointer-events-none absolute left-0 right-0 bottom-0 bg-slate-950/55 transition-opacity" style={{ top: `${boxPx.y + boxPx.h}px` }} />
          <div className="pointer-events-none absolute left-0 bg-slate-950/55 transition-opacity" style={{ top: `${boxPx.y}px`, height: `${boxPx.h}px`, width: `${boxPx.x}px` }} />
          <div className="pointer-events-none absolute right-0 bg-slate-950/55 transition-opacity" style={{ top: `${boxPx.y}px`, height: `${boxPx.h}px`, left: `${boxPx.x + boxPx.w}px` }} />

          <div
            className="pointer-events-none absolute rounded-xl border-2 border-amber-400 shadow-[0_0_0_2px_rgba(251,191,36,0.22),0_0_28px_rgba(251,191,36,0.35)]"
            style={{
              left: `${boxPx.x}px`,
              top: `${boxPx.y}px`,
              width: `${boxPx.w}px`,
              height: `${boxPx.h}px`,
            }}
          >
            {regionCtx && (
              <span className="absolute -top-6 left-0 px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-bold whitespace-nowrap shadow">
                {regionCtx.zoneName}
              </span>
            )}
          </div>
        </>
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-slate-950/15" />
      )}

      {!drawing && boxPx && regionCtx && (
        <div
          id="card-diagram-region-qa"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="absolute z-40 w-[320px] sm:w-[355px] rounded-2xl border border-amber-400/50 bg-white/97 dark:bg-slate-950/95 shadow-2xl p-3.5 space-y-2.5 text-xs cursor-default"
          style={{
            top: `${popoverTop}px`,
            left: popoverOnLeft
              ? `${Math.max(12, boxPx.x - 368)}px`
              : `${Math.min(containerW - 368, boxPx.x + boxPx.w + 14)}px`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white truncate">
              <Bot className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="truncate">圈选 AI 诊所 · {regionCtx.zoneName}</span>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={clearSelection}
                className="px-1.5 py-0.5 rounded text-[10px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                重框
              </button>
              <button
                type="button"
                onClick={onCloseMode}
                className="p-1 rounded-md text-slate-400 hover:text-rose-500 cursor-pointer"
                title="退出圈选提问"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {regionCtx.quickPrompts.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => void runAsk(qp)}
                className="text-left px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-white/5 hover:border-amber-400 text-[10.5px] text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                {qp}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAsk();
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="针对框选区域直接提问…"
              className="flex-1 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
            />
            <button
              type="submit"
              disabled={!question.trim() || busy}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold disabled:opacity-45 cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            </button>
          </form>

          {answer && (
            <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/35 bg-indigo-50/70 dark:bg-indigo-950/35 p-2.5 space-y-1 max-h-[180px] overflow-y-auto">
              <div className="flex items-center justify-between text-[10px] font-semibold text-indigo-700 dark:text-amber-300">
                <span>AI 诊断结论</span>
                <span className="font-mono opacity-80">
                  {answerSource === 'cloud' ? `云端: ${activeProvider?.name}` : '即时架构引擎'}
                </span>
              </div>
              <div className="text-[11px] text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                {answer}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
