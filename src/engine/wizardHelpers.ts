import type { CalculatedSolution, Ecosystem, NetworkBoundaryMode, Precision, SecondaryModelEntry, SolutionInput } from '../types';
import { calculateSolution, type CatalogData } from './calculator';

export type WizardScenarioId = 'llm' | 'rag' | 'video' | 'image' | 'audio' | 'mixed';
export type WizardScaleId = 'small' | 'medium' | 'large' | 'enterprise';
export type WizardHardwareStyleId = 'nv_pcie' | 'nv_consumer' | 'nv_flagship' | 'domestic';
export type WizardReliabilityTierId = 'economy' | 'standard' | 'flagship';

export interface WizardScenarioPreset {
  id: WizardScenarioId;
  title: string;
  badge: string;
  subtitle: string;
  plainDesc: string;
  recommendedModelLabel: string;
  accent: 'blue' | 'purple' | 'pink' | 'teal' | 'amber';
  curatedModelIds: { id: string; label: string; tag: string; defaultPrecision: Precision }[];
  buildPatch: (current: SolutionInput) => Partial<SolutionInput>;
}

export interface WizardScalePreset {
  id: WizardScaleId;
  title: string;
  audience: string;
  hint: string;
  targetConcurrency: number;
  recommendedServers: number;
  dutyCycleHoursPerDay: number;
}

export interface WizardHardwareStylePreset {
  id: WizardHardwareStyleId;
  title: string;
  ecosystem: Ecosystem;
  badge: string;
  plainDesc: string;
  priceHint: string;
  pickServerId: (cooling: 'air' | 'liquid') => string;
}

export interface WizardReliabilityPreset {
  id: WizardReliabilityTierId;
  title: string;
  badge: string;
  plainDesc: string;
  buildPatch: (ecosystem: Ecosystem, isLlm: boolean) => Partial<SolutionInput>;
}

export const WIZARD_QUICK_ADD_MODELS: {
  modelId: string;
  label: string;
  role: string;
  precision: Precision;
  sharePct: number;
  targetConcurrency: number;
}[] = [
  { modelId: 'deepseek-v41-flash', label: 'DeepSeek-V4.1', role: '剧本/对话', precision: 'FP4', sharePct: 25, targetConcurrency: 128 },
  { modelId: 'minimax-h3-33b', label: 'MiniMax H3', role: '音视频生成', precision: 'FP8', sharePct: 35, targetConcurrency: 16 },
  { modelId: 'flux2-dev-32b', label: 'FLUX.2', role: '商业生图', precision: 'FP8', sharePct: 15, targetConcurrency: 16 },
  { modelId: 'cosyvoice3-15b', label: 'CosyVoice 3.0', role: '情感配音', precision: 'BF16', sharePct: 10, targetConcurrency: 64 },
];

