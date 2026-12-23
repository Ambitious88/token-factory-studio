import type {
  AiSettingsState,
  DiagnosticItem,
  H3VariantId,
  WorkstationConfig,
  WorkstationCpuCategory,
  WorkstationPrecision,
  WorkstationRamFormClass,
  WorkstationRamTypeId,
  WorkstationVlPrecision,
} from '../types';
import { isProviderConfigured, sendLlmRequest } from './aiAdvisor';

export interface WorkstationCpuSpec {
  id: string;
  name: string;
  category: WorkstationCpuCategory;
  categoryLabel: string;
  generation: string;
  socket: string;
  cores: number;
  threads: number;
  pcieLanes: number;
  pcieGen: 4 | 5;
  memoryChannels: number;
  supportedRamClasses: WorkstationRamFormClass[];
  tdpW: number;
}

export interface WorkstationRamTypeSpec {
  id: WorkstationRamTypeId;
  name: string;
  formClass: WorkstationRamFormClass;
  generation: string;
  mtPerSec: number;
  isEcc: boolean;
}

export interface WorkstationGpuSpec {
  id: string;
  name: string;
  arch: 'Ada' | 'Blackwell';
  vramGB: number;
  vramType: string;
  fp8Tflops: number;
  bwTBps: number;
  tdpW: number;
  supportsNativeFp4: boolean;
  isEcc: boolean;
}

export interface H3VariantSpec {
  id: H3VariantId;
  name: string;
  shortName: string;
  badge: string;
  paramsB: number;
  tflopsRef5s720p: number;
  recommendedSteps: number;
  baseLatentVramGB: number;
  description: string;
}

export interface WorkstationPrecisionSpec {
  id: WorkstationPrecision;
  label: string;
  formatTag: string;
  bytesPerParam: number;
  computeMult: number;
  computeMultEmulated?: number;
  fileSuffix: string;
  qualityNote: string;
}

export const WORKSTATION_CPUS: WorkstationCpuSpec[] = [
  // 消费级高性价比入门
  {
    id: 'cpu-i5-14600k',
    name: 'Intel Core i5-14600 / 14600K',
    category: 'consumer_value',
    categoryLabel: '消费级 · 高性价比入门',
    generation: '14代 Raptor Lake Refresh',
    socket: 'LGA1700',
    cores: 14,
    threads: 20,
    pcieLanes: 20,
    pcieGen: 5,
    memoryChannels: 2,
    supportedRamClasses: ['ddr4_udimm', 'ddr5_udimm'],
    tdpW: 125,
  },
  {
    id: 'cpu-i7-14700k',
    name: 'Intel Core i7-14700K',
    category: 'consumer_value',
    categoryLabel: '消费级 · 高性价比入门',
    generation: '14代 Raptor Lake Refresh',
    socket: 'LGA1700',
    cores: 20,
    threads: 28,
    pcieLanes: 20,
    pcieGen: 5,
    memoryChannels: 2,
    supportedRamClasses: ['ddr4_udimm', 'ddr5_udimm'],
    tdpW: 150,
  },
  {
    id: 'cpu-r7-9700x',
    name: 'AMD Ryzen 7 9700X',
    category: 'consumer_value',
    categoryLabel: '消费级 · 高性价比入门',
    generation: 'Zen 5 (Granite Ridge)',
    socket: 'AM5',
    cores: 8,
    threads: 16,
    pcieLanes: 28,
    pcieGen: 5,
    memoryChannels: 2,
    supportedRamClasses: ['ddr5_udimm'],
    tdpW: 88,
  },
  // 消费级旗舰
  {
    id: 'cpu-i9-14900k',
    name: 'Intel Core i9-14900K',
    category: 'consumer_flagship',
    categoryLabel: '消费级 · 桌面旗舰',
    generation: '14代 Raptor Lake Refresh',
    socket: 'LGA1700',
    cores: 24,
    threads: 32,
    pcieLanes: 20,
    pcieGen: 5,
    memoryChannels: 2,
    supportedRamClasses: ['ddr4_udimm', 'ddr5_udimm'],
    tdpW: 180,
  },
  {
    id: 'cpu-u9-285k',
    name: 'Intel Core Ultra 9 285K',
    category: 'consumer_flagship',
    categoryLabel: '消费级 · 桌面旗舰',
    generation: 'Arrow Lake (酷睿 Ultra 200S)',
    socket: 'LGA1851',
    cores: 24,
    threads: 24,
    pcieLanes: 24,
    pcieGen: 5,
    memoryChannels: 2,
    supportedRamClasses: ['ddr5_udimm'],
    tdpW: 150,
  },
  {
    id: 'cpu-r9-9950x',
    name: 'AMD Ryzen 9 9950X',
    category: 'consumer_flagship',
    categoryLabel: '消费级 · 桌面旗舰',
    generation: 'Zen 5 (Granite Ridge)',
    socket: 'AM5',
    cores: 16,
    threads: 32,
    pcieLanes: 28,
    pcieGen: 5,
    memoryChannels: 2,
    supportedRamClasses: ['ddr5_udimm'],
    tdpW: 170,
  },
  // 专业工作站
  {
    id: 'cpu-w5-2555x',
    name: 'Intel Xeon w5-2555X',
    category: 'workstation_pro',
    categoryLabel: '专业工作站 · HEDT/多卡直连',
    generation: 'Sapphire Rapids Refresh',
    socket: 'LGA4677',
    cores: 14,
    threads: 28,
    pcieLanes: 64,
    pcieGen: 5,
    memoryChannels: 4,
    supportedRamClasses: ['ddr5_rdimm'],
    tdpW: 210,
  },
  {
    id: 'cpu-w7-2595x',
    name: 'Intel Xeon w7-2595X',
    category: 'workstation_pro',
    categoryLabel: '专业工作站 · HEDT/多卡直连',
    generation: 'Sapphire Rapids Refresh',
    socket: 'LGA4677',
    cores: 26,
    threads: 52,
    pcieLanes: 64,
    pcieGen: 5,
    memoryChannels: 4,
    supportedRamClasses: ['ddr5_rdimm'],
    tdpW: 250,
  },
  {
    id: 'cpu-w9-3595x',
    name: 'Intel Xeon w9-3595X',
    category: 'workstation_pro',
    categoryLabel: '专业工作站 · HEDT/多卡直连',
    generation: 'Sapphire Rapids Refresh',
    socket: 'LGA4677',
    cores: 60,
    threads: 120,
    pcieLanes: 112,
    pcieGen: 5,
    memoryChannels: 8,
    supportedRamClasses: ['ddr5_rdimm'],
    tdpW: 350,
  },
  {
    id: 'cpu-tr-7975wx',
    name: 'AMD Threadripper PRO 7975WX',
    category: 'workstation_pro',
    categoryLabel: '专业工作站 · HEDT/多卡直连',
    generation: 'Zen 4 (Storm Peak)',
    socket: 'sTR5',
    cores: 32,
    threads: 64,
    pcieLanes: 128,
    pcieGen: 5,
    memoryChannels: 8,
    supportedRamClasses: ['ddr5_rdimm'],
    tdpW: 350,
  },
  {
    id: 'cpu-tr-9985wx',
    name: 'AMD Threadripper PRO 9985WX',
    category: 'workstation_pro',
    categoryLabel: '专业工作站 · HEDT/多卡直连',
    generation: 'Zen 5 (Shimada Peak)',
    socket: 'sTR5',
    cores: 64,
    threads: 128,
    pcieLanes: 128,
    pcieGen: 5,
    memoryChannels: 8,
    supportedRamClasses: ['ddr5_rdimm'],
    tdpW: 350,
  },
  // 服务器级高带宽
  {
    id: 'cpu-epyc-9355',
    name: 'AMD EPYC 9355',
    category: 'server_epyc',
    categoryLabel: '服务器级 · 12通道高带宽',
    generation: 'Zen 5 (Turin)',
    socket: 'SP5',
    cores: 32,
    threads: 64,
    pcieLanes: 128,
    pcieGen: 5,
    memoryChannels: 12,
    supportedRamClasses: ['ddr5_rdimm'],
    tdpW: 280,
  },
];

