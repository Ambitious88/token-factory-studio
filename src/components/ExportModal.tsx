import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  History,
  Palette,
  Presentation,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatedDropZone } from './ui/AnimatedDropZone';
import type {
  CalculatedSolution,
  ExportFormat,
  PptTemplateApplyOptions,
  PptTemplateProfile,
} from '../types';
import { exportToWord } from '../utils/docxExporter';
import {
  exportBomToCsv,
  exportProjectJson,
  exportToExcel,
  exportToMarkdown,
  exportToPptx,
  type ExportSvgRefs,
} from '../utils/exporters';
import { DEFAULT_PPT_TEMPLATE_OPTIONS, parsePptxTemplateFile } from '../utils/pptTemplate';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  solution: CalculatedSolution;
  getExportSvgRefs: () => ExportSvgRefs;
  onRecordExport?: (format: ExportFormat, fileName: string) => Promise<void>;
  onPreparePrint?: () => void;
  exportHistoryCount?: number;
  onOpenHistory?: () => void;
  pptTemplate?: PptTemplateProfile | null;
  pptTemplateOptions?: PptTemplateApplyOptions;
  onPptTemplateChange?: (tpl: PptTemplateProfile | null) => void;
  onPptTemplateOptionsChange?: (opts: PptTemplateApplyOptions) => void;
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
  pptTemplate = null,
  pptTemplateOptions = DEFAULT_PPT_TEMPLATE_OPTIONS,
  onPptTemplateChange,
  onPptTemplateOptionsChange,
}) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [doneId, setDoneId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [tplBusy, setTplBusy] = useState(false);
  const [tplError, setTplError] = useState<string | null>(null);

  if (!open) return null;

  const markDone = (id: string) => {
    setDoneId(id);
    window.setTimeout(() => setDoneId((cur) => (cur === id ? null : cur)), 1800);
  };

  const record = (format: ExportFormat, fileName: string) => {
    markDone(format);
    if (onRecordExport) {
      void onRecordExport(format, fileName);
    }
  };

  const handlePptTemplateFile = async (file: File) => {
    setTplBusy(true);
    setTplError(null);
    try {
      const parsed = await parsePptxTemplateFile(file);
      onPptTemplateChange?.(parsed);
      setMsg(
        `已加载 PPT 模板「${parsed.fileName}」（${parsed.aspectLabel} · 字体 ${parsed.majorFont}${parsed.coverBgDataUrl ? ' · 含封面底图' : ''}${parsed.contentBgDataUrl ? ' · 含正文底图' : ''}${parsed.logoDataUrl ? ' · 含企业Logo' : ''}），导出 PPTX 时将自动套用。`
      );
    } catch (err) {
      setTplError(err instanceof Error ? err.message : '解析 PPT 模板失败，请确认文件为 .pptx 或 .potx 格式。');
    } finally {
      setTplBusy(false);
    }
  };

  const runPptx = async () => {
    setBusy('pptx');
    setMsg(
      pptTemplate
        ? `正在套用模板「${pptTemplate.fileName}」渲染高清架构图并生成汇报 PPTX…`
        : '正在渲染高清架构图并生成完整汇报 PPTX…'
    );
    try {
      const fileName = await exportToPptx(solution, getExportSvgRefs(), pptTemplate, pptTemplateOptions);
      record('pptx', fileName);
      setMsg(
        pptTemplate
          ? `PPTX 汇报稿（已套用模板「${pptTemplate.fileName}」）已生成并开始下载，已记入本地导出台账。`
          : 'PPTX 汇报稿已生成、开始下载，并已记入本地导出台账。'
      );
    } catch (err) {
      setMsg(`导出 PPTX 失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const runDocx = async () => {
    setBusy('docx');
    setMsg('正在渲染 5 张高清架构图并编排 10 章完整版 Word 技术方案书（.docx）…');
    try {
      const fileName = await exportToWord(solution, getExportSvgRefs());
      record('docx', fileName);
      setMsg('Word 完整版技术方案书（.docx）已生成、开始下载，并已记入本地导出台账。');
    } catch (err) {
      setMsg(`导出 Word 方案书失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const items = [
    {
      id: 'docx',
      title: 'Word 完整版技术方案书（.docx 拿来即用）',
      desc: '含专业封面、自动目录、10 章完整架构正文、5 张高清内嵌架构图、八大硬件核查点、BOM/机柜/诊断/TCO 及实施验收标准表。',
      icon: FileText,
      color: 'bg-sky-600 hover:bg-sky-700',
      badge: '推荐交付',
      action: runDocx,
    },
    {
      id: 'pptx',
      title: pptTemplate ? '汇报稿 PPTX（已套用企业模板）' : '完整汇报稿 PPTX（16:9 汇报版）',
      desc: pptTemplate
        ? `将自动应用「${pptTemplate.fileName}」主题色、字体、底图与 Logo，含封面、核心 KPI、多张高清架构图、自动分页 BOM 与封底。`
        : '含封面、核心 KPI、5 张高清架构/解剖图、自动分页 BOM、机房 TCO、诊断结论与封底，支持上方上传自定义 PPT 模板。',
      icon: Presentation,
      color: 'bg-orange-600 hover:bg-orange-700',
      badge: pptTemplate ? '已载入模板' : undefined,
      action: runPptx,
    },
    {
      id: 'xlsx',
      title: 'Excel 工作簿（.xlsx 四张表）',
      desc: '包含「方案总览」「硬件与软件BOM清单」「机柜部署明细」「TCO与诊断」四个结构化工作表。',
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
      desc: '轻量中文结构化技术文档，可直接粘贴至 Notion / 飞书 / 语雀 / Git 文档库。',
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
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 shrink-0">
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

        <div className="overflow-y-auto p-5 space-y-4">
          {/* PPT Template Upload & Preview Bar */}
          <div className="rounded-xl border border-orange-200/80 dark:border-orange-500/30 bg-orange-50/50 dark:bg-orange-950/20 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Palette className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                    <span>企业 PPT 模板定制（可选）</span>
                    {pptTemplate && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        已加载
                      </span>
                    )}
                  </div>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    上传公司标准 <code className="font-mono">.pptx / .potx</code> 模板，自动提取主题配色、字体、封面/正文底图与企业 Logo 套用至导出 PPT。
                  </p>
                </div>
              </div>
              {pptTemplate && (
                <button
                  type="button"
                  id="btn-clear-ppt-template"
                  onClick={() => {
                    onPptTemplateChange?.(null);
                    setMsg('已清除自定义 PPT 模板，恢复使用默认商务风格。');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:border-rose-400 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                  title="恢复默认样式"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>清除模板</span>
                </button>
              )}
            </div>

            <AnimatedDropZone
              id="btn-upload-ppt-template"
              accept=".pptx,.potx"
              tone="orange"
              busy={tplBusy}
              disabled={busy !== null}
              onFileSelected={handlePptTemplateFile}
              title={pptTemplate ? `点击或拖入新的 .pptx 替换「${pptTemplate.fileName}」` : '拖拽 .pptx / .potx 模板到此处，或点击上传'}
              subtitle="自动提取主题配色、字体、封面/正文底图与企业 Logo（纯本地解析，不上传云端）"
              badgeText={pptTemplate ? '更换模板' : '支持拖拽'}
            />

            {tplError && (
              <div className="rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 px-3 py-1.5 text-[11px]">
                {tplError}
              </div>
            )}

            {pptTemplate && (
              <div className="rounded-lg border border-orange-200/70 dark:border-white/10 bg-white/85 dark:bg-slate-900/70 p-2.5 space-y-2 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[240px]" title={pptTemplate.fileName}>
                      {pptTemplate.fileName}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[10px]">
                      {pptTemplate.aspectLabel}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">
                      字体：{pptTemplate.majorFont}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {pptTemplate.swatches.map((hex) => (
                      <span
                        key={hex}
                        title={`#${hex}`}
                        className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 shadow-2xs"
                        style={{ backgroundColor: `#${hex}` }}
                      />
                    ))}
                    {pptTemplate.coverBgDataUrl && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9.5px] font-semibold">
                        封面底图
                      </span>
                    )}
                    {pptTemplate.contentBgDataUrl && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[9.5px] font-semibold">
                        正文底图
                      </span>
                    )}
                    {pptTemplate.logoDataUrl && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-semibold">
                        企业Logo
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800 text-[10.5px] text-slate-600 dark:text-slate-300">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pptTemplateOptions.applyColorsAndFonts}
                      onChange={(e) =>
                        onPptTemplateOptionsChange?.({
                          ...pptTemplateOptions,
                          applyColorsAndFonts: e.target.checked,
                        })
                      }
                      className="accent-orange-600"
                    />
                    <span>套用模板主题色与字体</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pptTemplateOptions.applyBackgrounds}
                      onChange={(e) =>
                        onPptTemplateOptionsChange?.({
                          ...pptTemplateOptions,
                          applyBackgrounds: e.target.checked,
                        })
                      }
                      className="accent-orange-600"
                    />
                    <span>套用模板底图</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pptTemplateOptions.applyLogo}
                      onChange={(e) =>
                        onPptTemplateOptionsChange?.({
                          ...pptTemplateOptions,
                          applyLogo: e.target.checked,
                        })
                      }
                      className="accent-orange-600"
                    />
                    <span>自动嵌入企业 Logo</span>
                  </label>
                  {pptTemplate.contentBgDataUrl && (
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pptTemplateOptions.preserveTemplateHeader}
                        onChange={(e) =>
                          onPptTemplateOptionsChange?.({
                            ...pptTemplateOptions,
                            preserveTemplateHeader: e.target.checked,
                          })
                        }
                        className="accent-orange-600"
                      />
                      <span>透明页眉（保留模板顶栏）</span>
                    </label>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Export Format Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {items.map((it) => {
              const Icon = it.icon;
              return (
                <button
                  key={it.id}
                  id={`btn-export-${it.id}`}
                  disabled={busy !== null}
                  onClick={it.action}
                  className="text-left rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-sm transition-all disabled:opacity-60 flex flex-col gap-2 bg-slate-50/40 dark:bg-slate-800/40 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-8 h-8 rounded-lg ${doneId === it.id ? 'bg-emerald-600' : it.color} text-white flex items-center justify-center shrink-0 transition-colors`}>
                        {busy === it.id ? (
                          <svg viewBox="0 0 20 20" className="w-4 h-4 animate-spin">
                            <circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeOpacity="0.28" strokeWidth="2.2" />
                            <circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeDasharray="34" strokeDashoffset="12" strokeLinecap="round" />
                          </svg>
                        ) : doneId === it.id ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Icon className="w-4 h-4" />
                        )}
                      </div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {busy === it.id ? '生成中…' : doneId === it.id ? '已生成并开始下载 ✓' : it.title}
                      </span>
                    </div>
                    {it.badge && (
                      <span className="px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[9.5px] font-bold shrink-0">
                        {it.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">{it.desc}</p>
                </button>
              );
            })}
          </div>

          {msg && (
            <div className="px-3.5 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs text-blue-700 dark:text-blue-300">
              {msg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
