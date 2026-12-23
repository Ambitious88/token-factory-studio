import React from 'react';
import type { CalculatedSolution, ThemeMode } from '../../types';
import { truncateText } from '../../utils/svgExport';
import type { HoverInfo } from './DiagramViewport';

interface StorageDataflowSvgProps {
  solution: CalculatedSolution;
  theme: ThemeMode;
  animateFlow?: boolean;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  onHover?: (info: HoverInfo | null) => void;
}

const FONT = "'Inter', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace";

export const StorageDataflowSvg: React.FC<StorageDataflowSvgProps> = React.memo(({
  solution,
  theme,
  animateFlow = false,
  svgRef,
  onHover,
}) => {
  const { input, compute, storage } = solution;
  const dark = theme === 'dark';

  const c = {
    bg: dark ? '#0f172a' : '#ffffff',
    panel: dark ? '#1e293b' : '#f8fafc',
    card: dark ? '#0f172a' : '#ffffff',
    border: dark ? '#334155' : '#e2e8f0',
    borderStrong: dark ? '#475569' : '#cbd5e1',
    text: dark ? '#f1f5f9' : '#0f172a',
    textSub: dark ? '#94a3b8' : '#475569',
    textMuted: dark ? '#64748b' : '#64748b',
    headerBg: dark ? '#020617' : '#0f172a',
  };

  const W = 1400;
  const H = 780;

  const hover = (info: HoverInfo | null) => {
    if (onHover) onHover(info);
  };

  const tierXs = [60, 60, 60, 60];
  const tierWs = [520, 560, 600, 640];
  const tierYs = [152, 272, 392, 512];
  const tierH = 98;

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      className="block"
      style={{ fontFamily: FONT }}
    >
      <defs>
        <marker id="st-arr-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#2563eb" />
        </marker>
        <marker id="st-arr-i" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#4f46e5" />
        </marker>
        <marker id="st-arr-t" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0891b2" />
        </marker>
        <filter id="st-glow" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <rect width={W} height={H} fill={c.bg} />

      {/* Header */}
      <rect x={0} y={0} width={W} height={80} fill={c.headerBg} />
      <rect x={0} y={77} width={W} height={3} fill="#0891b2" />
      <text x={40} y={34} fill="#ffffff" fontSize="21" fontWeight="700">
        分级存储架构与数据流视图
      </text>
      <text x={40} y={58} fill="#94a3b8" fontSize="13">
        {truncateText(input.customerName, 26)} · 软件栈建议：{storage.softwareStack}
      </text>

      {/* Header KPI pills */}
      <g transform="translate(880, 18)">
        <rect x={0} y={0} width={156} height={44} rx={8} fill="#1e293b" stroke="#334155" />
        <text x={14} y={17} fill="#94a3b8" fontSize="10">L3/L4 总可用容量</text>
        <text x={14} y={35} fill="#ffffff" fontSize="14.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {storage.totalUsableTB} TB
        </text>
        <rect x={168} y={0} width={152} height={44} rx={8} fill="#1e293b" stroke="#334155" />
        <text x={182} y={17} fill="#94a3b8" fontSize="10">聚合读带宽</text>
        <text x={182} y={35} fill="#818cf8" fontSize="14.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {storage.aggregateReadGBps} GB/s
        </text>
        <rect x={332} y={0} width={148} height={44} rx={8} fill="#1e293b" stroke="#334155" />
        <text x={346} y={17} fill="#94a3b8" fontSize="10">模型冷启动耗时</text>
        <text x={346} y={35} fill="#34d399" fontSize="14.5" fontWeight="700" style={{ fontFamily: MONO }}>
          ~ {storage.modelColdStartSec} s
        </text>
      </g>

      {/* Section Headers */}
      <text x={60} y={132} fill={c.text} fontSize="13.5" fontWeight="700">四级存储层次金字塔（从热到冷）</text>
      <text x={780} y={132} fill={c.text} fontSize="13.5" fontWeight="700">三大核心数据流与业务收益</text>

      {/* 4 Storage Tiers */}
      {storage.tiers.map((tier, idx) => {
        const x = tierXs[idx];
        const y = tierYs[idx];
        const w = tierWs[idx];
        return (
          <g
            key={tier.tier}
            transform={`translate(${x}, ${y})`}
            onMouseEnter={() =>
              hover({
                title: tier.name,
                badge: `${tier.capacityTB} TB`,
                badgeColor: tier.color,
                lines: [
                  { label: '存储介质', value: tier.medium },
                  { label: '聚合带宽', value: `${tier.bandwidthGBps.toLocaleString()} GB/s` },
                  { label: '典型时延', value: tier.latencyLabel },
                ],
                note: tier.role,
              })
            }
            onMouseLeave={() => hover(null)}
            style={{ cursor: 'pointer' }}
          >
            <rect width={w} height={tierH} rx={10} fill={c.panel} stroke={tier.color} strokeWidth="1.6" />
            <rect width={92} height={tierH} rx={10} fill={tier.color} />
            <rect x={80} width={12} height={tierH} fill={tier.color} />
            <text x={46} y={44} textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="700" style={{ fontFamily: MONO }}>
              {tier.tier}
            </text>
            <text x={46} y={66} textAnchor="middle" fill="#e2e8f0" fontSize="10.5">
              {tier.latencyLabel}
            </text>

            <text x={112} y={30} fill={c.text} fontSize="14.5" fontWeight="700">{tier.name.replace(/^L\d · /, '')}</text>
            <text x={112} y={53} fill={c.textSub} fontSize="11.5">{truncateText(tier.medium, 32)}</text>
            <text x={112} y={76} fill={c.textMuted} fontSize="10.5">{tier.role}</text>

            {/* Right metric badge */}
            <rect x={w - 154} y={16} width={138} height={66} rx={8} fill={c.card} stroke={c.border} />
            <text x={w - 85} y={38} textAnchor="middle" fill={tier.color} fontSize="15.5" fontWeight="700" style={{ fontFamily: MONO }}>
              {tier.capacityTB >= 1 ? `${tier.capacityTB} TB` : `${Math.round(tier.capacityTB * 1024)} GB`}
            </text>
            <text x={w - 85} y={60} textAnchor="middle" fill={c.textSub} fontSize="10.5" style={{ fontFamily: MONO }}>
              {tier.bandwidthGBps >= 1000
                ? `${(tier.bandwidthGBps / 1000).toFixed(1)} TB/s`
                : `${tier.bandwidthGBps} GB/s`}
            </text>
          </g>
        );
      })}

      {/* Vertical Cache Flow Arrows between tiers */}
      {[0, 1, 2].map((i) => (
        <line
          key={i}
          x1={106}
          y1={tierYs[i] + tierH + 2}
          x2={106}
          y2={tierYs[i + 1] - 2}
          stroke={storage.tiers[i].color}
          strokeWidth="2.2"
          markerEnd="url(#st-arr-b)"
          markerStart="url(#st-arr-b)"
        />
      ))}

      {/* === RIGHT COLUMN: 3 DATAFLOW CARDS === */}
      {/* Flow 1: KV Cache Multi-Tier Offload */}
      <g transform="translate(780, 152)">
        <rect width={560} height={140} rx={12} fill={c.panel} stroke="#0891b2" strokeWidth="1.6" />
        <rect x={16} y={16} width={108} height={24} rx={12} fill="#0891b2" />
        <text x={70} y={32} textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="700">数据流 01 · 热</text>
        <text x={138} y={33} fill={c.text} fontSize="15" fontWeight="700">
          KV Cache 多级卸载与复用 (Prefix Caching)
        </text>
        <text x={20} y={64} fill={c.textSub} fontSize="12">
          • 活跃热 KV 常驻 L1 HBM；多轮长对话与系统提示词自动换出至 L2 DRAM 与 L3 全闪
        </text>
        <text x={20} y={88} fill={c.textSub} fontSize="12">
          • 当前状态：{input.enableKvOffload ? `已启用多级卸载，预估并发容量提升 ~35%，缓存命中提升 ${storage.kvCacheHitBoostPct}%` : '未启用跨节点 KV 卸载（仅依赖 L1 HBM 本地复用）'}
        </text>
        <text x={20} y={114} fill="#0891b2" fontSize="11.5" fontWeight="600" style={{ fontFamily: MONO }}>
          单并发 KV 显存占用：{compute.kvCachePerReqMB} MB ({compute.model.kvType}) · 规划卸载池：{storage.requiredKvOffloadTB} TB
        </text>
      </g>

      {/* Flow 2: Model Cold-Start & Checkpoint */}
      <g transform="translate(780, 314)">
        <rect width={560} height={140} rx={12} fill={c.panel} stroke="#4f46e5" strokeWidth="1.6" />
        <rect x={16} y={16} width={108} height={24} rx={12} fill="#4f46e5" />
        <text x={70} y={32} textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="700">数据流 02 · 温</text>
        <text x={138} y={33} fill={c.text} fontSize="15" fontWeight="700">
          模型权重仓与极速冷启动分发
        </text>
        <text x={20} y={64} fill={c.textSub} fontSize="12">
          • 集中存储 {input.modelVersionsCount} 个模型版本及量化镜像，支持蓝绿发布与弹性扩容快速拉取
        </text>
        <text x={20} y={88} fill={c.textSub} fontSize="12">
          • L3 配置 {storage.parallelNodes} 台 {truncateText(storage.storageSpec.name, 22)}，读 {storage.aggregateReadGBps} GB/s
        </text>
        <text x={20} y={114} fill="#4f46e5" fontSize="11.5" fontWeight="600" style={{ fontFamily: MONO }}>
          模型权重需求：{storage.requiredModelWeightTB} TB · 预估集群冷启动耗时：~{storage.modelColdStartSec} 秒
        </text>
      </g>

      {/* Flow 3: Audit & Data Flywheel */}
      <g transform="translate(780, 476)">
        <rect width={560} height={134} rx={12} fill={c.panel} stroke="#64748b" strokeWidth="1.6" />
        <rect x={16} y={16} width={108} height={24} rx={12} fill="#475569" />
        <text x={70} y={32} textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="700">数据流 03 · 冷</text>
        <text x={138} y={33} fill={c.text} fontSize="15" fontWeight="700">
          Token 审计日志、计量计费与微调回流
        </text>
        <text x={20} y={64} fill={c.textSub} fontSize="12">
          • 异步采集调用日志、Prompt/Completion 摘要、延迟指标与租户账单明细
        </text>
        <text x={20} y={88} fill={c.textSub} fontSize="12">
          • 归档保留 {input.auditRetentionDays} 天（估算占 {storage.requiredAuditTB} TB），支持脱敏回流微调与评测
        </text>
        <text x={20} y={112} fill={c.textMuted} fontSize="11.5" fontWeight="600" style={{ fontFamily: MONO }}>
          归档节点：{storage.archiveNodes} 台 ({storage.archiveNodes * storage.archiveSpec.usableTBPerNode} TB S3 兼容空间)
        </text>
      </g>

      {/* Horizontal Connector Lines (Tiers -> Dataflows) */}
      <path d={`M ${tierXs[0] + tierWs[0]} ${tierYs[0] + 49} C 680 ${tierYs[0] + 49}, 680 222, 774 222`} fill="none" stroke="#0891b2" strokeWidth="2.2" markerEnd="url(#st-arr-t)" className={animateFlow ? 'svg-flow' : undefined} />
      <path d={`M ${tierXs[1] + tierWs[1]} ${tierYs[1] + 49} C 700 ${tierYs[1] + 49}, 700 222, 774 222`} fill="none" stroke="#0891b2" strokeWidth="1.8" strokeDasharray="5 3" markerEnd="url(#st-arr-t)" className={animateFlow ? 'svg-flow' : undefined} />
      <path d={`M ${tierXs[2] + tierWs[2]} ${tierYs[2] + 49} C 718 ${tierYs[2] + 49}, 718 384, 774 384`} fill="none" stroke="#4f46e5" strokeWidth="2.4" markerEnd="url(#st-arr-i)" className={animateFlow ? 'svg-flow' : undefined} />
      <path d={`M ${tierXs[3] + tierWs[3]} ${tierYs[3] + 49} L 774 544`} fill="none" stroke="#64748b" strokeWidth="2.2" strokeDasharray="5 3" className={animateFlow ? 'svg-flow-slow' : undefined} />

      {animateFlow && (
        <g pointerEvents="none">
          <circle r="4.5" fill="#22d3ee" filter="url(#st-glow)">
            <animateMotion dur="1.8s" repeatCount="indefinite" path={`M ${tierXs[0] + tierWs[0]} ${tierYs[0] + 49} C 680 ${tierYs[0] + 49}, 680 222, 774 222`} />
          </circle>
          <circle r="4" fill="#38bdf8" filter="url(#st-glow)">
            <animateMotion dur="2.1s" begin="0.6s" repeatCount="indefinite" path={`M ${tierXs[1] + tierWs[1]} ${tierYs[1] + 49} C 700 ${tierYs[1] + 49}, 700 222, 774 222`} />
          </circle>
          <circle r="4.8" fill="#818cf8" filter="url(#st-glow)">
            <animateMotion dur="1.5s" repeatCount="indefinite" path={`M ${tierXs[2] + tierWs[2]} ${tierYs[2] + 49} C 718 ${tierYs[2] + 49}, 718 384, 774 384`} />
          </circle>
          <circle r="3.8" fill="#94a3b8" filter="url(#st-glow)">
            <animateMotion dur="2.7s" repeatCount="indefinite" path={`M 774 544 L ${tierXs[3] + tierWs[3]} ${tierYs[3] + 49}`} />
          </circle>
          {/* Vertical tier sync pulses */}
          <circle r="3.6" fill="#22d3ee" filter="url(#st-glow)">
            <animateMotion dur="2.4s" repeatCount="indefinite" path={`M 106 ${tierYs[0] + tierH} L 106 ${tierYs[2]}`} />
          </circle>
        </g>
      )}

      {/* Bottom Summary Strip */}
      <g transform="translate(60, 636)">
        <rect width={1280} height={68} rx={10} fill={c.panel} stroke={c.border} />
        {[
          { x: 24, lbl: '推荐存储软件栈', val: truncateText(storage.softwareStack, 38) },
          { x: 350, lbl: 'L3 聚合读/写带宽', val: `${storage.aggregateReadGBps} / ${storage.aggregateWriteGBps} GB/s` },
          { x: 676, lbl: '本地 NVMe 总容量', val: `${compute.totalLocalNvmeTB} TB` },
          { x: 980, lbl: 'KV 上下文架构优势', val: `${compute.model.kvType} (${compute.kvCachePerReqMB} MB/并发)` },
        ].map((item, i) => (
          <g key={i}>
            <text x={item.x} y={26} fill={c.textSub} fontSize="11">{item.lbl}</text>
            <text x={item.x} y={49} fill={c.text} fontSize="14" fontWeight="700" style={{ fontFamily: MONO }}>
              {item.val}
            </text>
          </g>
        ))}
      </g>

      {/* Footer */}
      <line x1={40} y1={H - 46} x2={W - 40} y2={H - 46} stroke={c.border} />
      <text x={40} y={H - 19} fill={c.textMuted} fontSize="11">
        {input.brandName || 'TokenFactory Solutions'} · 分级存储与数据流架构 · 容量估算已预留模型双版本切换及 20% 冗余余量
      </text>
      <text x={W - 40} y={H - 19} textAnchor="end" fill={c.textMuted} fontSize="11" style={{ fontFamily: MONO }}>
        L1: {storage.tiers[0].capacityTB}TB | L2: {storage.tiers[1].capacityTB}TB | L3: {storage.tiers[2].capacityTB}TB
      </text>
    </svg>
  );
});