export const WIZARD_SCENARIOS: WizardScenarioPreset[] = [
  {
    id: 'llm',
    title: '企业对话与代码助手',
    badge: '最受欢迎',
    subtitle: '智能客服 · 知识库 · 编程 Copilot',
    plainDesc: '帮企业搭建私有版 ChatGPT / 研发编程助手，数据不出内网，秒级首字响应。',
    recommendedModelLabel: 'DeepSeek-V4.1-Flash',
    accent: 'blue',
    curatedModelIds: [
      { id: 'deepseek-v41-flash', label: 'DeepSeek-V4.1-Flash', tag: '最新高性价比', defaultPrecision: 'FP4' },
      { id: 'glm-53-744b', label: 'GLM-5.3 (744B)', tag: '编程/Agent旗舰', defaultPrecision: 'FP8' },
      { id: 'qwen4-35b-a3b', label: 'Qwen4-35B-A3B', tag: '单卡轻量开源', defaultPrecision: 'FP4' },
      { id: 'kimi-k25-1t', label: 'Kimi-K2.5 (1T)', tag: '多智能体协作', defaultPrecision: 'FP8' },
    ],
    buildPatch: () => ({
      name: '企业对话与代码助手 Token 工厂',
      projectTitle: '企业对话与代码助手 AI 工厂方案',
      modelId: 'deepseek-v41-flash',
      precision: 'FP4',
      inferenceEngine: 'SGLang',
      avgPromptTokens: 4096,
      avgOutputTokens: 1024,
      cloudApiPricePerMTokens: 5.5,
      additionalModels: [],
      multiModelMode: 'dedicated_pools',
      sizingMode: 'forward',
      manualServerCount: null,
    }),
  },
  {
    id: 'rag',
    title: '企业知识库 RAG 工厂',
    badge: 'RAG 全链路',
    subtitle: '文档解析 · 向量化 · 精排 · 问答生成',
    plainDesc: '内置「DeepSeek-V4.1 + BGE-M3 向量 + BGE-Reranker 重排 + DeepSeek-OCR」四模型黄金流水线，覆盖从 PDF 入库到精准溯源问答全链路。',
    recommendedModelLabel: 'V4.1 + BGE-M3 + Rerank + OCR',
    accent: 'teal',
    curatedModelIds: [
      { id: 'deepseek-v41-flash', label: 'DeepSeek-V4.1-Flash', tag: '问答生成', defaultPrecision: 'FP4' },
      { id: 'bge-m3', label: 'BGE-M3', tag: '向量嵌入', defaultPrecision: 'BF16' },
      { id: 'bge-reranker-v2-m3', label: 'BGE-Reranker-v2-m3', tag: '检索精排', defaultPrecision: 'BF16' },
      { id: 'deepseek-ocr-3b', label: 'DeepSeek-OCR', tag: '文档解析', defaultPrecision: 'BF16' },
    ],
    buildPatch: () => {
      const extras: SecondaryModelEntry[] = [
        {
          id: 'mm-bge-m3',
          modelId: 'bge-m3',
          precision: 'BF16',
          gpuSharePct: 10,
          targetConcurrency: 256,
        },
        {
          id: 'mm-bge-rerank',
          modelId: 'bge-reranker-v2-m3',
          precision: 'BF16',
          gpuSharePct: 10,
          targetConcurrency: 256,
        },
        {
          id: 'mm-ds-ocr',
          modelId: 'deepseek-ocr-3b',
          precision: 'BF16',
          gpuSharePct: 15,
          targetConcurrency: 64,
        },
      ];
      return {
        name: '企业知识库 RAG 与文档解析工厂',
        projectTitle: '企业知识库 RAG 全链路 AI 工厂方案',
        modelId: 'deepseek-v41-flash',
        precision: 'FP4',
        inferenceEngine: 'SGLang / TEI',
        avgPromptTokens: 6144,
        avgOutputTokens: 1024,
        enablePdDisagg: true,
        enableKvOffload: true,
        multiModelMode: 'dedicated_pools',
        additionalModels: extras,
        cloudApiPricePerMTokens: 5.5,
        sizingMode: 'forward',
        manualServerCount: null,
      };
    },
  },
  {
    id: 'video',
    title: 'AI 短剧与视频生成工厂',
    badge: '海螺 3.0 音画',
    subtitle: '文生视频 · 图生视频 · 原生立体声',
    plainDesc: '批量生成 720P/1080P 带原生音效的短视频镜头，适合短剧、漫剧与广告内容团队。',
    recommendedModelLabel: 'MiniMax H3 (海螺 3.0)',
    accent: 'purple',
    curatedModelIds: [
      { id: 'minimax-h3-33b', label: 'MiniMax H3 (海螺 3.0)', tag: '音画旗舰 33B', defaultPrecision: 'FP8' },
      { id: 'wan26-14b-av', label: 'Wan2.6 万相音画', tag: '阿里开源', defaultPrecision: 'FP8' },
      { id: 'hunyuan-video-15', label: 'HunyuanVideo 1.5', tag: '轻量 8.3B', defaultPrecision: 'FP8' },
      { id: 'ltx-25-22b', label: 'LTX-2.5 (22B)', tag: '极速出片', defaultPrecision: 'FP8' },
    ],
    buildPatch: () => ({
      name: 'AI 短剧与视频生成工厂',
      projectTitle: 'AI 短剧与视频生成工厂方案（MiniMax H3）',
      modelId: 'minimax-h3-33b',
      precision: 'FP8',
      inferenceEngine: 'xDiT',
      videoResolution: '720P',
      videoDurationSec: 5,
      diffusionSteps: 30,
      enablePdDisagg: false,
      enableKvOffload: false,
      cloudApiPricePerMTokens: 1.8,
      additionalModels: [],
      multiModelMode: 'dedicated_pools',
      sizingMode: 'forward',
      manualServerCount: null,
    }),
  },
  {
    id: 'image',
    title: '电商海报与视觉出图工厂',
    badge: '4K 高并发',
    subtitle: '商品摄影 · 排版海报 · 多图一致性',
    plainDesc: '替代外拍与修图人力，支持 1K/2K/4K 商业质感批量出图与中文微字排版。',
    recommendedModelLabel: 'FLUX.2 [dev]',
    accent: 'pink',
    curatedModelIds: [
      { id: 'flux2-dev-32b', label: 'FLUX.2 [dev] (32B)', tag: '8参考图旗舰', defaultPrecision: 'FP8' },
      { id: 'qwen-image-30', label: 'Qwen-Image-3.0', tag: '文字排版/透明图', defaultPrecision: 'FP8' },
      { id: 'z-image-turbo-6b', label: 'Z-Image-Turbo (6B)', tag: '8步亚秒极速', defaultPrecision: 'FP8' },
      { id: 'hidream-i1-17b', label: 'HiDream-I1 (17B)', tag: 'MIT 商用开源', defaultPrecision: 'FP8' },
    ],
    buildPatch: () => ({
      name: '电商海报与视觉出图工厂',
      projectTitle: '电商海报与视觉出图工厂方案',
      modelId: 'flux2-dev-32b',
      precision: 'FP8',
      inferenceEngine: 'SGLang-Diffusion',
      imageResolution: '1K',
      diffusionSteps: 28,
      enablePdDisagg: false,
      enableKvOffload: false,
      cloudApiPricePerMTokens: 35,
      additionalModels: [],
      multiModelMode: 'dedicated_pools',
      sizingMode: 'forward',
      manualServerCount: null,
    }),
  },
  {
    id: 'audio',
    title: '语音克隆与有声配音中心',
    badge: '3秒复刻',
    subtitle: '情感配音 · 方言播报 · 实时客服语音',
    plainDesc: '只需 3 秒参考音频即可克隆主播音色，高并发生成广播级配音与有声书。',
    recommendedModelLabel: 'Fun-CosyVoice 3.0',
    accent: 'teal',
    curatedModelIds: [
      { id: 'cosyvoice3-15b', label: 'Fun-CosyVoice 3.0', tag: '9语言/18方言', defaultPrecision: 'BF16' },
      { id: 'indextts-25', label: 'IndexTTS-2.5', tag: '广播级高保真', defaultPrecision: 'BF16' },
      { id: 'qwen3-omni-30b', label: 'Qwen3-Omni-30B', tag: '端到端实时对话', defaultPrecision: 'FP8' },
    ],
    buildPatch: () => ({
      name: '语音克隆与有声配音中心',
      projectTitle: '语音克隆与有声配音中心方案',
      modelId: 'cosyvoice3-15b',
      precision: 'BF16',
      inferenceEngine: 'vLLM-Omni',
      enablePdDisagg: false,
      enableKvOffload: false,
      cloudApiPricePerMTokens: 6.0,
      additionalModels: [],
      multiModelMode: 'dedicated_pools',
      sizingMode: 'forward',
      manualServerCount: null,
    }),
  },
  {
    id: 'mixed',
    title: '全能 AIGC 融合工厂',
    badge: '4模型混部推荐',
    subtitle: '视频 + 剧本 + 分镜 + 配音 一站式集群',
    plainDesc: '在同一套推理集群里同时跑 4 款模型，自动按比例切分显卡池，一条流水线完成短剧全制作。',
    recommendedModelLabel: 'H3 + V4.1 + FLUX.2 + CosyVoice',
    accent: 'amber',
    curatedModelIds: [
      { id: 'minimax-h3-33b', label: 'MiniMax H3 (主模型)', tag: '视频 50%', defaultPrecision: 'FP8' },
      { id: 'wan26-14b-av', label: 'Wan2.6 (主模型)', tag: '视频 50%', defaultPrecision: 'FP8' },
    ],
    buildPatch: () => {
      const extras: SecondaryModelEntry[] = [
        {
          id: 'mm-dsv41',
          modelId: 'deepseek-v41-flash',
          precision: 'FP4',
          gpuSharePct: 25,
          targetConcurrency: 128,
        },
        {
          id: 'mm-flux2',
          modelId: 'flux2-dev-32b',
          precision: 'FP8',
          gpuSharePct: 15,
          targetConcurrency: 16,
          imageResolution: '1K',
        },
        {
          id: 'mm-cosy',
          modelId: 'cosyvoice3-15b',
          precision: 'BF16',
          gpuSharePct: 10,
          targetConcurrency: 64,
        },
      ];
      return {
        name: '全能 AIGC 融合工厂 (4模型混部)',
        projectTitle: '全能 AIGC 融合工厂方案（4模型同框架混部）',
        modelId: 'minimax-h3-33b',
        precision: 'FP8',
        inferenceEngine: 'xDiT / H3-Serve',
        videoResolution: '720P',
        videoDurationSec: 5,
        diffusionSteps: 30,
        enablePdDisagg: false,
        enableKvOffload: true,
        multiModelMode: 'dedicated_pools',
        additionalModels: extras,
        manualServerCount: null,
        sizingMode: 'forward',
        cloudApiPricePerMTokens: 2.2,
      };
    },
  },
];

