import type { CalculatedSolution } from '../types';

/**
 * Rebalances an array of integer percentages (any count >= 2) so they ALWAYS sum to exactly 100%
 * when item `changedIndex` is dragged to `nextValue`, enforcing an adaptive minimum floor per beam.
 */
export function rebalancePrismShares(
  shares: number[],
  changedIndex: number,
  nextValue: number,
  minShare = 5
): number[] {
  const n = shares.length;
  if (n === 0) return [];
  if (n === 1) return [100];
  if (changedIndex < 0 || changedIndex >= n) return [...shares];

  const effectiveMin = Math.max(1, Math.min(minShare, Math.floor(100 / n)));
  const maxForChanged = Math.max(effectiveMin, 100 - effectiveMin * (n - 1));
  const clampedTarget = Math.round(Math.max(effectiveMin, Math.min(maxForChanged, nextValue)));
  const remainingTarget = 100 - clampedTarget;

  const otherIndices: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (i !== changedIndex) otherIndices.push(i);
  }

  const otherCurrentSum = otherIndices.reduce((s, idx) => s + Math.max(effectiveMin, shares[idx]), 0);
  const result = new Array<number>(n).fill(effectiveMin);
  result[changedIndex] = clampedTarget;

  let assignedOthers = 0;
  for (let k = 0; k < otherIndices.length; k += 1) {
    const idx = otherIndices[k];
    if (k === otherIndices.length - 1) {
      result[idx] = Math.max(effectiveMin, remainingTarget - assignedOthers);
    } else {
      const proportion =
        otherCurrentSum > 0
          ? Math.max(effectiveMin, shares[idx]) / otherCurrentSum
          : 1 / otherIndices.length;
      const maxAllowedHere = remainingTarget - assignedOthers - effectiveMin * (otherIndices.length - 1 - k);
      const val = Math.round(Math.max(effectiveMin, Math.min(maxAllowedHere, remainingTarget * proportion)));
      result[idx] = val;
      assignedOthers += val;
    }
  }

  let diff = 100 - result.reduce((s, v) => s + v, 0);
  for (const idx of otherIndices) {
    if (diff === 0) break;
    if (diff > 0) {
      result[idx] += diff;
      diff = 0;
    } else if (result[idx] + diff >= effectiveMin) {
      result[idx] += diff;
      diff = 0;
    } else {
      const reducible = result[idx] - effectiveMin;
      result[idx] = effectiveMin;
      diff += reducible;
    }
  }

  return result;
}

