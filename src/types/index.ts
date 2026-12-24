export type Precision = 'FP4' | 'FP8' | 'BF16' | 'INT4';
export type KvType = 'CSA2' | 'Hybrid' | 'DSA' | 'MLA' | 'GQA' | 'DiT' | 'AudioAR' | 'Encoder';
export type ModelModality =
  | 'llm'
  | 'omni'
  | 'embedding'
  | 'rerank'
  | 'ocr'
  | 'guard'
  | 'video'
  | 'image'
  | 'audio'
  | 'asr';
export type Ecosystem = 'NVIDIA' | 'Domestic';
export type ServerFormFactor = 'SXM/OAM' | 'PCIe';
export type CoolingType = 'air' | 'liquid';
export type SizingMode = 'forward' | 'reverse';
export type RdmaFabric = 'IB-NDR-400G' | 'RoCE-400G' | 'RoCE-200G' | 'none';
export type NetworkBoundaryMode = 'intranet_only' | 'dmz_hybrid' | 'air_gapped';
export type ClusterOrchestratorId =
  | 'bare_baseline'
  | 'gpustack'
  | 'nvidia_dynamo'
  | 'sglang_mooncake'
  | 'llmd_aibrix'
  | 'mindie_motor';

export interface ClusterOrchestratorSpec {
  id: ClusterOrchestratorId;
  name: string;
  shortName: string;
  vendor: string;
  badge: string;
  summary: string;
  ecosystemCompat: 'all' | 'NVIDIA' | 'Domestic';
  supportsHeterogeneous: boolean;
  supportsPdDisaggNative: boolean;
  supportsMultiModal: boolean;
  decodeThroughputMult: number;
  ttftLatencyMult: number;
  kvConcurrencyMult: number;
  pdTransferOverheadMs: number;
  multiModelEfficiency: number;
  diffusionThroughputMult: number;
}
export type NetworkTopology = 'rail_optimized' | 'spine_leaf' | 'single_leaf';
export type Oversubscription = 1 | 2 | 3;
export type SwitchRole = 'compute' | 'storage' | 'business' | 'oob';
export type StorageTierType = 'parallel_nvme' | 'distributed_nvme' | 'hybrid_archive';
export type MainTab =
  | 'constellation'
  | 'overall'
  | 'network'
  | 'rack'
  | 'storage'
  | 'exploded'
  | 'bom'
  | 'tco'
  | 'compare';
export type ThemeMode = 'light' | 'dark';
export type AppUiMode = 'wizard' | 'pro' | 'workstation' | 'token_relay' | 'roi' | 'models';
export type ModelCategory =
  | 'DeepSeek'
  | 'Qwen'
  | 'Kimi'
  | 'GLM'
  | 'MiniMax'
  | 'Llama'
  | 'Video'
  | 'Image'
  | 'Omni'
  | 'Audio'
  | 'Embedding'
  | 'Rerank'
  | 'OCR'
  | 'ASR'
  | 'Guard'
  | 'Code'
  | 'Other';

export interface ModelSpec {
  id: string;
  name: string;
  vendor: string;
  modality?: ModelModality;
  category?: ModelCategory;
  releaseTag?: string;
  totalParamsB: number;
  activeParamsB: number;
  /** Optional asymmetric prefill active params (e.g. DeepSeek-V4.1-Flash CED: 8B prefill / 16B decode) */
  prefillActiveParamsB?: number;
  /** Optional sparse conditional memory params (e.g. Engram 196B) */
  engramParamsB?: number;
  isMultimodal?: boolean;
  isMoE: boolean;
  kvType: KvType;
  /** Approx FP16 KV cache bytes per token across all layers (LLM/Omni) */
  kvBytesPerTokenFp16: number;
  maxContextK: number;
  /** Diffusion / Video / Image / Audio specific specs */
  defaultSteps?: number;
  baseVramExtraGB?: number;
  tflopsPerUnitRef?: number;
  nativeAudio?: boolean;
  supportedPrecisions: Precision[];
  defaultPrecision: Precision;
  recommendedEngine: string;
  description: string;
  isCustom?: boolean;
  /** True for closed-source API-only models shown in the encyclopedia (not locally deployable) */
  isClosedSource?: boolean;
  apiPricingHint?: string;
  openSourceAlternatives?: string[];
}

