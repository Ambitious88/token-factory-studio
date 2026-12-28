import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Server,
  ThermometerSnowflake,
  Weight,
  XCircle,
  Zap,
} from 'lucide-react';
import type { BomCategory, CalculatedSolution, ExportFormat } from '../../types';
import { exportBomToCsv, exportToExcel } from '../../utils/exporters';
import { DonutDrillDown, type DonutDrillCategory } from '../ui/DonutDrillDown';
import { ArcBudgetGauge, GhostMeterBar } from '../ui/GhostMeterBar';

interface BomAndInfraViewProps {
  solution: CalculatedSolution;
  onUpdatePriceOverride: (key: string, price: number | null) => void;
  onResetAllPrices: () => void;
  onOpenPriceBook: () => void;
  onRecordExport?: (format: ExportFormat, fileName: string) => Promise<void>;
}

const CAT_BADGE: Record<BomCategory, string> = {
  compute: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  software: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
  network: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  optics: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
  storage: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  security: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  mgmt: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  infra: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export const BomAndInfraView: React.FC<BomAndInfraViewProps> = ({
  solution,
  onUpdatePriceOverride,
  onResetAllPrices,
  onOpenPriceBook,
  onRecordExport,
}) => {
  const { dcInfra, bom, diagnostics, tco } = solution;
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');

  const passCount = diagnostics.filter((d) => d.level === 'pass').length;
  const warnCount = diagnostics.filter((d) => d.level === 'warn').length;
  const errCount = diagnostics.filter((d) => d.level === 'error').length;
  const hasAnyPrice = tco.hasPricing;

  const bomDrillCategories = useMemo<DonutDrillCategory[]>(() => {
    const meta: { key: BomCategory; label: string; color: string }[] = [
      { key: 'compute', label: '算力服务器', color: '#2563eb' },
      { key: 'software', label: '软件与调度', color: '#8b5cf6' },
      { key: 'network', label: '网络交换机', color: '#0284c7' },
      { key: 'optics', label: '光模块与线缆', color: '#0891b2' },
      { key: 'storage', label: '存储系统', color: '#4f46e5' },
      { key: 'security', label: '安全与网管', color: '#e11d48' },
      { key: 'mgmt', label: '网关与管理', color: '#059669' },
      { key: 'infra', label: '机柜与配套', color: '#64748b' },
    ];
    return meta.map((m) => {
      const items = bom.filter((b) => b.category === m.key);
      if (hasAnyPrice) {
        const val = tco.capexByCategory[m.key] ?? 0;
        return {
          id: m.key,
          label: m.label,
          value: val,
          color: m.color,
          children: items
            .filter((it) => it.subtotalWan !== null && it.subtotalWan > 0)
            .map((it) => ({
              id: it.key,
              label: it.name,
              value: it.subtotalWan ?? 0,
              sublabel: `${it.quantity} ${it.unit}`,
            })),
        };
      }
      const qtySum = items.reduce((s, it) => s + it.quantity, 0);
      return {
        id: m.key,
        label: m.label,
        value: qtySum,
        color: m.color,
        children: items.map((it) => ({
          id: it.key,
          label: it.name,
          value: it.quantity,
          sublabel: it.unit,
        })),
      };
    });
  }, [bom, hasAnyPrice, tco.capexByCategory]);

  const commitEdit = (key: string) => {
    const trimmed = editVal.trim();
    if (!trimmed) {
      onUpdatePriceOverride(key, null);
      setEditingKey(null);
      return;
    }
    const num = Number(trimmed);
    if (!Number.isNaN(num) && num >= 0) {
      onUpdatePriceOverride(key, num);
    }
    setEditingKey(null);
  };

  return (
    <div className="space-y-5 pb-6">
      {/* DC Infra Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <span>机柜数量与占地面积</span>
            <Server className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
            {dcInfra.totalRacks} <span className="text-sm font-medium text-slate-500">柜</span>
            <span className="text-base font-semibold text-slate-600 dark:text-slate-300 ml-2">
              {dcInfra.estimatedAreaSqm} m²
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {dcInfra.unifiedRacks > 0
              ? `融合一体柜 ${dcInfra.unifiedRacks} 柜`
              : `算力柜 ${dcInfra.computeRacks} · 核心/存储柜 ${dcInfra.coreRacks}`}
            {' · '}
            {dcInfra.rackSpecLabel}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <span>IT 功耗与机房配电</span>
            <Zap className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
            {dcInfra.totalItTypicalPowerKw} <span className="text-sm font-medium text-slate-500">kW</span>
            <span className="text-xs font-medium text-slate-500 ml-2">峰值 {dcInfra.totalItMaxPowerKw}</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            含 PUE({dcInfra.pue}) 总配电 {dcInfra.facilityPowerKw} kW · 建议 UPS ≥ {dcInfra.upsCapacityKva} kVA
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <span>制冷需求与冷量</span>
            <ThermometerSnowflake className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
            {dcInfra.coolingLoadKw} <span className="text-sm font-medium text-slate-500">kW</span>
            <span className="text-base font-semibold text-cyan-700 dark:text-cyan-400 ml-2">
              {dcInfra.coolingLoadRT} RT
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            模式：{dcInfra.coolingType === 'liquid' ? '液冷机房方案' : '风冷精密空调'} · 单柜均载 {dcInfra.avgPowerPerRackKw} kW
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <span>机柜总重与楼面载荷</span>
            <Weight className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
            {(dcInfra.totalWeightKg / 1000).toFixed(2)} <span className="text-sm font-medium text-slate-500">吨</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            估算地面载荷 {dcInfra.avgFloorLoadKgPerSqm} kg/m²（常规IDC标准 ≥ 800-1200 kg/m²）
          </div>
        </div>
      </div>

      {/* Automated Architecture Diagnostics */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/60">
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">架构合理性与工程合规诊断</div>
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 font-medium">
              通过 {passCount}
            </span>
            {warnCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-medium">
                注意 {warnCount}
              </span>
            )}
            {errCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-medium">
                告警 {errCount}
              </span>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4">
          {diagnostics.map((d) => {
            const style =
              d.level === 'pass'
                ? 'border-emerald-200/80 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                : d.level === 'warn'
                ? 'border-amber-200/80 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/20'
                : 'border-rose-200/80 bg-rose-50/40 dark:border-rose-900/60 dark:bg-rose-950/20';
            return (
              <div key={d.id} className={`rounded-lg border p-3 flex gap-2.5 ${style}`}>
                {d.level === 'pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : d.level === 'warn' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium border border-slate-200/80 dark:border-slate-700">
                      {d.category}
                    </span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{d.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">{d.detail}</p>
                  {d.suggestion && (
                    <p className="text-[11px] text-slate-700 dark:text-slate-200 mt-1 font-medium">
                      建议：{d.suggestion}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Multi-Model Co-Deployment Pool Allocation Table */}
      {solution.compute.isMultiModel && (
        <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/70 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-indigo-200/70 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/30">
            <div>
              <div className="text-sm font-semibold text-indigo-950 dark:text-indigo-100">
                同框架多模型算力池分配明细（{solution.compute.deployedModels.length} 款模型）
              </div>
              <div className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                调度模式：
                {solution.compute.multiModelMode === 'dedicated_pools'
                  ? '独立算力池隔离 (Kubernetes / Volcano GPU 切分 + Model-ID Router)'
                  : '分时显存混部 (Sleep-Wake 权重热切换 + 主机 DDR5 缓存)'}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-indigo-600 text-white text-[11px] font-mono font-semibold">
              共 {solution.compute.totalGpus} 卡 · {solution.compute.totalVramGB.toLocaleString()} GB VRAM
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                  <th className="py-2 px-3.5 font-semibold min-w-[165px]">模型名称</th>
                  <th className="py-2 px-2.5 font-semibold whitespace-nowrap">模态</th>
                  <th className="py-2 px-2 font-semibold text-center whitespace-nowrap">精度</th>
                  <th className="py-2 px-2.5 font-semibold text-right whitespace-nowrap">分配卡数 / 占比</th>
                  <th className="py-2 px-2.5 font-semibold text-right whitespace-nowrap">单实例权重</th>
                  <th className="py-2 px-2.5 font-semibold min-w-[110px]">并行 / 引擎</th>
                  <th className="py-2 px-2.5 font-semibold text-right whitespace-nowrap">吞吐 / 日产</th>
                  <th className="py-2 pl-2.5 pr-4 font-semibold text-center whitespace-nowrap">显存状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {solution.compute.deployedModels.map((dm) => (
                  <tr key={dm.entryId} className="hover:bg-indigo-50/30 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3.5 font-medium text-slate-900 dark:text-slate-100">
                      {dm.isPrimary && (
                        <span className="mr-1.5 px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-[9.5px] font-bold">
                          主模型
                        </span>
                      )}
                      {dm.model.name.split('(')[0].trim()}
                      <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">
                        {dm.model.totalParamsB}B · {dm.model.kvType}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">{dm.modalityLabel}</td>
                    <td className="py-2.5 px-2 text-center font-mono text-slate-700 dark:text-slate-200">{dm.precision}</td>
                    <td className="py-2.5 px-2.5 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {dm.allocatedGpus} 卡 ({dm.sharePct}%)
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {dm.weightVramGB} GB
                    </td>
                    <td className="py-2.5 px-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                      {dm.parallelismLabel}
                      <span className="block text-[10px] text-slate-500 dark:text-slate-400">{dm.engineLabel}</span>
                      {(dm.pdEnabled || dm.kvOffloadEnabled) && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {dm.pdEnabled && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 text-[9.5px] font-mono font-semibold">
                              PD分离 P{dm.prefillGpus}/D{dm.decodeGpus}卡
                            </span>
                          )}
                          {dm.kvOffloadEnabled && (
                            <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800 text-[9.5px] font-semibold">
                              KV卸载
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono text-[11px] text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {dm.primaryThroughputValue} / {dm.dailyCapacityValue}
                    </td>
                    <td className="py-2.5 pl-2.5 pr-4 text-center whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          dm.vramFits
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {dm.vramFits ? '充足' : '不足'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Real-time Residual Ghost Meter & Precision Arc Alert Gauges */}
      {(() => {
        const rackLimitTotal = Math.max(1, solution.racks.reduce((s, r) => s + r.powerLimitKw, 0));
        const rackPowerUsed = Math.round(solution.racks.reduce((s, r) => s + r.totalPowerKw, 0) * 10) / 10;
        const maxRackRatio = Math.max(
          ...solution.racks.map((r) => r.totalPowerKw / Math.max(1, r.powerLimitKw)),
          0
        );
        const usedU = solution.racks.reduce((s, r) => s + r.usedU, 0);
        const totalU = Math.max(1, solution.racks.reduce((s, r) => s + r.heightU, 0));
        const vramUsedEst = Math.min(
          solution.compute.totalVramGB,
          Math.round(solution.compute.totalVramGB * (solution.compute.vramUtilizationPct / 100))
        );
        return (
          <div id="panel-bom-ghost-gauges" className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                实时资源余量与残影监控（降配或量化后释放部分会保留发光残影）
              </div>
              <GhostMeterBar
                label="集群 HBM 显存占用（含权重 + KV Cache）"
                value={vramUsedEst}
                max={solution.compute.totalVramGB}
                unit="GB"
                hint={`共 ${solution.compute.totalGpus} 卡 · 显存利用率 ${solution.compute.vramUtilizationPct}%`}
              />
              <GhostMeterBar
                label="机柜群总供电负载 vs 机柜配电上限"
                value={rackPowerUsed}
                max={rackLimitTotal}
                unit="kW"
                hint={`共 ${solution.racks.length} 柜 · 平均单柜 ${(rackPowerUsed / Math.max(1, solution.racks.length)).toFixed(1)} kW`}
              />
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <ArcBudgetGauge
                label="最高单柜功率密度"
                valueText={`${Math.round(maxRackRatio * 100)}%`}
                ratio={maxRackRatio}
                sublabel={`单柜上限 ${solution.racks[0]?.powerLimitKw ?? 15} kW`}
              />
              <ArcBudgetGauge
                label="机柜群 U 位装载率"
                valueText={`${usedU}/${totalU} U`}
                ratio={usedU / totalU}
                sublabel={`剩余 ${Math.max(0, totalU - usedU)} U 扩容空间`}
                warnAt={0.8}
                dangerAt={0.92}
              />
            </div>
          </div>
        );
      })()}

      {/* Interactive BOM Structure Drill-Down Donut */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {hasAnyPrice ? 'BOM 报价构成下钻分布（万元）' : 'BOM 硬件与软件数量结构下钻分布'}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            共 {bom.length} 类物料 · {hasAnyPrice ? `总计 ¥${tco.capexWan.toLocaleString()} 万` : '未填价模式按数量分布'}
          </span>
        </div>
        <DonutDrillDown
          id="chart-bom-drill-donut"
          categories={bomDrillCategories}
          totalLabel={hasAnyPrice ? 'BOM 总价' : '物料总数'}
          unitPrefix={hasAnyPrice ? '¥' : ''}
          unitSuffix={hasAnyPrice ? '万' : ' 件'}
        />
      </div>

      {/* Categorized Hardware BOM Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/60">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {hasAnyPrice ? '硬件与软件 BOM 配置清单与报价' : '硬件与软件 BOM 配置清单'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {hasAnyPrice
                ? '点击单价单元格可直接修改报价（单位：万元）；软件集群按 GPU/NPU 计算节点授权计价。'
                : '当前未填写任何价格，仅展示硬件与软件数量清单；可点击右侧「填报 / 上传价格表」手动录入或批量导入。'}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              id="btn-bom-price-book"
              onClick={onOpenPriceBook}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {hasAnyPrice ? '编辑 / 上传价格表' : '填报 / 上传价格表'}
            </button>
            {hasAnyPrice && (
              <button
                onClick={onResetAllPrices}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                清空价格
              </button>
            )}
            <button
              onClick={() => {
                const fileName = exportBomToCsv(solution);
                if (onRecordExport) void onRecordExport('csv', fileName);
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              onClick={() => {
                const fileName = exportToExcel(solution);
                if (onRecordExport) void onRecordExport('xlsx', fileName);
              }}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium shadow-xs"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              导出 Excel
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                <th className="py-2.5 px-4 font-semibold whitespace-nowrap">类别</th>
                <th className="py-2.5 px-3 font-semibold">设备 / 物料名称</th>
                <th className="py-2.5 px-3 font-semibold">参考规格</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">数量</th>
                <th className="py-2.5 px-2 font-semibold text-center whitespace-nowrap">单位</th>
                {hasAnyPrice && (
                  <>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">单价(万)</th>
                    <th className="py-2.5 px-4 font-semibold text-right whitespace-nowrap">小计(万元)</th>
                  </>
                )}
                <th className="py-2.5 px-3 font-semibold">备注</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {bom.map((row) => (
                <tr
                  key={row.key}
                  className="hover:bg-blue-50/35 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium border ${CAT_BADGE[row.category]}`}>
                      {row.categoryLabel}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">{row.name}</td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 text-[11px]">{row.spec}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {row.quantity.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-2 text-center text-slate-500">{row.unit}</td>
                  {hasAnyPrice && (
                    <>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {editingKey === row.key ? (
                          <input
                            autoFocus
                            type="number"
                            step="0.01"
                            min="0"
                            value={editVal}
                            onChange={(e) => setEditVal(e.target.value)}
                            onBlur={() => commitEdit(row.key)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitEdit(row.key);
                              if (e.key === 'Escape') setEditingKey(null);
                            }}
                            className="w-20 px-1.5 py-0.5 text-right rounded border border-blue-500 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none"
                          />
                        ) : (
                          <button
                            onClick={() => {
                              setEditingKey(row.key);
                              setEditVal(row.unitPriceWan !== null ? String(row.unitPriceWan) : '');
                            }}
                            className={`px-1.5 py-0.5 rounded hover:bg-blue-100/70 dark:hover:bg-blue-900/50 transition-colors cursor-pointer ${
                              row.isPriceOverridden
                                ? 'text-amber-700 dark:text-amber-300 font-semibold underline decoration-dotted'
                                : row.hasPrice
                                ? 'text-slate-700 dark:text-slate-300'
                                : 'text-slate-400 text-[10.5px] underline decoration-dotted'
                            }`}
                            title="点击修改单价"
                          >
                            {row.unitPriceWan !== null
                              ? row.unitPriceWan.toFixed(row.unitPriceWan < 0.1 && row.unitPriceWan > 0 ? 3 : 2)
                              : '填写单价'}
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {row.subtotalWan !== null
                          ? row.subtotalWan.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                          : '—'}
                      </td>
                    </>
                  )}
                  <td className="py-2.5 px-3 text-[11px] text-slate-500 dark:text-slate-400 max-w-[260px]" title={row.remarks}>
                    {row.remarks}
                  </td>
                </tr>
              ))}
            </tbody>
            {hasAnyPrice && (
              <tfoot>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-t-2 border-slate-200 dark:border-slate-700">
                  <td colSpan={6} className="py-3 px-4 text-right font-semibold text-slate-700 dark:text-slate-200">
                    总投资估算 (CAPEX 合计)
                    {tco.softwareCapexWan > 0 && (
                      <span className="ml-2 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        硬件 ¥{tco.hardwareCapexWan.toLocaleString()} 万 + 软件集群 ¥{tco.softwareCapexWan.toLocaleString()} 万
                      </span>
                    )}
                  </td>
                <td className="py-3 px-4 text-right font-mono text-base font-bold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                  ¥ {tco.capexWan.toLocaleString(undefined, { minimumFractionDigits: 2 })} 万
                </td>
                <td className="py-3 px-3 text-[11px] text-slate-500 dark:text-slate-400">
                  不含机房土建改造
                </td>
              </tr>
            </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};
