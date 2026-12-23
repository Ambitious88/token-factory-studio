import React from 'react';
import type { CalculatedSolution, RackDefinition, RackUnitCategory, ThemeMode } from '../../types';
import { truncateText } from '../../utils/svgExport';
import type { HoverInfo } from './DiagramViewport';

interface RackElevationSvgProps {
  solution: CalculatedSolution;
  theme: ThemeMode;
  animateFlow?: boolean;
  racksToDisplay?: RackDefinition[];
  representativeCounts?: Map<string, number>;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  onHover?: (info: HoverInfo | null) => void;
}

const FONT = "'Inter', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace";

function getUnitPalette(cat: RackUnitCategory, dark: boolean): { fill: string; stroke: string; text: string; accent: string } {
  switch (cat) {
    case 'prefill_server':
      return {
        fill: dark ? '#451a03' : '#fef3c7',
        stroke: dark ? '#d97706' : '#f59e0b',
        text: dark ? '#fef3c7' : '#78350f',
        accent: '#f59e0b',
      };
    case 'decode_server':
      return {
        fill: dark ? '#042f2e' : '#ccfbf1',
        stroke: dark ? '#14b8a6' : '#0d9488',
        text: dark ? '#ccfbf1' : '#134e4a',
        accent: '#0d9488',
      };
    case 'gpu_server':
      return {
        fill: dark ? '#172554' : '#dbeafe',
        stroke: dark ? '#3b82f6' : '#2563eb',
        text: dark ? '#eff6ff' : '#1e3a8a',
        accent: '#2563eb',
      };
    case 'spine_switch':
    case 'leaf_switch':
      return {
        fill: dark ? '#1e293b' : '#e0f2fe',
        stroke: dark ? '#38bdf8' : '#0284c7',
        text: dark ? '#e0f2fe' : '#0c4a6e',
        accent: '#0284c7',
      };
    case 'storage_switch':
    case 'storage_node':
      return {
        fill: dark ? '#1e1b4b' : '#e0e7ff',
        stroke: dark ? '#818cf8' : '#4f46e5',
        text: dark ? '#e0e7ff' : '#312e81',
        accent: '#4f46e5',
      };
    case 'biz_switch':
    case 'mgmt_server':
      return {
        fill: dark ? '#022c22' : '#d1fae5',
        stroke: dark ? '#34d399' : '#059669',
        text: dark ? '#d1fae5' : '#064e3b',
        accent: '#059669',
      };
    case 'firewall_appliance':
      return {
        fill: dark ? '#4c0519' : '#ffe4e6',
        stroke: dark ? '#fb7185' : '#e11d48',
        text: dark ? '#ffe4e6' : '#881337',
        accent: '#e11d48',
      };
    case 'token_gateway':
      return {
        fill: dark ? '#042f2e' : '#ccfbf1',
        stroke: dark ? '#2dd4bf' : '#0d9488',
        text: dark ? '#ccfbf1' : '#134e4a',
        accent: '#0d9488',
      };
    case 'bastion_host':
      return {
        fill: dark ? '#451a03' : '#fef3c7',
        stroke: dark ? '#fbbf24' : '#d97706',
        text: dark ? '#fef3c7' : '#78350f',
        accent: '#d97706',
      };
    case 'nms_server':
      return {
        fill: dark ? '#2e1065' : '#ede9fe',
        stroke: dark ? '#a78bfa' : '#7c3aed',
        text: dark ? '#ede9fe' : '#4c1d95',
        accent: '#7c3aed',
      };
    case 'archive_node':
      return {
        fill: dark ? '#27272a' : '#f1f5f9',
        stroke: dark ? '#a1a1aa' : '#64748b',
        text: dark ? '#f4f4f5' : '#334155',
        accent: '#64748b',
      };
    default:
      return {
        fill: dark ? '#1e293b' : '#f1f5f9',
        stroke: dark ? '#64748b' : '#94a3b8',
        text: dark ? '#e2e8f0' : '#334155',
        accent: '#64748b',
      };
  }
}