export const WORKSTATION_RAM_TYPES: WorkstationRamTypeSpec[] = [
  {
    id: 'ddr4_3200_udimm',
    name: 'DDR4-3200 UDIMM (消费级非ECC)',
    formClass: 'ddr4_udimm',
    generation: 'DDR4',
    mtPerSec: 3200,
    isEcc: false,
  },
  {
    id: 'ddr5_5600_udimm',
    name: 'DDR5-5600 UDIMM (消费级非ECC)',
    formClass: 'ddr5_udimm',
    generation: 'DDR5',
    mtPerSec: 5600,
    isEcc: false,
  },
  {
    id: 'ddr5_6400_udimm',
    name: 'DDR5-6400 UDIMM (消费级高频)',
    formClass: 'ddr5_udimm',
    generation: 'DDR5',
    mtPerSec: 6400,
    isEcc: false,
  },
  {
    id: 'ddr5_4800_rdimm',
    name: 'DDR5-4800 RDIMM ECC (工作站/服务器)',
    formClass: 'ddr5_rdimm',
    generation: 'DDR5 ECC',
    mtPerSec: 4800,
    isEcc: true,
  },
  {
    id: 'ddr5_5600_rdimm',
    name: 'DDR5-5600 RDIMM ECC (工作站/服务器)',
    formClass: 'ddr5_rdimm',
    generation: 'DDR5 ECC',
    mtPerSec: 5600,
    isEcc: true,
  },
  {
    id: 'ddr5_6400_rdimm',
    name: 'DDR5-6400 RDIMM ECC (Zen 5 满速)',
    formClass: 'ddr5_rdimm',
    generation: 'DDR5 ECC',
    mtPerSec: 6400,
    isEcc: true,
  },
];

export const RAM_CAPACITY_STEPS = [32, 64, 96, 128, 192, 256, 384, 512, 768, 1024] as const;
export const NVME_CAPACITY_STEPS = [1, 2, 4, 8, 12, 16, 24, 32] as const;

export const WORKSTATION_GPUS: WorkstationGpuSpec[] = [
  {
    id: 'gpu-4070tis-16g',
    name: 'RTX 4070 Ti Super (16GB)',
    arch: 'Ada',
    vramGB: 16,
    vramType: 'GDDR6X',
    fp8Tflops: 353,
    bwTBps: 0.67,
    tdpW: 285,
    supportsNativeFp4: false,
    isEcc: false,
  },
  {
    id: 'gpu-5070ti-16g',
    name: 'RTX 5070 Ti (16GB · Blackwell)',
    arch: 'Blackwell',
    vramGB: 16,
    vramType: 'GDDR7',
    fp8Tflops: 420,
    bwTBps: 0.896,
    tdpW: 300,
    supportsNativeFp4: true,
    isEcc: false,
  },
  {
    id: 'gpu-5080-16g',
    name: 'RTX 5080 (16GB · Blackwell)',
    arch: 'Blackwell',
    vramGB: 16,
    vramType: 'GDDR7',
    fp8Tflops: 540,
    bwTBps: 0.96,
    tdpW: 360,
    supportsNativeFp4: true,
    isEcc: false,
  },
  {
    id: 'gpu-4090-24g',
    name: 'RTX 4090 (24GB)',
    arch: 'Ada',
    vramGB: 24,
    vramType: 'GDDR6X',
    fp8Tflops: 660,
    bwTBps: 1.01,
    tdpW: 450,
    supportsNativeFp4: false,
    isEcc: false,
  },
  {
    id: 'gpu-5090-32g',
    name: 'RTX 5090 (32GB · Blackwell)',
    arch: 'Blackwell',
    vramGB: 32,
    vramType: 'GDDR7',
    fp8Tflops: 1050,
    bwTBps: 1.79,
    tdpW: 575,
    supportsNativeFp4: true,
    isEcc: false,
  },
  {
    id: 'gpu-4090-48g',
    name: 'RTX 4090 48G 涡轮改装版',
    arch: 'Ada',
    vramGB: 48,
    vramType: 'GDDR6X',
    fp8Tflops: 660,
    bwTBps: 1.01,
    tdpW: 450,
    supportsNativeFp4: false,
    isEcc: false,
  },
  {
    id: 'gpu-6000ada-48g',
    name: 'RTX 6000 Ada (48GB ECC)',
    arch: 'Ada',
    vramGB: 48,
    vramType: 'GDDR6 ECC',
    fp8Tflops: 730,
    bwTBps: 0.96,
    tdpW: 300,
    supportsNativeFp4: false,
    isEcc: true,
  },
  {
    id: 'gpu-pro6000-96g',
    name: 'RTX PRO 6000 Blackwell (96GB ECC)',
    arch: 'Blackwell',
    vramGB: 96,
    vramType: 'GDDR7 ECC',
    fp8Tflops: 1250,
    bwTBps: 1.8,
    tdpW: 600,
    supportsNativeFp4: true,
    isEcc: true,
  },
];