export const WIZARD_SCALES: WizardScalePreset[] = [
  {
    id: 'small',
    title: '部门试用 / PoC 验证',
    audience: '约 20–100 人团队',
    hint: '先小投入跑通业务闭环，1 个标准机柜即可落地',
    targetConcurrency: 64,
    recommendedServers: 2,
    dutyCycleHoursPerDay: 10,
  },
  {
    id: 'medium',
    title: '中型企业主力集群',
    audience: '约 100–800 人 / 日活数万',
    hint: '最常见的私有化生产规模，兼顾成本与稳定',
    targetConcurrency: 256,
    recommendedServers: 4,
    dutyCycleHoursPerDay: 16,
  },
  {
    id: 'large',
    title: '大型平台高并发',
    audience: '数千人 / 对外 MaaS 服务',
    hint: '支持高可用冗余与多模型混部流水线',
    targetConcurrency: 512,
    recommendedServers: 8,
    dutyCycleHoursPerDay: 20,
  },
  {
    id: 'enterprise',
    title: '超大规模智算中心',
    audience: '集团级 / 商业化 Token 工厂',
    hint: '多机柜集群 + 无阻塞高速网络，极致单位成本',
    targetConcurrency: 1024,
    recommendedServers: 16,
    dutyCycleHoursPerDay: 22,
  },
];

