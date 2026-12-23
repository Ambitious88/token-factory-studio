import React from 'react';
import type { CalculatedSolution, KeyPointStatus, ServerKeyPoint, ThemeMode } from '../../types';
import { buildServerKeyPoints } from '../../engine/serverAnatomy';
import { truncateText } from '../../utils/svgExport';
import type { HoverInfo } from './DiagramViewport';

interface ServerExplodedSvgProps {
  solution: CalculatedSolution;
  theme: ThemeMode;
  explodeRatio?: number; // 0..1
  selectedPointId?: string | null;
  onSelectPoint?: (kp: ServerKeyPoint) => void;
  animateFlow?: boolean;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  onHover?: (info: HoverInfo | null) => void;
}

const FONT = "'Inter', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace";

function statusColor(status: KeyPointStatus): string {
  if (status === 'optimal') return '#10b981';
  if (status === 'attention') return '#f59e0b';
  return '#f43f5e';
}

function statusLabel(status: KeyPointStatus): string {
  if (status === 'optimal') return '核心优势';
  if (status === 'attention') return '重点关注';
  return '关键瓶颈';
}

export const ServerExplodedSvg: React.FC<ServerExplodedSvgProps> = React.memo(({
  solution,
  theme,
  explodeRatio = 0.88,
  selectedPointId = null,
  onSelectPoint,
  animateFlow = false,
  svgRef,
  onHover,
}) => {
  const { compute, input } = solution;
  const { server } = compute;
  const dark = theme === 'dark';
  const isPcie = server.formFactor === 'PCIe';
  const isLiquid = server.cooling === 'liquid';
  const keyPoints = buildServerKeyPoints(solution);

  const c = {
    bg: dark ? '#080e1d' : '#ffffff',
    headerBg: dark ? '#040812' : '#0f172a',
    card: dark ? '#0f182c' : '#f8fafc',
    border: dark ? '#1e2f4f' : '#cbd5e1',
    text: dark ? '#f1f5f9' : '#0f172a',
    textSub: dark ? '#94a3b8' : '#475569',
    textMuted: dark ? '#64748b' : '#64748b',
    gold: '#e2b96f',
    cyan: '#38bdf8',
    indigo: '#818cf8',
    emerald: '#10b981',
  };

  const W = 1400;
  const H = 840;
  const cx = 700;
  // Base center Y for the isometric stack
  const stackCenterY = 446;
  const baseSpacing = 84;
  const compactSpacing = 14;
  const gapY = compactSpacing + (baseSpacing - compactSpacing) * Math.max(0, Math.min(1, explodeRatio));

  // 6 hardware trays indexed 0 (top) .. 5 (bottom)
  const layerY = (idx: number) => stackCenterY + (idx - 2.5) * gapY;

  // Isometric diamond helper (width=hw, depth=hd, thickness=th)
  const isoSlab = (cy: number, hw: number, hd: number, th: number) => {
    const top = `${cx},${cy - hd} ${cx + hw},${cy} ${cx},${cy + hd} ${cx - hw},${cy}`;
    const left = `${cx - hw},${cy} ${cx},${cy + hd} ${cx},${cy + hd + th} ${cx - hw},${cy + th}`;
    const right = `${cx + hw},${cy} ${cx},${cy + hd} ${cx},${cy + hd + th} ${cx + hw},${cy + th}`;
    return { top, left, right };
  };

  // Map (u, v) in [-1..1] on an isometric plane centered at (cx, cy)
  const isoPt = (cy: number, hw: number, hd: number, u: number, v: number) => ({
    x: cx + (u - v) * (hw / 2),
    y: cy + (u + v) * (hd / 2),
  });

  const slabW = 246;
  const slabD = 72;

  const hover = (info: HoverInfo | null) => {
    if (onHover) onHover(info);
  };

  // Pin positions anchored accurately onto isometric layers
  const pinCoords: Record<number, { px: number; py: number; side: 'left' | 'right'; bx: number; by: number }> = {
    4: { px: cx - 108, py: layerY(0) + 2, side: 'left', bx: 52, by: 146 }, // Cooling
    1: { px: cx - 64, py: layerY(1) - 6, side: 'left', bx: 52, by: 292 }, // GPU/NPU
    2: { px: cx + 76, py: layerY(1) + 4, side: 'right', bx: 1030, by: 146 }, // Interconnect
    3: { px: cx + 128, py: layerY(2) + 8, side: 'right', bx: 1030, by: 292 }, // PCIe Switch & RDMA
    5: { px: cx - 110, py: layerY(3) + 6, side: 'left', bx: 52, by: 454 }, // CPU & DDR5
    6: { px: cx + 128, py: layerY(4) + 12, side: 'right', bx: 1030, by: 454 }, // NVMe bays
    7: { px: cx - 122, py: layerY(5) + 14, side: 'left', bx: 52, by: 616 }, // PSU & Power busbar
    8: { px: cx + 110, py: layerY(5) + 26, side: 'right', bx: 1030, by: 616 }, // Chassis U & Rack
  };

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
        <filter id="exp-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <radialGradient id="exp-orb" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={dark ? '#38bdf8' : '#3b82f6'} stopOpacity={dark ? '0.18' : '0.09'} />
          <stop offset="60%" stopColor={dark ? '#6366f1' : '#818cf8'} stopOpacity={dark ? '0.08' : '0.04'} />
          <stop offset="100%" stopColor={c.bg} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pcb-dark" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={dark ? '#112240' : '#1e3a5f'} />
          <stop offset="100%" stopColor={dark ? '#0a1628' : '#0f2342'} />
        </linearGradient>
        <linearGradient id="card-pcie" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={server.ecosystem === 'Domestic' ? '#9f1239' : '#0f172a'} />
          <stop offset="100%" stopColor={server.ecosystem === 'Domestic' ? '#4c0519' : '#1e293b'} />
        </linearGradient>
      </defs>

      <rect width={W} height={H} fill={c.bg} />
      <ellipse cx={cx} cy={stackCenterY} rx={360} ry={300} fill="url(#exp-orb)" />

      {/* Top Executive Header */}
      <rect x={0} y={0} width={W} height={80} fill={c.headerBg} />
      <rect x={0} y={77} width={W} height={3} fill={isPcie ? '#e2b96f' : '#38bdf8'} />
      <text x={40} y={34} fill="#ffffff" fontSize="19" fontWeight="700">
        {truncateText(server.name, 42)} · 硬件爆炸图与关键点剖析
      </text>
      <text x={40} y={58} fill="#94a3b8" fontSize="13">
        {isPcie ? 'PCIe 机架扩展架构' : 'SXM / OAM 高密互联架构'} · {server.interconnect} · {isLiquid ? '液冷冷板散热' : '风冷高静压风道'}
      </text>

      {/* Top-right spec pills */}
      <g transform="translate(888, 18)">
        <rect x={0} y={0} width={150} height={44} rx={8} fill="#111c34" stroke={isPcie ? '#b48a3e' : '#2563eb'} />
        <text x={14} y={17} fill="#94a3b8" fontSize="10">单机形态 / 显存</text>
        <text x={14} y={35} fill={isPcie ? '#f3d28c' : '#7dd3fc'} fontSize="13.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {server.formFactor} · {server.gpuCount * server.vramPerGpuGB}GB
        </text>
        <rect x={162} y={0} width={150} height={44} rx={8} fill="#111c34" stroke="#334155" />
        <text x={176} y={17} fill="#94a3b8" fontSize="10">展开度 / 关键点</text>
        <text x={176} y={35} fill="#ffffff" fontSize="13.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {Math.round(explodeRatio * 100)}% · 8 项核查
        </text>
        <rect x={324} y={0} width={148} height={44} rx={8} fill="#111c34" stroke="#334155" />
        <text x={338} y={17} fill="#94a3b8" fontSize="10">典型 / 峰值功耗</text>
        <text x={338} y={35} fill="#fbbf24" fontSize="13.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {server.typicalPowerKw} / {server.maxPowerKw} kW
        </text>
      </g>

      {/* Subtle Holographic Tech Pedestal inspired by @南曦设计 3D Showcase */}
      <g transform={`translate(${cx}, ${layerY(5) + 54})`} pointerEvents="none">
        <ellipse cx={0} cy={0} rx={304} ry={88} fill={dark ? 'rgba(14,165,233,0.08)' : 'rgba(59,130,246,0.06)'} stroke={dark ? '#00e5ff' : '#2563eb'} strokeOpacity={dark ? '0.42' : '0.28'} strokeWidth="1.4" />
        <ellipse cx={0} cy={0} rx={276} ry={76} fill="none" stroke={dark ? '#38bdf8' : '#3b82f6'} strokeOpacity={dark ? '0.35' : '0.22'} strokeWidth="1" strokeDasharray="10 6" className={animateFlow ? 'svg-flow-slow' : undefined} />
        <ellipse cx={0} cy={0} rx={244} ry={66} fill="none" stroke={dark ? '#e2b96f' : '#d97706'} strokeOpacity={dark ? '0.32' : '0.22'} strokeWidth="1" strokeDasharray="4 6" />
        {/* Coordinate crosshairs */}
        <line x1={-322} y1={0} x2={-284} y2={0} stroke={dark ? '#38bdf8' : '#64748b'} strokeOpacity="0.45" />
        <line x1={284} y1={0} x2={322} y2={0} stroke={dark ? '#38bdf8' : '#64748b'} strokeOpacity="0.45" />
      </g>

      {/* Subtle corner vertical guide lines connecting exploded layers */}
      {explodeRatio > 0.12 &&
        [
          { x: cx - slabW, yOff: 0 },
          { x: cx + slabW, yOff: 0 },
          { x: cx, yOff: -slabD },
          { x: cx, yOff: slabD },
        ].map((pt, i) => (
          <line
            key={i}
            x1={pt.x}
            y1={layerY(0) + pt.yOff}
            x2={pt.x}
            y2={layerY(5) + pt.yOff + 22}
            stroke={dark ? '#334155' : '#cbd5e1'}
            strokeWidth="1"
            strokeDasharray="4 4"
            opacity={0.55 * explodeRatio}
          />
        ))}

      {/* ================================================================= */}
      {/* LAYER 5 (Bottom): Chassis Base + N+N Titanium PSU Modules         */}
      {/* ================================================================= */}
      {(() => {
        const y = layerY(5);
        const s = isoSlab(y, slabW, slabD, 24);
        return (
          <g>
            <polygon points={s.left} fill={dark ? '#1e293b' : '#475569'} stroke={dark ? '#475569' : '#334155'} strokeWidth="1" />
            <polygon points={s.right} fill={dark ? '#0f172a' : '#334155'} stroke={dark ? '#334155' : '#1e293b'} strokeWidth="1" />
            <polygon points={s.top} fill={dark ? '#172033' : '#64748b'} stroke={dark ? '#475569' : '#334155'} strokeWidth="1.2" />
            {/* PSU modules lined along back-left edge */}
            {[-0.78, -0.42, -0.06, 0.3].map((u, idx) => {
              const p1 = isoPt(y, slabW, slabD, u, -0.82);
              return (
                <g key={idx}>
                  <polygon
                    points={`${p1.x},${p1.y} ${p1.x + 36},${p1.y + 10} ${p1.x + 20},${p1.y + 22} ${p1.x - 16},${p1.y + 12}`}
                    fill={dark ? '#422006' : '#fef3c7'}
                    stroke="#f59e0b"
                    strokeWidth="1.1"
                  />
                  <circle cx={p1.x + 12} cy={p1.y + 11} r={2} fill="#10b981" className={animateFlow ? 'svg-led' : undefined} />
                </g>
              );
            })}
            {/* Golden busbars */}
            <line x1={cx - 80} y1={y + 10} x2={cx + 120} y2={y + 38} stroke="#e2b96f" strokeWidth="3" strokeOpacity="0.65" />
            <text x={cx + 8} y={y + slabD + 16} textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontWeight="600" style={{ fontFamily: MONO }}>
              {server.unitHeightU}U 机箱底壳 · {server.weightKg}kg · {server.psuSpec ?? 'N+N 钛金冗余'}
            </text>
          </g>
        );
      })()}

      {/* ================================================================= */}
      {/* LAYER 4: Front Hot-Swap U.2 / E1.S NVMe Storage Backplane         */}
      {/* ================================================================= */}
      {(() => {
        const y = layerY(4);
        const s = isoSlab(y, slabW - 10, slabD - 4, 15);
        return (
          <g>
            <polygon points={s.left} fill={dark ? '#1e1b4b' : '#4338ca'} stroke="#6366f1" strokeWidth="1" />
            <polygon points={s.right} fill={dark ? '#172554' : '#312e81'} stroke="#4f46e5" strokeWidth="1" />
            <polygon points={s.top} fill={dark ? '#1e293b' : '#e0e7ff'} stroke="#6366f1" strokeWidth="1.2" />
            {/* 8 NVMe bays */}
            {Array.from({ length: 8 }, (_, i) => {
              const u = -0.82 + i * 0.22;
              const p = isoPt(y, slabW - 10, slabD - 4, u, 0.28);
              return (
                <g key={i}>
                  <polygon
                    points={`${p.x},${p.y} ${p.x + 22},${p.y + 6.5} ${p.x + 4},${p.y + 18} ${p.x - 18},${p.y + 11.5}`}
                    fill={dark ? '#312e81' : '#6366f1'}
                    stroke="#818cf8"
                    strokeWidth="0.9"
                  />
                  {animateFlow && (
                    <circle cx={p.x + 4} cy={p.y + 9} r={1.8} fill="#38bdf8" className="svg-led" style={{ animationDelay: `${i * 0.18}s` }} />
                  )}
                </g>
              );
            })}
            {explodeRatio > 0.32 && (
              <text x={cx - 88} y={y + 42} fill={dark ? '#a5b4fc' : '#312e81'} fontSize="9.5" fontWeight="700" style={{ fontFamily: MONO }}>
                NVMe {server.localNvmeTB}TB
              </text>
            )}
          </g>
        );
      })()}

      {/* ================================================================= */}
      {/* LAYER 3: Dual-Socket CPU & DDR5 Host Memory Motherboard           */}
      {/* ================================================================= */}
      {(() => {
        const y = layerY(3);
        const s = isoSlab(y, slabW - 6, slabD - 2, 13);
        return (
          <g>
            <polygon points={s.left} fill={dark ? '#0f172a' : '#1e3a5f'} stroke="#334155" strokeWidth="1" />
            <polygon points={s.right} fill={dark ? '#020617' : '#0f2342'} stroke="#1e293b" strokeWidth="1" />
            <polygon points={s.top} fill="url(#pcb-dark)" stroke="#0ea5e9" strokeWidth="1.2" />
            {/* Dual CPU sockets */}
            {[-0.36, 0.34].map((u, idx) => {
              const p = isoPt(y, slabW - 6, slabD - 2, u, 0);
              return (
                <g key={idx}>
                  <polygon
                    points={`${p.x},${p.y - 14} ${p.x + 36},${p.y} ${p.x},${p.y + 14} ${p.x - 36},${p.y}`}
                    fill={dark ? '#334155' : '#94a3b8'}
                    stroke="#38bdf8"
                    strokeWidth="1.3"
                  />
                  <text x={p.x} y={p.y + 3.5} textAnchor="middle" fill="#e2e8f0" fontSize="8.5" fontWeight="700" style={{ fontFamily: MONO }}>
                    CPU {idx}
                  </text>
                </g>
              );
            })}
            {/* DDR5 DIMM strips */}
            {[-0.68, -0.58, -0.14, -0.04, 0.08, 0.56, 0.66].map((u, i) => {
              const a = isoPt(y, slabW - 6, slabD - 2, u, -0.62);
              const b = isoPt(y, slabW - 6, slabD - 2, u, 0.62);
              return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#10b981" strokeWidth="2.4" strokeOpacity="0.82" />;
            })}
            {explodeRatio > 0.32 && (
              <text x={cx} y={y + slabD - 8} textAnchor="middle" fill="#7dd3fc" fontSize="9.2" fontWeight="700" style={{ fontFamily: MONO }}>
                双路主机主板 · {server.hostRamGB}GB DDR5 通道
              </text>
            )}
          </g>
        );
      })()}

      {/* ================================================================= */}
      {/* LAYER 2: PCIe Gen5 Switch & GPUDirect RDMA NIC Layer              */}
      {/* ================================================================= */}
      {(() => {
        const y = layerY(2);
        const s = isoSlab(y, slabW - 12, slabD - 4, 12);
        const nicCount = Math.min(8, Math.max(2, server.rdmaNicCount));
        return (
          <g>
            <polygon points={s.left} fill={dark ? '#082f49' : '#0369a1'} stroke="#38bdf8" strokeWidth="1" />
            <polygon points={s.right} fill={dark ? '#0c4a6e' : '#075985'} stroke="#0284c7" strokeWidth="1" />
            <polygon points={s.top} fill={dark ? '#0c1f35' : '#e0f2fe'} stroke="#0284c7" strokeWidth="1.2" />
            {/* PCIe Switch ASICs */}
            {[-0.38, 0.28].map((u, i) => {
              const p = isoPt(y, slabW - 12, slabD - 4, u, -0.15);
              return (
                <g key={i}>
                  <polygon
                    points={`${p.x},${p.y - 10} ${p.x + 28},${p.y} ${p.x},${p.y + 10} ${p.x - 28},${p.y}`}
                    fill="#0284c7"
                    stroke="#7dd3fc"
                    strokeWidth="1.2"
                  />
                  <text x={p.x} y={p.y + 3} textAnchor="middle" fill="#ffffff" fontSize="7.2" fontWeight="700" style={{ fontFamily: MONO }}>
                    PEX{server.pcieGen ?? 5}
                  </text>
                </g>
              );
            })}
            {/* RDMA NICs along right-back edge */}
            {Array.from({ length: nicCount }, (_, i) => {
              const u = -0.78 + (i / Math.max(1, nicCount - 1)) * 1.48;
              const p = isoPt(y, slabW - 12, slabD - 4, u, 0.56);
              return (
                <polygon
                  key={i}
                  points={`${p.x},${p.y - 5} ${p.x + 14},${p.y} ${p.x},${p.y + 5} ${p.x - 14},${p.y}`}
                  fill={dark ? '#0ea5e9' : '#0284c7'}
                  stroke="#bae6fd"
                  strokeWidth="0.9"
                />
              );
            })}
            {explodeRatio > 0.32 && (
              <text x={cx - 88} y={y + 42} fill={dark ? '#7dd3fc' : '#0c4a6e'} fontSize="9.2" fontWeight="700" style={{ fontFamily: MONO }}>
                {server.rdmaNicCount}×{server.rdmaNicSpeedGbps}G RDMA
              </text>
            )}
          </g>
        );
      })()}

      {/* ================================================================= */}
      {/* LAYER 1: GPU / NPU Accelerator Module Layer (PCIe vs SXM Dynamic) */}
      {/* ================================================================= */}
      {(() => {
        const y = layerY(1);
        const s = isoSlab(y, slabW, slabD, 14);
        const drawCount = Math.min(8, server.gpuCount);
        return (
          <g>
            {/* Baseboard */}
            <polygon points={s.left} fill={dark ? '#172554' : '#1e40af'} stroke="#3b82f6" strokeWidth="1" />
            <polygon points={s.right} fill={dark ? '#0f172a' : '#1e3a8a'} stroke="#2563eb" strokeWidth="1" />
            <polygon points={s.top} fill="url(#pcb-dark)" stroke={isPcie ? '#e2b96f' : '#38bdf8'} strokeWidth="1.5" />

            {isPcie ? (
              /* === PCIe Vertical Dual-Slot Cards (RTX PRO 6000 / H200 NVL / L40S) === */
              <g>
                {Array.from({ length: drawCount }, (_, i) => {
                  const u = drawCount === 4 ? -0.66 + i * 0.44 : -0.82 + i * 0.23;
                  const base = isoPt(y, slabW - 14, slabD - 6, u, 0);
                  const cardH = 38;
                  const dx = 36;
                  const dy = -12;
                  return (
                    <g key={i}>
                      {/* Golden PCIe 5.0 edge finger */}
                      <line x1={base.x - 14} y1={base.y + 4} x2={base.x + 16} y2={base.y - 6} stroke="#e2b96f" strokeWidth="3" />
                      {/* Card face */}
                      <polygon
                        points={`${base.x - 18},${base.y + 2} ${base.x + dx - 18},${base.y + dy + 2} ${base.x + dx - 18},${base.y + dy - cardH} ${base.x - 18},${base.y - cardH}`}
                        fill="url(#card-pcie)"
                        stroke={server.supportsNativeFp4 ? '#e2b96f' : '#38bdf8'}
                        strokeWidth="1.2"
                      />
                      {/* Top shroud accent strip */}
                      <line
                        x1={base.x - 18}
                        y1={base.y - cardH}
                        x2={base.x + dx - 18}
                        y2={base.y + dy - cardH}
                        stroke={server.supportsNativeFp4 ? '#f3d28c' : '#38bdf8'}
                        strokeWidth="2.4"
                      />
                      {/* Optional NVLink bridge across top for NVL cards */}
                      {server.hasNvlinkOrHccs && i % 2 === 1 && (
                        <line
                          x1={base.x - 24}
                          y1={base.y - cardH - 4}
                          x2={base.x - 4}
                          y2={base.y - cardH + 2}
                          stroke="#38bdf8"
                          strokeWidth="4"
                          strokeLinecap="round"
                        />
                      )}
                      {/* 12V-2x6 power connector dot */}
                      <circle cx={base.x + dx - 22} cy={base.y + dy - cardH + 10} r={2} fill="#f59e0b" />
                    </g>
                  );
                })}
                {explodeRatio > 0.32 && (
                  <text x={cx} y={y + slabD - 6} textAnchor="middle" fill="#f3d28c" fontSize="9.5" fontWeight="700" style={{ fontFamily: MONO }}>
                    {server.gpuCount}× PCIe {server.pcieGen ?? 5}.0 {server.gpuModel} ({server.vramPerGpuGB}GB/卡)
                  </text>
                )}
              </g>
            ) : (
              /* === SXM / OAM Baseboard with Glowing Central NVSwitch / HCCS === */
              <g>
                {/* Central interconnect fabric strip */}
                <line
                  x1={cx - 125}
                  y1={y}
                  x2={cx + 125}
                  y2={y}
                  stroke={server.ecosystem === 'Domestic' ? '#fb7185' : '#38bdf8'}
                  strokeWidth="4"
                  strokeOpacity="0.65"
                  className={animateFlow ? 'svg-flow' : undefined}
                />
                {Array.from({ length: 8 }, (_, i) => {
                  const col = i % 4;
                  const row = Math.floor(i / 4);
                  const u = -0.68 + col * 0.45;
                  const v = row === 0 ? -0.45 : 0.45;
                  const p = isoPt(y, slabW - 14, slabD - 8, u, v);
                  const fill = server.ecosystem === 'Domestic' ? '#881337' : '#1e3a8a';
                  const stroke = server.ecosystem === 'Domestic' ? '#fb7185' : '#38bdf8';
                  return (
                    <g key={i}>
                      <polygon
                        points={`${p.x},${p.y - 16} ${p.x + 28},${p.y - 6} ${p.x},${p.y + 4} ${p.x - 28},${p.y - 6}`}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth="1.2"
                      />
                      <polygon
                        points={`${p.x - 28},${p.y - 6} ${p.x},${p.y + 4} ${p.x},${p.y + 13} ${p.x - 28},${p.y + 3}`}
                        fill={dark ? '#0f172a' : '#1e293b'}
                        stroke={stroke}
                        strokeWidth="0.7"
                      />
                      <polygon
                        points={`${p.x + 28},${p.y - 6} ${p.x},${p.y + 4} ${p.x},${p.y + 13} ${p.x + 28},${p.y + 3}`}
                        fill={dark ? '#020617' : '#0f172a'}
                        stroke={stroke}
                        strokeWidth="0.7"
                      />
                      <text x={p.x} y={p.y - 3} textAnchor="middle" fill="#f8fafc" fontSize="7.5" fontWeight="700" style={{ fontFamily: MONO }}>
                        {server.gpuCount === 16 ? `2×${i + 1}` : `G${i}`}
                      </text>
                    </g>
                  );
                })}
                {explodeRatio > 0.32 && (
                  <text x={cx} y={y + slabD - 6} textAnchor="middle" fill="#7dd3fc" fontSize="9.5" fontWeight="700" style={{ fontFamily: MONO }}>
                    {server.gpuCount}× {server.gpuModel} SXM/OAM · {server.ecosystem === 'Domestic' ? 'HCCS 互联' : 'NVSwitch 域'}
                  </text>
                )}
              </g>
            )}
          </g>
        );
      })()}

      {/* ================================================================= */}
      {/* LAYER 0 (Top): Cooling Fans / Liquid Cold-Plate Manifold          */}
      {/* ================================================================= */}
      {(() => {
        const y = layerY(0);
        const s = isoSlab(y, slabW - 14, slabD - 8, 12);
        return (
          <g>
            <polygon points={s.left} fill={isLiquid ? '#0c4a6e' : dark ? '#1e293b' : '#475569'} stroke={isLiquid ? '#38bdf8' : '#64748b'} strokeWidth="1" />
            <polygon points={s.right} fill={isLiquid ? '#082f49' : dark ? '#0f172a' : '#334155'} stroke={isLiquid ? '#0284c7' : '#475569'} strokeWidth="1" />
            <polygon
              points={s.top}
              fill={isLiquid ? (dark ? 'rgba(14,165,233,0.18)' : 'rgba(224,242,254,0.88)') : dark ? 'rgba(30,41,59,0.72)' : 'rgba(226,232,240,0.88)'}
              stroke={isLiquid ? '#38bdf8' : '#94a3b8'}
              strokeWidth="1.2"
            />
            {isLiquid ? (
              /* Coolant supply/return tubes */
              <>
                <line x1={cx - 145} y1={y - 10} x2={cx + 145} y2={y + 10} stroke="#0ea5e9" strokeWidth="4" strokeOpacity="0.85" className={animateFlow ? 'svg-flow' : undefined} />
                <line x1={cx - 135} y1={y + 10} x2={cx + 135} y2={y - 10} stroke="#f43f5e" strokeWidth="4" strokeOpacity="0.75" className={animateFlow ? 'svg-flow-rev' : undefined} />
                <text x={cx} y={y - 26} textAnchor="middle" fill="#38bdf8" fontSize="10" fontWeight="700">
                  DLC 全覆盖液冷冷板 · CDU 分水器
                </text>
              </>
            ) : (
              /* 6 high-static-pressure cooling fan rings */
              <>
                {Array.from({ length: 6 }, (_, i) => {
                  const p = isoPt(y, slabW - 14, slabD - 8, -0.7 + i * 0.28, 0);
                  return (
                    <g key={i}>
                      <ellipse cx={p.x} cy={p.y} rx={16} ry={7.5} fill={dark ? '#0f172a' : '#cbd5e1'} stroke="#38bdf8" strokeWidth="1.2" />
                      <circle cx={p.x} cy={p.y} r={3} fill="#38bdf8" className={animateFlow ? 'svg-led' : undefined} />
                    </g>
                  );
                })}
                <text x={cx} y={y - 26} textAnchor="middle" fill={dark ? '#cbd5e1' : '#334155'} fontSize="10" fontWeight="700">
                  N+1 高静压对旋风扇阵列 · 导风罩
                </text>
              </>
            )}
          </g>
        );
      })()}

      {/* === Live Internal Dataflow Animation (NVMe → CPU/RAM → PCIe → GPU → RDMA) === */}
      {animateFlow && explodeRatio > 0.25 && (
        <g pointerEvents="none">
          <path
            d={`M ${cx - 18} ${layerY(4)} L ${cx - 18} ${layerY(3)} L ${cx} ${layerY(2)} L ${cx + 22} ${layerY(1)} L ${cx + 115} ${layerY(2)}`}
            fill="none"
            stroke="#e2b96f"
            strokeWidth="2"
            strokeOpacity="0.45"
            className="svg-flow"
          />
          <circle r="4.5" fill="#e2b96f" filter="url(#exp-glow)">
            <animateMotion
              dur="2.8s"
              repeatCount="indefinite"
              path={`M ${cx - 18} ${layerY(4)} L ${cx - 18} ${layerY(3)} L ${cx} ${layerY(2)} L ${cx + 22} ${layerY(1)} L ${cx + 115} ${layerY(2)}`}
            />
          </circle>
          <circle r="4" fill="#38bdf8" filter="url(#exp-glow)">
            <animateMotion
              dur="2.8s"
              begin="1.4s"
              repeatCount="indefinite"
              path={`M ${cx - 18} ${layerY(4)} L ${cx - 18} ${layerY(3)} L ${cx} ${layerY(2)} L ${cx + 22} ${layerY(1)} L ${cx + 115} ${layerY(2)}`}
            />
          </circle>
        </g>
      )}

      {/* ================================================================= */}
      {/* 8 INTERACTIVE KEY-POINT CALLOUT PINS & CARDS (LEFT & RIGHT)       */}
      {/* ================================================================= */}
      {keyPoints.map((kp) => {
        const pc = pinCoords[kp.index];
        if (!pc) return null;
        const col = statusColor(kp.status);
        const isSelected = selectedPointId === kp.id;
        const cardW = 318;
        const cardH = 104;
        const anchorX = pc.side === 'left' ? pc.bx + cardW : pc.bx;
        const anchorY = pc.by + cardH / 2;

        return (
          <g
            key={kp.id}
            style={{ cursor: 'pointer' }}
            onClick={() => onSelectPoint?.(kp)}
            onMouseEnter={() =>
              hover({
                title: `关键点 ${kp.index}：${kp.title}`,
                badge: statusLabel(kp.status),
                badgeColor: col,
                lines: [
                  { label: '当前指标', value: kp.metricValue },
                  { label: '所属层位', value: ['散热层', '算力模组层', '互联/网卡层', '主板内存层', 'NVMe背板层', '电源机箱层'][kp.layerIndex] },
                ],
                note: kp.currentEvaluation,
              })
            }
            onMouseLeave={() => hover(null)}
          >
            {/* Leader polyline */}
            <path
              d={`M ${pc.px} ${pc.py} L ${pc.side === 'left' ? anchorX + 34 : anchorX - 34} ${anchorY} L ${anchorX} ${anchorY}`}
              fill="none"
              stroke={isSelected ? col : dark ? '#475569' : '#94a3b8'}
              strokeWidth={isSelected ? 2.2 : 1.3}
              strokeDasharray={isSelected ? undefined : '4 3'}
            />

            {/* Hotspot pin dot */}
            {(isSelected || kp.status !== 'optimal') && animateFlow && (
              <circle cx={pc.px} cy={pc.py} r={11} fill="none" stroke={col} strokeWidth="1.6" className="svg-halo" />
            )}
            <circle cx={pc.px} cy={pc.py} r={10.5} fill={col} stroke="#ffffff" strokeWidth="1.8" />
            <text x={pc.px} y={pc.py + 3.8} textAnchor="middle" fill="#ffffff" fontSize="10.5" fontWeight="700" style={{ fontFamily: MONO }}>
              {kp.index}
            </text>

            {/* Callout Card */}
            <rect
              x={pc.bx}
              y={pc.by}
              width={cardW}
              height={cardH}
              rx={10}
              fill={isSelected ? (dark ? '#172544' : '#eff6ff') : c.card}
              stroke={isSelected ? col : c.border}
              strokeWidth={isSelected ? 2 : 1.1}
            />
            <rect x={pc.bx} y={pc.by} width={5} height={cardH} rx={2.5} fill={col} />
            {/* Index badge + Title */}
            <circle cx={pc.bx + 22} cy={pc.by + 24} r={9.5} fill={col} />
            <text x={pc.bx + 22} y={pc.by + 27.5} textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="700" style={{ fontFamily: MONO }}>
              {kp.index}
            </text>
            <text x={pc.bx + 36} y={pc.by + 28} fill={c.text} fontSize="11" fontWeight="700">
              {truncateText(kp.shortLabel, 20)}
            </text>
            {/* Status pill */}
            <rect x={pc.bx + cardW - 60} y={pc.by + 14} width={48} height={18} rx={9} fill={col} opacity={0.18} />
            <text x={pc.bx + cardW - 36} y={pc.by + 26.5} textAnchor="middle" fill={col} fontSize="9.5" fontWeight="700">
              {statusLabel(kp.status)}
            </text>
            {/* Title subtitle */}
            <text x={pc.bx + 16} y={pc.by + 51} fill={c.textSub} fontSize="10.2">
              {truncateText(kp.title, 22)}
            </text>
            {/* Metric value */}
            <text x={pc.bx + 16} y={pc.by + 71} fill={dark ? '#f3d28c' : '#1d4ed8'} fontSize="11" fontWeight="700" style={{ fontFamily: MONO }}>
              {truncateText(kp.metricValue, 32)}
            </text>
            <text x={pc.bx + 16} y={pc.by + 91} fill={c.textMuted} fontSize="9.8">
              点击查看详细核查清单与交付建议 →
            </text>
          </g>
        );
      })}

      {/* Center subtle dataflow legend */}
      <g transform="translate(476, 738)">
        <rect width={448} height={32} rx={16} fill={c.card} stroke={c.border} />
        <circle cx={22} cy={16} r={4} fill="#e2b96f" />
        <text x={32} y={20} fill={c.textSub} fontSize="10.5">内部数据流：NVMe 权重 → DDR5 → PCIe Switch → GPU → RDMA</text>
      </g>

      {/* Footer */}
      <line x1={40} y1={H - 46} x2={W - 40} y2={H - 46} stroke={c.border} />
      <text x={40} y={H - 19} fill={c.textMuted} fontSize="11">
        {input.brandName || 'TokenFactory Solutions'} · 服务器内部关键工程点解剖图 · 点击任意编号 ①–⑧ 查看详细验收要点
      </text>
      <text x={W - 40} y={H - 19} textAnchor="end" fill={c.textMuted} fontSize="11" style={{ fontFamily: MONO }}>
        {server.formFactor} | {server.gpuCount}×{server.gpuModel} | TP{compute.tpDegree}
      </text>
    </svg>
  );
});