export const H3_VARIANTS: H3VariantSpec[] = [
  {
    id: 'h3_33b_official',
    name: 'MiniMax H3-33B Official (官方完整全模态音画版)',
    shortName: 'H3-33B Official',
    badge: '最高画质',
    paramsB: 33,
    tflopsRef5s720p: 22500,
    recommendedSteps: 30,
    baseLatentVramGB: 5.5,
    description: '海螺 3.0 官方 33B 完整 DiT 骨干，物理运动一致性与双声道原生音画同步最佳。',
  },
  {
    id: 'h3_22b_pruned',
    name: 'MiniMax H3-22B Pruned (社区结构化剪枝版)',
    shortName: 'H3-22B Pruned',
    badge: '剪枝 33%',
    paramsB: 21,
    tflopsRef5s720p: 15800,
    recommendedSteps: 20,
    baseLatentVramGB: 4.6,
    description: '社区约 33% 深度/通道剪枝版本（INT8 权重约 21 GB），显存大幅降低，画质接近原版。',
  },
  {
    id: 'h3_14b_lite',
    name: 'MiniMax H3-14B Lite (社区轻量剪枝蒸馏版)',
    shortName: 'H3-14B Lite',
    badge: '单卡友好',
    paramsB: 14,
    tflopsRef5s720p: 9800,
    recommendedSteps: 18,
    baseLatentVramGB: 3.8,
    description: '社区轻量剪枝 + 蒸馏版，适合 16G/24G/32G 消费级单卡快速出片与短剧草稿迭代。',
  },
  {
    id: 'h3_33b_turbo',
    name: 'MiniMax H3-33B Turbo (社区步数蒸馏极速版)',
    shortName: 'H3-33B Turbo',
    badge: '10步极速',
    paramsB: 33,
    tflopsRef5s720p: 22500,
    recommendedSteps: 10,
    baseLatentVramGB: 5.5,
    description: '保留 33B 完整权重骨架 + CFG/步数蒸馏，仅需 8–12 步即可出片，兼顾速度与质感。',
  },
];

export const WORKSTATION_PRECISIONS: WorkstationPrecisionSpec[] = [
  {
    id: 'BF16',
    label: 'BF16',
    formatTag: 'Safetensors 满血',
    bytesPerParam: 2.0,
    computeMult: 0.52,
    fileSuffix: 'bf16.safetensors',
    qualityNote: '零量化损失，显存需求最高',
  },
  {
    id: 'FP8',
    label: 'FP8 (e4m3fn)',
    formatTag: 'ComfyUI 主流',
    bytesPerParam: 1.0,
    computeMult: 1.0,
    fileSuffix: 'fp8_e4m3fn.safetensors',
    qualityNote: '画质几乎无损，Ada/Blackwell 原生加速',
  },
  {
    id: 'INT8',
    label: 'INT8 (W8A8)',
    formatTag: 'SmoothQuant',
    bytesPerParam: 1.0,
    computeMult: 0.96,
    fileSuffix: 'int8_w8a8.safetensors',
    qualityNote: '兼容性极佳，社区常用量化精度（剪枝版约 21 GB）',
  },
  {
    id: 'FP4',
    label: 'FP4 (NVFP4)',
    formatTag: 'Blackwell 原生',
    bytesPerParam: 0.55,
    computeMult: 1.52,
    computeMultEmulated: 1.06,
    fileSuffix: 'nvfp4.safetensors',
    qualityNote: '5090 / PRO 6000 原生极速，显存减半',
  },
  {
    id: 'Q6_K',
    label: 'GGUF Q6_K',
    formatTag: 'ComfyUI-GGUF',
    bytesPerParam: 0.82,
    computeMult: 0.86,
    fileSuffix: 'Q6_K.gguf',
    qualityNote: '画质接近 FP8，兼顾显存与 BlockSwap 友好',
  },
  {
    id: 'Q4_K_M',
    label: 'GGUF Q4_K_M',
    formatTag: 'INT4 极限省显存',
    bytesPerParam: 0.56,
    computeMult: 0.92,
    fileSuffix: 'Q4_K_M.gguf',
    qualityNote: '极限压缩显存，适合 16G/24G 卡跑大模型',
  },
];

export const VL_SIZE_GB: Record<WorkstationVlPrecision, number> = {
  BF16: 15.2,
  FP8: 8.0,
  INT8: 8.3,
  INT4: 4.6,
};

export function getDitWeightGB(
  variant: H3VariantSpec,
  precisionSpec: WorkstationPrecisionSpec
): number {
  return Math.round(variant.paramsB * precisionSpec.bytesPerParam * 10) / 10;
}

export const DEFAULT_WORKSTATION_CONFIG: WorkstationConfig = {
  cpuId: 'cpu-i5-14600k',
  ramTypeId: 'ddr5_5600_udimm',
  ramCapacityGB: 64,
  gpuId: 'gpu-4090-24g',
  gpuCount: 1,
  multiGpuMode: 'multi_worker',
  nvmeGen: 'pcie4',
  nvmeCapacityTB: 4,
  h3VariantId: 'h3_22b_pruned',
  h3Precision: 'INT8',
  vlPrecision: 'INT8',
  vlOffloadAfterEncode: true,
  enableTiledVae: true,
  steps: 20,
  dailyHours: 10,
  enableSageAttention: true,
  enableTeaCache: false,
  enableTorchCompile: false,
  enableBlockSwap: true,
  enableCfg: true,
  measured720p5sSecPerIt: null,
  workstationPriceWan: null,
  roiBenchmarkRes: '720P',
  roiBenchmarkDurSec: 5,
  cloudPricePerClipRmb: 1.8,
  utilizationPct: 60,
  electricityPriceRmb: 0.8,
};