export const WIZARD_HARDWARE_STYLES: WizardHardwareStylePreset[] = [
  {
    id: 'nv_pcie',
    title: 'NVIDIA 企业级风冷卡',
    ecosystem: 'NVIDIA',
    badge: '最推荐 · 普通机房直装',
    plainDesc: '采用 RTX PRO 6000 Blackwell (96GB PCIe)，原生 FP4 加速，风冷省电且企业质保完整。',
    priceHint: '单台参考约 ¥82 万 (8卡)',
    pickServerId: () => 'nv-8xrtxpro6000-pcie',
  },
  {
    id: 'nv_consumer',
    title: '消费级 PCIe (5090 / 4090)',
    ecosystem: 'NVIDIA',
    badge: '极客 / 预算极致压缩',
    plainDesc: '采用 8× RTX 5090 (32GB GDDR7 · 原生 FP4) 等消费级卡，入门成本极低（专业版可选 4090）。',
    priceHint: '单台参考约 ¥32 万 (8×5090)',
    pickServerId: () => 'nv-8xrtx5090-pcie',
  },
  {
    id: 'nv_flagship',
    title: 'NVIDIA 旗舰超算卡',
    ecosystem: 'NVIDIA',
    badge: '极致吞吐与低延迟',
    plainDesc: '风冷自动选用 H200 SXM (141GB)；液冷自动选用 B200 (192GB)，配 NVLink 高速互联。',
    priceHint: '单台参考约 ¥245 万+ (8卡)',
    pickServerId: (cooling) => (cooling === 'liquid' ? 'nv-8xb200-liquid' : 'nv-8xh200-sxm'),
  },
  {
    id: 'domestic',
    title: '国产信创自主可控',
    ecosystem: 'Domestic',
    badge: '政企 / 金融 / 央国企首选',
    plainDesc: '采用昇腾 910C 16卡推理超节点 + CANN / MindIE 国产软件栈，满足全栈信创合规。',
    priceHint: '按 16卡超节点配置',
    pickServerId: () => 'dm-16x910c-a3',
  },
];

