import React, { useMemo, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import type { CalculatedSolution, SolutionInput } from '../../types';
import { BUILTIN_TEMPLATES, createInputFromTemplate } from '../../data/templates';
import { calculateSolution, type CatalogData } from '../../engine/calculator';
import { BeforeAfterCurtain, RankChangeBoard, type RankBoardEntry } from '../ui/BeforeAfterComparison';

interface ComparisonViewProps {
  currentSolution: CalculatedSolution;
  savedProjects: SolutionInput[];
  catalog: CatalogData;
  priceBook: Record<string, number>;
}

export const ComparisonView: React.FC<ComparisonViewProps> = ({
  currentSolution,
  savedProjects,
  catalog,
  priceBook,
}) => {
  const options = useMemo(() => {
    const saved = savedProjects.map((p) => ({
      id: `proj:${p.id}`,
      label: `[方案] ${p.name}`,
      input: p,
    }));
    const tpls = BUILTIN_TEMPLATES.map((t) => ({
      id: `tpl:${t.id}`,
      label: `[模板] ${t.name}`,
      input: createInputFromTemplate(t),
    }));
    return [...saved, ...tpls];
  }, [savedProjects]);

  const [leftId, setLeftId] = useState<string>(`proj:${currentSolution.input.id}`);
  const [rightId, setRightId] = useState<string>(() => {
    const alt = options.find((o) => o.id !== `proj:${currentSolution.input.id}`);
    return alt?.id ?? options[0].id;
  });

  const leftSol = useMemo(() => {
    if (leftId === `proj:${currentSolution.input.id}`) return currentSolution;
    const found = options.find((o) => o.id === leftId);
    return found ? calculateSolution(found.input, catalog, priceBook) : currentSolution;
  }, [leftId, options, currentSolution, catalog, priceBook]);

  const rightSol = useMemo(() => {
    if (rightId === `proj:${currentSolution.input.id}`) return currentSolution;
    const found = options.find((o) => o.id === rightId);
    return found ? calculateSolution(found.input, catalog, priceBook) : currentSolution;
  }, [rightId, options, currentSolution, catalog, priceBook]);

  const showPricing = leftSol.tco.hasPricing || rightSol.tco.hasPricing;

  const rankEntries = useMemo<RankBoardEntry[]>(() => {
    const candidates = options.slice(0, 6);
    return candidates.map((opt) => {
      const sol =
        opt.id === `proj:${currentSolution.input.id}`
          ? currentSolution
          : calculateSolution(opt.input, catalog, priceBook);
      return {
        id: opt.id,
        name: sol.input.name,
        ecosystem: sol.compute.server.ecosystem === 'Domestic' ? '国产信创' : 'NVIDIA',
        gpus: sol.compute.totalGpus,
        vramGB: sol.compute.totalVramGB,
        dailyBillion: sol.compute.dailyTokensBillion,
        powerKw: sol.dcInfra.totalItTypicalPowerKw,
        capexWan: sol.tco.hasPricing ? sol.tco.capexWan : null,
        unitCost: sol.tco.hasPricing ? sol.tco.costPerMillionTokensRmb : null,
      };
    });
  }, [options, currentSolution, catalog, priceBook]);

  type Row = {
    group: string;
    label: string;
    aText: string;
    bText: string;
    aNum?: number;
    bNum?: number;
    better?: 'higher' | 'lower';
  };

  const rows: Row[] = [
    { group: '模型与算力', label: '主力模型 / 精度', aText: `${leftSol.compute.model.name} (${leftSol.compute.precision})`, bText: `${rightSol.compute.model.name} (${rightSol.compute.precision})` },
    { group: '模型与算力', label: '算力生态', aText: leftSol.compute.server.ecosystem === 'Domestic' ? '国产信创' : 'NVIDIA', bText: rightSol.compute.server.ecosystem === 'Domestic' ? '国产信创' : 'NVIDIA' },
    { group: '模型与算力', label: '服务器机型', aText: leftSol.compute.server.name, bText: rightSol.compute.server.name },
    { group: '模型与算力', label: '节点数 / 总卡数', aText: `${leftSol.compute.totalGpuServers} 台 / ${leftSol.compute.totalGpus} 卡`, bText: `${rightSol.compute.totalGpuServers} 台 / ${rightSol.compute.totalGpus} 卡`, aNum: leftSol.compute.totalGpus, bNum: rightSol.compute.totalGpus },
    { group: '模型与算力', label: '总 HBM 显存 (GB)', aText: `${leftSol.compute.totalVramGB.toLocaleString()} GB`, bText: `${rightSol.compute.totalVramGB.toLocaleString()} GB`, aNum: leftSol.compute.totalVramGB, bNum: rightSol.compute.totalVramGB, better: 'higher' },
    { group: '模型与算力', label: 'PD 分离架构', aText: leftSol.compute.enablePdDisagg ? `启用 (${leftSol.compute.prefillServers}P / ${leftSol.compute.decodeServers}D)` : '未启用', bText: rightSol.compute.enablePdDisagg ? `启用 (${rightSol.compute.prefillServers}P / ${rightSol.compute.decodeServers}D)` : '未启用' },
    { group: 'Token 产能', label: '持续总吞吐 (Tokens/s)', aText: `${leftSol.compute.sustainedTotalTps.toLocaleString()} tok/s`, bText: `${rightSol.compute.sustainedTotalTps.toLocaleString()} tok/s`, aNum: leftSol.compute.sustainedTotalTps, bNum: rightSol.compute.sustainedTotalTps, better: 'higher' },
    { group: 'Token 产能', label: '日产 Token 能力', aText: `${leftSol.compute.dailyTokensBillion} 亿/天`, bText: `${rightSol.compute.dailyTokensBillion} 亿/天`, aNum: leftSol.compute.dailyTokensBillion, bNum: rightSol.compute.dailyTokensBillion, better: 'higher' },
    { group: 'Token 产能', label: '最大显存并发', aText: `${leftSol.compute.maxConcurrencyByVram} 路`, bText: `${rightSol.compute.maxConcurrencyByVram} 路`, aNum: leftSol.compute.maxConcurrencyByVram, bNum: rightSol.compute.maxConcurrencyByVram, better: 'higher' },
    { group: 'Token 产能', label: '预估 TTFT / TPOT', aText: `${leftSol.compute.estimatedTtftMs} ms / ${leftSol.compute.estimatedTpotMs} ms`, bText: `${rightSol.compute.estimatedTtftMs} ms / ${rightSol.compute.estimatedTpotMs} ms`, aNum: leftSol.compute.estimatedTpotMs, bNum: rightSol.compute.estimatedTpotMs, better: 'lower' },
    { group: '组网与存储', label: '计算 RDMA 网络', aText: `${leftSol.network.computePlane.fabricLabel} (${leftSol.network.computePlane.topologyLabel})`, bText: `${rightSol.network.computePlane.fabricLabel} (${rightSol.network.computePlane.topologyLabel})` },
    { group: '组网与存储', label: '交换机 / 光模块', aText: `${leftSol.network.totalSwitches} 台 / ${leftSol.network.totalTransceivers} 只`, bText: `${rightSol.network.totalSwitches} 台 / ${rightSol.network.totalTransceivers} 只` },
    { group: '组网与存储', label: 'L3 并行存储带宽', aText: `${leftSol.storage.aggregateReadGBps} GB/s (${leftSol.storage.totalUsableTB} TB)`, bText: `${rightSol.storage.aggregateReadGBps} GB/s (${rightSol.storage.totalUsableTB} TB)`, aNum: leftSol.storage.aggregateReadGBps, bNum: rightSol.storage.aggregateReadGBps, better: 'higher' },
    { group: '机房基础设施', label: '机柜数 / 占地', aText: `${leftSol.dcInfra.totalRacks} 柜 / ${leftSol.dcInfra.estimatedAreaSqm} m²`, bText: `${rightSol.dcInfra.totalRacks} 柜 / ${rightSol.dcInfra.estimatedAreaSqm} m²`, aNum: leftSol.dcInfra.totalRacks, bNum: rightSol.dcInfra.totalRacks, better: 'lower' },
    { group: '机房基础设施', label: 'IT 典型功耗 / 制冷', aText: `${leftSol.dcInfra.totalItTypicalPowerKw} kW / ${leftSol.dcInfra.coolingLoadRT} RT`, bText: `${rightSol.dcInfra.totalItTypicalPowerKw} kW / ${rightSol.dcInfra.coolingLoadRT} RT`, aNum: leftSol.dcInfra.totalItTypicalPowerKw, bNum: rightSol.dcInfra.totalItTypicalPowerKw, better: 'lower' },
    ...(showPricing
      ? [
          { group: '商务与 TCO', label: 'CAPEX 总投资', aText: leftSol.tco.hasPricing ? `¥${leftSol.tco.capexWan.toLocaleString()} 万` : '未填价', bText: rightSol.tco.hasPricing ? `¥${rightSol.tco.capexWan.toLocaleString()} 万` : '未填价', aNum: leftSol.tco.hasPricing ? leftSol.tco.capexWan : undefined, bNum: rightSol.tco.hasPricing ? rightSol.tco.capexWan : undefined, better: 'lower' as const },
          { group: '商务与 TCO', label: '折旧周期总 TCO', aText: leftSol.tco.hasPricing ? `¥${leftSol.tco.totalTcoWan.toLocaleString()} 万 (${leftSol.tco.depreciationYears}年)` : '未填价', bText: rightSol.tco.hasPricing ? `¥${rightSol.tco.totalTcoWan.toLocaleString()} 万 (${rightSol.tco.depreciationYears}年)` : '未填价', aNum: leftSol.tco.hasPricing ? leftSol.tco.totalTcoWan : undefined, bNum: rightSol.tco.hasPricing ? rightSol.tco.totalTcoWan : undefined, better: 'lower' as const },
          { group: '商务与 TCO', label: '单百万 Token 成本', aText: leftSol.tco.hasPricing ? `¥${leftSol.tco.costPerMillionTokensRmb.toFixed(2)} / M` : '未填价', bText: rightSol.tco.hasPricing ? `¥${rightSol.tco.costPerMillionTokensRmb.toFixed(2)} / M` : '未填价', aNum: leftSol.tco.hasPricing ? leftSol.tco.costPerMillionTokensRmb : undefined, bNum: rightSol.tco.hasPricing ? rightSol.tco.costPerMillionTokensRmb : undefined, better: 'lower' as const },
        ]
      : []),
  ];

  const getWinClass = (r: Row, side: 'a' | 'b') => {
    if (!r.better || r.aNum === undefined || r.bNum === undefined || r.aNum === r.bNum) return '';
    const isWin =
      r.better === 'higher'
        ? side === 'a'
          ? r.aNum > r.bNum
          : r.bNum > r.aNum
        : side === 'a'
        ? r.aNum < r.bNum
        : r.bNum < r.aNum;
    return isWin ? 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-semibold' : '';
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Selector Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-end">
          <label className="block">
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">方案 A（左侧基准）</span>
            <select
              value={leftId}
              onChange={(e) => setLeftId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/40 dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100"
            >
              {options.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </label>

          <button
            onClick={() => {
              setLeftId(rightId);
              setRightId(leftId);
            }}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 self-end mb-0.5"
            title="交换左右方案"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <label className="block">
            <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">方案 B（对比对象）</span>
            <select
              value={rightId}
              onChange={(e) => setRightId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100"
            >
              {options.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Interactive Draggable Before/After Curtain Comparison */}
      <BeforeAfterCurtain
        leftSol={leftSol}
        rightSol={rightSol}
        showPricing={showPricing}
      />

      {/* Animated Multi-Solution Rank-Change Board */}
      <RankChangeBoard entries={rankEntries} showPricing={showPricing} />

      {/* Visual Highlight Bars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {[
          {
            title: '日产 Token 能力 (亿/天)',
            a: leftSol.compute.dailyTokensBillion,
            b: rightSol.compute.dailyTokensBillion,
            unit: '亿',
          },
          ...(showPricing
            ? [
                {
                  title: 'CAPEX 总投资 (万元)',
                  a: leftSol.tco.capexWan,
                  b: rightSol.tco.capexWan,
                  unit: '万',
                },
                {
                  title: '单百万 Token 成本 (元/M)',
                  a: leftSol.tco.costPerMillionTokensRmb,
                  b: rightSol.tco.costPerMillionTokensRmb,
                  unit: '元',
                },
              ]
            : [
                {
                  title: '持续总吞吐 (tok/s)',
                  a: leftSol.compute.sustainedTotalTps,
                  b: rightSol.compute.sustainedTotalTps,
                  unit: 'tok/s',
                },
                {
                  title: 'IT 典型功耗 (kW)',
                  a: leftSol.dcInfra.totalItTypicalPowerKw,
                  b: rightSol.dcInfra.totalItTypicalPowerKw,
                  unit: 'kW',
                },
              ]),
        ].map((m, idx) => {
          const max = Math.max(m.a, m.b, 0.01);
          return (
            <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-3">{m.title}</div>
              <div className="space-y-2.5 text-xs font-mono">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-blue-700 dark:text-blue-400">方案 A</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{m.a.toLocaleString()} {m.unit}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-blue-600" style={{ width: `${(m.a / max) * 100}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-indigo-700 dark:text-indigo-400">方案 B</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{m.b.toLocaleString()} {m.unit}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(m.b / max) * 100}%` }} />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Detailed Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4 font-semibold w-28">维度</th>
                <th className="py-3 px-3 font-semibold w-44">对比项</th>
                <th className="py-3 px-4 font-semibold text-blue-700 dark:text-blue-400">
                  方案 A：{leftSol.input.name}
                </th>
                <th className="py-3 px-4 font-semibold text-indigo-700 dark:text-indigo-400">
                  方案 B：{rightSol.input.name}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4 text-[11px] text-slate-500 dark:text-slate-400">{r.group}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-200">{r.label}</td>
                  <td className={`py-2.5 px-4 font-mono ${getWinClass(r, 'a') || 'text-slate-700 dark:text-slate-300'}`}>
                    {r.aText}
                  </td>
                  <td className={`py-2.5 px-4 font-mono ${getWinClass(r, 'b') || 'text-slate-700 dark:text-slate-300'}`}>
                    {r.bText}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