export type MatrixVramStatus = 'full_vram' | 'block_swap' | 'oom';

export interface WorkstationMatrixCell {
  resolution: '480P' | '720P' | '1080P';
  durationSec: 5 | 10 | 15;
  neededVramGB: number;
  vramStatus: MatrixVramStatus;
  secPerIt: number;
  vlEncodeSec: number;
  samplingSec: number;
  vaeDecodeSec: number;
  clipLatencySec: number;
  dailyClips: number;
  offloadedGB: number;
}

export interface CompanionModelItem {
  role: string;
  name: string;
  fileName: string;
  precisionLabel: string;
  diskGB: number;
  residentVramGB: number;
  loadingPolicy: string;
}

export interface PrecisionCompareItem {
  precision: WorkstationPrecision;
  label: string;
  ditWeightGB: number;
  totalNeeded720p5sGB: number;
  vramStatus: MatrixVramStatus;
  clipLatencySec: number;
}

export interface WorkstationRoiResult {
  benchmarkRes: '480P' | '720P' | '1080P';
  benchmarkDurSec: 5 | 10 | 15;
  workstationPriceWan: number;
  dailyClipsEffective: number;
  monthlyClips: number;
  monthlyElectricityRmb: number;
  monthlyCloudValueRmb: number;
  monthlyNetSavingsWan: number;
  selfCostPerClipRmb: number;
  savingsPct: number;
  paybackMonths: number | null;
  paybackDays: number | null;
}

export interface WorkstationResult {
  cpu: WorkstationCpuSpec;
  ramType: WorkstationRamTypeSpec;
  gpu: WorkstationGpuSpec;
  variant: H3VariantSpec;
  precisionSpec: WorkstationPrecisionSpec;
  memoryBandwidthGBps: number;
  pcieLanesPerGpu: number;
  ramCompatible: boolean;
  peakPowerKw: number;
  recommendedPsuW: number;
  nvmeReadGBps: number;
  coldLoadSec: number;
  companionModels: CompanionModelItem[];
  totalModelDiskGB: number;
  baseResidentVramGB: number;
  usableVramPerCardGB: number;
  matrix: WorkstationMatrixCell[];
  precisionComparison: PrecisionCompareItem[];
  overallHealth: 'optimal' | 'bottleneck' | 'error';
  diagnostics: DiagnosticItem[];
  roi: WorkstationRoiResult | null;
  calibrationFactor: number;
  isCalibrated: boolean;
}

function calcCellMetricsRaw(
  config: WorkstationConfig,
  cpu: WorkstationCpuSpec,
  gpu: WorkstationGpuSpec,
  variant: H3VariantSpec,
  precSpec: WorkstationPrecisionSpec,
  memoryBandwidthGBps: number,
  resolution: '480P' | '720P' | '1080P',
  durationSec: 5 | 10 | 15,
  calibrationFactor = 1.0
): WorkstationMatrixCell {
  const resScale = resolution === '1080P' ? 2.25 : resolution === '480P' ? 0.44 : 1.0;
  const durScale = durationSec / 5;

  const ditWeightGB = getDitWeightGB(variant, precSpec);
  const vlDiskGB = VL_SIZE_GB[config.vlPrecision];
  const vlResidentGB = config.vlOffloadAfterEncode ? 0 : vlDiskGB;
  const vaeDiskGB = 1.8;
  const audioDiskGB = 0.9;

  const baseAct = variant.baseLatentVramGB * Math.pow(resScale, 0.72) * Math.sqrt(durScale);
  const vaeDecodePeak = config.enableTiledVae ? 1.4 : 3.2 * Math.pow(resScale, 0.55);
  const neededVramGB = Math.round((ditWeightGB + vlResidentGB + vaeDiskGB + audioDiskGB + baseAct + vaeDecodePeak) * 10) / 10;

  const usableVramPerCardGB = Math.round(gpu.vramGB * 0.94 * 10) / 10;
  const offloadedGB = Math.max(0, Math.round((neededVramGB - usableVramPerCardGB) * 10) / 10);
  const vlOffloadBufferGB = config.vlOffloadAfterEncode ? vlDiskGB : 0;

  const isUspForRam = config.multiGpuMode === 'usp_parallel' && config.gpuCount > 1;
  const activeWorkersForRam = isUspForRam ? 1 : Math.max(1, config.gpuCount);
  const totalSwapRamNeedGB = (offloadedGB + vlOffloadBufferGB) * activeWorkersForRam + 12;

  let vramStatus: MatrixVramStatus;
  if (neededVramGB <= usableVramPerCardGB) {
    vramStatus = 'full_vram';
  } else if (config.enableBlockSwap && totalSwapRamNeedGB <= config.ramCapacityGB) {
    vramStatus = 'block_swap';
  } else {
    vramStatus = 'oom';
  }

  // Real-world ComfyUI benchmark-calibrated effective GPU score (4090 = 1.0, 5090 ≈ 1.32× on FP8/INT8)
  const gpuEffectiveScore = 0.55 * (gpu.fp8Tflops / 660) + 0.45 * (gpu.bwTBps / 1.01);
  const precComputeMult =
    precSpec.id === 'FP4' && !gpu.supportsNativeFp4
      ? precSpec.computeMultEmulated ?? 1.05
      : precSpec.computeMult;
  const sageFactor = config.enableSageAttention ? 1.0 : 0.78;
  const teaCacheFactor = config.enableTeaCache ? 1.35 : 1.0;
  const compileFactor = config.enableTorchCompile ? 1.12 : 1.0;
  const pcieLanesPerGpu = Math.min(16, Math.floor(cpu.pcieLanes / Math.max(1, config.gpuCount)));
  const pciePenalty = config.gpuCount > 1 && pcieLanesPerGpu < 8 ? 0.88 : 1.0;
  const isUsp = config.multiGpuMode === 'usp_parallel' && config.gpuCount > 1;
  const uspScaling = isUsp ? 1 + (config.gpuCount - 1) * (pcieLanesPerGpu >= 16 ? 0.72 : 0.54) : 1.0;

  // CFG double forward pass (Turbo step-distilled skips CFG)
  const cfgMult = variant.id === 'h3_33b_turbo' ? 1.0 : config.enableCfg ? 1.85 : 1.0;

  // Anchored to RTX 4090 + H3-22B Pruned (21B) + FP8 + SageAttention + CFG @ 720P·5s ≈ 7.4 s/it
  // 3D spacetime attention scales super-linearly with resolution (^1.28) and duration (^1.55)
  const baseSecPerIt =
    (7.4 *
      Math.pow(variant.paramsB / 21, 0.85) *
      Math.pow(resScale, 1.28) *
      Math.pow(durScale, 1.55) *
      (cfgMult / 1.85)) /
    Math.max(0.15, gpuEffectiveScore * precComputeMult * sageFactor * teaCacheFactor * compileFactor * pciePenalty * uspScaling);

  let swapMult = 1.0;
  if (vramStatus === 'block_swap') {
    const swapRatio = offloadedGB / Math.max(1, ditWeightGB);
    const bwFactor = Math.max(0.35, Math.min(1.65, 110 / Math.max(35, memoryBandwidthGBps)));
    const pcieSwapFactor = pcieLanesPerGpu < 8 ? 1.35 : 1.0;
    swapMult = 1 + Math.min(2.2, swapRatio * 1.15 * bwFactor * pcieSwapFactor);
  }

  const rawSecPerIt = baseSecPerIt * swapMult;
  const secPerIt = Math.max(0.2, Math.round(rawSecPerIt * calibrationFactor * 100) / 100);

  const vlEncodeSec = Math.round((config.vlOffloadAfterEncode ? 6.5 : 3.0) * 10) / 10;
  const samplingSec = Math.round(secPerIt * config.steps * 10) / 10;
  const vaeDecodeSec =
    Math.round((config.enableTiledVae ? 12.0 : 6.5) * Math.pow(resScale, 0.75) * Math.pow(durScale, 0.9) * 10) / 10;
  const clipLatencySec = Math.max(8, Math.round((vlEncodeSec + samplingSec + vaeDecodeSec) * 10) / 10);

  const workers = isUsp ? 1 : config.gpuCount;
  const dailyClips =
    vramStatus === 'oom' ? 0 : Math.floor(((config.dailyHours * 3600) / clipLatencySec) * workers);

  return {
    resolution,
    durationSec,
    neededVramGB,
    vramStatus,
    secPerIt,
    vlEncodeSec,
    samplingSec,
    vaeDecodeSec,
    clipLatencySec,
    dailyClips,
    offloadedGB,
  };
}

