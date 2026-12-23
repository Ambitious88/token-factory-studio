import React, { useRef, useState } from 'react';
import { Check, Copy, Download, Image as ImageIcon, Maximize2, Moon, Pause, Play, Sun, ZoomIn, ZoomOut } from 'lucide-react';
import type { ThemeMode } from '../../types';
import { copySvgAsPngToClipboard, downloadSvgAsPng, downloadSvgElement } from '../../utils/svgExport';

export interface HoverInfo {
  title: string;
  badge?: string;
  badgeColor?: string;
  lines: { label: string; value: string }[];
  note?: string;
}

interface DiagramViewportProps {
  title: string;
  filePrefix: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  animateFlow?: boolean;
  onToggleAnimateFlow?: () => void;
  toolbarExtras?: React.ReactNode;
  hoverInfo?: HoverInfo | null;
  children: (
    svgRef: React.RefObject<SVGSVGElement | null>,
    onHover: (info: HoverInfo | null) => void
  ) => React.ReactNode;
}

export const DiagramViewport: React.FC<DiagramViewportProps> = ({
  title,
  filePrefix,
  theme,
  onToggleTheme,
  animateFlow,
  onToggleAnimateFlow,
  toolbarExtras,
  hoverInfo,
  children,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [internalHover, setInternalHover] = useState<HoverInfo | null>(null);
  const activeHover = hoverInfo !== undefined ? hoverInfo : internalHover;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      setZoom((z) => Math.max(0.5, Math.min(2.2, Math.round((z + delta) * 100) / 100)));
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, ox: pan.x, oy: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    setPan({
      x: dragStart.current.ox + (e.clientX - dragStart.current.x),
      y: dragStart.current.oy + (e.clientY - dragStart.current.y),
    });
  };

  const handlePointerUp = () => setDragging(false);

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleExportPng = async () => {
    if (!svgRef.current) return;
    setExporting(true);
    try {
      await downloadSvgAsPng(
        svgRef.current,
        `${filePrefix}.png`,
        2.5,
        theme === 'dark' ? '#0f172a' : '#ffffff'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    downloadSvgElement(svgRef.current, `${filePrefix}.svg`);
  };

  const handleCopy = async () => {
    if (!svgRef.current) return;
    const ok = await copySvgAsPngToClipboard(svgRef.current, theme === 'dark' ? '#0f172a' : '#ffffff');
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const isDark = theme === 'dark';

  return (
    <div className="flex flex-col h-full min-h-[540px] rounded-xl border border-slate-200/80 dark:border-slate-700/60 overflow-hidden shadow-lg bg-white/95 dark:bg-slate-950/92">
      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-200 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-800/80">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{title}</span>
          {toolbarExtras && <div className="h-4 w-px bg-slate-300 dark:bg-slate-600 hidden sm:block" />}
          {toolbarExtras}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Zoom controls */}
          <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 overflow-hidden">
            <button
              onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100))}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="缩小"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={resetView}
              className="px-2 py-1 text-[11px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border-x border-slate-200 dark:border-slate-700 min-w-[46px]"
              title="重置视图"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => setZoom((z) => Math.min(2.2, Math.round((z + 0.15) * 100) / 100))}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="放大"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            onClick={resetView}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="适应画布"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          {/* Flow animation toggle */}
          {onToggleAnimateFlow && (
            <button
              type="button"
              onClick={onToggleAnimateFlow}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-all ${
                animateFlow
                  ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 shadow-[0_0_12px_rgba(56,189,248,0.18)]'
                  : 'border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
              title="开启或暂停架构图 Token 数据流转动画"
            >
              {animateFlow ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span className="hidden md:inline">{animateFlow ? '流转中' : '已暂停'}</span>
            </button>
          )}

          {/* Canvas theme toggle */}
          <button
            onClick={onToggleTheme}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="切换画布主题（亮色适合PPT粘贴 / 暗色适合大屏汇报）"
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-500" />}
            <span className="hidden md:inline">{isDark ? '商务亮色' : '大屏暗色'}</span>
          </button>

          {/* Copy / Export */}
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="复制图片到剪贴板"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copied ? '已复制' : '复制'}</span>
          </button>
          <button
            onClick={handleExportSvg}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>SVG</span>
          </button>
          <button
            onClick={handleExportPng}
            disabled={exporting}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium shadow-xs disabled:opacity-60"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>{exporting ? '生成中' : 'PNG 高清'}</span>
          </button>
        </div>
      </div>

      {/* Canvas Area */}
      <div
        className={`relative flex-1 overflow-hidden select-none flex items-center justify-center p-4 ${
          isDark ? 'canvas-grid-dark' : 'canvas-grid-light'
        } ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <div
          className="w-full h-full flex items-center justify-center transition-transform duration-75 ease-out"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
        >
          <div className="w-full max-w-[1400px] shadow-md rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-700/80">
            {children(svgRef, setInternalHover)}
          </div>
        </div>

        {/* Floating Hover Inspector Card */}
        {activeHover && (
          <div className="no-print pointer-events-none absolute bottom-3 left-3 max-w-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 shadow-lg px-3.5 py-2.5 text-xs z-20">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="font-semibold text-slate-900 dark:text-slate-100">{activeHover.title}</span>
              {activeHover.badge && (
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-medium text-white shrink-0"
                  style={{ backgroundColor: activeHover.badgeColor ?? '#2563eb' }}
                >
                  {activeHover.badge}
                </span>
              )}
            </div>
            <div className="space-y-1">
              {activeHover.lines.map((line, i) => (
                <div key={i} className="flex items-center justify-between gap-4 text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">{line.label}</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200 text-right">{line.value}</span>
                </div>
              ))}
            </div>
            {activeHover.note && (
              <p className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-500 dark:text-slate-400">
                {activeHover.note}
              </p>
            )}
          </div>
        )}

        {/* Footer Hint bar outside SVG area so it never overlaps diagram captions */}
      </div>
      <div className="no-print flex items-center justify-between px-3.5 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 text-[10.5px] text-slate-500 dark:text-slate-400">
        <span>悬浮任意节点或设备可查看详细工程参数</span>
        <span>拖拽画布平移 · Ctrl + 滚轮缩放 · 右上角支持高清 PNG/SVG 导出</span>
      </div>
    </div>
  );
};
