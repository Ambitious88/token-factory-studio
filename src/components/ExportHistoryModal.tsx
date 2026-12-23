import React, { useMemo, useState } from 'react';
import {
  Database,
  Download,
  History,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { exportRecordsLedgerCsv } from '../services/storageRepository';
import type { ExportFormat, ExportRecord, SolutionInput } from '../types';

interface ExportHistoryModalProps {
  open: boolean;
  onClose: () => void;
  records: ExportRecord[];
  onDeleteRecord: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onRestoreSnapshot: (snapshot: SolutionInput) => void;
}

const FORMAT_BADGE: Record<ExportFormat, string> = {
  pptx: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  docx: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  xlsx: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  csv: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
  md: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  json: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  pdf: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
};

export const ExportHistoryModal: React.FC<ExportHistoryModalProps> = ({
  open,
  onClose,
  records,
  onDeleteRecord,
  onClearAll,
  onRestoreSnapshot,
}) => {
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | ExportFormat>('all');

  const filtered = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return records.filter((r) => {
      if (formatFilter !== 'all' && r.format !== formatFilter) return false;
      if (!kw) return true;
      return [r.customerName, r.projectName, r.fileName, r.modelSummary, r.serverSummary, r.boundaryLabel]
        .join(' ')
        .toLowerCase()
        .includes(kw);
    });
  }, [records, search, formatFilter]);

  if (!open) return null;

  const isNativeSqlite = typeof window !== 'undefined' && Boolean(window.__TOKEN_FACTORY_DESKTOP__?.db);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-5xl max-h-[86vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                方案导出历史台账
                <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono">
                  {records.length} 条记录
                </span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Database className="w-3 h-3" />
                存储引擎：{isNativeSqlite ? '桌面端 SQLite 本地数据库' : '浏览器 IndexedDB 本地数据库（未来 EXE 无缝切换 SQLite）'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {filtered.length > 0 && (
              <button
                type="button"
                onClick={() => exportRecordsLedgerCsv(filtered)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                导出台账 CSV
              </button>
            )}
            {records.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('确认清空全部导出历史记录？')) {
                    void onClearAll();
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                清空
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search & Format Filter Bar */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索客户名称、方案名、文件名、模型或安全边界…"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            {(['all', 'docx', 'pptx', 'xlsx', 'csv', 'md', 'json', 'pdf'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold uppercase border transition-all cursor-pointer ${
                  formatFilter === fmt
                    ? 'border-indigo-500 bg-indigo-500 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-400'
                }`}
              >
                {fmt === 'all' ? '全部' : fmt}
              </button>
            ))}
          </div>
        </div>

        {/* Records Table */}
        <div className="flex-1 overflow-auto">
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400 space-y-1.5">
              <History className="w-8 h-8 mx-auto opacity-40" />
              <div>暂无匹配的导出记录</div>
              <div className="text-[11px]">每次导出 Word / PPTX / Excel / CSV / Markdown / JSON / PDF 都会自动入库保存快照。</div>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/95 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-4 font-semibold whitespace-nowrap">导出时间</th>
                  <th className="py-2.5 px-2 font-semibold text-center whitespace-nowrap">格式</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[160px]">客户 / 方案名</th>
                  <th className="py-2.5 px-3 font-semibold">模型与算力</th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">CAPEX</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">安全边界</th>
                  <th className="py-2.5 px-4 font-semibold text-right whitespace-nowrap">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-indigo-50/30 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(rec.exportedAt).toLocaleString('zh-CN')}
                    </td>
                    <td className="py-2.5 px-2 text-center whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${FORMAT_BADGE[rec.format]}`}>
                        {rec.format}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{rec.customerName}</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate max-w-[230px]" title={rec.fileName}>
                        {rec.projectName}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-700 dark:text-slate-300">
                      <div>{rec.modelSummary}</div>
                      <div className="font-mono text-[10px] text-slate-400">{rec.serverSummary}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {rec.capexWan !== null && rec.capexWan > 0 ? `¥${rec.capexWan.toLocaleString()}万` : <span className="text-slate-400 font-normal">纯技术方案</span>}
                    </td>
                    <td className="py-2.5 px-3 text-[10.5px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {rec.boundaryLabel}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onRestoreSnapshot(rec.snapshotInput);
                            onClose();
                          }}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 text-[10.5px] font-semibold cursor-pointer"
                          title="把当时导出时的方案参数还原为当前编辑方案"
                        >
                          <RotateCcw className="w-3 h-3" />
                          还原此版本
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteRecord(rec.id)}
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          title="删除此记录"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