export const WIZARD_RELIABILITY_TIERS: WizardReliabilityPreset[] = [
  {
    id: 'economy',
    title: '经济入门档',
    badge: '预算优先',
    plainDesc: '精简交换机与备机成本，适合内部测试、非核心业务快速上线。',
    buildPatch: (ecosystem) => ({
      rdmaFabric: ecosystem === 'Domestic' ? 'RoCE-200G' : 'RoCE-400G',
      topology: 'single_leaf',
      oversubscription: 2,
      enableDedicatedStoragePlane: false,
      enableHaRedundancy: false,
      enablePdDisagg: false,
      enableKvOffload: false,
      enableOobPlane: true,
    }),
  },
  {
    id: 'standard',
    title: '企业生产标准档',
    badge: '强烈推荐',
    plainDesc: '配 N+1 冗余与独立高速存储网，兼顾稳定性、扩容速度与性价比。',
    buildPatch: (ecosystem, isLlm) => ({
      rdmaFabric: 'RoCE-400G',
      topology: 'spine_leaf',
      oversubscription: 1,
      enableDedicatedStoragePlane: true,
      enableHaRedundancy: true,
      enablePdDisagg: isLlm && ecosystem === 'NVIDIA',
      enableKvOffload: isLlm,
      enableOobPlane: true,
    }),
  },
  {
    id: 'flagship',
    title: '旗舰零瓶颈档',
    badge: '超大规模 SLA',
    plainDesc: '无阻塞 Rail-Optimized 高速拓扑（国产自动用 RoCE-400G，避免协议冲突）+ PD 分离。',
    buildPatch: (ecosystem, isLlm) => ({
      rdmaFabric: ecosystem === 'Domestic' ? 'RoCE-400G' : 'IB-NDR-400G',
      topology: 'rail_optimized',
      oversubscription: 1,
      enableDedicatedStoragePlane: true,
      enableHaRedundancy: true,
      enablePdDisagg: isLlm,
      enableKvOffload: true,
      enableOobPlane: true,
    }),
  },
];

export function detectWizardScenario(input: SolutionInput, modelModality?: string): WizardScenarioId {
  const extras = input.additionalModels ?? [];
  const hasRagCompanion = extras.some((e) =>
    /bge-|embedding|rerank|ocr|mineru/i.test(e.modelId)
  );
  if (hasRagCompanion && (modelModality === 'llm' || modelModality === 'omni' || !modelModality)) {
    return 'rag';
  }
  if (extras.length >= 2) return 'mixed';
  if (modelModality === 'video') return 'video';
  if (modelModality === 'image') return 'image';
  if (modelModality === 'audio' || modelModality === 'asr') return 'audio';
  return 'llm';
}

