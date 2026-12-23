import React, { useState } from 'react';
import {
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  History,
  Presentation,
  Printer,
  X,
} from 'lucide-react';
import type { CalculatedSolution, ExportFormat } from '../types';
import {
  exportBomToCsv,
  exportProjectJson,
  exportToExcel,
  exportToMarkdown,
  exportToPptx,
  type ExportSvgRefs,
} from '../utils/exporters';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  solution: CalculatedSolution;
  getExportSvgRefs: () => ExportSvgRefs;
  onRecordExport?: (format: ExportFormat, fileName: string) => Promise<void>;
  onPreparePrint?: () => void;
  exportHistoryCount?: number;
  onOpenHistory?: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  solution,
  getExportSvgRefs,
  onRecordExport,
  onPreparePrint,
  exportHistoryCount = 0,
  onOpenHistory,
}) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  if (!open) return null;

  const record = (format: ExportFormat, fileName: string) => {
    if (onRecordExport) {
      void onRecordExport(format, fileName);
    }
  };

  const runPptx = async () => {
    setBusy('pptx');
    setMsg('正在渲染高清架构图并生成 9 页汇报 PPTX…');
    try {
      const fileName = await exportToPptx(solution, getExportSvgRefs());
      record('pptx', fileName);
      setMsg('PPTX 汇报稿已生成、开始下载，并已记入本地导出台账。');
    } catch (err) {
      setMsg(`导出 PPTX 失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const items = [
    {
      id: 'pptx',
      title: '完整汇报稿 PPTX（9 页 16:9）',
      desc: '含封面、核心 KPI、5 张高清架构/解剖图、BOM 表、机房 TCO 与诊断结论，直接用于客户汇报。',
      icon: Presentation,
      color: 'bg-orange-600 hover:bg-orange-700',
      action: runPptx,
    },
    {
      id: 'xlsx',
      title: 'Excel 工作簿（.xlsx 四张表）',
      desc: '包含「方案总览」「硬件BOM清单」「机柜部署明细」「TCO与诊断」四个结构化工作表。',
      icon: FileSpreadsheet,
      color: 'bg-emerald-600 hover:bg-emerald-700',
      action: () => {
        const fileName = exportToExcel(solution);
        record('xlsx', fileName);
        setMsg('Excel 工作簿已开始下载，并已记入导出台账。');
      },
    },
    {
      id: 'csv',
      title: 'BOM 明细表格（.csv UTF-8）',
      desc: '带 UTF-8 BOM 编码，Windows Excel 双击打开不乱码，便于导入采购/ERP系统。',
      icon: FileCode2,
      color: 'bg-teal-600 hover:bg-teal-700',
      action: () => {
        const fileName = exportBomToCsv(solution);
        record('csv', fileName);
        setMsg('CSV 文件已开始下载，并已记入导出台账。');
      },
    },
    {
      id: 'md',
      title: 'Markdown 技术方案书（.md）',
      desc: '完整中文结构化技术文档，可直接粘贴至 Notion / 飞书 / 语雀 / Git 文档库。',
      icon: FileText,
      color: 'bg-blue-600 hover:bg-blue-700',
      action: () => {
        const fileName = exportToMarkdown(solution);
        record('md', fileName);
        setMsg('Markdown 方案书已开始下载，并已记入导出台账。');
      },
    },
    {
      id: 'pdf',
      title: '打印 / 导出 PDF 报告',
      desc: '调用浏览器横向打印引擎，输出排版清爽的多页 PDF 方案存档。',
      icon: Printer,
      color: 'bg-slate-700 hover:bg-slate-800',
      action: () => {
        record('pdf', `${solution.input.name}_打印PDF报告.pdf`);
        onPreparePrint?.();
        onClose();
        setTimeout(() => window.print(), 200);
      },
    },
    {
      id: 'json',
      title: '方案配置备份（.json）',
      desc: '保存全部输入参数与自定义报价覆写（不含 API Key），便于发给同事或日后导入微调。',
      icon: FileJson,
      color: 'bg-indigo-600 hover:bg-indigo-700',
      action: () => {
        const fileName = exportProjectJson(solution.input);
        record('json', fileName);
        setMsg('JSON 配置文件已开始下载（已脱敏排除 API Key），并已记入导出台账。');
      },
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 dark:border-slate-700">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">导出方案交付物</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              当前方案：{solution.input.name} · 客户：{solution.input.customerName}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenHistory && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenHistory();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold hover:bg-indigo-500/20 cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                历史台账 ({exportHistoryCount})
              </button>
            )}
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <button
                key={it.id}
                disabled={busy !== null}
                onClick={it.action}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-sm transition-all disabled:opacity-60 flex flex-col gap-2 bg-slate-50/40 dark:bg-slate-800/40 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-lg ${it.color} text-white flex items-center justify-center shrink-0`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {busy === it.id ? '生成中…' : it.title}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">{it.desc}</p>
              </button>
            );
          })}
        </div>

        {msg && (
          <div className="mx-5 mb-4 px-3.5 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs text-blue-700 dark:text-blue-300">
            {msg}
          </div>
        )}
      </div>
    </div>
  );
};