export interface ServerSpec {
  id: string;
  name: string;
  referenceModel: string;
  ecosystem: Ecosystem;
  formFactor: ServerFormFactor;
  hasNvlinkOrHccs: boolean;
  supportsNativeFp4?: boolean;
  isConsumerGpu?: boolean;
  pcieGen?: 4 | 5;
  gpuTdpW?: number;
  psuSpec?: string;
  gpuModel: string;
  gpuCount: number;
  vramPerGpuGB: number;
  /** Aggregate per-GPU HBM/GDDR memory bandwidth in TB/s */
  hbmBandwidthTBps: number;
  /** Dense/effective FP8 compute TFLOPS per GPU (or equivalent BF16*2) */
  fp8TflopsPerGpu: number;
  hostRamGB: number;
  localNvmeTB: number;
  rdmaNicCount: number;
  rdmaNicSpeedGbps: number;
  storageNicCount: number;
  storageNicSpeedGbps: number;
  unitHeightU: number;
  maxPowerKw: number;
  typicalPowerKw: number;
  weightKg: number;
  cooling: CoolingType;
  unitPriceWan: number;
  interconnect: string;
  recommendedSoftware: string;
  isCustom?: boolean;
}

export interface SwitchSpec {
  id: string;
  name: string;
  referenceModel: string;
  role: SwitchRole;
  fabric: 'IB-NDR-400G' | 'RoCE-400G' | 'RoCE-200G' | 'Eth-100G' | 'Eth-25G' | 'Eth-1G';
  portCount: number;
  portSpeedGbps: number;
  unitHeightU: number;
  powerKw: number;
  weightKg: number;
  unitPriceWan: number;
  isCustom?: boolean;
}

export interface StorageSpec {
  id: string;
  name: string;
  referenceModel: string;
  tier: StorageTierType;
  usableTBPerNode: number;
  readGBpsPerNode: number;
  writeGBpsPerNode: number;
  unitHeightU: number;
  powerKw: number;
  weightKg: number;
  nicSpeedGbps: number;
  nicCount: number;
  softwareStack: string;
  unitPriceWan: number;
  isCustom?: boolean;
}

export interface MgmtServerSpec {
  id: string;
  name: string;
  referenceModel: string;
  cpuCores: number;
  ramGB: number;
  usableTB: number;
  unitHeightU: number;
  powerKw: number;
  weightKg: number;
  unitPriceWan: number;
}

export type MultiModelMode = 'dedicated_pools' | 'shared_colocation';

export interface SecondaryModelEntry {
  id: string;
  modelId: string;
  precision: Precision;
  gpuSharePct: number;
  targetConcurrency: number;
  videoResolution?: '480P' | '720P' | '1080P';
  videoDurationSec?: number;
  imageResolution?: '1K' | '2K' | '4K';
}

export interface DeployedModelAllocation {
  entryId: string;
  isPrimary: boolean;
  model: ModelSpec;
  precision: Precision;
  modality: ModelModality;
  modalityLabel: string;
  allocatedGpus: number;
  sharePct: number;
  weightVramGB: number;
  instanceCount: number;
  parallelismLabel: string;
  engineLabel: string;
  primaryThroughputValue: string;
  dailyCapacityValue: string;
  latencyValue: string;
  vramFits: boolean;
  pdEnabled: boolean;
  prefillGpus: number;
  decodeGpus: number;
  kvOffloadEnabled: boolean;
}

