import React from 'react';
import type { CalculatedSolution, ThemeMode } from '../../types';
import { truncateText } from '../../utils/svgExport';
import type { HoverInfo } from './DiagramViewport';

export interface NetworkPlaneVisibility {
  compute: boolean;
  storage: boolean;
  business: boolean;
  oob: boolean;
  security: boolean;
}

interface NetworkTopologySvgProps {
  solution: CalculatedSolution;
  theme: ThemeMode;
  animateFlow?: boolean;
  visiblePlanes?: NetworkPlaneVisibility;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  onHover?: (info: HoverInfo | null) => void;
}

const FONT = "'Inter', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace";

export const NetworkTopologySvg: React.FC<NetworkTopologySvgProps> = React.memo(({
  solution,
  theme,
  animateFlow = false,
  visiblePlanes = { compute: true, storage: true, business: true, oob: true, security: true },
  svgRef,
  onHover,
}) => {
  const { input, compute, network, storage } = solution;
  const sec = network.security;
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
    blue: '#2563eb',
    blueBg: dark ? '#172554' : '#eff6ff',
    indigo: '#4f46e5',
    indigoBg: dark ? '#1e1b4b' : '#eef2ff',
    emerald: '#059669',
    emeraldBg: dark ? '#022c22' : '#ecfdf5',
    rose: '#e11d48',
    roseBg: dark ? '#4c0519' : '#fff1f2',
    amber: '#d97706',
    amberBg: dark ? '#451a03' : '#fffbeb',
    violet: '#7c3aed',
    violetBg: dark ? '#2e1065' : '#f5f3ff',
    slate: '#64748b',
    slateBg: dark ? '#1e293b' : '#f1f5f9',
  };

  const W = 1400;
  const H = 820;

  const hover = (info: HoverInfo | null) => {
    if (onHover) onHover(info);
  };

  // Compute representative server pods (max 4 visual pods so topology stays super crisp)
  const podCount = Math.min(4, Math.max(1, compute.totalGpuServers <= 4 ? compute.totalGpuServers : 4));
  const serversPerPodBase = Math.floor(compute.totalGpuServers / podCount);
  const remainder = compute.totalGpuServers % podCount;
  const pods = Array.from({ length: podCount }, (_, idx) => {
    const count = serversPerPodBase + (idx < remainder ? 1 : 0);
    return {
      id: idx,
      title: podCount === compute.totalGpuServers ? `算力节点 #${idx + 1}` : `算力 Pod #${idx + 1}`,
      count,
      gpus: count * compute.server.gpuCount,
    };
  });

  // Pod geometry (Left zone: x=56..886)
  const podZoneX = 56;
  const podZoneW = 830;
  const podGap = 18;
  const podW = (podZoneW - podGap * (podCount - 1)) / podCount;
  const podY = 534;
  const podH = 122;

  // Spine & Leaf positions for Compute RDMA plane
  const hasSpine = network.computePlane.enabled && network.computePlane.spineCount > 0;
  const spineVisualCount = hasSpine ? Math.min(4, network.computePlane.spineCount) : 0;
  const leafVisualCount = network.computePlane.enabled ? Math.min(4, Math.max(1, network.computePlane.leafCount)) : 0;

  const leafY = 340;
  const leafH = 88;
  const spineY = 152;
  const spineH = 84;

  const leafXs = Array.from({ length: leafVisualCount }, (_, i) => {
    const w = 172;
    const totalW = leafVisualCount * w + (leafVisualCount - 1) * 28;
    return podZoneX + (podZoneW - totalW) / 2 + i * (w + 28);
  });

  const spineXs = Array.from({ length: spineVisualCount }, (_, i) => {
    const w = 176;
    const totalW = spineVisualCount * w + (spineVisualCount - 1) * 32;
    return podZoneX + (podZoneW - totalW) / 2 + i * (w + 32);
  });

  // Right zone geometry (x=920..1364)
  const stX = 936;
  const stW = 194;
  const bizX = 1150;
  const bizW = 200;

  const fwX = 936;
  const fwY = 180;
  const fwW = 194;
  const fwH = 92;

  const gwX = 1150;
  const gwY = 180;
  const gwW = 200;
  const gwH = 92;

  const ctrlX = 1150;
  const ctrlY = 486;
  const ctrlW = 200;
  const ctrlH = 62;

  const bstX = 1150;
  const bstY = 558;
  const bstW = 96;
  const bstH = 60;

  const nmsX = 1254;
  const nmsY = 558;
  const nmsW = 96;
  const nmsH = 60;

  const oobBarX = 936;
  const oobBarY = 636;
  const oobBarW = 414;
  const oobBarH = 38;

  const boundaryBadge =
    sec.boundaryMode === 'air_gapped'
      ? '离线权重光闸摆渡 · 物理气隙专网'
      : sec.boundaryMode === 'dmz_hybrid'
      ? '公网 API / 外部客户  ⇄  企业内网应用'
      : '企业内网园区核心 / 研发平台接入';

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
        <filter id="net-glow" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="2.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <marker id="net-arr-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={c.emerald} />
        </marker>
        <marker id="net-arr-rose" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={c.rose} />
        </marker>
      </defs>
      <rect width={W} height={H} fill={c.bg} />

      {/* Header */}
      <rect x={0} y={0} width={W} height={80} fill={c.headerBg} />
      <rect x={0} y={77} width={W} height={3} fill="#0891b2" />
      <text x={40} y={34} fill="#ffffff" fontSize="21" fontWeight="700">
        多平面安全组网拓扑图（含 DMZ / Token 网关 / 堡垒机 / 网管）
      </text>
      <text x={40} y={58} fill="#94a3b8" fontSize="13">
        {truncateText(input.customerName, 20)} · {sec.boundaryLabel} · {network.computePlane.fabricLabel}
      </text>

      {/* Summary pills top-right */}
      <g transform="translate(880, 18)">
        <rect x={0} y={0} width={150} height={44} rx={8} fill="#1e293b" stroke="#334155" />
        <text x={14} y={17} fill="#94a3b8" fontSize="10">交换机总数</text>
        <text x={14} y={35} fill="#ffffff" fontSize="14.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {network.totalSwitches} 台
        </text>
        <rect x={162} y={0} width={150} height={44} rx={8} fill="#1e293b" stroke="#334155" />
        <text x={176} y={17} fill="#94a3b8" fontSize="10">光模块 (含5%备件)</text>
        <text x={176} y={35} fill="#38bdf8" fontSize="14.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {network.totalTransceivers} 只
        </text>
        <rect x={324} y={0} width={156} height={44} rx={8} fill="#1e293b" stroke="#334155" />
        <text x={338} y={17} fill="#94a3b8" fontSize="10">安全与网关设备</text>
        <text x={338} y={35} fill="#fb7185" fontSize="14" fontWeight="700" style={{ fontFamily: MONO }}>
          {sec.tokenGatewayCount + sec.firewallCount + sec.bastionCount + sec.nmsNodeCount + sec.airGapGateCount} 台/套
        </text>
      </g>

      {/* Zone backgrounds */}
      <rect x={36} y={102} width={870} height={602} rx={12} fill={c.panel} stroke={c.border} strokeDasharray="5 4" />
      <text x={54} y={126} fill={c.blue} fontSize="12" fontWeight="700">
        内网算力核心区 (Compute RDMA Fabric · 严禁直连公网) · {network.computePlane.totalBisectionTbps} Tbps
      </text>

      <rect x={920} y={102} width={444} height={602} rx={12} fill={c.panel} stroke={c.border} strokeDasharray="5 4" />
      <text x={936} y={126} fill={c.rose} fontSize="12" fontWeight="700">
        安全边界 DMZ / 存储接入 / 运维管控区
      </text>

      {/* Security DMZ Inner dashed box */}
      <rect
        x={928}
        y={136}
        width={428}
        height={146}
        rx={10}
        fill={dark ? 'rgba(225,29,72,0.06)' : 'rgba(255,241,242,0.65)'}
        stroke={c.rose}
        strokeOpacity={visiblePlanes.security ? 0.5 : 0.18}
        strokeDasharray="4 3"
      />

      {/* Legend Bar above bottom */}
      <g transform="translate(46, 720)">
        {[
          { x: 0, color: c.blue, label: `计算 RDMA (${network.computePlane.fabricLabel})`, on: visiblePlanes.compute },
          { x: 280, color: c.indigo, label: `高速存储 (100G)`, on: visiblePlanes.storage },
          { x: 455, color: c.emerald, label: `业务管理 (25G/100G)`, on: visiblePlanes.business },
          { x: 660, color: c.rose, label: `安全边界与运维 (FW/网关/堡垒机)`, on: visiblePlanes.security },
          { x: 965, color: c.slate, label: `带外 OOB (1G BMC/IPMI)`, on: visiblePlanes.oob },
        ].map((item, i) => (
          <g key={i} opacity={item.on ? 1 : 0.32}>
            <line x1={item.x} y1={10} x2={item.x + 26} y2={10} stroke={item.color} strokeWidth="3.5" strokeLinecap="round" />
            <text x={item.x + 33} y={14} fill={c.textSub} fontSize="11">{item.label}</text>
          </g>
        ))}
      </g>

      {/* === 1. COMPUTE RDMA LINKS === */}
      {visiblePlanes.compute && network.computePlane.enabled && (
        <g>
          {spineXs.map((sx, si) =>
            leafXs.map((lx, li) => (
              <line
                key={`sl-${si}-${li}`}
                x1={sx + 88}
                y1={spineY + spineH}
                x2={lx + 86}
                y2={leafY}
                stroke={c.blue}
                strokeWidth="1.8"
                strokeOpacity={dark ? 0.55 : 0.38}
              />
            ))
          )}
          {leafXs.map((lx, li) =>
            pods.map((_pod, pi) => {
              const px = podZoneX + pi * (podW + podGap) + podW / 2;
              return (
                <path
                  key={`lp-${li}-${pi}`}
                  d={`M ${lx + 86} ${leafY + leafH} C ${lx + 86} ${leafY + leafH + 54}, ${px} ${podY - 54}, ${px} ${podY}`}
                  fill="none"
                  stroke={c.blue}
                  strokeWidth="1.9"
                  strokeOpacity={dark ? 0.55 : 0.42}
                />
              );
            })
          )}
        </g>
      )}

      {/* === 2. CROSS-PLANE LINKS === */}
      {visiblePlanes.storage && network.storagePlane.enabled && (
        <g>
          <line x1={stX + stW / 2} y1={leafY + leafH} x2={stX + stW / 2} y2={524} stroke={c.indigo} strokeWidth="2.6" />
          <path
            d={`M ${stX} ${leafY + leafH - 22} L 906 ${leafY + leafH - 22} L 906 ${podY - 30} L ${podZoneX + podW / 2} ${podY - 30}`}
            fill="none"
            stroke={c.indigo}
            strokeWidth="2"
            strokeDasharray="6 4"
            strokeOpacity={0.75}
          />
          {pods.map((_, pi) => {
            const px = podZoneX + pi * (podW + podGap) + podW / 2 - 26;
            return (
              <line key={`stb-${pi}`} x1={px} y1={podY - 30} x2={px} y2={podY} stroke={c.indigo} strokeWidth="1.8" strokeDasharray="4 3" />
            );
          })}
        </g>
      )}

      {visiblePlanes.business && (
        <g>
          {/* Biz Leaf -> K8s Control Node */}
          <line x1={bizX + bizW / 2} y1={leafY + leafH} x2={bizX + bizW / 2} y2={ctrlY} stroke={c.emerald} strokeWidth="2.6" />
          {/* Horizontal bus to Compute Pods */}
          <path
            d={`M ${bizX} ${leafY + leafH - 12} L 912 ${leafY + leafH - 12} L 912 ${podY - 14} L ${podZoneX + podW / 2 + 26} ${podY - 14}`}
            fill="none"
            stroke={c.emerald}
            strokeWidth="1.8"
            strokeOpacity={0.7}
          />
          {pods.map((_, pi) => {
            const px = podZoneX + pi * (podW + podGap) + podW / 2 + 26;
            return <line key={`bb-${pi}`} x1={px} y1={podY - 14} x2={px} y2={podY} stroke={c.emerald} strokeWidth="1.8" />;
          })}
        </g>
      )}

      {/* Security DMZ Links: FW -> Token GW -> Biz Leaf */}
      {visiblePlanes.security && (
        <g>
          <line x1={fwX + fwW} y1={fwY + fwH / 2} x2={gwX - 2} y2={gwY + gwH / 2} stroke={c.rose} strokeWidth="2.2" markerEnd="url(#net-arr-rose)" />
          <line x1={gwX + gwW / 2} y1={gwY + gwH} x2={bizX + bizW / 2} y2={leafY - 2} stroke={c.emerald} strokeWidth="2.6" markerEnd="url(#net-arr-green)" />
        </g>
      )}

      {/* Dedicated OOB Bus linking Bastion + NMS <-> OOB Switch <-> Compute Pods BMC */}
      {visiblePlanes.oob && network.oobPlane.enabled && (
        <g>
          <line x1={bstX + bstW / 2} y1={bstY + bstH} x2={bstX + bstW / 2} y2={oobBarY} stroke={c.slate} strokeWidth="2" strokeDasharray="3 3" />
          <line x1={nmsX + nmsW / 2} y1={nmsY + nmsH} x2={nmsX + nmsW / 2} y2={oobBarY} stroke={c.slate} strokeWidth="2" strokeDasharray="3 3" />
          <line x1={stX + stW / 2} y1={620} x2={stX + stW / 2} y2={oobBarY} stroke={c.slate} strokeWidth="2" strokeDasharray="3 3" />
          <path
            d={`M ${oobBarX} ${oobBarY + 19} L ${podZoneX + podW / 2} ${oobBarY + 19} L ${podZoneX + podW / 2} ${podY + podH}`}
            fill="none"
            stroke={c.slate}
            strokeWidth="1.8"
            strokeDasharray="4 4"
          />
          {pods.map((_, pi) => {
            const px = podZoneX + pi * (podW + podGap) + podW / 2;
            return (
              <line key={`oob-p-${pi}`} x1={px} y1={oobBarY + 19} x2={px} y2={podY + podH} stroke={c.slate} strokeWidth="1.6" strokeDasharray="3 3" />
            );
          })}
        </g>
      )}

      {/* === COMPUTE SPINE & LEAF === */}
      {visiblePlanes.compute && hasSpine && (
        <g>
          {spineXs.map((sx, idx) => (
            <g
              key={idx}
              transform={`translate(${sx}, ${spineY})`}
              onMouseEnter={() =>
                hover({
                  title: '计算面 Spine 核心交换机',
                  badge: `共 ${network.computePlane.spineCount} 台`,
                  badgeColor: c.blue,
                  lines: [
                    { label: '规格', value: network.computePlane.spineSwitch?.name ?? '-' },
                    { label: '拓扑', value: network.computePlane.topologyLabel },
                    { label: '收敛比', value: network.computePlane.oversubscriptionLabel },
                  ],
                  note: network.computePlane.spineSwitch?.referenceModel,
                })
              }
              onMouseLeave={() => hover(null)}
              style={{ cursor: 'pointer' }}
            >
              <rect width={176} height={spineH} rx={8} fill={c.card} stroke={c.blue} strokeWidth="1.8" />
              <rect width={176} height={6} rx={3} fill={c.blue} />
              <text x={88} y={30} textAnchor="middle" fill={c.blue} fontSize="11" fontWeight="700">
                RDMA SPINE #{idx + 1}
              </text>
              <text x={88} y={50} textAnchor="middle" fill={c.text} fontSize="12" fontWeight="600" style={{ fontFamily: MONO }}>
                {network.computePlane.spineSwitch?.portCount}×{network.computePlane.spineSwitch?.portSpeedGbps}G
              </text>
              <text x={88} y={69} textAnchor="middle" fill={c.textSub} fontSize="10.5">
                {network.computePlane.spineCount > 4 && idx === 3
                  ? `…共 ${network.computePlane.spineCount} 台`
                  : input.rdmaFabric.startsWith('IB')
                  ? 'InfiniBand NDR'
                  : 'RoCEv2 无损'}
              </text>
            </g>
          ))}
        </g>
      )}

      {visiblePlanes.compute && network.computePlane.enabled && !hasSpine && (
        <g transform="translate(300, 180)">
          <rect width={340} height={46} rx={23} fill={c.blueBg} stroke={c.blue} strokeDasharray="4 3" />
          <text x={170} y={28} textAnchor="middle" fill={c.blue} fontSize="12" fontWeight="600">
            单层 Leaf 无 Spine 架构 · 低时延精简组网
          </text>
        </g>
      )}

      {visiblePlanes.compute && network.computePlane.enabled ? (
        <g>
          {leafXs.map((lx, idx) => {
            const label =
              network.computePlane.railsPerNode > 1
                ? idx === leafVisualCount - 1 && network.computePlane.leafCount > 4
                  ? `RAIL … (${network.computePlane.leafCount}台)`
                  : `LEAF RAIL #${idx + 1}`
                : `RDMA LEAF #${idx + 1}`;
            return (
              <g
                key={idx}
                transform={`translate(${lx}, ${leafY})`}
                onMouseEnter={() =>
                  hover({
                    title: '计算面 Leaf / Rail 接入交换机',
                    badge: `共 ${network.computePlane.leafCount} 台`,
                    badgeColor: c.blue,
                    lines: [
                      { label: '规格', value: network.computePlane.leafSwitch?.name ?? '-' },
                      { label: '总接入端口', value: `${network.computePlane.totalHostPorts} 口` },
                      { label: '光模块估算', value: `${network.computePlane.transceiverCount} 只` },
                    ],
                    note: network.computePlane.note,
                  })
                }
                onMouseLeave={() => hover(null)}
                style={{ cursor: 'pointer' }}
              >
                <rect width={172} height={leafH} rx={8} fill={c.blueBg} stroke={c.blue} strokeWidth="1.6" />
                <text x={86} y={28} textAnchor="middle" fill={c.blue} fontSize="11.5" fontWeight="700">{label}</text>
                <text x={86} y={48} textAnchor="middle" fill={c.text} fontSize="12.5" fontWeight="700" style={{ fontFamily: MONO }}>
                  {network.computePlane.leafSwitch?.portCount}×{network.computePlane.leafSwitch?.portSpeedGbps}G
                </text>
                <text x={86} y={68} textAnchor="middle" fill={c.textSub} fontSize="10.5">
                  {network.computePlane.leafSwitch?.fabric} · 线速转发
                </text>
              </g>
            );
          })}
          {network.computePlane.leafCount > 4 && (
            <g>
              <rect x={podZoneX + podZoneW / 2 - 120} y={leafY + leafH + 14} width={240} height={22} rx={11} fill={c.card} stroke={c.blue} />
              <text x={podZoneX + podZoneW / 2} y={leafY + leafH + 29} textAnchor="middle" fill={c.blue} fontSize="10.5" fontWeight="600">
                拓扑简化展示 · 实际共 {network.computePlane.leafCount} 台 Leaf
              </text>
            </g>
          )}
        </g>
      ) : !network.computePlane.enabled ? (
        <g transform="translate(220, 326)">
          <rect width={500} height={92} rx={12} fill={c.card} stroke={c.borderStrong} strokeDasharray="6 4" />
          <text x={250} y={40} textAnchor="middle" fill={c.text} fontSize="14" fontWeight="700">
            未配置跨机 RDMA 计算交换机
          </text>
          <text x={250} y={64} textAnchor="middle" fill={c.textSub} fontSize="12">
            当前采用：{network.computePlane.topologyLabel}（{compute.server.interconnect}）
          </text>
        </g>
      ) : null}

      {/* === RIGHT ZONE TOP: EXTERNAL SOURCE + NGFW FIREWALL + DMZ TOKEN GATEWAY === */}
      <g opacity={visiblePlanes.security ? 1 : 0.25}>
        <rect x={936} y={144} width={414} height={26} rx={13} fill={dark ? '#0f172a' : '#ffffff'} stroke={c.rose} strokeOpacity="0.6" />
        <text x={1143} y={161} textAnchor="middle" fill={c.rose} fontSize="10.5" fontWeight="700">
          {boundaryBadge}
        </text>

        {/* Perimeter Firewall NGFW/WAF */}
        <g
          transform={`translate(${fwX}, ${fwY})`}
          onMouseEnter={() =>
            hover({
              title: '边界下一代防火墙 NGFW / WAF',
              badge: sec.firewallCount > 0 ? `${sec.firewallCount} 台 HA` : '未启用',
              badgeColor: c.rose,
              lines: [
                { label: '边界模式', value: sec.boundaryLabel },
                { label: '单向光闸/网闸', value: sec.airGapGateCount > 0 ? `${sec.airGapGateCount} 套 (气隙摆渡)` : '无需' },
                { label: '防护能力', value: 'IPS / 防 DDoS / API WAF / DMZ 隔离' },
              ],
              note: sec.summaryNote,
            })
          }
          onMouseLeave={() => hover(null)}
          style={{ cursor: 'pointer' }}
        >
          <rect
            width={fwW}
            height={fwH}
            rx={8}
            fill={sec.firewallCount > 0 ? c.roseBg : c.card}
            stroke={c.rose}
            strokeWidth={sec.firewallCount > 0 ? 1.8 : 1.2}
            strokeDasharray={sec.firewallCount > 0 ? undefined : '4 3'}
          />
          <rect width={fwW} height={5} rx={2.5} fill={c.rose} />
          <text x={fwW / 2} y={28} textAnchor="middle" fill={c.rose} fontSize="11" fontWeight="700">
            {sec.firewallCount > 0 ? `NGFW / WAF ×${sec.firewallCount}` : '边界防火墙（未启用）'}
          </text>
          <text x={fwW / 2} y={49} textAnchor="middle" fill={c.text} fontSize="11" fontWeight="600">
            {sec.airGapGateCount > 0 ? '双层防护 + 单向光闸' : '内外网 DMZ 边界隔离'}
          </text>
          <text x={fwW / 2} y={70} textAnchor="middle" fill={c.textSub} fontSize="9.5">
            {sec.firewallCount >= 2 ? '双机热备 · API WAF' : sec.firewallCount === 1 ? '单机防护' : '内网直通（注意风险）'}
          </text>
        </g>

        {/* DMZ Token Gateway Cluster */}
        <g
          transform={`translate(${gwX}, ${gwY})`}
          onMouseEnter={() =>
            hover({
              title: 'AI Token 网关集群 (DMZ)',
              badge: sec.tokenGatewayCount > 0 ? `${sec.tokenGatewayCount} 台独立节点` : '复用控制节点',
              badgeColor: c.emerald,
              lines: [
                { label: '核心职能', value: '鉴权 / 限流 / Token 计量 / 护栏' },
                { label: '接入协议', value: 'OpenAI / Anthropic 兼容 API' },
                { label: '高可用', value: sec.tokenGatewayCount >= 2 ? 'Envoy / Higress 双机 HA' : '随管理节点部署' },
              ],
            })
          }
          onMouseLeave={() => hover(null)}
          style={{ cursor: 'pointer' }}
        >
          <rect
            width={gwW}
            height={gwH}
            rx={8}
            fill={sec.tokenGatewayCount > 0 ? c.emeraldBg : c.card}
            stroke={c.emerald}
            strokeWidth={sec.tokenGatewayCount > 0 ? 1.8 : 1.2}
            strokeDasharray={sec.tokenGatewayCount > 0 ? undefined : '4 3'}
          />
          <rect width={gwW} height={5} rx={2.5} fill={c.emerald} />
          <text x={gwW / 2} y={28} textAnchor="middle" fill={c.emerald} fontSize="11" fontWeight="700">
            {sec.tokenGatewayCount > 0 ? `Token 网关 ×${sec.tokenGatewayCount}` : 'Token 网关（复用）'}
          </text>
          <text x={gwW / 2} y={49} textAnchor="middle" fill={c.text} fontSize="11" fontWeight="600">
            AI Gateway · TLS 卸载
          </text>
          <text x={gwW / 2} y={70} textAnchor="middle" fill={c.textSub} fontSize="9.5">
            鉴权 · 限流 · 计量 · 多模型路由
          </text>
        </g>
      </g>

      {/* === RIGHT ZONE MID: STORAGE LEAF & BIZ LEAF === */}
      <g
        transform={`translate(${stX}, ${leafY})`}
        opacity={visiblePlanes.storage ? 1 : 0.25}
        onMouseEnter={() =>
          hover({
            title: '高速存储面交换机',
            badge: network.storagePlane.enabled ? `${network.storagePlane.leafCount} 台` : '复用',
            badgeColor: c.indigo,
            lines: [
              { label: '规格', value: network.storagePlane.leafSwitch?.name ?? '复用业务平面' },
              { label: '端口数', value: `${network.storagePlane.totalHostPorts} 口` },
              { label: '拓扑', value: network.storagePlane.topologyLabel },
            ],
            note: network.storagePlane.note,
          })
        }
        onMouseLeave={() => hover(null)}
        style={{ cursor: 'pointer' }}
      >
        <rect width={stW} height={leafH} rx={8} fill={c.indigoBg} stroke={c.indigo} strokeWidth="1.6" />
        <text x={stW / 2} y={27} textAnchor="middle" fill={c.indigo} fontSize="11.5" fontWeight="700">
          {network.storagePlane.enabled ? `存储 Leaf ×${network.storagePlane.leafCount}` : '存储逻辑隔离'}
        </text>
        <text x={stW / 2} y={48} textAnchor="middle" fill={c.text} fontSize="12" fontWeight="700" style={{ fontFamily: MONO }}>
          {network.storagePlane.enabled ? '32×100G QSFP28' : 'VLAN 复用'}
        </text>
        <text x={stW / 2} y={68} textAnchor="middle" fill={c.textSub} fontSize="10">
          {network.storagePlane.enabled ? 'M-LAG 双归无损' : '未单设物理交换机'}
        </text>
      </g>

      <g
        transform={`translate(${bizX}, ${leafY})`}
        opacity={visiblePlanes.business ? 1 : 0.25}
        onMouseEnter={() =>
          hover({
            title: '业务与管理接入交换机',
            badge: `${network.businessPlane.leafCount} 台`,
            badgeColor: c.emerald,
            lines: [
              { label: '规格', value: network.businessPlane.leafSwitch?.name ?? '-' },
              { label: '接入端口', value: `${network.businessPlane.totalHostPorts} 口 (含网关/安全 +${sec.extraBizPorts})` },
              { label: '光模块', value: `${network.businessPlane.transceiverCount} 只` },
            ],
            note: network.businessPlane.note,
          })
        }
        onMouseLeave={() => hover(null)}
        style={{ cursor: 'pointer' }}
      >
        <rect width={bizW} height={leafH} rx={8} fill={c.emeraldBg} stroke={c.emerald} strokeWidth="1.6" />
        <text x={bizW / 2} y={27} textAnchor="middle" fill={c.emerald} fontSize="11.5" fontWeight="700">
          业务 Leaf ×{network.businessPlane.leafCount}
        </text>
        <text x={bizW / 2} y={48} textAnchor="middle" fill={c.text} fontSize="12" fontWeight="700" style={{ fontFamily: MONO }}>
          48×25G + 8×100G
        </text>
        <text x={bizW / 2} y={68} textAnchor="middle" fill={c.textSub} fontSize="10">
          共占 {network.businessPlane.totalHostPorts} 口 · M-LAG
        </text>
      </g>

      {/* === BOTTOM ROW: GPU PODS / STORAGE / CONTROL / BASTION / NMS / OOB === */}
      {pods.map((pod, idx) => {
        const px = podZoneX + idx * (podW + podGap);
        return (
          <g
            key={pod.id}
            transform={`translate(${px}, ${podY})`}
            onMouseEnter={() =>
              hover({
                title: pod.title,
                badge: `${pod.count} 台 · ${pod.gpus} 卡`,
                badgeColor: c.blue,
                lines: [
                  { label: '单台 RDMA 网卡', value: `${compute.server.rdmaNicCount}×${compute.server.rdmaNicSpeedGbps}G` },
                  { label: '单台存储网卡', value: `${compute.server.storageNicCount}×${compute.server.storageNicSpeedGbps}G` },
                  { label: '单台显存', value: `${compute.server.gpuCount * compute.server.vramPerGpuGB} GB` },
                ],
                note: compute.server.name,
              })
            }
            onMouseLeave={() => hover(null)}
            style={{ cursor: 'pointer' }}
          >
            <rect width={podW} height={podH} rx={9} fill={c.card} stroke={c.borderStrong} strokeWidth="1.5" />
            <rect width={podW} height={26} rx={9} fill={dark ? '#1e3a8a' : '#dbeafe'} />
            <rect y={16} width={podW} height={10} fill={dark ? '#1e3a8a' : '#dbeafe'} />
            <text x={podW / 2} y={18} textAnchor="middle" fill={dark ? '#e0f2fe' : '#1e3a8a'} fontSize="11" fontWeight="700">
              {pod.title} ({pod.count}台)
            </text>
            <text x={podW / 2} y={51} textAnchor="middle" fill={c.text} fontSize="14.5" fontWeight="700" style={{ fontFamily: MONO }}>
              {pod.gpus} 卡
            </text>
            <text x={podW / 2} y={70} textAnchor="middle" fill={c.textSub} fontSize="10.2">
              {compute.server.gpuModel}
            </text>
            <rect x={12} y={84} width={podW - 24} height={24} rx={5} fill={c.panel} stroke={c.border} />
            <text x={podW / 2} y={100} textAnchor="middle" fill={c.textSub} fontSize="9.2" style={{ fontFamily: MONO }}>
              {compute.server.rdmaNicCount}×{compute.server.rdmaNicSpeedGbps}G · {compute.server.storageNicCount}×{compute.server.storageNicSpeedGbps}G · BMC
            </text>
          </g>
        );
      })}

      {/* Storage Nodes Box */}
      <g transform={`translate(${stX}, 524)`}>
        <rect width={stW} height={96} rx={9} fill={c.card} stroke={c.indigo} strokeWidth="1.5" />
        <rect width={stW} height={24} rx={9} fill={c.indigoBg} />
        <rect y={14} width={stW} height={10} fill={c.indigoBg} />
        <text x={stW / 2} y={16} textAnchor="middle" fill={c.indigo} fontSize="11" fontWeight="700">
          存储集群节点
        </text>
        <text x={stW / 2} y={48} textAnchor="middle" fill={c.text} fontSize="13.5" fontWeight="700" style={{ fontFamily: MONO }}>
          {storage.parallelNodes} 并行 + {storage.archiveNodes} 归档
        </text>
        <text x={stW / 2} y={68} textAnchor="middle" fill={c.textSub} fontSize="10">
          可用 {storage.totalUsableTB} TB · 读 {storage.aggregateReadGBps} GB/s
        </text>
        <text x={stW / 2} y={85} textAnchor="middle" fill={c.indigo} fontSize="9.5" style={{ fontFamily: MONO }}>
          双 100G + BMC 带外
        </text>
      </g>

      {/* K8s Control Node */}
      <g transform={`translate(${ctrlX}, ${ctrlY})`}>
        <rect width={ctrlW} height={ctrlH} rx={8} fill={c.card} stroke={c.emerald} strokeWidth="1.5" />
        <text x={ctrlW / 2} y={24} textAnchor="middle" fill={c.emerald} fontSize="11" fontWeight="700">
          K8s 调度控制节点 ×{compute.mgmtServerCount}
        </text>
        <text x={ctrlW / 2} y={44} textAnchor="middle" fill={c.textSub} fontSize="9.5">
          Volcano 算力调度 · 租户/配额管理
        </text>
      </g>

      {/* Bastion Host */}
      <g
        transform={`translate(${bstX}, ${bstY})`}
        opacity={visiblePlanes.security ? 1 : 0.25}
        onMouseEnter={() =>
          hover({
            title: '运维安全审计堡垒机 (Bastion)',
            badge: sec.bastionCount > 0 ? `${sec.bastionCount} 台` : '未启用',
            badgeColor: c.amber,
            lines: [
              { label: '接入范围', value: 'SSH / RDP / 交换机 CLI / BMC' },
              { label: '安全机制', value: 'MFA 双因子 + 全程录屏审计' },
              { label: '合规要求', value: '等保 2.0 运维审计核心项' },
            ],
          })
        }
        onMouseLeave={() => hover(null)}
        style={{ cursor: 'pointer' }}
      >
        <rect
          width={bstW}
          height={bstH}
          rx={7}
          fill={sec.bastionCount > 0 ? c.amberBg : c.card}
          stroke={c.amber}
          strokeWidth="1.4"
          strokeDasharray={sec.bastionCount > 0 ? undefined : '3 3'}
        />
        <text x={bstW / 2} y={22} textAnchor="middle" fill={c.amber} fontSize="10" fontWeight="700">
          堡垒机 {sec.bastionCount > 0 ? `×${sec.bastionCount}` : '(关)'}
        </text>
        <text x={bstW / 2} y={38} textAnchor="middle" fill={c.text} fontSize="9">
          MFA · 录屏审计
        </text>
        <text x={bstW / 2} y={51} textAnchor="middle" fill={c.textSub} fontSize="8.5">
          等保 2.0 必选
        </text>
      </g>

      {/* NMS / UFM Node */}
      <g
        transform={`translate(${nmsX}, ${nmsY})`}
        opacity={visiblePlanes.security ? 1 : 0.25}
        onMouseEnter={() =>
          hover({
            title: '网络管理与监控节点 (NMS / UFM)',
            badge: sec.nmsNodeCount > 0 ? `${sec.nmsNodeCount} 台` : '未启用',
            badgeColor: c.violet,
            lines: [
              { label: '无损网管', value: input.rdmaFabric.startsWith('IB') ? 'NVIDIA UFM 子网管理' : 'RoCE PFC/ECN 遥测' },
              { label: '运维监控', value: 'Prometheus + Grafana + 告警' },
              { label: '带外巡检', value: '光模块功率 / 端口错包 / 备份' },
            ],
          })
        }
        onMouseLeave={() => hover(null)}
        style={{ cursor: 'pointer' }}
      >
        <rect
          width={nmsW}
          height={nmsH}
          rx={7}
          fill={sec.nmsNodeCount > 0 ? c.violetBg : c.card}
          stroke={c.violet}
          strokeWidth="1.4"
          strokeDasharray={sec.nmsNodeCount > 0 ? undefined : '3 3'}
        />
        <text x={nmsW / 2} y={22} textAnchor="middle" fill={c.violet} fontSize="10" fontWeight="700">
          网管 {sec.nmsNodeCount > 0 ? `×${sec.nmsNodeCount}` : '(关)'}
        </text>
        <text x={nmsW / 2} y={38} textAnchor="middle" fill={c.text} fontSize="9">
          NMS / UFM
        </text>
        <text x={nmsW / 2} y={51} textAnchor="middle" fill={c.textSub} fontSize="8.5">
          Telemetry 遥测
        </text>
      </g>

      {/* Dedicated OOB Switch Bus Bar */}
      {visiblePlanes.oob && (
        <g
          transform={`translate(${oobBarX}, ${oobBarY})`}
          onMouseEnter={() =>
            hover({
              title: '带外管理专网交换机 (OOB)',
              badge: network.oobPlane.enabled ? `${network.oobPlane.leafCount} 台` : '未启用',
              badgeColor: c.slate,
              lines: [
                { label: '规格', value: '48×1G 千兆电口 BMC/IPMI 专网' },
                { label: '总接入端口', value: `${network.oobPlane.totalHostPorts} 口 (含安全设备 +${sec.extraOobPorts})` },
                { label: '隔离方式', value: '与业务/计算面完全物理隔离' },
              ],
            })
          }
          onMouseLeave={() => hover(null)}
          style={{ cursor: 'pointer' }}
        >
          <rect width={oobBarW} height={oobBarH} rx={8} fill={c.slateBg} stroke={c.slate} strokeWidth="1.5" />
          <text x={oobBarW / 2} y={23} textAnchor="middle" fill={c.text} fontSize="10.8" fontWeight="700" style={{ fontFamily: MONO }}>
            {network.oobPlane.enabled
              ? `OOB 带外专网交换机 ×${network.oobPlane.leafCount} (48×1G · 纳管 ${network.oobPlane.totalHostPorts} 口)`
              : '未启用独立 OOB 带外专网'}
          </text>
        </g>
      )}

      {/* Footer */}
      <line x1={40} y1={H - 48} x2={W - 40} y2={H - 48} stroke={c.border} />
      <text x={40} y={H - 20} fill={c.textMuted} fontSize="11">
        {input.brandName || 'TokenFactory Solutions'} · 多平面安全组网拓扑 · 光模块/跳线含 5% 备件 · 算力节点与公网完全隔离
      </text>
      <text x={W - 40} y={H - 20} textAnchor="end" fill={c.textMuted} fontSize="11" style={{ fontFamily: MONO }}>
        Switches: {network.totalSwitches} | Optics: {network.totalTransceivers} | SecNodes: {sec.tokenGatewayCount + sec.firewallCount + sec.bastionCount + sec.nmsNodeCount}
      </text>

      {/* === Live Animated Network Plane Packets === */}
      {animateFlow && (
        <g pointerEvents="none">
          {visiblePlanes.compute && network.computePlane.enabled && leafXs.map((lx, li) => {
            const pIdx = li % pods.length;
            const px = podZoneX + pIdx * (podW + podGap) + podW / 2;
            const pathLP = `M ${lx + 86} ${leafY + leafH} C ${lx + 86} ${leafY + leafH + 54}, ${px} ${podY - 54}, ${px} ${podY}`;
            return (
              <g key={`anim-c-${li}`}>
                <circle r="4" fill="#38bdf8" filter="url(#net-glow)">
                  <animateMotion dur={`${1.6 + li * 0.25}s`} repeatCount="indefinite" path={pathLP} />
                </circle>
                {hasSpine && spineXs[li % spineXs.length] !== undefined && (
                  <circle r="3.6" fill="#60a5fa" filter="url(#net-glow)">
                    <animateMotion
                      dur={`${1.4 + li * 0.2}s`}
                      begin={`${li * 0.35}s`}
                      repeatCount="indefinite"
                      path={`M ${spineXs[li % spineXs.length] + 88} ${spineY + spineH} L ${lx + 86} ${leafY}`}
                    />
                  </circle>
                )}
              </g>
            );
          })}

          {visiblePlanes.security && (
            <>
              <circle r="4" fill="#fb7185" filter="url(#net-glow)">
                <animateMotion dur="1.4s" repeatCount="indefinite" path={`M ${fwX + fwW} ${fwY + fwH / 2} L ${gwX} ${gwY + gwH / 2}`} />
              </circle>
              <circle r="4" fill="#34d399" filter="url(#net-glow)">
                <animateMotion dur="1.3s" repeatCount="indefinite" path={`M ${gwX + gwW / 2} ${gwY + gwH} L ${bizX + bizW / 2} ${leafY}`} />
              </circle>
            </>
          )}

          {visiblePlanes.storage && network.storagePlane.enabled && (
            <circle r="4" fill="#818cf8" filter="url(#net-glow)">
              <animateMotion
                dur="2.7s"
                repeatCount="indefinite"
                path={`M ${stX} ${leafY + leafH - 22} L 906 ${leafY + leafH - 22} L 906 ${podY - 30} L ${podZoneX + podW / 2} ${podY - 30} L ${podZoneX + podW / 2} ${podY}`}
              />
            </circle>
          )}

          {visiblePlanes.business && (
            <circle r="3.8" fill="#6ee7b7" filter="url(#net-glow)">
              <animateMotion
                dur="2.6s"
                repeatCount="indefinite"
                path={`M ${bizX} ${leafY + leafH - 12} L 912 ${leafY + leafH - 12} L 912 ${podY - 14} L ${podZoneX + podW / 2 + 26} ${podY - 14} L ${podZoneX + podW / 2 + 26} ${podY}`}
              />
            </circle>
          )}

          {visiblePlanes.oob && network.oobPlane.enabled && (
            <circle r="3.2" fill="#94a3b8" filter="url(#net-glow)">
              <animateMotion
                dur="3.1s"
                repeatCount="indefinite"
                path={`M ${oobBarX} ${oobBarY + 19} L ${podZoneX + podW / 2} ${oobBarY + 19} L ${podZoneX + podW / 2} ${podY + podH}`}
              />
            </circle>
          )}
        </g>
      )}
    </svg>
  );
});
