import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  FileSpreadsheet,
  Layers,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CalculatedSolution } from '../types';
import type { CatalogData } from '../engine/calculator';
import { downloadPriceSheetTemplate, parsePriceSheetFile } from '../utils/priceSheet';

interface PriceBookModalProps {
  open: boolean;
  onClose: () => void;
  solution: CalculatedSolution;
  catalog: CatalogData;
  priceBook: Record<string, number>;
  onUpdatePriceBookEntry: (key: string, price: number | null) => void;
  onMergePriceBook: (entries: Record<string, number>) => void;
  onClearAllPricing: () => void;
}

export const PriceBookModal: React.FC<PriceBookModalProps> = ({
  open,
  onClose,
  solution,
  catalog,
  priceBook,
  onUpdatePriceBookEntry,
  onMergePriceBook,
  onClearAllPricing,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [showAllServers, setShowAllServers] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'warn'; text: string; warnings?: string[] } | null>(null);

  const mergedPrices = useMemo(() => {
    return { ...priceBook, ...solution.input.priceOverrides };
  }, [priceBook, solution.input.priceOverrides]);

  if (!open) return null;

  const { compute, bom, tco } = solution;
  const swPrice = mergedPrices['sw-cluster-node'];
  const hasSwPrice = Number.isFinite(swPrice);
  const swSubtotal = hasSwPrice ? Math.round(swPrice * compute.totalGpuServers * 100) / 100 : null;
  const hardwareRows = bom.filter((item) => item.key !== 'sw-cluster-node');
  const hasAnyPrice = Object.keys(mergedPrices).length > 0 || tco.hasPricing;

  const handleNumberChange = (key: string, raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      onUpdatePriceBookEntry(key, null);
      return;
    }
    const num = Number(trimmed);
    if (Number.isFinite(num) && num >= 0) {
      onUpdatePriceBookEntry(key, num);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await parsePriceSheetFile(file, catalog, bom);
      if (res.matchedCount > 0) {
        onMergePriceBook(res.prices);
        setNotice({
          type: res.warnings.length > 0 ? 'warn' : 'ok',
          text: `已从「${file.name}」成功导入 ${res.matchedCount} 项价格${res.skippedCount > 0 ? `（跳过 ${res.skippedCount} 行）` : ''}。`,
          warnings: res.warnings.slice(0, 5),
        });
      } else {
        setNotice({
          type: 'warn',
          text: `未能从「${file.name}」识别到有效价格项。`,
          warnings: res.warnings.slice(0, 5),
        });
      }
    } catch {
      setNotice({
        type: 'warn',
        text: `读取「${file.name}」失败，请确认文件为有效的 .xlsx / .xls / .csv 格式。`,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90">
          <div>
            <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>价格表管理（手动填报 / 批量上传）</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              未填写价格时，全站与导出报告均<strong>不显示任何价格</strong>；软件集群按 GPU/NPU 计算服务器节点数计价（万元/节点）。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Batch Upload Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="btn-download-price-template"
              onClick={() => downloadPriceSheetTemplate(solution, catalog, mergedPrices)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
              <span>下载标准价格表模板 (.xlsx)</span>
            </button>
            <button
              type="button"
              id="btn-upload-price-sheet"
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>批量上传价格表 (.xlsx / .csv)</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleUpload}
            />
          </div>
          <button
            type="button"
            id="btn-clear-all-prices"
            disabled={!hasAnyPrice}
            onClick={() => {
              onClearAllPricing();
              setNotice({ type: 'ok', text: '已清空全部价格，系统已恢复纯技术方案模式。' });
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/70 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>清空全部价格</span>
          </button>
        </div>

        {/* Notice Banner */}
        {notice && (
          <div
            className={`mx-5 mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${
              notice.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
            }`}
          >
            <div className="font-semibold">{notice.text}</div>
            {notice.warnings && notice.warnings.length > 0 && (
              <ul className="mt-1 space-y-0.5 text-[11px] opacity-90 list-disc list-inside">
                {notice.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Section 1: Cluster Software Pricing (per GPU node) */}
          <div className="rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50/60 dark:bg-violet-950/25 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                <span className="text-sm font-bold text-violet-950 dark:text-violet-100">
                  软件集群价格（按计算节点单价）
                </span>
              </div>
              <span className="text-[11px] font-mono text-violet-700 dark:text-violet-300">
                当前平台：{compute.orchestrator.shortName} · 共 {compute.totalGpuServers} 计算节点
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="input-software-node-price" className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  每节点单价：
                </label>
                <div className="relative flex items-center">
                  <input
                    id="input-software-node-price"
                    type="number"
                    min="0"
                    step="0.1"
                    placeholder="留空不显示"
                    value={hasSwPrice ? swPrice : ''}
                    onChange={(e) => handleNumberChange('sw-cluster-node', e.target.value)}
                    className="w-40 rounded-lg border border-violet-300 dark:border-violet-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 pr-16 text-right font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                  />
                  <span className="absolute right-2.5 text-[10.5px] text-slate-400 pointer-events-none">万/节点</span>
                </div>
                {hasSwPrice && (
                  <button
                    type="button"
                    onClick={() => onUpdatePriceBookEntry('sw-cluster-node', null)}
                    className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                    title="清除此项价格"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                {swSubtotal !== null ? (
                  <span>
                    {compute.totalGpuServers} 节点 × ¥{swPrice} 万 ={' '}
                    <strong className="text-violet-700 dark:text-violet-300">
                      ¥{swSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 万
                    </strong>
                  </span>
                ) : (
                  <span className="text-slate-400">未填价（不计入、不显示）</span>
                )}
              </div>
            </div>
          </div>

          {/* Section 2: Current Solution Hardware Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                当前方案硬件清单填报（共 {hardwareRows.length} 项）
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                单位：万元人民币，留空则不显示该项价格
              </span>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                    <th className="py-2 px-3 font-semibold">类别</th>
                    <th className="py-2 px-3 font-semibold">设备名称</th>
                    <th className="py-2 px-2 font-semibold text-right">数量</th>
                    <th className="py-2 px-3 font-semibold text-right">单价 (万元)</th>
                    <th className="py-2 px-3 font-semibold text-right">小计 (万)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {hardwareRows.map((row) => {
                    const val = mergedPrices[row.key];
                    const hasVal = Number.isFinite(val);
                    const sub = hasVal ? Math.round(val * row.quantity * 100) / 100 : null;
                    return (
                      <tr key={row.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-2 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {row.categoryLabel}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">
                          <div>{row.name}</div>
                          <div className="text-[10px] font-mono text-slate-400">{row.key}</div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {row.quantity.toLocaleString()} {row.unit}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="未填"
                              value={hasVal ? val : ''}
                              onChange={(e) => handleNumberChange(row.key, e.target.value)}
                              data-price-key={row.key}
                              className="w-24 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 text-right font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                            />
                            {hasVal && (
                              <button
                                type="button"
                                onClick={() => onUpdatePriceBookEntry(row.key, null)}
                                className="text-slate-400 hover:text-rose-500 cursor-pointer"
                                title="清除"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                          {sub !== null
                            ? `¥${sub.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 3: Collapsible All Server Catalog Prices */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAllServers((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                补充其他算力服务器单价（用于极简向导第 2 步多芯片价格对比）
              </span>
              {showAllServers ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showAllServers && (
              <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto">
                {catalog.servers.map((srv) => {
                  const key = `srv-${srv.id}`;
                  const val = mergedPrices[key];
                  const hasVal = Number.isFinite(val);
                  return (
                    <div
                      key={srv.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800 dark:text-slate-100 truncate">{srv.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {srv.gpuCount}×{srv.gpuModel} · {srv.ecosystem === 'Domestic' ? '国产' : 'NVIDIA'}
                        </div>
                      </div>
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        placeholder="万/台"
                        value={hasVal ? val : ''}
                        onChange={(e) => handleNumberChange(key, e.target.value)}
                        className="w-24 shrink-0 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 text-right font-mono text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            {tco.hasPricing ? (
              <span className="font-mono">
                已填价 <strong>{tco.pricedItemCount}</strong> / {tco.totalItemCount} 项 · 硬件{' '}
                <strong>¥{tco.hardwareCapexWan.toLocaleString()}万</strong> + 软件{' '}
                <strong className="text-violet-700 dark:text-violet-300">¥{tco.softwareCapexWan.toLocaleString()}万</strong>{' '}
                = 合计 <strong className="text-rose-600 dark:text-amber-300">¥{tco.capexWan.toLocaleString()}万</strong>
              </span>
            ) : (
              <span>当前未填写任何价格（全站处于纯技术方案模式，不显示价格）</span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
};