export interface SolutionInput {
  id: string;
  name: string;
  customerName: string;
  projectTitle: string;
  brandName: string;
  updatedAt: string;
  notes: string;

  sizingMode: SizingMode;

  // Model & Workload
  modelId: string;
  precision: Precision;
  targetConcurrency: number;
  avgPromptTokens: number;
  avgOutputTokens: number;
  targetTtftMs: number;
  targetTpotMs: number;
  dutyCycleHoursPerDay: number;
  enablePdDisagg: boolean;
  enableKvOffload: boolean;
  enableHaRedundancy: boolean;
  inferenceEngine: string;
  clusterOrchestrator?: ClusterOrchestratorId;

  // Multi-modal workload parameters (optional for backward compatibility)
  videoResolution?: '480P' | '720P' | '1080P';
  videoDurationSec?: number;
  imageResolution?: '1K' | '2K' | '4K';
  diffusionSteps?: number;

  // Multi-model mixed deployment within one inference framework/cluster
  multiModelMode?: MultiModelMode;
  additionalModels?: SecondaryModelEntry[];

  // Hardware & Rack
  serverId: string;
  manualServerCount: number | null;
  manualPrefillRatio: number | null;
  rackHeightU: 42 | 48;
  rackPowerLimitKw: number;
  coolingType: CoolingType;
  pue: number;

  // Network
  rdmaFabric: RdmaFabric;
  topology: NetworkTopology;
  oversubscription: Oversubscription;
  enableDedicatedStoragePlane: boolean;
  enableOobPlane: boolean;
  networkBoundaryMode?: NetworkBoundaryMode;
  enableTokenGatewayHa?: boolean;
  enablePerimeterFirewall?: boolean;
  enableBastionHost?: boolean;
  enableNetworkMgmtNode?: boolean;

  // Storage
  storageId: string;
  modelVersionsCount: number;
  kvOffloadCapacityTB: number;
  auditRetentionDays: number;
  manualStorageNodes: number | null;
  archiveNodes: number;

  // Commercial / TCO
  depreciationYears: number;
  electricityPriceRmb: number;
  annualOmRatePct: number;
  cloudApiPricePerMTokens: number;
  priceOverrides: Record<string, number>;
}

export interface WorkloadOutputSummary {
  modality: ModelModality;
  modalityLabel: string;
  isDiffusion: boolean;
  primaryThroughputLabel: string;
  primaryThroughputValue: string;
  dailyCapacityLabel: string;
  dailyCapacityValue: string;
  dailyCapacityUnits: number; // M Tokens, video clips, K images, or audio hours per day
  dailyCapacityUnitLabel: string;
  latencyLabel: string;
  latencyValue: string;
  secondaryMetricLabel: string;
  secondaryMetricValue: string;
  unitCostLabel: string;
  unitCostUnit: string;
  defaultCloudUnitPriceRmb: number;
  /** For diffusion pipelines */
  clipLatencySec?: number;
  videoDailyHours?: number;
  audioRtf?: number;
}

export interface ComputeResult {
  model: ModelSpec;
  server: ServerSpec;
  precision: Precision;
  workload: WorkloadOutputSummary;
  bytesPerParam: number;
  weightVramPerInstanceGB: number;
  kvCachePerReqMB: number;
  minGpusPerInstance: number;
  serversPerInstance: number;
  totalGpuServers: number;
  totalGpus: number;
  totalVramGB: number;
  totalHostRamGB: number;
  totalLocalNvmeTB: number;
  isServerCountOverridden: boolean;
  isPrefillRatioOverridden: boolean;
  enablePdDisagg: boolean;
  instanceCount: number;
  prefillServers: number;
  decodeServers: number;
  haSpareServers: number;
  parallelismLabel: string;
  tpDegree: number;
  epDegree: number;
  dpDegree: number;
  // Performance KPIs
  maxConcurrencyByVram: number;
  estimatedConcurrency: number;
  estimatedTtftMs: number;
  estimatedTpotMs: number;
  sustainedDecodeTps: number;
  sustainedTotalTps: number;
  peakTotalTps: number;
  dailyTokensBillion: number;
  annualTokensTrillion: number;
  vramUtilizationPct: number;
  meetsSlaConcurrency: boolean;
  meetsSlaLatency: boolean;
  recommendedEngine: string;
  orchestrator: ClusterOrchestratorSpec;
  orchestratorGainSummary: string;
  mgmtServerCount: number;
  // Multi-model mixed deployment breakdown
  isMultiModel: boolean;
  multiModelMode: MultiModelMode;
  deployedModels: DeployedModelAllocation[];
}