export interface WizardSecurityBoundaryPreset {
  id: NetworkBoundaryMode;
  title: string;
  badge: string;
  plainDesc: string;
  buildPatch: () => Partial<SolutionInput>;
}

export const WIZARD_SECURITY_BOUNDARIES: WizardSecurityBoundaryPreset[] = [
  {
    id: 'intranet_only',
    title: '仅公司内网使用',
    badge: '精简省钱',
    plainDesc: '不对公网开放，省去独立防火墙与 DMZ，适合实验室或部门内部系统。',
    buildPatch: () => ({
      networkBoundaryMode: 'intranet_only',
      enablePerimeterFirewall: false,
      enableTokenGatewayHa: false,
      enableBastionHost: false,
      enableNetworkMgmtNode: false,
    }),
  },
  {
    id: 'dmz_hybrid',
    title: '内外网混合（DMZ + 堡垒机）',
    badge: '强烈推荐',
    plainDesc: '配备边界防火墙、独立 Token 网关、堡垒机与网管监控，算力集群绝不直接暴露公网。',
    buildPatch: () => ({
      networkBoundaryMode: 'dmz_hybrid',
      enablePerimeterFirewall: true,
      enableTokenGatewayHa: true,
      enableBastionHost: true,
      enableNetworkMgmtNode: true,
    }),
  },
  {
    id: 'air_gapped',
    title: '政企信创等保三级专网',
    badge: '最高安全合规',
    plainDesc: '物理气隙隔离 + 双防火墙 + 单向光闸摆渡模型权重 + 双机堡垒机全量录屏审计。',
    buildPatch: () => ({
      networkBoundaryMode: 'air_gapped',
      enablePerimeterFirewall: true,
      enableTokenGatewayHa: true,
      enableBastionHost: true,
      enableNetworkMgmtNode: true,
    }),
  },
];

export function detectWizardHardwareStyle(serverId: string, ecosystem: Ecosystem): WizardHardwareStyleId {
  if (ecosystem === 'Domestic') return 'domestic';
  if (serverId.includes('5090') || serverId.includes('4090')) return 'nv_consumer';
  if (serverId.includes('pcie') || serverId.includes('l40s')) return 'nv_pcie';
  return 'nv_flagship';
}

export function detectWizardScale(input: SolutionInput): WizardScaleId {
  if (input.targetConcurrency <= 96) return 'small';
  if (input.targetConcurrency <= 320) return 'medium';
  if (input.targetConcurrency <= 700) return 'large';
  return 'enterprise';
}

export interface HardwareStyleEstimate {
  styleId: WizardHardwareStyleId;
  serverId: string;
  serverCount: number;
  totalGpus: number;
  hasPricing: boolean;
  capexWan: number | null;
  unitCostText: string | null;
  vramPerGpuGB: number;
  allPoolsFit: boolean;
}

/**
 * Dynamically calculates the required server count (and CAPEX only when prices exist)
 * for EVERY chip style under the current pure business demand.
 */
