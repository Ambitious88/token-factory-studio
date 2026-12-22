import React, { useMemo, useState } from 'react';
import { ArrowRight, Compass, Pause, Play, Sparkles } from 'lucide-react';
import type { CalculatedSolution, MainTab, ThemeMode } from '../../types';
import { truncateText } from '../../utils/svgExport';

interface NeuralConstellationViewProps {
  solution: CalculatedSolution;
  theme: ThemeMode;
  animateFlow: boolean;
  onToggleAnimateFlow: () => void;
  particlesEnabled?: boolean;
  onToggleParticles?: () => void;
  onNavigateTab: (tab: MainTab) => void;
}

interface ModuleNode {
  id: 'compute' | 'engine' | 'network' | 'storage' | 'infra';
  zh: string;
  en: string;
  color: string;
  lightColor: string;
  metric: string;
  sub: string;
  targetTab: MainTab;
  targetLabel: string;
  details: { label: string; en: string; value: string; status?: 'ok' | 'warn' | 'err' }[];
}

const FONT = "'Inter', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace";

export const NeuralConstellationView: React.FC<NeuralConstellationViewProps> = ({
  solution,
  theme,
  animateFlow,
  onToggleAnimateFlow,
  particlesEnabled,
  onToggleParticles,
  onNavigateTab,
}) => {
  const { compute, network, storage, dcInfra, tco, diagnostics, input } = solution;
  const dark = theme === 'dark';
  const [selectedModuleId, setSelectedModuleId] = useState<ModuleNode['id'] | null>(null);

  const errCount = diagnostics.filter((d) => d.level === 'error').length;
  const warnCount = diagnostics.filter((d) => d.level === 'warn').length;

  const modules: ModuleNode[] = useMemo(
    () => [
      {
        id: 'engine',
        zh: '推理引擎',
        en: 'ENGINE',
        color: '#fbbf24',
        lightColor: '#d97706',
        metric: compute.isMultiModel
          ? `${compute.deployedModels.length} 款模型`
          : compute.workload.modality === 'llm' || compute.workload.modality === 'omni'
          ? `${compute.dailyTokensBillion} 亿`
          : `${Math.round(compute.workload.dailyCapacityUnits).toLocaleString()}`,
        sub: compute.isMultiModel
          ? `${compute.multiModelMode === 'dedicated_pools' ? '独立算力池混部' : '分时显存混部'} · ${compute.model.name.split('(')[0].trim()}`
          : `${compute.model.name.split('(')[0].trim()} · ${compute.precision}`,
        targetTab: 'overall',
        targetLabel: '总体架构图',
        details: compute.isMultiModel
          ? [
              ...compute.deployedModels.map((dm) => ({
                label: `${dm.isPrimary ? '主 · ' : ''}${dm.model.name.split('(')[0].trim()}`,
                en: `${dm.modality.toUpperCase()} · ${dm.precision} · ${dm.allocatedGpus}卡${dm.pdEnabled ? ` · PD分离 P${dm.prefillGpus}/D${dm.decodeGpus}` : ''}`,
                value: `${dm.primaryThroughputValue} (${dm.sharePct}%)`,
                status: dm.vramFits ? ('ok' as const) : ('err' as const),
              })),
              {
                label: 'PD 分离 / KV 卸载',
                en: 'LLM OPTIMIZATION',
                value: `${compute.deployedModels.some((dm) => dm.pdEnabled) ? 'LLM池已启用 PD 分离' : '未启用 PD 分离'} · ${input.enableKvOffload ? 'KV 多级卸载已开启' : '未开 KV 卸载'}`,
                status: compute.deployedModels.some((dm) => dm.pdEnabled) || input.enableKvOffload ? ('ok' as const) : ('warn' as const),
              },
              {
                label: '混部调度模式',
                en: 'ORCHESTRATION',
                value: compute.multiModelMode === 'dedicated_pools' ? '独立算力池 (K8s/Volcano)' : '分时显存换入换出 (Sleep-Wake)',
                status: 'ok' as const,
              },
            ]
          : [
              { label: '主力模型架构', en: 'MODEL', value: `${compute.model.name.split('(')[0].trim()} (${compute.model.kvType})`, status: 'ok' },
              { label: '模型模态与精度', en: 'MODALITY', value: `${compute.workload.modalityLabel} · ${compute.precision}`, status: 'ok' },
              { label: compute.workload.primaryThroughputLabel, en: 'THROUGHPUT', value: compute.workload.primaryThroughputValue, status: 'ok' },
              { label: compute.workload.dailyCapacityLabel, en: 'DAILY OUTPUT', value: compute.workload.dailyCapacityValue, status: 'ok' },
              { label: compute.workload.latencyLabel, en: 'LATENCY', value: compute.workload.latencyValue, status: 'ok' },
              { label: compute.workload.secondaryMetricLabel, en: 'CAPACITY', value: compute.workload.secondaryMetricValue, status: 'ok' },
              { label: '集群调度平台', en: 'ORCHESTRATOR', value: compute.orchestrator.shortName, status: compute.orchestrator.id === 'bare_baseline' ? 'warn' : 'ok' },
              { label: '推理引擎与并行', en: 'ENGINE', value: `${truncateText(compute.recommendedEngine, 18)} · ${compute.parallelismLabel}`, status: 'ok' },
            ],
      },
      {
        id: 'compute',
        zh: '算力底座',
        en: 'COMPUTE',
        color: '#c4b5fd',
        lightColor: '#6d28d9',
        metric: `${compute.totalGpus} 卡`,
        sub: `${compute.totalGpuServers}台 · ${compute.server.gpuModel}`,
        targetTab: 'exploded',
        targetLabel: '服务器爆炸图',
        details: [
          { label: '服务器机型', en: 'CHASSIS', value: truncateText(compute.server.name, 30), status: 'ok' },
          { label: '硬件形态与生态', en: 'FORM FACTOR', value: `${compute.server.formFactor} · ${compute.server.ecosystem === 'Domestic' ? '国产信创' : 'NVIDIA'}`, status: 'ok' },
          { label: '总 HBM/GDDR 显存', en: 'TOTAL VRAM', value: `${compute.totalVramGB.toLocaleString()} GB (${(compute.totalVramGB / 1024).toFixed(2)} TB)`, status: 'ok' },
          { label: '单卡显存带宽', en: 'BW / GPU', value: `${compute.server.hbmBandwidthTBps} TB/s`, status: 'ok' },
          { label: '主机 DDR5 内存池', en: 'HOST RAM', value: `${(compute.totalHostRamGB / 1024).toFixed(1)} TB DDR5`, status: 'ok' },
          { label: '卡间互联总线', en: 'INTERCONNECT', value: truncateText(compute.server.interconnect, 28), status: compute.server.hasNvlinkOrHccs ? 'ok' : 'warn' },
          { label: '本地 NVMe 总容量', en: 'LOCAL NVME', value: `${compute.totalLocalNvmeTB} TB`, status: 'ok' },
        ],
      },
      {
        id: 'network',
        zh: '多平面组网',
        en: 'NETWORK',
        color: '#7dd3fc',
        lightColor: '#0284c7',
        metric: `${network.totalSwitches} 台`,
        sub: `${network.computePlane.fabricLabel}`,
        targetTab: 'network',
        targetLabel: '组网拓扑图',
        details: [
          { label: '计算 RDMA 协议', en: 'COMPUTE FAB', value: network.computePlane.fabricLabel, status: network.computePlane.enabled ? 'ok' : 'warn' },
          { label: '拓扑形态与收敛比', en: 'TOPOLOGY', value: `${network.computePlane.topologyLabel} · ${network.computePlane.oversubscriptionLabel}`, status: 'ok' },
          { label: 'Spine / Leaf 数量', en: 'RDMA SW', value: `${network.computePlane.spineCount} Spine / ${network.computePlane.leafCount} Leaf`, status: 'ok' },
          { label: '高速存储平面', en: 'STORAGE NET', value: network.storagePlane.enabled ? `${network.storagePlane.leafCount}台 · ${network.storagePlane.fabricLabel}` : '逻辑隔离复用', status: 'ok' },
          { label: '业务与管理平面', en: 'BIZ / MGMT', value: `${network.businessPlane.leafCount}台 · ${network.businessPlane.fabricLabel}`, status: 'ok' },
          { label: '光模块 / 光纤估算', en: 'OPTICS', value: `${network.totalTransceivers} 只 / ${network.totalCables} 根 (含5%备件)`, status: 'ok' },
        ],
      },
      {
        id: 'storage',
        zh: '分级存储',
        en: 'STORAGE',
        color: '#6ee7b7',
        lightColor: '#059669',
        metric: `${storage.totalUsableTB} TB`,
        sub: `读 ${storage.aggregateReadGBps} GB/s · 冷启 ${storage.modelColdStartSec}s`,
        targetTab: 'storage',
        targetLabel: '存储数据流',
        details: [
          { label: 'L1 GPU 显存池', en: 'L1 HBM', value: `${storage.tiers[0].capacityTB} TB · ${(storage.tiers[0].bandwidthGBps / 1000).toFixed(1)} TB/s`, status: 'ok' },
          { label: 'L2 主机内存缓存', en: 'L2 DRAM', value: `${storage.tiers[1].capacityTB} TB · ${storage.tiers[1].bandwidthGBps} GB/s`, status: 'ok' },
          { label: 'L3 全闪并行存储', en: 'L3 NVME', value: `${storage.parallelNodes}台 · ${storage.aggregateReadGBps} GB/s 读`, status: storage.parallelNodes > 0 ? 'ok' : 'warn' },
          { label: 'L4 温冷归档审计', en: 'L4 ARCHIVE', value: `${storage.archiveNodes}台 · 留存 ${input.auditRetentionDays} 天`, status: 'ok' },
          { label: '推荐存储软件栈', en: 'SW STACK', value: truncateText(storage.softwareStack, 30), status: 'ok' },
          { label: '模型冷启动耗时', en: 'COLD START', value: `预估 ~${storage.modelColdStartSec} s`, status: storage.modelColdStartSec <= 45 ? 'ok' : 'warn' },
        ],
      },
      {
        id: 'infra',
        zh: tco.hasPricing ? '机柜与投资' : '机柜与设施',
        en: tco.hasPricing ? 'INFRA & TCO' : 'INFRASTRUCTURE',
        color: '#fda4af',
        lightColor: '#e11d48',
        metric: tco.hasPricing ? `¥${tco.capexWan.toLocaleString()}万` : `${dcInfra.totalRacks} 柜`,
        sub: tco.hasPricing
          ? `${dcInfra.totalRacks} 柜 · ${dcInfra.totalItTypicalPowerKw} kW`
          : `${dcInfra.totalItTypicalPowerKw} kW · ${dcInfra.estimatedAreaSqm} m²`,
        targetTab: 'bom',
        targetLabel: 'BOM 与诊断',
        details: [
          { label: '机柜规模与占地', en: 'RACKS', value: `${dcInfra.totalRacks} 柜 (${input.rackHeightU}U) · ${dcInfra.estimatedAreaSqm} m²`, status: 'ok' },
          { label: 'IT / 总配电功耗', en: 'POWER', value: `${dcInfra.totalItTypicalPowerKw} kW / 含PUE ${dcInfra.facilityPowerKw} kW`, status: 'ok' },
          { label: '制冷需求与模式', en: 'COOLING', value: `${dcInfra.coolingLoadKw} kW (${dcInfra.coolingLoadRT} RT) · ${dcInfra.coolingType === 'liquid' ? '液冷' : '风冷'}`, status: 'ok' },
          { label: '总重量与地面载荷', en: 'FLOOR LOAD', value: `${(dcInfra.totalWeightKg / 1000).toFixed(2)} t · ${dcInfra.avgFloorLoadKgPerSqm} kg/m²`, status: 'ok' },
          ...(tco.hasPricing
            ? [
                { label: `${tco.depreciationYears} 年总 TCO 成本`, en: 'TOTAL TCO', value: `¥${tco.totalTcoWan.toLocaleString()} 万 (月均 ¥${tco.monthlyTotalCostWan}万)`, status: 'ok' as const },
                { label: '单百万 Token 成本', en: 'COST / 1M', value: `¥${tco.costPerMillionTokensRmb.toFixed(2)} (${tco.savingsPct >= 0 ? `省${tco.savingsPct}%` : `高${Math.abs(tco.savingsPct)}%`})`, status: tco.savingsPct >= 0 ? ('ok' as const) : ('warn' as const) },
              ]
            : []),
          { label: '架构合规诊断', en: 'HEALTH', value: errCount > 0 ? `${errCount} 项告警 · ${warnCount} 注意` : warnCount > 0 ? `0 告警 · ${warnCount} 项注意` : '全部通过', status: errCount > 0 ? 'err' : warnCount > 0 ? 'warn' : 'ok' },
        ],
      },
    ],
    [compute, network, storage, dcInfra, tco, diagnostics, input, errCount, warnCount]
  );

  const activeModule = selectedModuleId ? modules.find((m) => m.id === selectedModuleId) ?? null : null;

  // Orbit positions (matched symmetrically to XUAN / NEURAL step_47_shot_1.png)
  const orbitPositions: Record<ModuleNode['id'], { x: number; y: number }> = {
    engine: { x: 680, y: 122 },
    compute: { x: 186, y: 318 },
    storage: { x: 246, y: 500 },
    network: { x: 1174, y: 318 },
    infra: { x: 1114, y: 500 },
  };

  const c = {
    text: dark ? '#f3f4f6' : '#0f172a',
    textSub: dark ? '#9ca3af' : '#475569',
    textMuted: dark ? '#6b7280' : '#64748b',
    cardBg: dark ? 'rgba(20, 23, 31, 0.80)' : 'rgba(255, 255, 255, 0.92)',
    cardBorder: dark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(203, 213, 225, 0.9)',
    rowBg: dark ? 'rgba(22, 25, 34, 0.72)' : 'rgba(255, 255, 255, 0.88)',
    orbCore: '#ff9e2c',
    orbMid: '#ffd166',
  };

  // Faceted geometric neural core renderer
  const renderNeuralOrb = (ox: number, oy: number, radius: number, showText: boolean) => {
    const ringPts = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2;
      return `${ox + Math.cos(a) * radius},${oy + Math.sin(a) * radius * 0.92}`;
    }).join(' ');
    const innerPts = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      return `${ox + Math.cos(a) * (radius * 0.62)},${oy + Math.sin(a) * (radius * 0.58)}`;
    }).join(' ');

    return (
      <g>
        {/* Outer soft aura */}
        <circle cx={ox} cy={oy} r={radius * 1.45} fill={`url(#orb-aura-${dark ? 'd' : 'l'})`} />
        {/* Rotating subtle wireframe ring */}
        <g className={animateFlow ? 'svg-spin-slow' : undefined} style={{ transformOrigin: `${ox}px ${oy}px` }}>
          <polygon points={ringPts} fill="none" stroke={dark ? 'rgba(255,209,102,0.34)' : 'rgba(217,119,6,0.28)'} strokeWidth="1.2" />
          <polygon points={innerPts} fill="none" stroke={dark ? 'rgba(125,211,252,0.4)' : 'rgba(14,165,233,0.32)'} strokeWidth="1.1" />
          {Array.from({ length: 10 }, (_, i) => {
            const a = (i / 10) * Math.PI * 2;
            const px = ox + Math.cos(a) * radius;
            const py = oy + Math.sin(a) * radius * 0.92;
            return (
              <g key={i}>
                <line x1={ox} y1={oy} x2={px} y2={py} stroke={dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)'} strokeWidth="0.9" />
                <circle cx={px} cy={py} r={i % 2 === 0 ? 3 : 2.1} fill={i % 3 === 0 ? '#7dd3fc' : i % 3 === 1 ? '#ffd166' : '#c4b5fd'} />
              </g>
            );
          })}
        </g>
        {/* Warm incandescent center core */}
        <circle cx={ox} cy={oy} r={radius * 0.44} fill={`url(#orb-core-${dark ? 'd' : 'l'})`} filter="url(#nc-glow)" />
        <circle cx={ox} cy={oy} r={radius * 0.16} fill="#fff7ed" opacity={dark ? 0.92 : 0.78} />
        {showText && (
          <g transform={`translate(${ox}, ${oy + radius * 1.18})`}>
            <text textAnchor="middle" y={0} fill={dark ? '#fde68a' : '#b45309'} fontSize="11" fontWeight="700" letterSpacing="2">
              {compute.workload.isDiffusion ? 'DIT CORE' : 'TOKEN CORE'}
            </text>
            <text textAnchor="middle" y={20} fill={c.text} fontSize="14.5" fontWeight="700" style={{ fontFamily: MONO }}>
              {compute.workload.primaryThroughputValue}
            </text>
          </g>
        )}
      </g>
    );
  };

  // Mini glowing cluster node above each orbit card (echoing @Xuan子's delicate jellyfish node!)
  const renderMiniCluster = (mx: number, my: number, col: string) => (
    <g pointerEvents="none" opacity={dark ? 0.85 : 0.55}>
      <ellipse cx={mx} cy={my} rx={28} ry={16} fill="none" stroke={col} strokeWidth="1" strokeDasharray="3 3" opacity="0.55" />
      <circle cx={mx} cy={my} r={5} fill={col} opacity="0.85" filter="url(#nc-glow)" />
      {[-18, -8, 6, 16].map((dx, i) => (
        <g key={i}>
          <path d={`M ${mx + dx * 0.6} ${my + 4} Q ${mx + dx} ${my + 16}, ${mx + dx * 0.8} ${my + 26}`} fill="none" stroke={col} strokeWidth="0.9" opacity="0.45" />
          <circle cx={mx + dx * 0.8} cy={my + 26} r={1.8} fill={col} opacity="0.7" />
        </g>
      ))}
    </g>
  );

  return (
    <div className="relative h-full min-h-[580px] flex flex-col rounded-2xl border-beam neural-stage overflow-hidden">
      {/* Top Floating Micro Controls inside Stage */}
      <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2 z-20 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <div>
            <div className="text-[10px] font-mono tracking-[0.18em] text-amber-600 dark:text-amber-300/90 uppercase font-semibold">
              {input.brandName || 'TOKEN / NEURAL'} · ARCHITECTURE GRAPH
            </div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              {activeModule
                ? `${activeModule.zh} · ${activeModule.en}`
                : '让每一份算力，高效流转成 Token。'}
            </h2>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {activeModule && (
            <>
              <button
                type="button"
                onClick={() => setSelectedModuleId(null)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full neu-capsule text-xs font-medium text-slate-700 dark:text-slate-200 hover:scale-[1.02] transition-transform cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-amber-500" />
                <span>全景星图</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab(activeModule.targetTab)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-bold shadow-md hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span>进入{activeModule.targetLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {onToggleParticles && (
            <button
              type="button"
              onClick={onToggleParticles}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full neu-capsule text-[11px] font-semibold cursor-pointer ${
                particlesEnabled
                  ? 'text-rose-500 dark:text-amber-300'
                  : 'text-slate-400'
              }`}
              title="开启或关闭背景神经网络粒子特效"
            >
              <span className={`w-1.5 h-1.5 rounded-full ${particlesEnabled ? 'bg-rose-500 dark:bg-amber-400 animate-pulse' : 'bg-slate-400'}`} />
              <span>{particlesEnabled ? '粒子开' : '粒子关'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleAnimateFlow}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full neu-capsule text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            title="暂停或播放光束流转动画"
          >
            {animateFlow ? <Pause className="w-3 h-3 text-amber-500" /> : <Play className="w-3 h-3 text-slate-400" />}
            <span className="hidden sm:inline">{animateFlow ? '光束中' : '已暂停'}</span>
          </button>
        </div>
      </div>

      {/* Main Interactive SVG Constellation */}
      <div className="flex-1 flex items-center justify-center p-2 pt-14 pb-20 min-h-0">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 1360 660"
          width="100%"
          height="100%"
          className="max-h-full max-w-[1380px]"
          style={{ fontFamily: FONT }}
        >
          <defs>
            <filter id="nc-glow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id="orb-aura-d" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ff9e2c" stopOpacity="0.38" />
              <stop offset="40%" stopColor="#ffd166" stopOpacity="0.14" />
              <stop offset="72%" stopColor="#7dd3fc" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#090a0f" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="orb-aura-l" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.28" />
              <stop offset="50%" stopColor="#ef4444" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#eff1f6" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="orb-core-d" cx="45%" cy="42%" r="55%">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="35%" stopColor="#ffd166" />
              <stop offset="78%" stopColor="#ff9e2c" />
              <stop offset="100%" stopColor="#ea580c" stopOpacity="0.4" />
            </radialGradient>
            <radialGradient id="orb-core-l" cx="45%" cy="42%" r="55%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="45%" stopColor="#fbbf24" />
              <stop offset="85%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#dc2626" stopOpacity="0.25" />
            </radialGradient>
          </defs>

          {!activeModule ? (
            /* ===================================================== */
            /* STATE A: ORBIT CONSTELLATION (全景星图态)             */
            /* ===================================================== */
            <g>
              {/* Curved glowing Bézier beams from core orb (680, 358) to 5 radial modules */}
              {modules.map((m, idx) => {
                const pos = orbitPositions[m.id];
                const col = dark ? m.color : m.lightColor;
                const ox = 680;
                const oy = 368;
                const cx1 = ox + (pos.x - ox) * 0.45;
                const cy1 = oy + (idx === 0 ? -70 : 0);
                const cx2 = pos.x - (pos.x - ox) * 0.35;
                const cy2 = pos.y;
                const pathD = `M ${ox} ${oy} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${pos.x} ${pos.y}`;
                return (
                  <g key={`beam-${m.id}`}>
                    <path d={pathD} fill="none" stroke={col} strokeWidth={dark ? 2.2 : 1.8} strokeOpacity={dark ? 0.55 : 0.42} />
                    {animateFlow && (
                      <>
                        <path d={pathD} fill="none" stroke={col} strokeWidth={1.6} strokeOpacity={0.75} className="svg-flow" />
                        <circle r="4.2" fill={col} filter="url(#nc-glow)">
                          <animateMotion dur={`${2.3 + idx * 0.35}s`} repeatCount="indefinite" path={pathD} />
                        </circle>
                      </>
                    )}
                  </g>
                );
              })}

              {/* Center Faceted Glowing Orb */}
              {renderNeuralOrb(680, 368, 92, true)}

              {/* 5 Module Cards with miniature glowing cluster nodes */}
              {modules.map((m) => {
                const pos = orbitPositions[m.id];
                const col = dark ? m.color : m.lightColor;
                const cw = 216;
                const ch = 82;
                const cx = pos.x - cw / 2;
                const cy = pos.y - ch / 2;
                return (
                  <g
                    key={m.id}
                    onClick={() => setSelectedModuleId(m.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    {renderMiniCluster(pos.x, cy - 22, col)}
                    <rect
                      x={cx}
                      y={cy}
                      width={cw}
                      height={ch}
                      rx={14}
                      fill={c.cardBg}
                      stroke={dark ? col : c.cardBorder}
                      strokeOpacity={dark ? 0.45 : 1}
                      strokeWidth="1.3"
                    />
                    <rect x={cx} y={cy} width={cw} height={3} rx={1.5} fill={col} opacity={0.85} />
                    <text x={cx + 18} y={cy + 30} fill={c.text} fontSize="20" fontWeight="700" style={{ fontFamily: MONO }}>
                      {m.metric}
                    </text>
                    <text x={cx + cw - 16} y={cy + 27} textAnchor="end" fill={col} fontSize="9.5" fontWeight="700" letterSpacing="1">
                      展开 →
                    </text>
                    <text x={cx + 18} y={cy + 52} fill={c.text} fontSize="12.5" fontWeight="600">
                      {m.zh}{' '}
                      <tspan fill={c.textMuted} fontSize="10" fontWeight="500" letterSpacing="0.8">
                        {m.en}
                      </tspan>
                    </text>
                    <text x={cx + 18} y={cy + 70} fill={c.textSub} fontSize="10.2">
                      {truncateText(m.sub, 25)}
                    </text>
                  </g>
                );
              })}

              {/* Center bottom subtle prompt hint */}
              <text x={680} y={632} textAnchor="middle" fill={c.textMuted} fontSize="11" letterSpacing="0.5">
                点击任意架构节点展开扇形贝塞尔参数流 · 点击进入对应专业工程图纸
              </text>
            </g>
          ) : (
            /* ===================================================== */
            /* STATE B: MODULE FAN-OUT (扇形贝塞尔展开态)            */
            /* ===================================================== */
            <g>
              {/* Left Core Orb */}
              {renderNeuralOrb(118, 330, 56, false)}

              {/* Short Bézier links from left core orb to 5 stacked module cards */}
              {modules.map((m, i) => {
                const my = 112 + i * 108;
                const active = m.id === activeModule.id;
                const col = dark ? m.color : m.lightColor;
                const d = `M 172 330 C 218 330, 212 ${my}, 256 ${my}`;
                return (
                  <g key={`left-${m.id}`}>
                    <path d={d} fill="none" stroke={col} strokeWidth={active ? 2.4 : 1.1} strokeOpacity={active ? 0.9 : 0.25} />
                    {active && animateFlow && (
                      <circle r="4" fill={col} filter="url(#nc-glow)">
                        <animateMotion dur="1.6s" repeatCount="indefinite" path={d} />
                      </circle>
                    )}
                  </g>
                );
              })}

              {/* 5 Vertically Stacked Module Cards */}
              {modules.map((m, i) => {
                const my = 112 + i * 108;
                const active = m.id === activeModule.id;
                const col = dark ? m.color : m.lightColor;
                const x = 256;
                const y = my - 40;
                const w = 224;
                const h = 80;
                return (
                  <g
                    key={`stack-${m.id}`}
                    onClick={() => setSelectedModuleId(m.id)}
                    style={{ cursor: 'pointer' }}
                    opacity={active ? 1 : 0.56}
                  >
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height={h}
                      rx={12}
                      fill={c.cardBg}
                      stroke={active ? col : c.cardBorder}
                      strokeWidth={active ? 2 : 1}
                    />
                    {active && <rect x={x} y={y} width={5} height={h} rx={2.5} fill={col} />}
                    <text x={x + 18} y={y + 28} fill={c.text} fontSize="18" fontWeight="700" style={{ fontFamily: MONO }}>
                      {m.metric}
                    </text>
                    <text x={x + 18} y={y + 50} fill={c.text} fontSize="12" fontWeight="600">
                      {m.zh}{' '}
                      <tspan fill={c.textMuted} fontSize="9.5" letterSpacing="0.8">{m.en}</tspan>
                    </text>
                    <text x={x + 18} y={y + 68} fill={c.textSub} fontSize="10">
                      {truncateText(m.sub, 25)}
                    </text>
                  </g>
                );
              })}

              {/* Signature Fan-Out Bézier Curve Bundle -> Right Engineering Rows */}
              {activeModule.details.map((row, idx) => {
                const total = activeModule.details.length;
                const activeIdx = modules.findIndex((m) => m.id === activeModule.id);
                const startX = 480;
                const startY = 112 + activeIdx * 108;
                const endX = 812;
                const span = Math.min(480, (total - 1) * 76);
                const endY = 330 - span / 2 + idx * (span / Math.max(1, total - 1));
                const col = dark ? activeModule.color : activeModule.lightColor;
                const dotCol = row.status === 'err' ? '#f43f5e' : row.status === 'warn' ? '#f59e0b' : col;
                const d = `M ${startX} ${startY} C ${startX + 145} ${startY}, ${endX - 155} ${endY}, ${endX} ${endY}`;

                return (
                  <g key={row.en}>
                    <path d={d} fill="none" stroke={col} strokeWidth="1.7" strokeOpacity={dark ? 0.52 : 0.42} />
                    {animateFlow && (
                      <circle r="3.4" fill={dotCol} filter="url(#nc-glow)">
                        <animateMotion dur={`${1.9 + idx * 0.22}s`} begin={`${idx * 0.14}s`} repeatCount="indefinite" path={d} />
                      </circle>
                    )}
                    <circle cx={endX} cy={endY} r={4.5} fill={dotCol} />
                    {/* Right Engineering Detail Pill */}
                    <rect
                      x={endX + 14}
                      y={endY - 26}
                      width={482}
                      height={52}
                      rx={11}
                      fill={c.rowBg}
                      stroke={dark ? 'rgba(255,255,255,0.09)' : 'rgba(203,213,225,0.85)'}
                    />
                    <text x={endX + 32} y={endY - 5} fill={c.text} fontSize="12.5" fontWeight="600">
                      {row.label}
                    </text>
                    <text x={endX + 32} y={endY + 13} fill={c.textMuted} fontSize="9.5" letterSpacing="0.8" style={{ fontFamily: MONO }}>
                      {row.en}
                    </text>
                    <text x={endX + 478} y={endY + 5} textAnchor="end" fill={dotCol} fontSize="12.5" fontWeight="700" style={{ fontFamily: MONO }}>
                      {truncateText(row.value, 32)}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      </div>

      {/* Floating Bottom 4-Column Translucent KPI Dock (iconic XUAN / NEURAL bar) */}
      <div className="pointer-events-auto absolute bottom-3.5 left-1/2 -translate-x-1/2 w-[min(92%,680px)] rounded-2xl neu-capsule px-5 py-2.5 flex items-center justify-between gap-3 z-20">
        {[
          { zh: '算力规模', en: 'GPUs', val: `${compute.totalGpus}`, unit: '卡', accent: '' },
          { zh: compute.workload.dailyCapacityLabel, en: 'Daily', val: compute.workload.modality === 'llm' || compute.workload.modality === 'omni' ? `${compute.dailyTokensBillion}` : `${Math.round(compute.workload.dailyCapacityUnits).toLocaleString()}`, unit: compute.workload.modality === 'llm' || compute.workload.modality === 'omni' ? '亿' : compute.workload.dailyCapacityUnitLabel, accent: '' },
          { zh: '硬件投资', en: 'CAPEX', val: `¥${tco.capexWan.toLocaleString()}`, unit: '万', accent: '' },
          {
            zh: '单位成本',
            en: `/${tco.unitCostUnit}`,
            val: `¥${tco.selfUnitCostRmb.toFixed(2)}`,
            unit: '',
            accent: dark ? 'text-amber-400' : 'text-rose-500',
          },
        ].map((k, i) => (
          <div
            key={k.en}
            className={`flex-1 min-w-0 ${i > 0 ? 'border-l border-slate-300/60 dark:border-white/10 pl-3.5' : ''}`}
          >
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {k.zh} <span className="font-mono text-[9px] opacity-75">{k.en}</span>
            </div>
            <div className={`text-base sm:text-lg font-bold font-mono truncate ${k.accent || 'text-slate-900 dark:text-white'}`}>
              {k.val}
              {k.unit && <span className="text-[11px] font-medium opacity-70 ml-0.5">{k.unit}</span>}
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => onNavigateTab('overall')}
          className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-rose-500 dark:bg-amber-400 text-white dark:text-slate-950 shadow-md hover:scale-105 transition-transform shrink-0 cursor-pointer"
          title="进入总体分层架构图"
        >
          <Sparkles className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
