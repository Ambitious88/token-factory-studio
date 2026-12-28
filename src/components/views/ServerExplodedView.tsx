import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Layers, ShieldAlert } from 'lucide-react';
import type { CalculatedSolution, KeyPointStatus, ServerKeyPoint, ThemeMode } from '../../types';
import { buildServerKeyPoints } from '../../engine/serverAnatomy';
import { DiagramViewport } from '../diagrams/DiagramViewport';
import { ServerExplodedSvg } from '../diagrams/ServerExplodedSvg';
import type { AiSettingsState } from '../../types';

interface ServerExplodedViewProps {
  solution: CalculatedSolution;
  aiSettings?: AiSettingsState;
  theme: ThemeMode;
  onToggleTheme: () => void;
  animateFlow: boolean;
  onToggleAnimateFlow: () => void;
}

const STATUS_BADGE: Record<KeyPointStatus, { label: string; cls: string; icon: React.ComponentType<{ className?: string }> }> = {
  optimal: {
    label: '核心优势',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    icon: CheckCircle2,
  },
  attention: {
    label: '重点关注',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    icon: AlertTriangle,
  },
  bottleneck: {
    label: '关键瓶颈',
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    icon: ShieldAlert,
  },
};

export const ServerExplodedView: React.FC<ServerExplodedViewProps> = ({
  solution,
  aiSettings,
  theme,
  onToggleTheme,
  animateFlow,
  onToggleAnimateFlow,
}) => {
  const [explodeRatio, setExplodeRatio] = useState(0.88);
  const [selectedId, setSelectedId] = useState<string>('kp-interconnect');

  const keyPoints = useMemo(() => buildServerKeyPoints(solution), [solution]);
  const selectedKp: ServerKeyPoint =
    keyPoints.find((k) => k.id === selectedId) ?? keyPoints[0];

  const meta = STATUS_BADGE[selectedKp.status];
  const StatusIcon = meta.icon;

  return (
    <div className="space-y-4 pb-6">
      {/* Main Exploded Diagram */}
      <div className="h-[640px]">
        <DiagramViewport
          title={`View 5 · 服务器硬件爆炸图 (${solution.compute.server.formFactor} · ${solution.compute.server.gpuCount}×${solution.compute.server.gpuModel})`}
          filePrefix={`${solution.input.name}_服务器爆炸图`}
          theme={theme}
          onToggleTheme={onToggleTheme}
          animateFlow={animateFlow}
          onToggleAnimateFlow={onToggleAnimateFlow}
          solution={solution}
          aiSettings={aiSettings}
          toolbarExtras={
            <div className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-amber-500" />
              <span className="text-[11px] text-slate-500 dark:text-slate-400">爆炸展开</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={explodeRatio}
                onChange={(e) => setExplodeRatio(Number(e.target.value))}
                className="w-24 accent-amber-500"
              />
              <span className="font-mono text-[10.5px] w-8 text-slate-600 dark:text-slate-300">
                {Math.round(explodeRatio * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setExplodeRatio(explodeRatio > 0.3 ? 0 : 0.92)}
                className="px-2 py-0.5 rounded-full border border-slate-300 dark:border-slate-600 text-[10.5px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {explodeRatio > 0.3 ? '一键合拢' : '一键展开'}
              </button>
            </div>
          }
        >
          {(svgRef, onHover) => (
            <ServerExplodedSvg
              solution={solution}
              theme={theme}
              explodeRatio={explodeRatio}
              selectedPointId={selectedKp.id}
              onSelectPoint={(kp) => setSelectedId(kp.id)}
              animateFlow={animateFlow}
              svgRef={svgRef}
              onHover={onHover}
            />
          )}
        </DiagramViewport>
      </div>

      {/* Synchronized Key-Point Inspector Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.1fr_1.4fr] gap-4">
        {/* 8-Point Selector Grid */}
        <div className="neural-card rounded-xl p-4">
          <div className="text-xs font-bold text-slate-800 dark:text-slate-100 mb-3 flex items-center justify-between">
            <span>八大关键硬件工程点（点击切换剖析）</span>
            <span className="text-[10.5px] font-normal text-slate-500 dark:text-slate-400">
              {solution.compute.server.formFactor} 机型自动适配
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {keyPoints.map((kp) => {
              const sm = STATUS_BADGE[kp.status];
              const active = kp.id === selectedKp.id;
              return (
                <button
                  key={kp.id}
                  type="button"
                  onClick={() => setSelectedId(kp.id)}
                  className={`text-left rounded-lg border p-2.5 transition-all ${
                    active
                      ? 'border-blue-500 dark:border-amber-400/70 bg-blue-50/70 dark:bg-amber-500/10 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700/70 hover:border-slate-400 dark:hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      <span
                        className={`inline-flex items-center justify-center w-4.5 h-4.5 rounded-full text-[10px] font-mono font-bold text-white shrink-0 ${
                          kp.status === 'optimal'
                            ? 'bg-emerald-500'
                            : kp.status === 'attention'
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                        }`}
                      >
                        {kp.index}
                      </span>
                      <span className="truncate">{kp.shortLabel}</span>
                    </span>
                    <span className={`px-1.5 py-0.5 rounded border text-[9.5px] font-medium shrink-0 ${sm.cls}`}>
                      {sm.label}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 truncate">{kp.title}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Key-Point Deep-Dive Card */}
        <div className="neural-card rounded-xl p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center text-white font-mono font-bold text-sm ${
                  selectedKp.status === 'optimal'
                    ? 'bg-emerald-500'
                    : selectedKp.status === 'attention'
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
                }`}
              >
                {selectedKp.index}
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{selectedKp.title}</h3>
                <div className="text-[11px] font-mono text-blue-600 dark:text-amber-300">{selectedKp.metricValue}</div>
              </div>
            </div>
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-semibold ${meta.cls}`}>
              <StatusIcon className="w-3.5 h-3.5" />
              {meta.label}
            </span>
          </div>

          <div className="space-y-2.5 text-xs leading-relaxed">
            <div>
              <div className="font-semibold text-slate-700 dark:text-slate-200 mb-0.5">为何是关键瓶颈点</div>
              <p className="text-slate-600 dark:text-slate-300">{selectedKp.whyCritical}</p>
            </div>
            <div>
              <div className="font-semibold text-slate-700 dark:text-slate-200 mb-0.5">当前方案评估</div>
              <p className="text-slate-600 dark:text-slate-300">{selectedKp.currentEvaluation}</p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 p-3">
              <div className="font-semibold text-slate-800 dark:text-amber-200 mb-1.5">售前澄清与交付验收清单</div>
              <ul className="space-y-1 text-[11.5px] text-slate-600 dark:text-slate-300">
                {selectedKp.deliveryTips.map((tip, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-blue-600 dark:text-amber-400 font-bold">•</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