export function calculateWorkstation(config: WorkstationConfig): WorkstationResult {
  const cpu = WORKSTATION_CPUS.find((c) => c.id === config.cpuId) ?? WORKSTATION_CPUS[0];
  const ramType = WORKSTATION_RAM_TYPES.find((r) => r.id === config.ramTypeId) ?? WORKSTATION_RAM_TYPES[1];
  const gpu = WORKSTATION_GPUS.find((g) => g.id === config.gpuId) ?? WORKSTATION_GPUS[3];
  const variant = H3_VARIANTS.find((v) => v.id === config.h3VariantId) ?? H3_VARIANTS[2];
  const precisionSpec = WORKSTATION_PRECISIONS.find((p) => p.id === config.h3Precision) ?? WORKSTATION_PRECISIONS[2];

  const memoryBandwidthGBps = Math.round(((ramType.mtPerSec * 8 * cpu.memoryChannels) / 1000) * 0.82);
  const pcieLanesPerGpu = Math.min(16, Math.floor(cpu.pcieLanes / Math.max(1, config.gpuCount)));
  const ramCompatible = cpu.supportedRamClasses.includes(ramType.formClass);

  const ditWeightGB = Math.round(variant.paramsB * precisionSpec.bytesPerParam * 10) / 10;
  const vlDiskGB = VL_SIZE_GB[config.vlPrecision];
  const vaeDiskGB = 1.8;
  const audioDiskGB = 0.9;

  const companionModels: CompanionModelItem[] = [
    {
      role: 'DiT 视频主骨干',
      name: variant.name,
      fileName: `${variant.shortName.toLowerCase().replace(/\s+/g, '_')}_${precisionSpec.fileSuffix}`,
      precisionLabel: precisionSpec.label,
      diskGB: ditWeightGB,
      residentVramGB: ditWeightGB,
      loadingPolicy: config.enableBlockSwap ? '显存优先 / 超限自动 BlockSwap' : '全量常驻显存',
    },
    {
      role: 'VL 视觉/文本编码器',
      name: 'MiniMax-VL / Qwen2.5-VL-7B',
      fileName: `qwen25_vl_7b_${config.vlPrecision.toLowerCase()}.safetensors`,
      precisionLabel: config.vlPrecision,
      diskGB: vlDiskGB,
      residentVramGB: config.vlOffloadAfterEncode ? 0 : vlDiskGB,
      loadingPolicy: config.vlOffloadAfterEncode ? '编码后自动卸载至内存 (省显存)' : '常驻显存 (免重复加载)',
    },
    {
      role: '3D 因果视频 VAE',
      name: 'H3-3D-Causal-VAE (视频编解码)',
      fileName: 'minimax_h3_3d_vae_bf16.safetensors',
      precisionLabel: 'BF16',
      diskGB: vaeDiskGB,
      residentVramGB: vaeDiskGB,
      loadingPolicy: config.enableTiledVae ? 'Tiled VAE 分块解码 (防爆显存)' : '整帧解码 (速度更快)',
    },
    {
      role: '原生音频 VAE / 声码器',
      name: 'H3-Audio-VAE + BigVGAN-v2',
      fileName: 'minimax_h3_audio_vae_fp16.safetensors',
      precisionLabel: 'FP16',
      diskGB: audioDiskGB,
      residentVramGB: audioDiskGB,
      loadingPolicy: '常驻 / 音画同步解码',
    },
  ];

  const totalModelDiskGB = Math.round((ditWeightGB + vlDiskGB + vaeDiskGB + audioDiskGB) * 10) / 10;
  const baseResidentVramGB = Math.round(companionModels.reduce((s, m) => s + m.residentVramGB, 0) * 10) / 10;
  const usableVramPerCardGB = Math.round(gpu.vramGB * 0.94 * 10) / 10;

  const nvmeReadGBps = config.nvmeGen === 'pcie5' ? 12.5 : 6.8;
  const coldLoadSec = Math.round((totalModelDiskGB / nvmeReadGBps + 4) * 10) / 10;

  const peakPowerW = cpu.tdpW + gpu.tdpW * config.gpuCount + 120;
  const peakPowerKw = Math.round((peakPowerW / 1000) * 100) / 100;
  const recommendedPsuW =
    peakPowerW <= 580 ? 850 : peakPowerW <= 720 ? 1000 : peakPowerW <= 900 ? 1200 : peakPowerW <= 1250 ? 1600 : 2400;

  // Optional real-machine calibration using user's measured 720P·5s s/it
  const rawAnchor720 = calcCellMetricsRaw(config, cpu, gpu, variant, precisionSpec, memoryBandwidthGBps, '720P', 5, 1.0);
  const isCalibrated =
    config.measured720p5sSecPerIt !== null &&
    Number.isFinite(config.measured720p5sSecPerIt) &&
    config.measured720p5sSecPerIt > 0;
  const calibrationFactor = isCalibrated
    ? Math.round(((config.measured720p5sSecPerIt! / Math.max(0.1, rawAnchor720.secPerIt)) * 100)) / 100
    : 1.0;

  // 3×3 matrix
  const resolutions: ('480P' | '720P' | '1080P')[] = ['480P', '720P', '1080P'];
  const durations: (5 | 10 | 15)[] = [5, 10, 15];
  const matrix: WorkstationMatrixCell[] = [];
  for (const res of resolutions) {
    for (const dur of durations) {
      matrix.push(
        calcCellMetricsRaw(config, cpu, gpu, variant, precisionSpec, memoryBandwidthGBps, res, dur, calibrationFactor)
      );
    }
  }

  // 6-precision horizontal comparison at 720P · 5s
  const precisionComparison: PrecisionCompareItem[] = WORKSTATION_PRECISIONS.map((p) => {
    const cell = calcCellMetricsRaw(config, cpu, gpu, variant, p, memoryBandwidthGBps, '720P', 5, calibrationFactor);
    return {
      precision: p.id,
      label: p.label,
      ditWeightGB: getDitWeightGB(variant, p),
      totalNeeded720p5sGB: cell.neededVramGB,
      vramStatus: cell.vramStatus,
      clipLatencySec: cell.clipLatencySec,
    };
  });

  // Built-in Rationality & Bottleneck Diagnostics
  const diagnostics: DiagnosticItem[] = [];

  if (!ramCompatible) {
    diagnostics.push({
      id: 'ws-ram-compat',
      level: 'error',
      category: '硬件兼容性',
      title: `内存类型与 CPU 平台不兼容`,
      detail: `${cpu.name} (${cpu.socket}) 仅支持 ${cpu.supportedRamClasses.join(' / ')}，无法安装「${ramType.name}」。`,
      suggestion:
        cpu.supportedRamClasses.includes('ddr5_rdimm')
          ? '请将内存切换为 DDR5 RDIMM ECC（工作站/服务器专用）。'
          : '请将内存切换为消费级 DDR5/DDR4 UDIMM 非 ECC 内存。',
    });
  } else {
    diagnostics.push({
      id: 'ws-ram-ok',
      level: 'pass',
      category: '硬件兼容性',
      title: `CPU 与内存规格匹配（${cpu.memoryChannels} 通道 · 带宽约 ${memoryBandwidthGBps} GB/s）`,
      detail: `${cpu.name} (${cpu.generation}) + ${config.ramCapacityGB}GB ${ramType.name} 可正常点亮运行。`,
    });
  }

  if (config.gpuCount >= 2 && pcieLanesPerGpu < 8) {
    diagnostics.push({
      id: 'ws-pcie-bottleneck',
      level: config.gpuCount >= 4 ? 'error' : 'warn',
      category: 'PCIe 通道瓶颈',
      title: `桌面 CPU 直连 PCIe 通道不足（均摊约 x${pcieLanesPerGpu} / 卡）`,
      detail: `${cpu.name} 仅提供 ${cpu.pcieLanes} 条 PCIe 直连通道，挂载 ${config.gpuCount} 张显卡时将出现通道拆分降速，显著拖慢 Block Swap 与多卡通信。`,
      suggestion: '双卡及以上建议升级至 Xeon w5/w7/w9 或 Threadripper PRO（64–128 条 PCIe 5.0 通道）。',
    });
  }

  const cell720_5 = matrix.find((m) => m.resolution === '720P' && m.durationSec === 5)!;
  const oomCells = matrix.filter((m) => m.vramStatus === 'oom');
  const swapCells = matrix.filter((m) => m.vramStatus === 'block_swap');

  if (oomCells.length > 0) {
    diagnostics.push({
      id: 'ws-oom',
      level: 'error',
      category: '显存/内存容量',
      title: `有 ${oomCells.length} 档规格出现 OOM（显存与系统内存不足）`,
      detail: `例如 ${oomCells[0].resolution}·${oomCells[0].durationSec}s 需约 ${oomCells[0].neededVramGB}GB 显存，超出单卡可用显存 (${usableVramPerCardGB}GB) 与当前 ${config.ramCapacityGB}GB 内存缓冲上限。`,
      suggestion: '建议开启 Block Swap / VL 编码后卸载，切换 H3-22B 剪枝版或 H3-14B Lite，或降精度至 INT8 / GGUF Q4_K_M / 加大内存。',
    });
  } else if (cell720_5.vramStatus === 'block_swap') {
    diagnostics.push({
      id: 'ws-blockswap',
      level: 'warn',
      category: '显存卸载状态',
      title: `720P·5s 触发 ComfyUI Block Swap 卸载（溢出约 ${cell720_5.offloadedGB} GB 至内存）`,
      detail: `当前总需求 ${cell720_5.neededVramGB}GB > 单卡可用显存 ${usableVramPerCardGB}GB；系统内存带宽 ${memoryBandwidthGBps} GB/s，会带来一定耗时增加。`,
      suggestion:
        config.ramCapacityGB < 96
          ? '若计划跑更高分辨率或 33B 完整版，建议内存升级至 96GB–128GB；或改用 Q4_K_M / H3-14B Lite 实现显存直跑。'
          : '可开启「VL 编码后卸载」或换用更大显存显卡（如 4090-48G / 5090 / PRO 6000）消除卸载开销。',
    });
  } else if (swapCells.length > 0) {
    diagnostics.push({
      id: 'ws-swap-high',
      level: 'pass',
      category: '显存调度状态',
      title: `主流 720P·5s 可全量显存直跑（仅 ${swapCells.length} 档高规格触发卸载）`,
      detail: `当前 ${variant.shortName} (${precisionSpec.label}) 基础常驻约 ${baseResidentVramGB}GB，余量健康。`,
    });
  } else {
    diagnostics.push({
      id: 'ws-vram-optimal',
      level: 'pass',
      category: '显存充裕度',
      title: `全部 9 档规格均可全量显存直跑，零 Block Swap 开销`,
      detail: `单卡可用显存 ${usableVramPerCardGB}GB 完全覆盖 DiT + 配套 VL/VAE 及 1080P·15s 激活峰值。`,
    });
  }

  if (config.h3Precision === 'FP4' && !gpu.supportsNativeFp4) {
    diagnostics.push({
      id: 'ws-fp4-compat',
      level: 'warn',
      category: '精度架构匹配',
      title: `${gpu.name} 不支持原生 FP4 Tensor Core`,
      detail: 'Ada 架构运行 NVFP4 需软件反量化模拟，无法发挥完整 2× 算力红利。',
      suggestion: '建议改用 FP8 (e4m3fn)、INT8 (W8A8) 或 GGUF Q4_K_M。',
    });
  }

  if (!config.enableTiledVae) {
    diagnostics.push({
      id: 'ws-tiled-vae',
      level: 'warn',
      category: 'ComfyUI 调优',
      title: '未开启 Tiled VAE 分块解码',
      detail: '1080P 或 10–15s 长镜头在 3D 因果 VAE 解码阶段容易出现瞬时显存尖峰。',
      suggestion: '建议开启 Tiled VAE 分块解码以大幅降低解码峰值显存。',
    });
  }

  if (totalModelDiskGB * 2.5 > config.nvmeCapacityTB * 1000) {
    diagnostics.push({
      id: 'ws-disk',
      level: 'warn',
      category: '存储容量',
      title: `NVMe 容量偏紧（当前 ${config.nvmeCapacityTB}TB）`,
      detail: `单套 MiniMax H3 模型栈占用 ${totalModelDiskGB}GB，考虑 LoRA/ControlNet/多版本权重及输出成片缓存，空间余量较低。`,
      suggestion: '建议创作一体机配置至少 2TB–4TB NVMe SSD。',
    });
  }

  if (config.gpuCount >= 3 && !gpu.isEcc && gpu.tdpW >= 400) {
    diagnostics.push({
      id: 'ws-psu-thermal',
      level: 'warn',
      category: '供电与散热',
      title: `多张高功耗消费卡 (${config.gpuCount}×${gpu.tdpW}W) 整机峰值约 ${peakPowerKw} kW`,
      detail: `普通市电插座与中塔机箱难以压制 ${config.gpuCount} 张厚卡满载积热，建议双路/2000W+ 电源及专业涡轮风道机箱。`,
    });
  }

  const hasErr = diagnostics.some((d) => d.level === 'error');
  const hasWarn = diagnostics.some((d) => d.level === 'warn');
  const overallHealth = hasErr ? 'error' : hasWarn ? 'bottleneck' : 'optimal';

  // Manual ROI (strictly null when no price entered!)
  let roi: WorkstationRoiResult | null = null;
  if (config.workstationPriceWan !== null && config.workstationPriceWan > 0) {
    const benchCell =
      matrix.find((m) => m.resolution === config.roiBenchmarkRes && m.durationSec === config.roiBenchmarkDurSec) ??
      cell720_5;
    const util = Math.max(0.05, Math.min(1, config.utilizationPct / 100));
    const dailyClipsEffective = Math.max(0, Math.round(benchCell.dailyClips * util));
    const monthlyClips = dailyClipsEffective * 30;
    const avgLoadKw = peakPowerKw * (0.45 + 0.45 * util);
    const monthlyElectricityRmb = Math.round(avgLoadKw * config.dailyHours * 30 * config.electricityPriceRmb);
    const monthlyCloudValueRmb = Math.round(monthlyClips * config.cloudPricePerClipRmb);
    const monthlyNetSavingsRmb = monthlyCloudValueRmb - monthlyElectricityRmb;
    const monthlyNetSavingsWan = Math.round((monthlyNetSavingsRmb / 10000) * 100) / 100;
    const priceRmb = config.workstationPriceWan * 10000;
    const monthlyDepreciationRmb = priceRmb / 36;
    const selfCostPerClipRmb =
      monthlyClips > 0 ? Math.round(((monthlyDepreciationRmb + monthlyElectricityRmb) / monthlyClips) * 100) / 100 : 0;
    const savingsPct =
      config.cloudPricePerClipRmb > 0 && monthlyClips > 0
        ? Math.round(((config.cloudPricePerClipRmb - selfCostPerClipRmb) / config.cloudPricePerClipRmb) * 1000) / 10
        : 0;
    const paybackMonths = monthlyNetSavingsRmb > 0 ? Math.round((priceRmb / monthlyNetSavingsRmb) * 10) / 10 : null;
    const paybackDays = paybackMonths !== null ? Math.round(paybackMonths * 30) : null;

    roi = {
      benchmarkRes: benchCell.resolution,
      benchmarkDurSec: benchCell.durationSec,
      workstationPriceWan: config.workstationPriceWan,
      dailyClipsEffective,
      monthlyClips,
      monthlyElectricityRmb,
      monthlyCloudValueRmb,
      monthlyNetSavingsWan,
      selfCostPerClipRmb,
      savingsPct,
      paybackMonths,
      paybackDays,
    };
  }

  return {
    cpu,
    ramType,
    gpu,
    variant,
    precisionSpec,
    memoryBandwidthGBps,
    pcieLanesPerGpu,
    ramCompatible,
    peakPowerKw,
    recommendedPsuW,
    nvmeReadGBps,
    coldLoadSec,
    companionModels,
    totalModelDiskGB,
    baseResidentVramGB,
    usableVramPerCardGB,
    matrix,
    precisionComparison,
    overallHealth,
    diagnostics,
    roi,
    calibrationFactor,
    isCalibrated,
  };
}