export interface NetworkPlaneSummary {
  id: 'compute' | 'storage' | 'business' | 'oob';
  name: string;
  enabled: boolean;
  fabricLabel: string;
  topologyLabel: string;
  spineSwitch: SwitchSpec | null;
  spineCount: number;
  leafSwitch: SwitchSpec | null;
  leafCount: number;
  totalHostPorts: number;
  totalBisectionTbps: number;
  oversubscriptionLabel: string;
  transceiverCount: number;
  transceiverSpec: string;
  cableCount: number;
  cableSpec: string;
  railsPerNode: number;
  note: string;
}

export interface NetworkSecuritySummary {
  boundaryMode: NetworkBoundaryMode;
  boundaryLabel: string;
  tokenGatewayCount: number;
  firewallCount: number;
  bastionCount: number;
  nmsNodeCount: number;
  airGapGateCount: number;
  totalSecurityPowerKw: number;
  totalSecurityWeightKg: number;
  extraBizPorts: number;
  extraOobPorts: number;
  summaryNote: string;
}

export interface NetworkResult {
  computePlane: NetworkPlaneSummary;
  storagePlane: NetworkPlaneSummary;
  businessPlane: NetworkPlaneSummary;
  oobPlane: NetworkPlaneSummary;
  security: NetworkSecuritySummary;
  totalSwitches: number;
  totalTransceivers: number;
  totalCables: number;
  totalSwitchPowerKw: number;
  totalSwitchWeightKg: number;
}

export interface StorageTierInfo {
  tier: 'L1' | 'L2' | 'L3' | 'L4';
  name: string;
  medium: string;
  capacityTB: number;
  bandwidthGBps: number;
  latencyLabel: string;
  role: string;
  color: string;
}

export interface StorageResult {
  storageSpec: StorageSpec;
  archiveSpec: StorageSpec;
  parallelNodes: number;
  isStorageNodesOverridden: boolean;
  archiveNodes: number;
  requiredModelWeightTB: number;
  requiredKvOffloadTB: number;
  requiredAuditTB: number;
  totalUsableTB: number;
  aggregateReadGBps: number;
  aggregateWriteGBps: number;
  modelColdStartSec: number;
  kvCacheHitBoostPct: number;
  tiers: StorageTierInfo[];
  softwareStack: string;
}

export type RackUnitCategory =
  | 'gpu_server'
  | 'prefill_server'
  | 'decode_server'
  | 'mgmt_server'
  | 'firewall_appliance'
  | 'token_gateway'
  | 'bastion_host'
  | 'nms_server'
  | 'spine_switch'
  | 'leaf_switch'
  | 'storage_switch'
  | 'biz_switch'
  | 'oob_switch'
  | 'storage_node'
  | 'archive_node'
  | 'patch_panel'
  | 'pdu_blank';

export interface RackUnitItem {
  id: string;
  startU: number;
  heightU: number;
  category: RackUnitCategory;
  label: string;
  sublabel: string;
  detail: string;
  powerKw: number;
  weightKg: number;
  cooling?: CoolingType;
  portSummary?: string;
}

