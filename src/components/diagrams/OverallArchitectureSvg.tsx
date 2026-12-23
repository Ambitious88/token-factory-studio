import React from 'react';
import type { CalculatedSolution, ThemeMode } from '../../types';
import { truncateText } from '../../utils/svgExport';
import type { HoverInfo } from './DiagramViewport';

interface OverallArchitectureSvgProps {
  solution: CalculatedSolution;
  theme: ThemeMode;
  animateFlow?: boolean;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  onHover?: (info: HoverInfo | null) => void;
}

const FONT = "'Inter', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace";

export const OverallArchitectureSvg: React.FC<OverallArchitectureSvgProps> = React.memo(({
  solution,
  theme,
  animateFlow = false,
  svgRef,
  onHover,
}) => {
  const { input, compute, network, storage, dcInfra } = solution;
  const dark = theme === 'dark';

  const c = {
    bg: dark ? '#0f172a' : '#ffffff',
    surface: dark ? '#1e293b' : '#f8fafc',
    card: dark ? '#0f172a' : '#ffffff',
    border: dark ? '#334155' : '#e2e8f0',
    borderStrong: dark ? '#475569' : '#cbd5e1',
    text: dark ? '#f1f5f9' : '#0f172a',
    textSub: dark ? '#94a3b8' : '#475569',
    textMuted: dark ? '#64748b' : '#64748b',
    accentBlue: dark ? '#3b82f6' : '#1d4ed8',
    accentBlueBg: dark ? '#172554' : '#eff6ff',
    accentBlueBorder: dark ? '#1e40af' : '#bfdbfe',
    teal: dark ? '#14b8a6' : '#0f766e',
    tealBg: dark ? '#042f2e' : '#f0fdfa',
    tealBorder: dark ? '#115e59' : '#99f6e4',
    amber: dark ? '#f59e0b' : '#b45309',
    amberBg: dark ? '#451a03' : '#fffbeb',
    amberBorder: dark ? '#92400e' : '#fde68a',
    indigo: dark ? '#818cf8' : '#4338ca',
    indigoBg: dark ? '#1e1b4b' : '#eef2ff',
    indigoBorder: dark ? '#3730a3' : '#c7d2fe',
    emerald: dark ? '#10b981' : '#047857',
    emeraldBg: dark ? '#022c22' : '#ecfdf5',
    emeraldBorder: dark ? '#065f46' : '#a7f3d0',
    headerBg: dark ? '#020617' : '#0f172a',
  };

  const visibleMultiModels = compute.isMultiModel ? compute.deployedModels.slice(0, 8) : [];
  const isTwoRowModels = compute.isMultiModel && visibleMultiModels.length > 4;
  const extraH = isTwoRowModels ? 122 : 0;
  const layer2H = 148 + extraH;
  const l2BottomY = 224 + layer2H;
  const l3Y = 398 + extraH;
  const l4Y = 530 + extraH;
  const l5Y = 656 + extraH;
  const govH = 666 + extraH;

  const W = 1400;
  const H = 840 + extraH;
  const mainX = 40;
  const mainW = 1090;
  const govX = 1152;
  const govW = 208;

  const getModalityPalette = (modality: string) => {
    switch (modality) {
      case 'embedding':
        return { main: dark ? '#22d3ee' : '#0e7490', bg: dark ? '#083344' : '#ecfeff', border: dark ? '#155e75' : '#a5f3fc' };
      case 'rerank':
        return { main: dark ? '#a78bfa' : '#6d28d9', bg: dark ? '#2e1065' : '#f5f3ff', border: dark ? '#5b21b6' : '#ddd6fe' };
      case 'ocr':
        return { main: dark ? '#fb923c' : '#c2410c', bg: dark ? '#431407' : '#fff7ed', border: dark ? '#9a3412' : '#fed7aa' };
      case 'guard':
        return { main: dark ? '#fb7185' : '#be123c', bg: dark ? '#4c0519' : '#fff1f2', border: dark ? '#9f1239' : '#fecdd3' };
      case 'asr':
        return { main: dark ? '#38bdf8' : '#0369a1', bg: dark ? '#082f49' : '#f0f9ff', border: dark ? '#075985' : '#bae6fd' };
      case 'video':
        return { main: dark ? '#c084fc' : '#7e22ce', bg: dark ? '#3b0764' : '#faf5ff', border: dark ? '#6b21a8' : '#e9d5ff' };
      case 'image':
        return { main: dark ? '#f472b6' : '#be185d', bg: dark ? '#3b0724' : '#fdf2f8', border: dark ? '#831843' : '#fbcfe8' };
      case 'audio':
        return { main: c.teal, bg: c.tealBg, border: c.tealBorder };
      case 'omni':
        return { main: c.indigo, bg: c.indigoBg, border: c.indigoBorder };
      default:
        return { main: c.accentBlue, bg: c.accentBlueBg, border: c.accentBlueBorder };
    }
  };

  const hover = (info: HoverInfo | null) => {
    if (onHover) onHover(info);
  };

  const engineTitle = compute.recommendedEngine;
  const computeVramTB = (compute.totalVramGB / 1024).toFixed(2);
  const dateStr = new Date().toLocaleDateString('zh-CN');
  const pdModels = compute.deployedModels.filter((dm) => dm.pdEnabled);
  const hasAnyLlm = compute.deployedModels.some((dm) => dm.modality === 'llm' || dm.modality === 'omni');
  const hasKvOffload = input.enableKvOffload && hasAnyLlm;
  const totalPdPrefillGpus = pdModels.reduce((s, dm) => s + dm.prefillGpus, 0);
  const totalPdDecodeGpus = pdModels.reduce((s, dm) => s + dm.decodeGpus, 0);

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
        <marker id="arr-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={c.accentBlue} />
        </marker>
        <marker id="arr-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={c.amber} />
        </marker>
        <filter id="glow-packet" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="2.6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Canvas Background */}
      <rect width={W} height={H} fill={c.bg} />

      {/* Top Executive Banner */}
      <rect x={0} y={0} width={W} height={82} fill={c.headerBg} />
      <rect x={0} y={79} width={W} height={3} fill="#2563eb" />
      <text x={40} y={35} fill="#ffffff" fontSize="22" fontWeight="700">
        {truncateText(input.projectTitle || 'Token工厂总体逻辑架构方案', 42)}
      </text>
      <text x={40} y={60} fill="#94a3b8" fontSize="13">
        客户：{truncateText(input.customerName, 22)} · {compute.server.formFactor} 架构 · {compute.server.ecosystem === 'Domestic' ? '国产信创算力' : 'NVIDIA 算力'}
        {animateFlow ? '   ● 实时 Token 流转演示' : ''}
      </text>

      {/* Header KPI pills */}
      <g transform="translate(808, 18)">
        <rect x={0} y={0} width={212} height={46} rx={8} fill="#1e293b" stroke="#334155" />
        <text x={14} y={18} fill="#94a3b8" fontSize="10.5">
          {compute.isMultiModel ? '混部模型 · 部署模式' : '主力模型 · 精度'}
        </text>
        <text x={14} y={36} fill="#f8fafc" fontSize="11.5" fontWeight="600" style={{ fontFamily: MONO }}>
          {compute.isMultiModel
            ? `共 ${compute.deployedModels.length} 款模型并行部署`
            : `${truncateText(compute.model.name.split('(')[0].trim(), 20)} · ${compute.precision}`}
        </text>

        <rect x={224} y={0} width={150} height={46} rx={8} fill="#1e3a8a" stroke="#2563eb" />
        <text x={238} y={18} fill="#bfdbfe" fontSize="10.5">{compute.workload.primaryThroughputLabel}</text>
        <text x={238} y={36} fill="#ffffff" fontSize="13.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {compute.workload.primaryThroughputValue}
        </text>

        <rect x={386} y={0} width={166} height={46} rx={8} fill="#064e3b" stroke="#10b981" />
        <text x={400} y={18} fill="#a7f3d0" fontSize="10.5">{compute.workload.dailyCapacityLabel}</text>
        <text x={400} y={36} fill="#ffffff" fontSize="13.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {compute.workload.dailyCapacityValue}
        </text>
      </g>

      {/* === Layer 1: Access & AI Gateway === */}
      <g
        transform={`translate(${mainX}, 102)`}
        onMouseEnter={() =>
          hover({
            title: '接入与 AI 网关层',
            badge: 'Layer 1',
            badgeColor: '#059669',
            lines: [
              { label: '管理/网关节点数', value: `${compute.mgmtServerCount} 台 (2U)` },
              { label: '协议支持', value: 'OpenAI / Anthropic 兼容 API' },
              { label: '核心能力', value: '限流 / 计量 / 语义缓存 / 安全审核' },
            ],
          })
        }
        onMouseLeave={() => hover(null)}
        style={{ cursor: 'pointer' }}
      >
        <rect width={mainW} height={96} rx={10} fill={c.surface} stroke={c.border} strokeWidth="1.2" />
        <rect x={0} y={0} width={132} height={96} rx={10} fill={c.emeraldBg} stroke={c.emeraldBorder} />
        <rect x={122} y={0} width={10} height={96} fill={c.emeraldBg} />
        <line x1={132} y1={0} x2={132} y2={96} stroke={c.emeraldBorder} />
        <text x={20} y={40} fill={c.emerald} fontSize="11" fontWeight="700">LAYER 01</text>
        <text x={20} y={60} fill={c.text} fontSize="14" fontWeight="700">接入与 AI 网关</text>

        {[
          { x: 152, w: 196, t: '业务应用与终端', s: 'Web / App / Agent / 知识库 / API' },
          { x: 378, w: 222, t: '负载均衡与统一 AI 网关', s: `双机高可用 · ${compute.mgmtServerCount} 台控制节点` },
          { x: 630, w: 215, t: 'Token 计量与租户限流', s: '配额计费 · 优先级队列 · 熔断降级' },
          { x: 875, w: 195, t: '内容安全与语义缓存', s: '护栏过滤 · Prompt 缓存命中加速' },
        ].map((b, i) => (
          <g key={i}>
            <rect x={b.x} y={18} width={b.w} height={60} rx={8} fill={c.card} stroke={c.borderStrong} />
            <text x={b.x + 14} y={42} fill={c.text} fontSize="12.5" fontWeight="600">{b.t}</text>
            <text x={b.x + 14} y={62} fill={c.textSub} fontSize="10.5">{b.s}</text>
            {i < 3 && (
              <line
                x1={b.x + b.w + 2}
                y1={48}
                x2={b.x + b.w + 26}
                y2={48}
                stroke={c.accentBlue}
                strokeWidth="1.6"
                markerEnd="url(#arr-blue)"
              />
            )}
          </g>
        ))}
      </g>

      {/* Connector L1 -> L2 */}
      <line x1={585} y1={198} x2={585} y2={220} stroke={c.accentBlue} strokeWidth="2" markerEnd="url(#arr-blue)" />

      {/* === Layer 2: Inference Engine & Scheduling === */}
      <g
        transform={`translate(${mainX}, 224)`}
        onMouseEnter={() =>
          hover({
            title: '推理引擎与智能调度层',
            badge: compute.enablePdDisagg ? (compute.isMultiModel ? '多模型·PD分离' : 'PD分离') : '统一池',
            badgeColor: compute.enablePdDisagg ? '#d97706' : '#2563eb',
            lines: [
              { label: '推理引擎', value: engineTitle },
              { label: '并行策略', value: compute.parallelismLabel },
              ...(pdModels.length > 0 && compute.isMultiModel
                ? [{ label: 'LLM PD 分离池', value: `${pdModels.length} 款 · P ${totalPdPrefillGpus}卡 / D ${totalPdDecodeGpus}卡` }]
                : []),
              ...(hasAnyLlm
                ? [{ label: 'KV 多级卸载', value: hasKvOffload ? '已开启 (L2 DRAM / L3 NVMe)' : '未开启' }]
                : []),
              { label: '预估 TTFT / TPOT', value: `${compute.estimatedTtftMs} ms / ${compute.estimatedTpotMs} ms` },
              { label: '最大显存并发', value: `${compute.maxConcurrencyByVram} 路` },
            ],
            note: compute.enablePdDisagg ? 'Prefill 计算密集与 Decode 带宽密集解耦，尾延迟显著降低' : '单池混部模式，适合中小规模或低成本私有化部署',
          })
        }
        onMouseLeave={() => hover(null)}
        style={{ cursor: 'pointer' }}
      >
        <rect width={mainW} height={layer2H} rx={10} fill={c.surface} stroke={c.border} strokeWidth="1.2" />
        <rect x={0} y={0} width={132} height={layer2H} rx={10} fill={c.accentBlueBg} stroke={c.accentBlueBorder} />
        <rect x={122} y={0} width={10} height={layer2H} fill={c.accentBlueBg} />
        <line x1={132} y1={0} x2={132} y2={layer2H} stroke={c.accentBlueBorder} />
        <text x={20} y={layer2H / 2 - 12} fill={c.accentBlue} fontSize="11" fontWeight="700">LAYER 02</text>
        <text x={20} y={layer2H / 2 + 8} fill={c.text} fontSize="14" fontWeight="700">推理调度引擎</text>
        <text x={20} y={layer2H / 2 + 28} fill={c.textSub} fontSize="10.5">
          {compute.isMultiModel
            ? pdModels.length > 0
              ? '多模型 · LLM PD分离'
              : '多模型统一调度'
            : compute.enablePdDisagg
            ? 'PD 分离架构'
            : '统一服务架构'}
        </text>

        {/* KV-Aware / Multi-Model Router */}
        <rect x={152} y={isTwoRowModels ? layer2H / 2 - 50 : 24} width={196} height={100} rx={8} fill={c.card} stroke={c.accentBlueBorder} strokeWidth="1.5" />
        <g transform={`translate(0, ${isTwoRowModels ? layer2H / 2 - 74 : 0})`}>
          <rect x={164} y={36} width={compute.isMultiModel ? 92 : 76} height={19} rx={4} fill={c.accentBlueBg} />
          <text x={172} y={49} fill={c.accentBlue} fontSize="10" fontWeight="700">
            {compute.isMultiModel ? '统一多模型路由' : '智能路由'}
          </text>
          {hasKvOffload && (
            <g>
              <rect x={276} y={36} width={60} height={19} rx={4} fill={c.tealBg} stroke={c.tealBorder} strokeWidth="0.9" />
              <text x={306} y={49} textAnchor="middle" fill={c.teal} fontSize="9.5" fontWeight="700">
                KV卸载
              </text>
            </g>
          )}
          <text x={164} y={76} fill={c.text} fontSize={compute.isMultiModel ? '12' : '12.5'} fontWeight="700">
            {compute.isMultiModel
              ? `${truncateText(compute.orchestrator.shortName, 14)} · Router`
              : `${truncateText(compute.orchestrator.shortName, 16)}`}
          </text>
          <text x={164} y={96} fill={c.textSub} fontSize="10.5">
            {compute.isMultiModel
              ? compute.multiModelMode === 'dedicated_pools'
                ? '按模型路由至独立算力池'
                : '按权重分时切换显存池'
              : '前缀缓存亲和调度'}
          </text>
          <text x={164} y={112} fill={c.textSub} fontSize="10.5">
            {compute.isMultiModel ? `共 ${compute.deployedModels.length} 款模型统一接入` : '动态负载均衡 / 弹性扩缩'}
          </text>
        </g>

        <line x1={348} y1={layer2H / 2} x2={376} y2={layer2H / 2} stroke={c.accentBlue} strokeWidth="1.8" markerEnd="url(#arr-blue)" />

        {compute.isMultiModel ? (() => {
          const visibleModels = visibleMultiModels;
          const extraCount = Math.max(0, compute.deployedModels.length - 8);
          const cols = isTwoRowModels ? Math.ceil(visibleModels.length / 2) : visibleModels.length;
          const totalW = 690;
          const gap = 10;
          const cardW = (totalW - gap * (cols - 1)) / cols;
          return (
            <g>
              {visibleModels.map((dm, idx) => {
                const pal = getModalityPalette(dm.modality);
                const row = isTwoRowModels ? (idx < cols ? 0 : 1) : 0;
                const col = isTwoRowModels ? (idx < cols ? idx : idx - cols) : idx;
                const cx = 380 + col * (cardW + gap);
                const cy = row === 0 ? 18 : 140;
                const shortName = dm.model.name.split('(')[0].trim();
                return (
                  <g key={dm.entryId} transform={`translate(${cx}, ${cy})`}>
                    <rect
                      x={0}
                      y={0}
                      width={cardW}
                      height={112}
                      rx={8}
                      fill={dm.vramFits ? pal.bg : dark ? '#4c0519' : '#fff1f2'}
                      stroke={dm.vramFits ? pal.border : '#f43f5e'}
                      strokeWidth="1.5"
                    />
                    <rect x={0} y={0} width={cardW} height={4} rx={2} fill={dm.vramFits ? pal.main : '#f43f5e'} />
                    <text x={10} y={21} fill={pal.main} fontSize="9.5" fontWeight="700">
                      {dm.isPrimary ? '主 · ' : ''}{dm.modalityLabel}
                    </text>
                    <text x={10} y={41} fill={c.text} fontSize="11.5" fontWeight="700">
                      {truncateText(shortName, cols >= 4 ? 14 : 20)}
                    </text>
                    <text x={10} y={60} fill={c.text} fontSize="11" fontWeight="600" style={{ fontFamily: MONO }}>
                      {dm.allocatedGpus} 卡 · {dm.sharePct}% · {dm.precision}
                    </text>
                    {dm.pdEnabled ? (() => {
                      const boxW = Math.max(42, (cardW - 34) / 2);
                      const rightX = 10 + boxW + 14;
                      return (
                        <g>
                          <rect x={10} y={67} width={boxW} height={22} rx={4} fill={c.amberBg} stroke={c.amberBorder} strokeWidth="1" />
                          <text x={10 + boxW / 2} y={81} textAnchor="middle" fill={c.amber} fontSize="9" fontWeight="700" style={{ fontFamily: MONO }}>
                            P {dm.prefillGpus}卡
                          </text>
                          <text x={10 + boxW + 7} y={81} textAnchor="middle" fill={c.amber} fontSize="9.5" fontWeight="700">
                            →
                          </text>
                          <rect x={rightX} y={67} width={boxW} height={22} rx={4} fill={c.tealBg} stroke={c.tealBorder} strokeWidth="1" />
                          <text x={rightX + boxW / 2} y={81} textAnchor="middle" fill={c.teal} fontSize="9" fontWeight="700" style={{ fontFamily: MONO }}>
                            D {dm.decodeGpus}卡
                          </text>
                          <text x={10} y={103} fill={dm.vramFits ? c.textSub : '#f43f5e'} fontSize="9.2">
                            {dm.vramFits ? truncateText(dm.primaryThroughputValue, cols >= 4 ? 12 : 18) : '⚠ 显存不足'}
                          </text>
                          {dm.kvOffloadEnabled && (
                            <text x={cardW - 10} y={103} textAnchor="end" fill={c.teal} fontSize="8.8" fontWeight="700">
                              KV卸载
                            </text>
                          )}
                        </g>
                      );
                    })() : (dm.modality === 'llm' || dm.modality === 'omni') && input.enablePdDisagg ? (
                      <g>
                        <text x={10} y={78} fill={c.textSub} fontSize="9.5">
                          {truncateText(dm.primaryThroughputValue, 18)}
                        </text>
                        <text x={10} y={96} fill={dm.vramFits ? c.amber : '#f43f5e'} fontSize="9" fontWeight="600">
                          {dm.vramFits ? '单实例(需≥2实例拆PD)' : '⚠ 显存不足'}
                        </text>
                      </g>
                    ) : (
                      <g>
                        <text x={10} y={78} fill={c.textSub} fontSize="9.5">
                          {truncateText(dm.primaryThroughputValue, 18)}
                        </text>
                        <text x={10} y={96} fill={dm.vramFits ? pal.main : '#f43f5e'} fontSize="9.5" fontWeight="600">
                          {dm.vramFits ? truncateText(dm.dailyCapacityValue, 16) : '⚠ 显存不足'}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
              {extraCount > 0 && (
                <g transform={`translate(996, ${layer2H - 26})`}>
                  <rect width={74} height={20} rx={10} fill="#4f46e5" />
                  <text x={37} y={14} textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="700">
                    +{extraCount} 款更多
                  </text>
                </g>
              )}
            </g>
          );
        })() : compute.workload.isDiffusion ? (
          <>
            {/* Diffusion / Multi-Modal Generation Pipeline */}
            <rect x={380} y={18} width={360} height={112} rx={8} fill={c.indigoBg} stroke={c.indigoBorder} strokeWidth="1.5" />
            <text x={398} y={42} fill={c.indigo} fontSize="11" fontWeight="700">
              {compute.workload.modality === 'video' ? 'DIT VIDEO DENOISE · 视频去噪生成池' : 'DIT IMAGE DENOISE · 图像去噪生成池'}
            </text>
            <text x={398} y={66} fill={c.text} fontSize="16" fontWeight="700" style={{ fontFamily: MONO }}>
              {compute.instanceCount} 实例 · {compute.totalGpus} 卡并行
            </text>
            <text x={398} y={88} fill={c.textSub} fontSize="11">引擎：{truncateText(engineTitle, 28)}</text>
            <text x={398} y={108} fill={c.textSub} fontSize="11">并行：{compute.parallelismLabel} · {compute.workload.latencyValue}</text>

            <line x1={740} y1={74} x2={786} y2={74} stroke={c.teal} strokeWidth="2.2" markerEnd="url(#arr-blue)" />
            <rect x={790} y={18} width={280} height={112} rx={8} fill={c.tealBg} stroke={c.tealBorder} strokeWidth="1.5" />
            <text x={808} y={42} fill={c.teal} fontSize="11" fontWeight="700">
              {compute.workload.modality === 'video' ? '3D VAE 解码与音画合成' : 'VAE 解码与超分后处理'}
            </text>
            <text x={808} y={66} fill={c.text} fontSize="15.5" fontWeight="700" style={{ fontFamily: MONO }}>
              {compute.workload.dailyCapacityValue}
            </text>
            <text x={808} y={88} fill={c.textSub} fontSize="11">{compute.workload.secondaryMetricLabel}：{compute.workload.secondaryMetricValue}</text>
            <text x={808} y={108} fill={c.textSub} fontSize="11">
              {compute.model.nativeAudio ? '原生音画同步直出 MP4/流' : '对象存储落盘与 CDN 分发'}
            </text>
          </>
        ) : compute.enablePdDisagg ? (
          <>
            {/* Prefill Pool */}
            <rect x={380} y={18} width={300} height={112} rx={8} fill={c.amberBg} stroke={c.amberBorder} strokeWidth="1.5" />
            <text x={398} y={42} fill={c.amber} fontSize="11" fontWeight="700">PREFILL 预填充池 (算力密集)</text>
            <text x={398} y={66} fill={c.text} fontSize="17" fontWeight="700" style={{ fontFamily: MONO }}>
              {compute.prefillServers} 台 · {compute.prefillServers * compute.server.gpuCount} 卡
            </text>
            <text x={398} y={88} fill={c.textSub} fontSize="11">引擎：{truncateText(engineTitle, 24)}</text>
            <text x={398} y={108} fill={c.textSub} fontSize="11">TTFT 预估：{compute.estimatedTtftMs} ms · Chunked Prefill</text>

            {/* KV Transfer arrow */}
            <line x1={680} y1={74} x2={756} y2={74} stroke={c.amber} strokeWidth="2.2" markerEnd="url(#arr-amber)" />
            <rect x={686} y={48} width={66} height={20} rx={4} fill={c.card} stroke={c.amberBorder} />
            <text x={719} y={62} textAnchor="middle" fill={c.amber} fontSize="9.5" fontWeight="700">KV 传输</text>
            <text x={719} y={92} textAnchor="middle" fill={c.textMuted} fontSize="9.5">RDMA 直传</text>

            {/* Decode Pool */}
            <rect x={760} y={18} width={310} height={112} rx={8} fill={c.tealBg} stroke={c.tealBorder} strokeWidth="1.5" />
            <text x={778} y={42} fill={c.teal} fontSize="11" fontWeight="700">DECODE 解码池 (显存带宽密集)</text>
            {hasKvOffload && (
              <g>
                <rect x={954} y={28} width={104} height={19} rx={4} fill={c.card} stroke={c.tealBorder} />
                <text x={1006} y={41} textAnchor="middle" fill={c.teal} fontSize="8.8" fontWeight="700">
                  KV 多级卸载开启
                </text>
              </g>
            )}
            <text x={778} y={66} fill={c.text} fontSize="17" fontWeight="700" style={{ fontFamily: MONO }}>
              {compute.decodeServers} 台 · {compute.decodeServers * compute.server.gpuCount} 卡
            </text>
            <text x={778} y={88} fill={c.textSub} fontSize="11">TPOT 预估：{compute.estimatedTpotMs} ms · 连续批处理</text>
            <text x={778} y={108} fill={c.textSub} fontSize="11">并行策略：{compute.parallelismLabel}</text>
          </>
        ) : (
          <rect x={380} y={18} width={690} height={112} rx={8} fill={c.card} stroke={c.accentBlueBorder} strokeWidth="1.5" />
        )}
        {!compute.isMultiModel && !compute.workload.isDiffusion && !compute.enablePdDisagg && (
          <g>
            <text x={404} y={44} fill={c.accentBlue} fontSize="11" fontWeight="700">UNIFIED INFERENCE POOL · 统一推理服务池</text>
            {hasKvOffload && (
              <g>
                <rect x={896} y={30} width={156} height={20} rx={4} fill={c.tealBg} stroke={c.tealBorder} />
                <text x={974} y={44} textAnchor="middle" fill={c.teal} fontSize="9.2" fontWeight="700">
                  KV 多级卸载 (L2/L3)
                </text>
              </g>
            )}
            <text x={404} y={72} fill={c.text} fontSize="19" fontWeight="700" style={{ fontFamily: MONO }}>
              {compute.instanceCount} 个模型实例 · 共 {compute.totalGpuServers} 台 / {compute.totalGpus} 卡
            </text>
            <text x={404} y={96} fill={c.textSub} fontSize="11.5">
              推理引擎：{engineTitle} · 并行策略：{compute.parallelismLabel} · 模型：{compute.model.name} ({compute.precision})
            </text>
            <text x={404} y={116} fill={c.textSub} fontSize="11">
              预估 TTFT：{compute.estimatedTtftMs} ms · TPOT：{compute.estimatedTpotMs} ms · 最大并发：{compute.maxConcurrencyByVram} 路
            </text>
          </g>
        )}
      </g>

      {/* Connector L2 -> L3 */}
      <line x1={585} y1={l2BottomY} x2={585} y2={l3Y - 4} stroke={c.accentBlue} strokeWidth="2" markerEnd="url(#arr-blue)" />

      {/* === Layer 3: AI Compute Base === */}
      <g
        transform={`translate(${mainX}, ${l3Y})`}
        onMouseEnter={() =>
          hover({
            title: 'AI 算力底座层',
            badge: `${compute.totalGpus} 卡`,
            badgeColor: '#1d4ed8',
            lines: [
              { label: '服务器机型', value: compute.server.name },
              { label: '节点规模', value: `${compute.totalGpuServers} 台 (${compute.server.unitHeightU}U/台)` },
              { label: '总 HBM 显存', value: `${compute.totalVramGB} GB (${computeVramTB} TB)` },
              { label: '机内互联', value: compute.server.interconnect },
              { label: '主机内存池', value: `${(compute.totalHostRamGB / 1024).toFixed(1)} TB DDR5` },
            ],
            note: compute.server.referenceModel,
          })
        }
        onMouseLeave={() => hover(null)}
        style={{ cursor: 'pointer' }}
      >
        <rect width={mainW} height={112} rx={10} fill={c.surface} stroke={c.border} strokeWidth="1.2" />
        <rect x={0} y={0} width={132} height={112} rx={10} fill={c.indigoBg} stroke={c.indigoBorder} />
        <rect x={122} y={0} width={10} height={112} fill={c.indigoBg} />
        <line x1={132} y1={0} x2={132} y2={112} stroke={c.indigoBorder} />
        <text x={20} y={46} fill={c.indigo} fontSize="11" fontWeight="700">LAYER 03</text>
        <text x={20} y={66} fill={c.text} fontSize="14" fontWeight="700">AI 算力底座</text>
        <text x={20} y={84} fill={c.textSub} fontSize="10.5">{compute.server.ecosystem === 'Domestic' ? '信创异构集群' : 'HGX/PCIe 集群'}</text>

        {/* Server Summary Block */}
        <rect x={152} y={16} width={350} height={80} rx={8} fill={c.card} stroke={c.indigoBorder} />
        <text x={168} y={39} fill={c.indigo} fontSize="11" fontWeight="700">GPU/NPU 计算集群</text>
        <text x={168} y={61} fill={c.text} fontSize="13" fontWeight="700">
          {truncateText(compute.server.name, 30)}
        </text>
        <text x={168} y={82} fill={c.textSub} fontSize="11">
          机内互联：{truncateText(compute.server.interconnect, 28)}
        </text>

        {/* Visual compact metric boxes */}
        {[
          { x: 518, w: 130, lbl: '总节点 / 卡数', val: `${compute.totalGpuServers}台 / ${compute.totalGpus}卡` },
          { x: 660, w: 130, lbl: '总 HBM 显存', val: `${computeVramTB} TB` },
          { x: 802, w: 130, lbl: '主机 DRAM 池', val: `${(compute.totalHostRamGB / 1024).toFixed(1)} TB` },
          { x: 944, w: 126, lbl: '本地 NVMe', val: `${compute.totalLocalNvmeTB} TB` },
        ].map((m, i) => (
          <g key={i}>
            <rect x={m.x} y={16} width={m.w} height={80} rx={8} fill={c.card} stroke={c.borderStrong} />
            <text x={m.x + 12} y={40} fill={c.textSub} fontSize="10.5">{m.lbl}</text>
            <text x={m.x + 12} y={68} fill={c.text} fontSize="15.5" fontWeight="700" style={{ fontFamily: MONO }}>
              {m.val}
            </text>
          </g>
        ))}
      </g>

      {/* === Layer 4: Multi-Plane High-Speed Fabric === */}
      <g
        transform={`translate(${mainX}, ${l4Y})`}
        onMouseEnter={() =>
          hover({
            title: '高速多平面互联网络',
            badge: `${network.totalSwitches} 台交换机`,
            badgeColor: '#0891b2',
            lines: [
              { label: '计算面', value: `${network.computePlane.fabricLabel} (${network.computePlane.topologyLabel})` },
              { label: '存储面', value: `${network.storagePlane.fabricLabel}` },
              { label: '业务/管理面', value: `${network.businessPlane.fabricLabel}` },
              { label: '光模块总数', value: `${network.totalTransceivers} 只` },
            ],
          })
        }
        onMouseLeave={() => hover(null)}
        style={{ cursor: 'pointer' }}
      >
        <rect width={mainW} height={106} rx={10} fill={c.surface} stroke={c.border} strokeWidth="1.2" />
        <rect x={0} y={0} width={132} height={106} rx={10} fill={c.tealBg} stroke={c.tealBorder} />
        <rect x={122} y={0} width={10} height={106} fill={c.tealBg} />
        <line x1={132} y1={0} x2={132} y2={106} stroke={c.tealBorder} />
        <text x={20} y={42} fill={c.teal} fontSize="11" fontWeight="700">LAYER 04</text>
        <text x={20} y={62} fill={c.text} fontSize="14" fontWeight="700">多平面网络</text>
        <text x={20} y={80} fill={c.textSub} fontSize="10.5">物理隔离四平面</text>

        {[
          {
            x: 152,
            w: 222,
            color: '#2563eb',
            title: '计算面 (RDMA)',
            main: network.computePlane.enabled ? network.computePlane.fabricLabel : '单机内互联',
            sub: network.computePlane.enabled
              ? `${network.computePlane.topologyLabel} · ${network.computePlane.spineCount + network.computePlane.leafCount}台`
              : network.computePlane.topologyLabel,
          },
          {
            x: 386,
            w: 222,
            color: '#4f46e5',
            title: '高速存储面',
            main: network.storagePlane.enabled ? network.storagePlane.fabricLabel : '复用业务平面',
            sub: network.storagePlane.enabled
              ? `${network.storagePlane.topologyLabel} · ${network.storagePlane.leafCount}台`
              : '逻辑 VLAN 隔离',
          },
          {
            x: 620,
            w: 222,
            color: '#059669',
            title: '业务与管理面',
            main: network.businessPlane.fabricLabel,
            sub: `${network.businessPlane.topologyLabel} · ${network.businessPlane.leafCount}台`,
          },
          {
            x: 854,
            w: 216,
            color: '#64748b',
            title: '带外管理面 (OOB)',
            main: network.oobPlane.enabled ? '1G BMC/IPMI 专网' : '未启用独立带外',
            sub: network.oobPlane.enabled ? `${network.oobPlane.leafCount}台 48口电口交换机` : '共享管理网',
          },
        ].map((p, i) => (
          <g key={i}>
            <rect x={p.x} y={16} width={p.w} height={74} rx={8} fill={c.card} stroke={c.borderStrong} />
            <rect x={p.x} y={16} width={p.w} height={5} rx={2.5} fill={p.color} />
            <text x={p.x + 12} y={40} fill={p.color} fontSize="11" fontWeight="700">{p.title}</text>
            <text x={p.x + 12} y={60} fill={c.text} fontSize="11.5" fontWeight="600">{truncateText(p.main, 24)}</text>
            <text x={p.x + 12} y={78} fill={c.textSub} fontSize="10">{truncateText(p.sub, 26)}</text>
          </g>
        ))}
      </g>

      {/* === Layer 5: Tiered Storage & DC Infrastructure === */}
      <g
        transform={`translate(${mainX}, ${l5Y})`}
        onMouseEnter={() =>
          hover({
            title: '分级存储与机房基础设施',
            badge: `${dcInfra.totalRacks} 个机柜`,
            badgeColor: '#4338ca',
            lines: [
              { label: 'L3 并行存储', value: `${storage.parallelNodes} 台 · ${storage.aggregateReadGBps} GB/s 读` },
              { label: '冷启动时间', value: `预估 ${storage.modelColdStartSec} s` },
              { label: 'IT 典型/峰值功耗', value: `${dcInfra.totalItTypicalPowerKw} / ${dcInfra.totalItMaxPowerKw} kW` },
              { label: '含 PUE 总配电', value: `${dcInfra.facilityPowerKw} kW (PUE ${dcInfra.pue})` },
              { label: '制冷需求', value: `${dcInfra.coolingLoadKw} kW (${dcInfra.coolingLoadRT} RT)` },
            ],
          })
        }
        onMouseLeave={() => hover(null)}
        style={{ cursor: 'pointer' }}
      >
        <rect width={mainW} height={112} rx={10} fill={c.surface} stroke={c.border} strokeWidth="1.2" />
        <rect x={0} y={0} width={132} height={112} rx={10} fill={dark ? '#1e293b' : '#f1f5f9'} stroke={c.borderStrong} />
        <rect x={122} y={0} width={10} height={112} fill={dark ? '#1e293b' : '#f1f5f9'} />
        <line x1={132} y1={0} x2={132} y2={112} stroke={c.borderStrong} />
        <text x={20} y={46} fill={c.textSub} fontSize="11" fontWeight="700">LAYER 05</text>
        <text x={20} y={66} fill={c.text} fontSize="14" fontWeight="700">存储与机房底座</text>
        <text x={20} y={84} fill={c.textSub} fontSize="10.5">{dcInfra.coolingType === 'liquid' ? '液冷机房设施' : '风冷机房设施'}</text>

        {/* Storage Block */}
        <rect x={152} y={16} width={440} height={80} rx={8} fill={c.card} stroke={c.borderStrong} />
        <text x={168} y={38} fill={c.indigo} fontSize="11" fontWeight="700">多级存储池 (模型仓 / KV 卸载 / 审计归档)</text>
        <text x={168} y={60} fill={c.text} fontSize="13.5" fontWeight="700">
          L3 全闪并行 {storage.parallelNodes}台 · 可用 {storage.totalUsableTB} TB
        </text>
        <text x={168} y={80} fill={c.textSub} fontSize="10.5">
          读带宽 {storage.aggregateReadGBps} GB/s · 冷启动 ~{storage.modelColdStartSec}s · {truncateText(storage.softwareStack, 38)}
        </text>

        {/* DC Infra Block */}
        <rect x={608} y={16} width={462} height={80} rx={8} fill={c.card} stroke={c.borderStrong} />
        <text x={624} y={38} fill={c.teal} fontSize="11" fontWeight="700">数据中心机房资源汇总</text>
        <text x={624} y={60} fill={c.text} fontSize="13.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {dcInfra.totalRacks} 柜 ({input.rackHeightU}U) · IT {dcInfra.totalItTypicalPowerKw} kW · PUE {dcInfra.pue}
        </text>
        <text x={624} y={80} fill={c.textSub} fontSize="10.5">
          制冷 {dcInfra.coolingLoadKw} kW ({dcInfra.coolingLoadRT} RT) · 占地约 {dcInfra.estimatedAreaSqm} m² · 总重 {(dcInfra.totalWeightKg / 1000).toFixed(2)} 吨
        </text>
      </g>

      {/* === Right Vertical Column: Governance / Observability / MLOps === */}
      <g transform={`translate(${govX}, 102)`}>
        <rect width={govW} height={govH} rx={10} fill={c.surface} stroke={c.border} strokeWidth="1.2" />
        <rect x={0} y={0} width={govW} height={42} rx={10} fill={dark ? '#1e293b' : '#e2e8f0'} />
        <rect x={0} y={32} width={govW} height={10} fill={dark ? '#1e293b' : '#e2e8f0'} />
        <text x={govW / 2} y={26} textAnchor="middle" fill={c.text} fontSize="13" fontWeight="700">
          运维治理与安全体系
        </text>

        {[
          { y: 56, h: 112, t: '全栈可观测性', items: ['TTFT / TPOT / ITL', 'GPU/HBM 利用率', 'KV 缓存命中率', 'RDMA 丢包与拥塞'] },
          { y: 180, h: 112, t: '算力与模型调度', items: ['Kubernetes / Volcano', '多模型版本灰度', '冷热弹性扩缩容', '故障节点自动剔除'] },
          { y: 304, h: 112, t: '安全与合规审计', items: ['租户 RBAC 隔离', '输入输出安全护栏', 'API Key 鉴权加密', `${input.auditRetentionDays} 天日志留存`] },
          { y: 428, h: 108, t: solution.tco.hasPricing ? 'Token 经济核算' : '集群资源与合规', items: solution.tco.hasPricing ? [`单M成本 ¥${solution.tco.costPerMillionTokensRmb}`, `总投资 ¥${solution.tco.capexWan}万`, `${solution.tco.depreciationYears}年折旧周期`, solution.tco.savingsPct >= 0 ? `较云端省 ${solution.tco.savingsPct}%` : `高于云端 ${Math.abs(solution.tco.savingsPct)}%`] : [`机柜 ${dcInfra.totalRacks} 柜 (${input.rackHeightU}U)`, `显存 ${computeVramTB} TB`, `交换机 ${network.totalSwitches} 台`, truncateText(network.security.boundaryLabel, 14)] },
          { y: 548, h: 102 + extraH, t: '软件技术栈', items: [`调度: ${truncateText(compute.orchestrator.shortName, 15)}`, `引擎: ${truncateText(compute.recommendedEngine, 15)}`, compute.server.ecosystem === 'Domestic' ? 'CANN / DTK / MACA' : 'CUDA / NCCL / NVSHMEM'] },
        ].map((box, i) => (
          <g key={i}>
            <rect x={12} y={box.y} width={govW - 24} height={box.h} rx={8} fill={c.card} stroke={c.borderStrong} />
            <text x={24} y={box.y + 22} fill={c.accentBlue} fontSize="11.5" fontWeight="700">{box.t}</text>
            {box.items.map((it, j) => (
              <text key={j} x={24} y={box.y + 42 + j * 18} fill={c.textSub} fontSize="10.5">
                • {it}
              </text>
            ))}
          </g>
        ))}
      </g>

      {/* Footer Watermark */}
      <rect x={0} y={H - 52} width={W} height={52} fill={c.bg} />
      <line x1={40} y1={H - 52} x2={W - 40} y2={H - 52} stroke={c.border} />
      <text x={40} y={H - 22} fill={c.textMuted} fontSize="11.5">
        <tspan fontWeight="600" fill={c.textSub}>{input.brandName || 'TokenFactory Solutions'}</tspan>
        <tspan> · 生成日期 {dateStr} · 数据基于典型工程参数估算，实际交付以现场勘测与压测为准</tspan>
      </text>
      <text x={W - 40} y={H - 22} textAnchor="end" fill={c.textMuted} fontSize="11" style={{ fontFamily: MONO }}>
        {compute.model.name} | {compute.totalGpuServers}×{compute.server.gpuCount} {compute.server.gpuModel} | {dcInfra.totalRacks} Racks
      </text>

      {/* === Live Animated Token Dataflow Overlay === */}
      {animateFlow && (
        <g pointerEvents="none">
          {/* Request entering & traversing Layer 1 */}
          <path id="oa-l1-path" d="M 388 150 L 1040 150" fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.28" className="svg-flow" />
          <circle r="4.5" fill="#38bdf8" filter="url(#glow-packet)">
            <animateMotion dur="3.0s" repeatCount="indefinite" path="M 388 150 L 1040 150" />
          </circle>
          <circle r="3.5" fill="#e2b96f" filter="url(#glow-packet)">
            <animateMotion dur="3.0s" begin="1.5s" repeatCount="indefinite" path="M 388 150 L 1040 150" />
          </circle>

          {/* L1 -> L2 Router -> Pool */}
          <path d="M 585 198 L 585 220" fill="none" stroke="#38bdf8" strokeWidth="2.2" className="svg-flow" />
          <circle r="4" fill="#38bdf8" filter="url(#glow-packet)">
            <animateMotion dur="1.4s" repeatCount="indefinite" path="M 585 198 L 585 224 L 290 224 L 290 250" />
          </circle>

          {compute.isMultiModel ? (() => {
            const visibleCount = visibleMultiModels.length;
            const cols = isTwoRowModels ? Math.ceil(visibleCount / 2) : visibleCount;
            const totalW = 690;
            const gap = 10;
            const cardW = (totalW - gap * (cols - 1)) / cols;
            const routerMidY = 224 + layer2H / 2;
            return (
              <>
                {visibleMultiModels.map((dm, idx) => {
                  const row = isTwoRowModels ? (idx < cols ? 0 : 1) : 0;
                  const col = isTwoRowModels ? (idx < cols ? idx : idx - cols) : idx;
                  const cx = mainX + 380 + col * (cardW + gap);
                  const cy = 224 + (row === 0 ? 18 : 140);
                  const tx = cx + cardW / 2;
                  const gapMidY = 224 + 135;
                  const pathD = isTwoRowModels
                    ? `M 388 ${routerMidY} L 408 ${gapMidY} L ${tx} ${gapMidY} L ${tx} ${row === 0 ? cy + 112 : cy}`
                    : `M 388 ${routerMidY} C 402 ${routerMidY}, ${tx - 30} ${cy + 36}, ${tx} ${cy + 36}`;
                  const colColor = getModalityPalette(dm.modality).main;
                  return (
                    <g key={`mm-flow-${idx}`}>
                      <path d={pathD} fill="none" stroke={colColor} strokeWidth="1.6" strokeOpacity="0.45" className="svg-flow" />
                      <circle r="3.8" fill={colColor} filter="url(#glow-packet)">
                        <animateMotion dur={`${1.4 + idx * 0.2}s`} begin={`${idx * 0.16}s`} repeatCount="indefinite" path={pathD} />
                      </circle>
                      {dm.pdEnabled && (
                        <circle r="3.2" fill="#fbbf24" filter="url(#glow-packet)">
                          <animateMotion
                            dur="1.2s"
                            repeatCount="indefinite"
                            path={`M ${cx + 22} ${cy + 78} L ${cx + cardW - 22} ${cy + 78}`}
                          />
                        </circle>
                      )}
                    </g>
                  );
                })}
              </>
            );
          })() : compute.workload.isDiffusion ? (
            <>
              {/* Animated Diffusion Pipeline: Router -> DiT Denoise -> 3D VAE Decode */}
              <circle r="4.5" fill="#818cf8" filter="url(#glow-packet)">
                <animateMotion dur="1.7s" repeatCount="indefinite" path="M 388 298 L 430 298" />
              </circle>
              <path d="M 780 298 L 826 298" fill="none" stroke="#38bdf8" strokeWidth="2.4" className="svg-flow" />
              <circle r="5" fill="#38bdf8" filter="url(#glow-packet)">
                <animateMotion dur="1.3s" repeatCount="indefinite" path="M 780 298 L 826 298" />
              </circle>
              <circle r="4" fill="#34d399" filter="url(#glow-packet)">
                <animateMotion dur="2.1s" repeatCount="indefinite" path="M 970 242 C 970 208, 690 208, 690 198" />
              </circle>
            </>
          ) : compute.enablePdDisagg ? (
            <>
              {/* Router -> Prefill Prompt Burst */}
              <circle r="4.5" fill="#f59e0b" filter="url(#glow-packet)">
                <animateMotion dur="1.8s" repeatCount="indefinite" path="M 388 298 L 430 298" />
              </circle>
              {/* Prefill -> Decode RDMA KV Transfer */}
              <path d="M 720 298 L 796 298" fill="none" stroke="#f59e0b" strokeWidth="2.4" className="svg-flow" />
              <circle r="5" fill="#fbbf24" filter="url(#glow-packet)">
                <animateMotion dur="1.2s" repeatCount="indefinite" path="M 720 298 L 796 298" />
              </circle>
              <circle r="3.5" fill="#ffffff" filter="url(#glow-packet)">
                <animateMotion dur="1.2s" begin="0.6s" repeatCount="indefinite" path="M 720 298 L 796 298" />
              </circle>
              {/* Decode streaming token output back up to Gateway */}
              <path
                d="M 956 242 C 956 208, 690 208, 690 198"
                fill="none"
                stroke="#10b981"
                strokeWidth="1.8"
                strokeOpacity="0.6"
                className="svg-flow"
              />
              <circle r="4" fill="#34d399" filter="url(#glow-packet)">
                <animateMotion dur="2.1s" repeatCount="indefinite" path="M 956 242 C 956 208, 690 208, 690 198" />
              </circle>
            </>
          ) : (
            <circle r="4.5" fill="#34d399" filter="url(#glow-packet)">
              <animateMotion dur="1.9s" repeatCount="indefinite" path="M 388 298 L 620 298" />
            </circle>
          )}

          {/* Compute <-> Fabric <-> Storage vertical sync pulses */}
          {[320, 585, 860].map((px, i) => (
            <g key={px}>
              <line x1={px} y1={l2BottomY} x2={px} y2={l5Y} stroke="#818cf8" strokeWidth="1.2" strokeOpacity="0.22" className="svg-flow" />
              <circle r="3.2" fill={i === 1 ? '#38bdf8' : '#818cf8'} filter="url(#glow-packet)">
                <animateMotion dur={`${2.4 + i * 0.4}s`} begin={`${i * 0.5}s`} repeatCount="indefinite" path={`M ${px} ${l2BottomY} L ${px} ${l5Y}`} />
              </circle>
            </g>
          ))}
          {hasKvOffload && (
            <g>
              <line x1={450} y1={l2BottomY} x2={450} y2={l5Y} stroke="#14b8a6" strokeWidth="1.6" strokeOpacity="0.45" strokeDasharray="5 4" className="svg-flow" />
              <circle r="3.6" fill="#2dd4bf" filter="url(#glow-packet)">
                <animateMotion dur="1.8s" repeatCount="indefinite" path={`M 450 ${l2BottomY} L 450 ${l5Y}`} />
              </circle>
            </g>
          )}
        </g>
      )}
    </svg>
  );
});