export interface NormalizedRegion {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RegionZoneContext {
  zoneName: string;
  quickPrompts: string[];
  localAnswer: (question: string) => string;
}

export function resolveDiagramRegionContext(
  diagramTitle: string,
  region: NormalizedRegion,
  solution?: CalculatedSolution
): RegionZoneContext {
  const cy = region.y + region.h * 0.5;
  const cx = region.x + region.w * 0.5;
  const t = diagramTitle.toLowerCase();

  const srvName = solution?.compute.server.name ?? '主力 GPU 服务器';
  const gpuCount = solution?.compute.totalGpus ?? 32;
  const serverCount = solution?.compute.totalGpuServers ?? 4;
  const fabric = solution?.network.computePlane.fabricLabel ?? '400G RoCEv2';
  const storageBw = solution?.storage.aggregateReadGBps ?? 160;
  const storageTB = solution?.storage.totalUsableTB ?? 200;
  const racks = solution?.dcInfra.totalRacks ?? 4;
  const powerKw = solution?.dcInfra.totalItTypicalPowerKw ?? 45;
  const cooling = solution?.dcInfra.coolingType === 'liquid' ? '冷板液冷' : '精密风冷';

  let zoneName = '核心架构区域';
  let quickPrompts = [
    '该区域的瓶颈和冗余风险是什么？',
    '如果预算收紧 20%，这里如何降本？',
    '给客户汇报这一层时最核心的卖点是什么？',
  ];
  let summaryFacts = `当前集群规模 ${serverCount} 台 / ${gpuCount} 卡（${srvName}），总机柜 ${racks} 柜，典型 IT 功耗 ${powerKw} kW。`;

  if (t.includes('总体') || t.includes('view 1')) {
    if (cx > 0.78) {
      zoneName = '全栈运维 · 计量计费与可观测治理塔';
      quickPrompts = [
        'Token 计量与多租户限流如何落地？',
        'DCGM 监控告警该关注哪些核心指标？',
        '审计日志留存周期对存储的影响？',
      ];
      summaryFacts = `治理塔贯通 L01–L05，负责 API Key 配额计量、GPU 利用率与显存遥测，审计日志留存 ${solution?.input.auditRetentionDays ?? 180} 天。`;
    } else if (cy < 0.22) {
      zoneName = 'L01 · AI 接入网关与安全边界层';
      quickPrompts = [
        '为什么需要独立 Token 网关和内容安全护栏？',
        '等保三级气隙隔离与 DMZ 混合模式怎么选？',
        '这一层的双机热备如何设计？',
      ];
      summaryFacts = `安全模式：${solution?.network.security.boundaryLabel ?? '标准内网隔离'}，配置 Token 网关 ${solution?.network.security.tokenGatewayCount ?? 2} 台、防火墙 ${solution?.network.security.firewallCount ?? 2} 台。`;
    } else if (cy < 0.42) {
      zoneName = 'L02 · 智能调度编排与推理引擎层';
      quickPrompts = [
        'PD 分离和 Prefix Cache 能带来多少吞吐提升？',
        'vLLM / SGLang 引擎在当前模型上如何选型？',
        '多模型混部时如何避免显存互相挤占？',
      ];
      summaryFacts = `调度平台：${solution?.compute.orchestrator.name ?? 'Kubernetes + 智能调度'}，推荐引擎：${solution?.compute.recommendedEngine ?? 'vLLM / SGLang'}，最大显存并发 ${solution?.compute.maxConcurrencyByVram ?? 64} 路。`;
    } else if (cy < 0.64) {
      zoneName = 'L03 · AI 算力底座与推理集群核心';
      quickPrompts = [
        '如果改用 FP4/INT8 量化，能省下几台服务器？',
        '为什么选择这款 GPU 节点而不是消费级卡？',
        '当前显存和并发余量是否足以应对 2 倍峰值？',
      ];
      summaryFacts = `算力池共 ${serverCount} 台 ${srvName}（${gpuCount} 卡 · ${solution?.compute.totalVramGB ?? 2048} GB 显存），${solution?.compute.enablePdDisagg ? `启用 PD 分离 (${solution.compute.prefillServers}P/${solution.compute.decodeServers}D)` : `统一并行池 (${solution?.compute.parallelismLabel ?? 'TP8'})`}。`;
    } else if (cy < 0.82) {
      zoneName = 'L04 · 多平面高速 RDMA 网络层';
      quickPrompts = [
        'RoCEv2 与 InfiniBand 在当前规模下的性价比对比？',
        '为什么计算网、存储网和带外管理必须物理隔离？',
        '光模块和线缆成本占网络总价多少？',
      ];
      summaryFacts = `计算平面采用 ${fabric}（${solution?.network.computePlane.topologyLabel ?? 'Spine-Leaf'}），共 ${solution?.network.totalSwitches ?? 6} 台交换机、${solution?.network.totalTransceivers ?? 128} 只光模块。`;
    } else {
      zoneName = 'L05 · 分级存储与机房物理底座';
      quickPrompts = [
        '模型权重冷启动时间如何压到 10 秒以内？',
        '单柜功率密度和制冷方式是否匹配普通机房？',
        '全闪存储和归档存储的配比是否合理？',
      ];
      summaryFacts = `L3 全闪并行存储 ${storageTB} TB（聚合读 ${storageBw} GB/s），冷启动约 ${solution?.storage.modelColdStartSec ?? 12}s；机房共 ${racks} 柜，采用 ${cooling}。`;
    }
  } else if (t.includes('组网') || t.includes('view 2')) {
    if (cy < 0.28) {
      zoneName = '安全 DMZ 与边界防护平面';
    } else if (cy < 0.56) {
      zoneName = 'Spine 无阻塞核心交换矩阵';
    } else if (cy < 0.78) {
      zoneName = 'Rail-Optimized Leaf 接入交换层';
    } else {
      zoneName = '算力与存储物理网卡端点';
    }
    quickPrompts = [
      `${zoneName}的收敛比和无阻塞设计是否过配？`,
      '单台交换机故障时如何保证业务不断流？',
      '400G 与 200G 方案在 3 年 TCO 上差多少？',
    ];
    summaryFacts = `当前采用 ${fabric}（${solution?.network.computePlane.topologyLabel ?? 'Spine-Leaf'}，收敛比 ${solution?.network.computePlane.oversubscriptionLabel ?? '1:1'}），交换机总计 ${solution?.network.totalSwitches ?? 6} 台。`;
  } else if (t.includes('机柜') || t.includes('view 3')) {
    zoneName = cy < 0.25 ? '柜顶 ToR 交换与 PDU 配电区' : '机柜 GPU 服务器上架与散热区';
    quickPrompts = [
      '当前单柜功耗是否超出了普通机房 8kW/12kW 限制？',
      '整柜承重与冷热通道布局需要注意什么？',
      '未来扩容 1 倍需要预留多少 U 位与配电？',
    ];
    summaryFacts = `共规划 ${racks} 个机柜，IT 典型总功耗 ${powerKw} kW，采用 ${cooling}，占地约 ${solution?.dcInfra.estimatedAreaSqm ?? 18} m²。`;
  } else if (t.includes('存储') || t.includes('view 4')) {
    if (cy < 0.28) zoneName = 'L1 HBM 显存热池';
    else if (cy < 0.52) zoneName = 'L2 主机 DDR5 KV 卸载层';
    else if (cy < 0.76) zoneName = 'L3 全闪 NVMe 并行加速层';
    else zoneName = 'L4 归档与合规审计存储池';
    quickPrompts = [
      `${zoneName}在长上下文 KV Cache 复用中的作用？`,
      '聚合读带宽是否会拖慢多节点同时拉起模型？',
      '这部分存储成本如何按热温冷分级压缩？',
    ];
    summaryFacts = `存储可用容量 ${storageTB} TB，聚合读带宽 ${storageBw} GB/s，模型冷启动约 ${solution?.storage.modelColdStartSec ?? 12} 秒。`;
  } else if (t.includes('爆炸') || t.includes('解剖') || t.includes('view 5')) {
    if (cy < 0.3) zoneName = '服务器顶部散热模组（冷板/风扇墙）';
    else if (cy < 0.58) zoneName = 'GPU / NPU 核心算力基板与高速互联';
    else zoneName = '双路 CPU / RDMA 网卡 / NVMe 与冗余电源';
    quickPrompts = [
      `${zoneName}的故障率与维保备件建议？`,
      '卡间互联带宽对当前模型 TP 并行有多大影响？',
      'PCIe 亲和拓扑配不好会掉多少性能？',
    ];
    summaryFacts = `主力节点为 ${srvName}（${solution?.compute.server.gpuCount ?? 8}×${solution?.compute.server.gpuModel ?? 'GPU'} · ${solution?.compute.server.interconnect ?? '高速互联'} · ${cooling}）。`;
  }

  return {
    zoneName,
    quickPrompts,
    localAnswer: (question: string) => {
      const q = question.toLowerCase();
      if (/省|降本|预算|便宜|性价比/.test(q)) {
        return `【${zoneName} · 降本优化建议】\n1. 基线现状：${summaryFacts}\n2. 优先降本路径：若业务对首字延迟容忍度允许，可优先评估 FP4/INT8 量化或关闭部分非必需冗余平面（如将 1:1 无阻塞收敛放宽至 2:1），通常可压缩该区域 15%–28% 的 CAPEX。\n3. 演示话术：先保留核心算力卡规格与安全边界底线，将配套网络/存储分期扩容，既满足首期上线又不锁死后续升级空间。`;
      }
      if (/故障|冗余|高可用|断流|风险|瓶颈/.test(q)) {
        return `【${zoneName} · 可靠性与瓶颈诊查】\n1. 当前配置：${summaryFacts}\n2. 风险排查：建议核查单点链路与供电冗余（N+N 钛金电源 + 双 ToR 跨柜上联），并在「BOM 与诊断」页确认无红色告警项。\n3. 关键底线：推理峰值时优先保障显存安全余量 ≥ 15% 与单柜供电余量 ≥ 10%，防止突发流量触发 OOM 或机柜跳闸。`;
      }
      return `【${zoneName} · 架构要点解读】\n• 框选区域定位：${zoneName}（图幅坐标 X:${Math.round(cx * 100)}% / Y:${Math.round(cy * 100)}%）\n• 当前方案实测参数：${summaryFacts}\n• 针对您的问题「${question}」：该层是保证 Token 工厂稳定产出与低延迟的关键环节，建议在给客户讲解时结合右侧实时 KPI 与 TCO 单位成本曲线，突出「高并发稳态 + 分级解耦可扩展」的工程优势。`;
    },
  };
}

export interface RankableSolutionRow {
  id: string;
  score: number;
}

export interface RankedItemResult {
  id: string;
  rank: number;
  delta: number;
}

export function computeRankChanges(
  items: RankableSolutionRow[],
  direction: 'desc' | 'asc',
  previousOrderIds: string[]
): RankedItemResult[] {
  const prevRankMap = new Map<string, number>();
  previousOrderIds.forEach((id, idx) => prevRankMap.set(id, idx + 1));

  const sorted = [...items].sort((a, b) =>
    direction === 'desc' ? b.score - a.score : a.score - b.score
  );

  return sorted.map((it, idx) => {
    const newRank = idx + 1;
    const prevRank = prevRankMap.get(it.id);
    const delta = prevRank !== undefined ? prevRank - newRank : 0;
    return { id: it.id, rank: newRank, delta };
  });
}

export interface ArcGaugeTick {
  index: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  active: boolean;
  tone: 'ok' | 'warn' | 'danger';
}

export function computeArcGaugeTicks(
  ratio: number,
  totalTicks = 28,
  warnAt = 0.75,
  dangerAt = 0.9
): { ticks: ArcGaugeTick[]; status: 'ok' | 'warn' | 'danger'; clampedPct: number } {
  const safeRatio = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const activeCount = Math.round(safeRatio * totalTicks);
  const startDeg = -200;
  const sweepDeg = 220;
  const cx = 64;
  const cy = 62;
  const rInner = 42;
  const rOuter = 52;

  const status: 'ok' | 'warn' | 'danger' =
    safeRatio >= dangerAt ? 'danger' : safeRatio >= warnAt ? 'warn' : 'ok';

  const ticks: ArcGaugeTick[] = [];
  for (let i = 0; i < totalTicks; i += 1) {
    const t = totalTicks > 1 ? i / (totalTicks - 1) : 0;
    const deg = startDeg + t * sweepDeg;
    const rad = (deg * Math.PI) / 180;
    const tickTone: 'ok' | 'warn' | 'danger' =
      t >= dangerAt ? 'danger' : t >= warnAt ? 'warn' : 'ok';
    ticks.push({
      index: i,
      x1: Math.round((cx + rInner * Math.cos(rad)) * 100) / 100,
      y1: Math.round((cy + rInner * Math.sin(rad)) * 100) / 100,
      x2: Math.round((cx + rOuter * Math.cos(rad)) * 100) / 100,
      y2: Math.round((cy + rOuter * Math.sin(rad)) * 100) / 100,
      active: i < activeCount,
      tone: tickTone,
    });
  }

  return {
    ticks,
    status,
    clampedPct: Math.round(safeRatio * 100),
  };
}