export interface RackDefinition {
  id: string;
  index: number;
  name: string;
  role: 'unified' | 'core' | 'compute' | 'storage';
  roleLabel: string;
  heightU: 42 | 48;
  powerLimitKw: number;
  coolingType: CoolingType;
  usedU: number;
  totalPowerKw: number;
  maxPowerKw: number;
  totalWeightKg: number;
  units: RackUnitItem[];
  signature: string;
}

export interface DcInfraSummary {
  totalRacks: number;
  computeRacks: number;
  coreRacks: number;
  unifiedRacks: number;
  totalItTypicalPowerKw: number;
  totalItMaxPowerKw: number;
  facilityPowerKw: number;
  upsCapacityKva: number;
  coolingLoadKw: number;
  coolingLoadRT: number;
  totalWeightKg: number;
  estimatedAreaSqm: number;
  avgPowerPerRackKw: number;
  maxPowerPerRackKw: number;
  avgFloorLoadKgPerSqm: number;
  rackSpecLabel: string;
  pue: number;
  coolingType: CoolingType;
}

export type BomCategory =
  | 'compute'
  | 'software'
  | 'network'
  | 'optics'
  | 'storage'
  | 'security'
  | 'mgmt'
  | 'infra';

export interface BomItem {
  key: string;
  category: BomCategory;
  categoryLabel: string;
  name: string;
  spec: string;
  quantity: number;
  unit: string;
  defaultUnitPriceWan: number;
  unitPriceWan: number | null;
  hasPrice: boolean;
  isPriceOverridden: boolean;
  subtotalWan: number | null;
  remarks: string;
}

export interface TcoResult {
  hasPricing: boolean;
  pricedItemCount: number;
  totalItemCount: number;
  hardwareCapexWan: number;
  softwareCapexWan: number;
  capexWan: number;
  capexByCategory: Record<BomCategory, number>;
  annualPowerOpexWan: number;
  annualOmOpexWan: number;
  annualOpexWan: number;
  totalOpexWan: number;
  totalTcoWan: number;
  depreciationYears: number;
  monthlyTotalCostWan: number;
  costPerMillionTokensRmb: number;
  cloudCostPerMillionTokensRmb: number;
  /** Modality-aware unit cost (元/M Tokens, 元/条, 元/千张, 元/小时) */
  unitCostLabel: string;
  unitCostUnit: string;
  selfUnitCostRmb: number;
  cloudUnitCostRmb: number;
  annualCloudApiCostWan: number;
  annualSavingsWan: number;
  savingsPct: number;
  paybackMonths: number | null;
  utilizationCurve: {
    utilizationPct: number;
    dailyTokensBillion: number;
    selfCostPerM: number;
    cloudCostPerM: number;
  }[];
}

export type DiagnosticLevel = 'pass' | 'warn' | 'error';

export interface DiagnosticItem {
  id: string;
  level: DiagnosticLevel;
  category: string;
  title: string;
  detail: string;
  suggestion?: string;
}

export type KeyPointStatus = 'optimal' | 'attention' | 'bottleneck';

export interface ServerKeyPoint {
  id: string;
  index: number;
  layerIndex: number; // 0 = Cooling Top ... 5 = PSU/Chassis Bottom
  title: string;
  shortLabel: string;
  status: KeyPointStatus;
  metricValue: string;
  whyCritical: string;
  currentEvaluation: string;
  deliveryTips: string[];
}

export interface CalculatedSolution {
  input: SolutionInput;
  compute: ComputeResult;
  network: NetworkResult;
  storage: StorageResult;
  racks: RackDefinition[];
  dcInfra: DcInfraSummary;
  bom: BomItem[];
  tco: TcoResult;
  diagnostics: DiagnosticItem[];
}

export interface SolutionTemplate {
  id: string;
  name: string;
  tag: string;
  ecosystem: Ecosystem;
  summary: string;
  input: Omit<SolutionInput, 'id' | 'updatedAt'>;
}

