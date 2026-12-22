import type { CalculatedSolution, ServerKeyPoint } from '../types';

export function buildServerKeyPoints(solution: CalculatedSolution): ServerKeyPoint[] {
  const { compute, input, dcInfra } = solution;
  const { server, model, precision } = compute;
  const isPcie = server.formFactor === 'PCIe';
  const isLiquid = server.cooling === 'liquid';
  const totalVram = server.gpuCount * server.vramPerGpuGB;
  const pcieGen = server.pcieGen ?? 5;
  const gpuTdp = server.gpuTdpW ?? Math.round((server.maxPowerKw * 1000 * 0.72) / server.gpuCount);

  return [
    {
      id: 'kp-gpu',
      index: 1,
      layerIndex: 1,
      title: 'GPU/NPU 显存与算力模组',
      shortLabel: `${server.gpuCount}× ${server.gpuModel}`,
      status:
        precision === 'FP4' && !server.supportsNativeFp4
          ? 'attention'
          : compute.vramUtilizationPct > 88
          ? 'bottleneck'
          : 'optimal',
      metricValue: `${totalVram} GB · ${server.hbmBandwidthTBps} TB/s/卡`,
      whyCritical:
        '大模型 Decode 阶段为显存带宽受限（Memory-bound），单卡显存容量决定并发 KV Cache 上限，带宽直接决定每秒吐字速度（TPOT）。',
      currentEvaluation:
        isPcie
          ? `采用 ${server.gpuCount} 张 ${server.formFactor} ${server.gpuModel}（${server.vramPerGpuGB}GB/卡），单机总显存 ${totalVram}GB。${
              server.supportsNativeFp4 ? '支持 Blackwell 原生 FP4，Prefill 算力密度翻倍。' : '建议优先采用 FP8 量化平衡精度与吞吐。'
            }`
          : `采用 ${server.gpuCount} 颗高密 ${server.gpuModel} 模组，总显存 ${totalVram}GB，HBM 带宽 ${server.hbmBandwidthTBps} TB/s/卡，非常适合 ${model.name} 高并发部署。`,
      deliveryTips: [
        '验收时务必通过 `nvidia-smi topo -m` / `npu-smi info` 核对显存型号与 ECC 纠错开启状态',
        '若启用 FP4/FP8，需确认推理引擎（SGLang/vLLM/MindIE）与驱动/CUDA/CANN 版本严格匹配',
      ],
    },
    {
      id: 'kp-interconnect',
      index: 2,
      layerIndex: 1,
      title: '卡间高速互联拓扑 (NVLink/HCCS vs PCIe)',
      shortLabel: server.hasNvlinkOrHccs ? 'NVLink / HCCS 高速域' : `PCIe ${pcieGen}.0 P2P`,
      status: server.hasNvlinkOrHccs ? 'optimal' : compute.tpDegree >= 4 ? 'bottleneck' : 'attention',
      metricValue: server.hasNvlinkOrHccs ? '600–1800 GB/s 互联' : `PCIe ${pcieGen}.0 (~${pcieGen === 5 ? 128 : 64} GB/s)`,
      whyCritical:
        '张量并行（TP）和 MoE 专家并行（EP）在每个 Token 前向传播均需高频 All-Reduce / All-to-All 同步；卡间互联带宽决定了多卡扩展效率。',
      currentEvaluation: server.hasNvlinkOrHccs
        ? `当前机型具备硬件级高速互联（${server.interconnect}），跨卡 TP${compute.tpDegree} 通信损耗极低。`
        : `当前为无 NVLink 桥 PCIe ${pcieGen}.0 架构，TP${compute.tpDegree} 同步需经过 PCIe Switch P2P 转发，预计存在 ~15-20% 通信开销。`,
      deliveryTips: server.hasNvlinkOrHccs
        ? ['确认 NVLink Bridge 或 NVSwitch 固件已升级至最新推荐版本', '确保 NCCL/HCCL 环境变量启用高速互联通道']
        : ['必须向 OEM 确认 BIOS 开启 Above 4G Decoding、Resizable BAR 并关闭 ACS 限制以打通 P2P', '优先采用 TP2/TP4 + DP 或 MoE EP 降低卡间同步频率'],
    },
    {
      id: 'kp-pcie-rdma',
      index: 3,
      layerIndex: 2,
      title: 'PCIe Switch 与 GPUDirect RDMA 网卡',
      shortLabel: `${server.rdmaNicCount}×${server.rdmaNicSpeedGbps}G RDMA`,
      status:
        compute.enablePdDisagg && server.rdmaNicSpeedGbps < 200
          ? 'bottleneck'
          : server.rdmaNicCount >= 4
          ? 'optimal'
          : 'attention',
      metricValue: `${server.rdmaNicCount}× ${server.rdmaNicSpeedGbps}G · 聚合 ${(server.rdmaNicCount * server.rdmaNicSpeedGbps) / 1000} Tbps`,
      whyCritical:
        'PD 分离与跨机 EP 并行的核心命脉。若 RDMA 网卡与 GPU 未在同一 PCIe Switch 下实现 1:1 亲和直连，流量会绕行 CPU UPI/QPI，延迟暴增。',
      currentEvaluation: `单机配置 ${server.rdmaNicCount} 张 ${server.rdmaNicSpeedGbps}G 高速 RDMA 网卡 + ${server.storageNicCount} 张 ${server.storageNicSpeedGbps}G 存储网卡，支撑跨节点 KV 传输。`,
      deliveryTips: [
        '关键核查项：要求服务器厂商提供内部 PCIe 拓扑图，确认每张 RDMA NIC 与对应 GPU 同挂一个 PCIe Switch（PIX 级亲和）',
        'RoCEv2 场景必须与交换机联合调试 PFC/ECN 无损流控参数，否则会出现严重尾延迟抖动',
      ],
    },
    {
      id: 'kp-cooling',
      index: 4,
      layerIndex: 0,
      title: isLiquid ? '液冷冷板与 CDU 分液模组' : '高静压暴力风扇与风道隔离',
      shortLabel: isLiquid ? 'DLC 冷板液冷' : `风冷 (单卡 ${gpuTdp}W)`,
      status:
        server.cooling === 'liquid' && input.coolingType === 'air'
          ? 'bottleneck'
          : gpuTdp >= 600 && input.coolingType === 'air'
          ? 'attention'
          : 'optimal',
      metricValue: `整机典型 ${server.typicalPowerKw}kW / 峰值 ${server.maxPowerKw}kW`,
      whyCritical:
        '高功率推理卡（尤其是 600W 被动散热 RTX PRO 6000 / H200 NVL 或 1000W B200）若进风温度过高或风阻过大，会触发降频保护（Thermal Throttling）。',
      currentEvaluation: isLiquid
        ? '采用全覆盖液冷冷板 + 快速接头（QD）盲插设计，PUE 可压低至 1.15–1.25，显著降低电费 OPEX。'
        : `单卡 TDP 约 ${gpuTdp}W，${gpuTdp >= 600 ? '属高密风冷临界区间，需严控机柜前后压差与冷通道封闭进风温度（≤24℃）。' : '常规 IDC 风冷精密空调可稳定支撑。'}`,
      deliveryTips: isLiquid
        ? ['核验二次侧冷媒水质、压差传感器、漏液检测绳与快换接头规格', '确认机房 CDU 备用泵 N+1 冗余与承重能力']
        : ['被动散热 PCIe 卡必须配备专配导风罩与前后 N+1 热插拔对旋风扇', '严禁混用未装盲板的空 U 位，防止热回流短循环'],
    },
    {
      id: 'kp-cpu-ram',
      index: 5,
      layerIndex: 3,
      title: '双路 CPU 与 DDR5 主机内存池',
      shortLabel: `${server.hostRamGB} GB DDR5`,
      status: input.enableKvOffload && server.hostRamGB < 1024 ? 'attention' : 'optimal',
      metricValue: `${server.hostRamGB} GB (L2 可用 ${Math.round(server.hostRamGB * 0.5)} GB)`,
      whyCritical:
        '开启 KV Cache 多级卸载（L1 HBM → L2 DRAM）后，主机内存容量与带宽直接决定 Prefix Caching 与长对话历史复用命中率；同时 CPU 负责 PCIe 通道分发与 Token 分词。',
      currentEvaluation: `单机配置 ${server.hostRamGB}GB 高速 DDR5 内存，约 ${Math.round(server.hostRamGB * 0.5)}GB 可划拨为 L2 推理缓存池。`,
      deliveryTips: [
        '内存通道务必插满（如 24 根双通道对称配置），避免单通道降带宽拖累 KV 换入速度',
        'BIOS 建议关闭 C-State 深度休眠并锁定 Performance 电源模式，降低推理调度毛刺',
      ],
    },
    {
      id: 'kp-nvme',
      index: 6,
      layerIndex: 4,
      title: '前置热插拔 NVMe 本地高速盘背板',
      shortLabel: `${server.localNvmeTB} TB NVMe`,
      status: 'optimal',
      metricValue: `${server.localNvmeTB} TB U.2 / E1.S`,
      whyCritical:
        '承载操作系统、容器镜像、本地模型权重预热缓存及临时 KV Swap，避免集群扩缩容或重启时集中抢占共享存储带宽。',
      currentEvaluation: `单机内置 ${server.localNvmeTB}TB 企业级 NVMe SSD，可完整缓存多套 70B–671B 量化模型权重。`,
      deliveryTips: [
        '推荐系统盘（2×960GB RAID1）与数据缓存盘（多盘条带或 NVMe 直通）物理分离',
        '关注 SSD 写寿命（DWPD ≥ 1），尤其在频繁 Checkpoint 或本地 KV Swap 场景',
      ],
    },
    {
      id: 'kp-psu',
      index: 7,
      layerIndex: 5,
      title: '钛金冗余电源与 12V-2x6 供电母排',
      shortLabel: server.psuSpec ?? 'N+N 钛金电源',
      status: server.maxPowerKw > input.rackPowerLimitKw * 0.5 ? 'attention' : 'optimal',
      metricValue: server.psuSpec ?? `峰值 ${server.maxPowerKw} kW 冗余`,
      whyCritical:
        'AI GPU 推理在批量 Prefill 瞬间存在毫秒级电流尖峰（Transient Spike，可达 TDP 1.5×–2×），若电源裕量或 12V-2x6 端子接触不良，极易触发整机掉电或烧口。',
      currentEvaluation: `单机峰值功耗 ${server.maxPowerKw}kW，标配 ${server.psuSpec ?? '钛金冗余电源'}，支持双路 A+B 工业母排/PDU 输入。`,
      deliveryTips: [
        '600W 级 PCIe 卡（如 RTX PRO 6000 / H200 NVL）必须使用原厂认证 12V-2x6 线缆并插到底检查卡扣',
        '双路市电 A/B 接入时确保单路故障后另一路仍能承载整机峰值功耗',
      ],
    },
    {
      id: 'kp-chassis',
      index: 8,
      layerIndex: 5,
      title: '整机 U 位密度与机柜承重/供电适配',
      shortLabel: `${server.unitHeightU}U · ${server.weightKg} kg`,
      status: server.typicalPowerKw > input.rackPowerLimitKw ? 'bottleneck' : 'optimal',
      metricValue: `${server.unitHeightU}U 高度 · 单机 ${server.weightKg} kg`,
      whyCritical:
        '决定单个 42U/48U 机柜最多可上架多少台节点、机房需要多少面积与配电容量，是方案落地勘测的核心硬约束。',
      currentEvaluation: `整机占用 ${server.unitHeightU}U、重量 ${server.weightKg}kg；按当前单柜限功率 ${input.rackPowerLimitKw}kW 计算，本方案共规划 ${dcInfra.totalRacks} 个机柜。`,
      deliveryTips: [
        '机柜深宽确认：8U/5U 高密 AI 服务器通常深达 850–1050mm，需选用 ≥1200mm 深机柜以预留后部光纤弯曲半径',
        '上架遵循重设备下置原则，使用电动液压举升机施工确保安全',
      ],
    },
  ];
}