export const RackElevationSvg: React.FC<RackElevationSvgProps> = React.memo(({
  solution,
  theme,
  animateFlow = false,
  racksToDisplay,
  representativeCounts,
  svgRef,
  onHover,
}) => {
  const { input, dcInfra } = solution;
  const dark = theme === 'dark';
  const racks = (racksToDisplay ?? solution.racks).slice(0, 5);

  const c = {
    bg: dark ? '#0f172a' : '#ffffff',
    frameOuter: dark ? '#020617' : '#1e293b',
    frameInner: dark ? '#0f172a' : '#f8fafc',
    slotLine: dark ? '#1e293b' : '#e2e8f0',
    border: dark ? '#334155' : '#e2e8f0',
    text: dark ? '#f1f5f9' : '#0f172a',
    textSub: dark ? '#94a3b8' : '#475569',
    textMuted: dark ? '#64748b' : '#64748b',
    headerBg: dark ? '#020617' : '#0f172a',
  };

  const W = 1400;
  const H = 840;
  const rackCount = Math.max(1, racks.length);
  const rackW = rackCount <= 2 ? 290 : rackCount === 3 ? 270 : rackCount === 4 ? 250 : 234;
  const gap = rackCount <= 2 ? 64 : rackCount === 3 ? 46 : rackCount === 4 ? 34 : 24;
  const totalRackAreaW = rackCount * rackW + (rackCount - 1) * gap;
  const startX = (W - totalRackAreaW) / 2;

  const rackTopY = 148;
  const maxU = input.rackHeightU;
  const uPx = 12.2; // 42U => 512.4px, 48U => 585.6px (fits cleanly!)
  const rackHeightPx = maxU * (maxU === 48 ? 10.9 : uPx);
  const actualUPx = rackHeightPx / maxU;

  const hover = (info: HoverInfo | null) => {
    if (onHover) onHover(info);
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
      <rect width={W} height={H} fill={c.bg} />

      {/* Header */}
      <rect x={0} y={0} width={W} height={80} fill={c.headerBg} />
      <rect x={0} y={77} width={W} height={3} fill="#4f46e5" />
      <text x={40} y={34} fill="#ffffff" fontSize="21" fontWeight="700">
        服务器机柜 U 位布局与功耗视图
      </text>
      <text x={40} y={58} fill="#94a3b8" fontSize="13">
        {truncateText(input.customerName, 26)} · {input.rackHeightU}U 标准机柜 · 限功率 {input.rackPowerLimitKw} kW ·
        {input.coolingType === 'liquid' ? ' 液冷机柜' : ' 风冷机柜'}
      </text>

      {/* Top right summary */}
      <g transform="translate(880, 18)">
        <rect x={0} y={0} width={150} height={44} rx={8} fill="#1e293b" stroke="#334155" />
        <text x={14} y={17} fill="#94a3b8" fontSize="10">总机柜数 / 占地</text>
        <text x={14} y={35} fill="#ffffff" fontSize="14" fontWeight="700" style={{ fontFamily: MONO }}>
          {dcInfra.totalRacks} 柜 · {dcInfra.estimatedAreaSqm} m²
        </text>
        <rect x={162} y={0} width={158} height={44} rx={8} fill="#1e293b" stroke="#334155" />
        <text x={176} y={17} fill="#94a3b8" fontSize="10">IT 典型 / 峰值功耗</text>
        <text x={176} y={35} fill="#fbbf24" fontSize="13.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {dcInfra.totalItTypicalPowerKw} / {dcInfra.totalItMaxPowerKw} kW
        </text>
        <rect x={332} y={0} width={148} height={44} rx={8} fill="#1e293b" stroke="#334155" />
        <text x={346} y={17} fill="#94a3b8" fontSize="10">估算总重 / 承重</text>
        <text x={346} y={35} fill="#38bdf8" fontSize="13.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {(dcInfra.totalWeightKg / 1000).toFixed(2)}t · {dcInfra.avgFloorLoadKgPerSqm}kg/m²
        </text>
      </g>

      {/* Color Legend */}
      <g transform="translate(56, 98)">
        {[
          { x: 0, color: '#2563eb', label: 'GPU 统一节点' },
          { x: 112, color: '#f59e0b', label: 'Prefill 预填充' },
          { x: 230, color: '#0d9488', label: 'Decode 解码' },
          { x: 334, color: '#0284c7', label: 'RDMA 交换机' },
          { x: 446, color: '#4f46e5', label: '存储节点/交换' },
          { x: 562, color: '#059669', label: '网关/管理/业务' },
          { x: 682, color: '#e11d48', label: '防火墙/堡垒/网管' },
          { x: 812, color: '#64748b', label: '归档/带外 OOB' },
        ].map((item, i) => (
          <g key={i}>
            <rect x={item.x} y={2} width={12} height={12} rx={3} fill={item.color} />
            <text x={item.x + 17} y={12} fill={c.textSub} fontSize="11">{item.label}</text>
          </g>
        ))}
      </g>

      {/* Draw Each Rack */}
      {racks.map((rack, rIdx) => {
        const rx = startX + rIdx * (rackW + gap);
        const dupCount = representativeCounts?.get(rack.signature) ?? 1;
        const pwrRatio = Math.min(1, rack.totalPowerKw / Math.max(1, rack.powerLimitKw));
        const pwrColor = pwrRatio > 0.92 ? '#ef4444' : pwrRatio > 0.78 ? '#f59e0b' : '#10b981';

        return (
          <g key={rack.id} transform={`translate(${rx}, ${rackTopY})`}>
            {/* Rack Name Header */}
            <text x={rackW / 2} y={-20} textAnchor="middle" fill={c.text} fontSize="13.5" fontWeight="700">
              {truncateText(rack.name, 16)}
            </text>
            <text x={rackW / 2} y={-4} textAnchor="middle" fill={c.textSub} fontSize="10.5">
              {rack.roleLabel}
              {dupCount > 1 ? ` · 同构 ×${dupCount} 柜` : ''}
            </text>

            {/* Subtle live thermal airflow / liquid cooling circulation beside rack */}
            {animateFlow && (
              <g pointerEvents="none">
                <line
                  x1={-9}
                  y1={rackHeightPx}
                  x2={-9}
                  y2={14}
                  stroke={input.coolingType === 'liquid' ? '#0ea5e9' : '#38bdf8'}
                  strokeWidth="2"
                  strokeOpacity="0.65"
                  className="svg-flow-slow"
                />
                <circle r="2.8" fill="#38bdf8">
                  <animateMotion dur="2.8s" repeatCount="indefinite" path={`M -9 ${rackHeightPx} L -9 14`} />
                </circle>
                <line
                  x1={rackW + 8}
                  y1={rackHeightPx}
                  x2={rackW + 8}
                  y2={14}
                  stroke={input.coolingType === 'liquid' ? '#f43f5e' : '#f59e0b'}
                  strokeWidth="2"
                  strokeOpacity="0.6"
                  className="svg-flow-slow"
                />
                <circle r="2.8" fill={input.coolingType === 'liquid' ? '#fb7185' : '#fbbf24'}>
                  <animateMotion dur="2.6s" begin="0.8s" repeatCount="indefinite" path={`M ${rackW + 8} ${rackHeightPx} L ${rackW + 8} 14`} />
                </circle>
              </g>
            )}

            {/* Outer Cabinet Frame */}
            <rect x={0} y={0} width={rackW} height={rackHeightPx + 18} rx={6} fill={c.frameOuter} />
            {/* Inner Rail Background */}
            <rect x={22} y={9} width={rackW - 34} height={rackHeightPx} rx={2} fill={c.frameInner} />

            {/* U ruler ticks & grid lines */}
            {Array.from({ length: maxU }, (_, i) => {
              const uNum = maxU - i;
              const uy = 9 + i * actualUPx;
              return (
                <g key={uNum}>
                  <line x1={22} y1={uy} x2={rackW - 12} y2={uy} stroke={c.slotLine} strokeWidth="0.6" />
                  {(uNum === maxU || uNum === 1 || uNum % 6 === 0) && (
                    <text
                      x={18}
                      y={uy + actualUPx * 0.78}
                      textAnchor="end"
                      fill="#94a3b8"
                      fontSize="8.5"
                      style={{ fontFamily: MONO }}
                    >
                      {uNum}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Units inside rack */}
            {rack.units.map((unit) => {
              const topU = unit.startU + unit.heightU - 1;
              const uy = 9 + (maxU - topU) * actualUPx;
              const uh = unit.heightU * actualUPx - 1.5;
              const pal = getUnitPalette(unit.category, dark);
              const innerW = rackW - 38;
              const isTall = unit.heightU >= 4;
              const isMed = unit.heightU >= 2;
              const isSwitch = unit.category.includes('switch');

              return (
                <g
                  key={unit.id}
                  transform={`translate(24, ${uy + 0.75})`}
                  onMouseEnter={() =>
                    hover({
                      title: unit.label,
                      badge: `U${unit.startU}${unit.heightU > 1 ? `–U${topU}` : ''} (${unit.heightU}U)`,
                      badgeColor: pal.accent,
                      lines: [
                        { label: '所属机柜', value: rack.name },
                        { label: '典型功耗', value: `${unit.powerKw} kW` },
                        { label: '设备重量', value: `${unit.weightKg} kg` },
                        ...(unit.portSummary ? [{ label: '网络接口', value: unit.portSummary }] : []),
                      ],
                      note: unit.detail,
                    })
                  }
                  onMouseLeave={() => hover(null)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect width={innerW} height={Math.max(8, uh)} rx={2.5} fill={pal.fill} stroke={pal.stroke} strokeWidth="1" />
                  <rect width={4} height={Math.max(8, uh)} rx={1.5} fill={pal.accent} />

                  {/* Switch port decorative dots */}
                  {isSwitch && uh >= 9 && (
                    <g transform={`translate(${innerW - 44}, ${uh / 2 - 2})`}>
                      {Array.from({ length: 6 }, (_, pi) => (
                        <rect key={pi} x={pi * 6} y={0} width={4} height={4} rx={0.8} fill={pal.accent} opacity={0.75} />
                      ))}
                    </g>
                  )}

                  {/* GPU server chassis decorative louver bars */}
                  {isTall && !isSwitch && (
                    <g transform={`translate(10, ${uh - 10})`} opacity={0.28}>
                      {Array.from({ length: Math.min(8, Math.floor((innerW - 20) / 22)) }, (_, gi) => (
                        <rect key={gi} x={gi * 22} y={0} width={16} height={5} rx={1} fill={pal.accent} />
                      ))}
                    </g>
                  )}

                  {/* Active status LED */}
                  {animateFlow && uh >= 8 && (
                    <circle
                      cx={innerW - 7}
                      cy={Math.min(uh / 2, 10)}
                      r={2.2}
                      fill={isSwitch ? '#38bdf8' : '#10b981'}
                      className="svg-led"
                      style={{ animationDelay: `${(unit.startU % 7) * 0.25}s` }}
                    />
                  )}

                  {/* Labels */}
                  {isTall ? (
                    <>
                      <text x={11} y={Math.min(uh * 0.42, 22)} fill={pal.text} fontSize={rackW < 245 ? '10' : '11'} fontWeight="700">
                        {truncateText(unit.label, rackW < 245 ? 18 : 22)}
                      </text>
                      <text x={11} y={Math.min(uh * 0.68, 38)} fill={pal.text} fontSize="9.5" opacity={0.82}>
                        {truncateText(unit.sublabel, 24)}
                      </text>
                    </>
                  ) : isMed ? (
                    <text x={10} y={uh / 2 + 3.5} fill={pal.text} fontSize="9.2" fontWeight="600">
                      {truncateText(`${unit.label} · ${unit.powerKw}kW`, rackW < 245 ? 20 : 25)}
                    </text>
                  ) : (
                    <text x={10} y={uh / 2 + 3} fill={pal.text} fontSize="8" fontWeight="600">
                      {truncateText(unit.label, 19)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Bottom Power / U / Weight Telemetry Card */}
            <g transform={`translate(0, ${rackHeightPx + 28})`}>
              <rect width={rackW} height={68} rx={7} fill={dark ? '#1e293b' : '#f8fafc'} stroke={c.border} />
              <text x={10} y={18} fill={c.textSub} fontSize="10">整柜典型功耗</text>
              <text x={rackW - 10} y={18} textAnchor="end" fill={pwrColor} fontSize="10.5" fontWeight="700" style={{ fontFamily: MONO }}>
                {rack.totalPowerKw} / {rack.powerLimitKw} kW
              </text>
              {/* Power bar */}
              <rect x={10} y={24} width={rackW - 20} height={7} rx={3.5} fill={dark ? '#0f172a' : '#e2e8f0'} />
              <rect x={10} y={24} width={Math.max(4, (rackW - 20) * pwrRatio)} height={7} rx={3.5} fill={pwrColor} />
              <text x={10} y={50} fill={c.textSub} fontSize="10" style={{ fontFamily: MONO }}>
                U位: {rack.usedU}/{rack.heightU}U ({Math.round((rack.usedU / rack.heightU) * 100)}%)
              </text>
              <text x={rackW - 10} y={50} textAnchor="end" fill={c.textSub} fontSize="10" style={{ fontFamily: MONO }}>
                重: {rack.totalWeightKg} kg
              </text>
            </g>
          </g>
        );
      })}

      {/* Footer */}
      <line x1={40} y1={H - 46} x2={W - 40} y2={H - 46} stroke={c.border} />
      <text x={40} y={H - 19} fill={c.textMuted} fontSize="11">
        {input.brandName || 'TokenFactory Solutions'} · 机柜布局按重设备下置、交换机顶置原则自动排布，底部预留 1U 走线空间
      </text>
      <text x={W - 40} y={H - 19} textAnchor="end" fill={c.textMuted} fontSize="11" style={{ fontFamily: MONO }}>
        PUE: {dcInfra.pue} | Facility Power: {dcInfra.facilityPowerKw} kW | Cooling: {dcInfra.coolingLoadRT} RT
      </text>
    </svg>
  );
});