// === Embedded AI Advisor & Multi-Provider Settings ===
export type AiApiProtocol = 'openai_compatible' | 'anthropic';

export interface AiProviderConfig {
  id: string;
  name: string;
  isPreset: boolean;
  protocol: AiApiProtocol;
  baseUrl: string;
  apiKey: string;
  model: string;
  note?: string;
}

export interface AiSettingsState {
  activeProviderId: string;
  useLocalProxy: boolean;
  providers: AiProviderConfig[];
}

export interface AiRecommendation {
  analysisSummary: string;
  scenarioId: 'llm' | 'video' | 'image' | 'audio' | 'mixed';
  modelId: string;
  precision: Precision;
  additionalModels: SecondaryModelEntry[];
  multiModelMode: MultiModelMode;
  serverId: string;
  sizingMode: SizingMode;
  manualServerCount: number | null;
  targetConcurrency: number;
  dutyCycleHoursPerDay: number;
  coolingType: CoolingType;
  networkBoundaryMode: NetworkBoundaryMode;
  enableTokenGatewayHa: boolean;
  enablePerimeterFirewall: boolean;
  enableBastionHost: boolean;
  enableNetworkMgmtNode: boolean;
  clusterOrchestrator?: ClusterOrchestratorId;
  reliabilityTier: 'economy' | 'standard' | 'flagship';
  customerName?: string;
  projectTitle?: string;
  reasoningBullets: string[];
  source: 'cloud' | 'local_heuristic';
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  recommendation?: AiRecommendation;
  error?: boolean;
}

// === Export Ledger Database & Future Desktop EXE Bridge ===
export type ExportFormat = 'pptx' | 'docx' | 'xlsx' | 'csv' | 'md' | 'json' | 'pdf';

export interface PptTemplateProfile {
  id: string;
  fileName: string;
  uploadedAt: string;
  slideWidthIn: number;
  slideHeightIn: number;
  aspectLabel: string;
  primaryColor: string;
  secondaryColor: string;
  darkColor: string;
  lightBgColor: string;
  textColor: string;
  subTextColor: string;
  swatches: string[];
  majorFont: string;
  minorFont: string;
  isCoverDark: boolean;
  isContentDark: boolean;
  coverBgColor?: string;
  contentBgColor?: string;
  coverBgDataUrl?: string;
  contentBgDataUrl?: string;
  logoDataUrl?: string;
  logoAspect?: number;
  slideCount: number;
}

export interface PptTemplateApplyOptions {
  applyColorsAndFonts: boolean;
  applyBackgrounds: boolean;
  applyLogo: boolean;
  preserveTemplateHeader: boolean;
}

export interface ExportRecord {
  id: string;
  exportedAt: string;
  format: ExportFormat;
  fileName: string;
  projectId: string;
  projectName: string;
  customerName: string;
  modelSummary: string;
  serverSummary: string;
  totalGpus: number;
  capexWan: number | null;
  boundaryLabel: string;
  snapshotInput: SolutionInput;
}

// === Creator Workstation Configurator (MiniMax H3 · ComfyUI) ===
export type WorkstationPrecision = 'BF16' | 'FP8' | 'INT8' | 'FP4' | 'Q6_K' | 'Q4_K_M';
export type WorkstationVlPrecision = 'BF16' | 'FP8' | 'INT8' | 'INT4';
export type H3VariantId = 'h3_33b_official' | 'h3_22b_pruned' | 'h3_14b_lite' | 'h3_33b_turbo';
export type WorkstationCpuCategory =
  | 'consumer_value'
  | 'consumer_flagship'
  | 'workstation_pro'
  | 'server_epyc';
export type WorkstationRamFormClass = 'ddr4_udimm' | 'ddr5_udimm' | 'ddr5_rdimm';
export type WorkstationRamTypeId =
  | 'ddr4_3200_udimm'
  | 'ddr5_5600_udimm'
  | 'ddr5_6400_udimm'
  | 'ddr5_4800_rdimm'
  | 'ddr5_5600_rdimm'
  | 'ddr5_6400_rdimm';