export function estimateHardwareStyleCards(
  input: SolutionInput,
  catalog: CatalogData,
  priceBook: Record<string, number> = {}
): Record<WizardHardwareStyleId, HardwareStyleEstimate> {
  const result = {} as Record<WizardHardwareStyleId, HardwareStyleEstimate>;

  for (const style of WIZARD_HARDWARE_STYLES) {
    const serverId = style.pickServerId(input.coolingType);
    const srv = catalog.servers.find((s) => s.id === serverId) ?? catalog.servers[0];
    const safePrecision: Precision =
      input.precision === 'FP4' && !srv.supportsNativeFp4 ? 'FP8' : input.precision;
    const safeFabric =
      srv.ecosystem === 'Domestic' && input.rdmaFabric === 'IB-NDR-400G'
        ? 'RoCE-400G'
        : input.rdmaFabric;
    const safeOrch =
      srv.ecosystem === 'Domestic' && input.clusterOrchestrator === 'nvidia_dynamo'
        ? 'mindie_motor'
        : srv.ecosystem === 'NVIDIA' && input.clusterOrchestrator === 'mindie_motor'
        ? 'gpustack'
        : input.clusterOrchestrator;

    const simInput: SolutionInput = {
      ...input,
      serverId: srv.id,
      sizingMode: 'forward',
      manualServerCount: null,
      precision: safePrecision,
      coolingType: srv.cooling,
      rackPowerLimitKw: srv.cooling === 'liquid' ? Math.max(48, input.rackPowerLimitKw) : Math.min(30, Math.max(22, input.rackPowerLimitKw)),
      pue: srv.cooling === 'liquid' ? 1.18 : 1.38,
      rdmaFabric: safeFabric,
      clusterOrchestrator: safeOrch,
    };

    const sol = calculateSolution(simInput, catalog, priceBook);
    result[style.id] = {
      styleId: style.id,
      serverId: srv.id,
      serverCount: sol.compute.totalGpuServers,
      totalGpus: sol.compute.totalGpus,
      hasPricing: sol.tco.hasPricing,
      capexWan: sol.tco.hasPricing ? sol.tco.capexWan : null,
      unitCostText: sol.tco.hasPricing ? `¥${sol.tco.selfUnitCostRmb.toFixed(2)}/${sol.tco.unitCostUnit}` : null,
      vramPerGpuGB: srv.vramPerGpuGB,
      allPoolsFit: sol.compute.deployedModels.every((dm) => dm.vramFits),
    };
  }

  return result;
}

export function detectWizardReliability(input: SolutionInput): WizardReliabilityTierId {
  if (input.topology === 'rail_optimized' && input.oversubscription === 1) return 'flagship';
  if (!input.enableHaRedundancy && input.topology === 'single_leaf') return 'economy';
  return 'standard';
}

/**
 * Generates a 1-click safe patch that resolves common diagnostic errors in the current solution.
 */
export function buildAutoFixPatch(solution: CalculatedSolution): Partial<SolutionInput> | null {
  const errors = solution.diagnostics.filter((d) => d.level === 'error');
  if (errors.length === 0) return null;

  const patch: Partial<SolutionInput> = {};
  const { input, compute } = solution;

  for (const err of errors) {
    if (err.id === 'diag-cool-mismatch') {
      patch.coolingType = 'liquid';
      patch.rackPowerLimitKw = Math.max(48, input.rackPowerLimitKw);
    } else if (err.id === 'diag-srv-pwr') {
      const targetKw = Math.ceil(compute.server.typicalPowerKw * 1.25);
      patch.rackPowerLimitKw = Math.max(targetKw, input.rackPowerLimitKw);
    } else if (err.id === 'diag-pd-net' || err.id === 'diag-mp-rdma') {
      patch.rdmaFabric = 'RoCE-400G';
      patch.topology = 'spine_leaf';
    } else if (err.id === 'diag-dmz-nofw') {
      patch.enablePerimeterFirewall = true;
    } else if (err.id === 'diag-orch-compat') {
      patch.clusterOrchestrator =
        compute.server.ecosystem === 'Domestic' ? 'mindie_motor' : 'nvidia_dynamo';
    } else if (err.id === 'diag-vram' || err.id === 'diag-multimodel-vram') {
      const curServers = patch.manualServerCount ?? compute.totalGpuServers;
      if (err.id === 'diag-multimodel-vram' && compute.isMultiModel) {
        patch.multiModelMode = 'shared_colocation';
      } else {
        patch.manualServerCount = Math.max(curServers * 2, curServers + 2);
        patch.sizingMode = 'reverse';
      }
    }
  }

  return Object.keys(patch).length > 0 ? patch : null;
}