export async function analyzeWorkstationWithAi(
  config: WorkstationConfig,
  result: WorkstationResult,
  aiSettings: AiSettingsState
): Promise<{ source: 'cloud' | 'local_fallback'; providerName: string; content: string }> {
  const activeProvider =
    aiSettings.providers.find((p) => p.id === aiSettings.activeProviderId) ?? aiSettings.providers[0];

  const c720 = result.matrix.find((m) => m.resolution === '720P' && m.durationSec === 5)!;
  const c1080 = result.matrix.find((m) => m.resolution === '1080P' && m.durationSec === 10)!;

  if (!isProviderConfigured(activeProvider)) {
    const lines = [
      `【本地专家增强建议 · 未配置云端模型 Key】`,
      `当前整机：${result.cpu.name}（${result.cpu.generation}） / ${config.ramCapacityGB}GB ${result.ramType.name}（带宽约 ${result.memoryBandwidthGBps}GB/s） / ${config.gpuCount}× ${result.gpu.name}`,
      `模型栈：${result.variant.shortName} · ${result.precisionSpec.label} + VL(${config.vlPrecision}${config.vlOffloadAfterEncode ? ', 编码后卸载' : ''}) + 3D VAE(${config.enableTiledVae ? 'Tiled' : '整帧'}) + Audio VAE`,
      ``,
      `1. 性能定位：720P·5s 预估 ${c720.clipLatencySec}s/条（日产约 ${c720.dailyClips} 条，状态：${c720.vramStatus === 'full_vram' ? '显存直跑' : c720.vramStatus === 'block_swap' ? 'BlockSwap卸载' : 'OOM'}）；1080P·10s 预估 ${c1080.clipLatencySec}s/条。`,
      `2. ComfyUI 工作流建议：${config.enableSageAttention ? '已开启 SageAttention，推荐搭配 ComfyUI-KJNodes 固定显存阈值。' : '建议安装 SageAttention / FlashAttn-3 可白捡约 24% 速度。'}${config.enableTeaCache ? ' 已启用 TeaCache。' : ' 短剧草稿阶段推荐开启 TeaCache（阈值 0.15）再提速约 35%。'}`,
      `3. 硬件升级优先级：${result.overallHealth === 'error' ? '优先解决上方标红兼容性/OOM 问题（内存规格或换轻量剪枝版/加大内存）。' : result.pcieLanesPerGpu < 8 ? 'PCIe 通道均摊偏低，多卡扩展建议换 Xeon W 或 Threadripper PRO 平台。' : c720.vramStatus === 'block_swap' ? '最划算升级为加大显存显卡或切换 Q4_K_M / H3-14B Lite 以消除 BlockSwap 损耗。' : '当前瓶颈均衡，如追求更高日产能可直接增加同款显卡走 ComfyUI 多队列并行。'}`,
      ``,
      `提示：点击页面顶部设置图标（⚙）填入 DeepSeek / Qwen / Claude / OpenAI 等 Key 后，可获得云端大模型结合最新社区生态的实时深度评估。`,
    ];
    return {
      source: 'local_fallback',
      providerName: '本地规则增强（未配置云端 Key）',
      content: lines.join('\n'),
    };
  }

  const systemPrompt =
    '你是资深 AI 视频工作站与 ComfyUI 架构专家。请结合用户提交的 MiniMax H3（海螺 3.0）创作一体机硬件选配与内置算法测算结果，输出简洁、务实、可直接执行的中文分析（控制在 300 字左右，分点列明：1. 整机合理性评价 2. 真实瓶颈定位 3. ComfyUI 工作流/精度/节点优化建议 4. 最划算的硬件升级方向）。';

  const userPrompt = [
    `硬件配置：CPU ${result.cpu.name} (${result.cpu.generation}, ${result.cpu.cores}核, ${result.cpu.pcieLanes}条PCIe, ${result.cpu.memoryChannels}通道)；内存 ${config.ramCapacityGB}GB ${result.ramType.name} (带宽约 ${result.memoryBandwidthGBps}GB/s)；GPU ${config.gpuCount}× ${result.gpu.name} (${result.gpu.vramGB}GB, 模式=${config.multiGpuMode})；NVMe ${config.nvmeCapacityTB}TB (${config.nvmeGen})；峰值功耗约 ${result.peakPowerKw}kW。`,
    `模型栈：${result.variant.name} · ${result.precisionSpec.label}；VL编码器 ${config.vlPrecision} (编码后卸载=${config.vlOffloadAfterEncode})；TiledVAE=${config.enableTiledVae}；步数=${config.steps}；SageAttention=${config.enableSageAttention}；TeaCache=${config.enableTeaCache}；torch.compile=${config.enableTorchCompile}；BlockSwap=${config.enableBlockSwap}。`,
    `关键耗时：720P·5s=${c720.clipLatencySec}s (${c720.vramStatus}, 需${c720.neededVramGB}GB)；1080P·10s=${c1080.clipLatencySec}s (${c1080.vramStatus}, 需${c1080.neededVramGB}GB)。`,
    `内置诊断：${result.diagnostics.map((d) => `[${d.level}] ${d.title}`).join('；')}`,
  ].join('\n');

  const content = await sendLlmRequest(
    activeProvider,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    aiSettings.useLocalProxy
  );

  return {
    source: 'cloud',
    providerName: `${activeProvider.name} (${activeProvider.model})`,
    content: content.trim(),
  };
}