export interface WorkstationConfig {
  cpuId: string;
  ramTypeId: WorkstationRamTypeId;
  ramCapacityGB: number;
  gpuId: string;
  gpuCount: number;
  multiGpuMode: 'multi_worker' | 'usp_parallel';
  nvmeGen: 'pcie4' | 'pcie5';
  nvmeCapacityTB: number;
  h3VariantId: H3VariantId;
  h3Precision: WorkstationPrecision;
  vlPrecision: WorkstationVlPrecision;
  vlOffloadAfterEncode: boolean;
  enableTiledVae: boolean;
  steps: number;
  dailyHours: number;
  enableSageAttention: boolean;
  enableTeaCache: boolean;
  enableTorchCompile: boolean;
  enableBlockSwap: boolean;
  enableCfg: boolean;
  measured720p5sSecPerIt: number | null;
  // Manual pricing (null = hide all price/ROI outputs)
  workstationPriceWan: number | null;
  roiBenchmarkRes: '480P' | '720P' | '1080P';
  roiBenchmarkDurSec: 5 | 10 | 15;
  cloudPricePerClipRmb: number;
  utilizationPct: number;
  electricityPriceRmb: number;
}

// === Token Relay Economics & Cloud vs Local Decision Engine ===
export type TokenComplianceLevel = 'general' | 'sensitive_maskable' | 'strict_airgap';
export type TokenTrafficPattern = 'steady' | 'workday' | 'bursty';
export type TokenModelNeed = 'open_source_ok' | 'need_closed_flagship';
export type TokenOpsCapability = 'no_gpu_ops' | 'basic_it' | 'pro_ai_team';
export type TokenLaunchUrgency = 'immediate' | 'can_wait';

export interface TokenRelayConfig {
  // Scene 1: Enterprise Chat / RAG
  enableChatScene: boolean;
  chatDau: number;
  chatTurnsPerUserPerDay: number;
  chatAvgInputTokens: number;
  chatAvgOutputTokens: number;
  chatWorkDaysPerMonth: number;
  // Scene 2: Coding Copilot / AI Agent
  enableAgentScene: boolean;
  agentUsers: number;
  agentCallsPerDay: number;
  agentAvgInputTokens: number;
  agentAvgOutputTokens: number;
  agentMultiStepMultiplier: number;
  agentWorkDaysPerMonth: number;
  // Scene 3: Document / Batch Processing
  enableDocScene: boolean;
  docCountPerMonth: number;
  docAvgCharsInput: number;
  docAvgCharsOutput: number;
  // Scene 4: Direct Known Monthly Bill
  enableDirectScene: boolean;
  directMonthlyInputM: number;
  directMonthlyOutputM: number;
  // Shared Workload Factors
  promptCacheHitPct: number;
  peakToAvgRatio: number;
  // Pricing (RMB per Million Tokens)
  pricePresetLabel: string;
  officialInputPricePerM: number;
  officialOutputPricePerM: number;
  officialCachePricePerM: number;
  relayInputPricePerM: number;
  relayOutputPricePerM: number;
  relayCachePricePerM: number;
  // Internal Seller Cost (hidden from client by default)
  showInternalMargin: boolean;
  upstreamInputCostPerM: number;
  upstreamOutputCostPerM: number;
  upstreamCacheCostPerM: number;
  // Local On-Premise Deployment (null = unpriced)
  localCapexWan: number | null;
  localDepreciationYears: number;
  localAnnualPowerWan: number;
  localAnnualOpsWan: number;
  // 5 Non-Price Enterprise Decision Dimensions
  complianceLevel: TokenComplianceLevel;
  trafficPattern: TokenTrafficPattern;
  modelNeed: TokenModelNeed;
  opsCapability: TokenOpsCapability;
  launchUrgency: TokenLaunchUrgency;
}

