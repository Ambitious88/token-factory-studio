import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Command,
  Compass,
  CornerDownLeft,
  Layers,
  Search,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { filterCommandItems, type CommandPaletteItem } from '../../utils/stage1Effects';

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  items: CommandPaletteItem[];
}

const CATEGORY_ICON: Record<CommandPaletteItem['category'], React.ComponentType<{ className?: string }>> = {
  workspace: Compass,
  pro_view: Layers,
  action: Wrench,
  template: Sparkles,
  model: BookOpen,
};

const CATEGORY_BADGE: Record<CommandPaletteItem['category'], string> = {
  workspace: 'bg-blue-500/12 text-blue-700 dark:text-sky-300',
  pro_view: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
  action: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  template: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  model: 'bg-purple-500/12 text-purple-700 dark:text-purple-300',
};

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  items,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(() => filterCommandItems(items, query), [items, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const activeRow = listRef.current?.querySelector<HTMLElement>(`[data-cmd-idx="${selectedIdx}"]`);
    activeRow?.scrollIntoView({ block: 'nearest' });
  }, [selectedIdx, open]);

  if (!open) return null;

  const executeItem = (item: CommandPaletteItem | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div
      id="modal-command-palette"
      className="no-print fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-200/90 dark:border-amber-400/25 bg-white/96 dark:bg-[#0d111d]/96 shadow-[0_28px_70px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col max-h-[72vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10">
          <Search className="w-4 h-4 text-rose-500 dark:text-amber-400 shrink-0" />
          <input
            ref={inputRef}
            id="input-command-palette-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => (filtered.length === 0 ? 0 : (i + 1) % filtered.length));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) =>
                  filtered.length === 0 ? 0 : (i - 1 + filtered.length) % filtered.length
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                executeItem(filtered[selectedIdx]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="输入命令、视图或模型名称（如：导出 Word、投入产出比、机柜、DeepSeek、H3、白纸皮肤）…"
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md border border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/8 text-[10px] font-mono text-slate-500 dark:text-slate-400">
            ESC
          </kbd>
        </div>

        <div ref={listRef} className="overflow-y-auto p-2 space-y-1 flex-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                未匹配到与「{query}」相关的命令或模型
              </div>
              <div className="text-[11px] text-slate-400">
                可尝试搜索：向导、星图、架构、组网、机柜、BOM、TCO、ROI、价格表、导出、DeepSeek、Qwen
              </div>
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = CATEGORY_ICON[item.category];
              const active = idx === selectedIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-cmd-idx={idx}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => executeItem(item)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-amber-400/18 dark:text-white ring-1 ring-slate-900/10 dark:ring-amber-400/45'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/6'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-white/15 text-amber-300'
                          : CATEGORY_BADGE[item.category]
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold truncate">{item.title}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[9.5px] font-semibold shrink-0 ${
                            active
                              ? 'bg-white/15 text-amber-200'
                              : CATEGORY_BADGE[item.category]
                          }`}
                        >
                          {item.badge ?? item.categoryLabel}
                        </span>
                      </div>
                      {item.subtitle && (
                        <div
                          className={`text-[10.5px] truncate mt-0.5 ${
                            active ? 'text-slate-300' : 'text-slate-400 dark:text-slate-400'
                          }`}
                        >
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.shortcut && (
                      <kbd
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-mono ${
                          active
                            ? 'border-white/25 bg-white/10 text-amber-200'
                            : 'border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {item.shortcut}
                      </kbd>
                    )}
                    {active && <ArrowRight className="w-3.5 h-3.5 text-amber-300" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-200/70 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1 rounded border border-slate-300 dark:border-white/15 font-mono">↑↓</kbd>
              <span>选择</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="w-3 h-3" />
              <span>回车执行</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Command className="w-3 h-3" />
              <span>长按 Ctrl 可预览全站快捷键</span>
            </span>
          </div>
          <span className="font-mono">{filtered.length} 项匹配</span>
        </div>
      </div>
    </div>
  );
};