// === Token Factory ROI / Investment Return Analysis Engine ===
export type RoiDepreciationMethod = 'straight_line' | 'double_declining' | 'sum_of_years';
export type RoiRevenueMode = 'replace_cloud' | 'sell_tokens' | 'hybrid';

export interface FactoryRoiConfig {
  // Optional temporary manual CAPEX override when solution BOM has no prices yet (null = strictly use BOM prices)
  manualCapexOverrideWan: number | null;
  // One-time extra CAPEX items (万元)
  facilityFitoutWan: number;
  integrationFeeWan: number;
  contingencyPct: number;

  // Horizon & Depreciation / Salvage
  horizonYears: number;
  depreciationMethod: RoiDepreciationMethod;
  gpuDepreciationYears: number | null; // null = sync with solution.input.depreciationYears
  gpuSalvagePct: number;
  infraDepreciationYears: number;
  infraSalvagePct: number;
  softwareAmortizationYears: number;
  includeTerminalValue: boolean;

  // Electricity & Cooling Power (null = sync with active solution)
  electricityPriceRmb: number | null;
  pueOverride: number | null;
  touPriceFactor: number; // 峰谷分时电价折算系数 (e.g. 0.85~1.15)
  idlePowerRatioPct: number; // GPU 空载待机功耗占典型满载功耗比例 (%)
  operatingDaysPerYear: number;
  operatingHoursPerDay: number | null; // null = sync with input.dutyCycleHoursPerDay
  annualPowerEscalationPct: number;

  // Other Annual OPEX
  rackLeasePerRackMonthRmb: number; // IDC 机柜托管费 (元/柜·月), 自建填 0
  annualBandwidthWan: number; // 专线/公网BGP/防DDoS带宽年费 (万元/年)
  annualOmRatePct: number | null; // null = sync with input.annualOmRatePct
  firstYearWarrantyFree: boolean; // 首年原厂质保免维保
  annualSoftwareSubWan: number; // 调度/监控/商业模型软件年度订阅费 (万元/年)
  opsHeadcount: number; // 专职运维人数
  opsAnnualSalaryWan: number; // 人均年综合人力成本 (万元/人·年)
  annualInsuranceAuditWan: number; // 设备保险/等保测评/合规审计费 (万元/年)
  opexEscalationPct: number; // 除电费外其他 OPEX 年通胀率 (%)

  // Output / Revenue / Business Model
  revenueMode: RoiRevenueMode;
  utilizationPct: number; // 目标稳态平均利用率 (%)
  availabilityPct: number; // 系统有效可用率 SLA (%)
  rampYear1Pct: number; // 第 1 年产能爬坡达成率 (%)
  rampYear2Pct: number; // 第 2 年产能爬坡达成率 (%)
  rampYear3PlusPct: number; // 第 3 年及以后达成率 (%)
  selfUseSharePct: number; // hybrid 模式下内部自用占比 (%)
  cloudBenchPriceOverride: number | null; // null = sync with input.cloudApiPricePerMTokens
  sellUnitPriceRmb: number | null; // 对外售卖单价 (null = default 80% of cloud bench price)
  sellThroughPct: number; // 对外售卖变现/实收率 (扣除免费额度/损耗折让 %)
  annualApiPriceDecayPct: number; // 市场 API 单价年降幅压力测试 (%)
  channelFeePct: number; // 渠道/支付/税金附加费率 (%)
  badDebtPct: number; // 坏账/回款折损率 (%)
  extraAnnualValueWan: number; // 附加年化收益（合规免险/专属实例/增值服务，万元/年）

  // Financing & Tax
  equityPct: number; // 自有资金比例 (%), 剩余为债务融资
  interestRatePct: number; // 年化融资利率 (%)
  discountRatePct: number; // 折现率 / WACC (%)
  taxRatePct: number; // 企业所得税率 (%)
}
