import {
  BUILTIN_MGMT_SERVER,
  BUILTIN_MODELS,
  BUILTIN_ORCHESTRATORS,
  BUILTIN_SECURITY_APPLIANCES,
  BUILTIN_SERVERS,
  BUILTIN_STORAGES,
  BUILTIN_SWITCHES,
  KV_PRECISION_SCALE,
  PRECISION_BYTES,
} from '../data/catalog';
import type {
  BomCategory,
  BomItem,
  CalculatedSolution,
  ClusterOrchestratorSpec,
  ComputeResult,
  DcInfraSummary,
  DeployedModelAllocation,
  DiagnosticItem,
  ModelSpec,
  MultiModelMode,
  NetworkBoundaryMode,
  NetworkPlaneSummary,
  NetworkResult,
  NetworkSecuritySummary,
  RackDefinition,
  RackUnitItem,
  SecondaryModelEntry,
  ServerSpec,
  SolutionInput,
  StorageResult,
  StorageSpec,
  StorageTierInfo,
  SwitchSpec,
  TcoResult,
} from '../types';

export interface CatalogData {
  models: ModelSpec[];
  servers: ServerSpec[];
  switches: SwitchSpec[];
  storages: StorageSpec[];
}

export function getDefaultCatalog(): CatalogData {
  return {
    models: BUILTIN_MODELS,
    servers: BUILTIN_SERVERS,
    switches: BUILTIN_SWITCHES,
    storages: BUILTIN_STORAGES,
  };
}

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

function findSwitchByFabric(switches: SwitchSpec[], fabric: SwitchSpec['fabric']): SwitchSpec {
  return switches.find((s) => s.fabric === fabric) ?? switches[0];
}

function resolveOrchestrator(id: SolutionInput['clusterOrchestrator']): {
  orchestrator: ClusterOrchestratorSpec;
  orchestratorGainSummary: string;
} {
  const orchestrator = BUILTIN_ORCHESTRATORS.find((o) => o.id === id) ?? BUILTIN_ORCHESTRATORS[0];
  const orchestratorGainSummary =
    orchestrator.id === 'bare_baseline'
      ? '1.0× 裸跑物理基线'
      : `较裸跑：吞吐 +${Math.round((orchestrator.decodeThroughputMult - 1) * 100)}% · TTFT -${Math.round(
          (1 - orchestrator.ttftLatencyMult) * 100
        )}% · KV并发 +${Math.round((orchestrator.kvConcurrencyMult - 1) * 100)}%`;
  return { orchestrator, orchestratorGainSummary };
}

function calcInstancePerf(
  model: ModelSpec,
  server: ServerSpec,
  precision: SolutionInput['precision'],
  gpusPerInstance: number,
  enablePdDisagg: boolean,
  enableKvOffload: boolean,
  avgPromptTokens: number,
  avgOutputTokens: number,
  orchestrator: ClusterOrchestratorSpec = BUILTIN_ORCHESTRATORS[0]
): {
  kvCachePerReqMB: number;
  weightVramPerInstanceGB: number;
  maxConcurrencyPerInstance: number;
  decodeTpsPerInstance: number;
  prefillTpsPerInstance: number;
  estTpotMs: number;
  estTtftMs: number;
} {
  const bytesPerParam = PRECISION_BYTES[precision];
  const weightVramPerInstanceGB = model.totalParamsB * bytesPerParam * 1.07; // 7% activation + workspace overhead
  const kvScale = KV_PRECISION_SCALE[precision];
  const totalCtx = Math.max(256, avgPromptTokens + avgOutputTokens);
  const kvCachePerReqMB = (totalCtx * model.kvBytesPerTokenFp16 * kvScale) / (1024 * 1024);

  const totalInstanceVramGB = gpusPerInstance * server.vramPerGpuGB;
  const usableVramForKvGB = Math.max(0, totalInstanceVramGB * 0.90 - weightVramPerInstanceGB);
  const kvBoostFactor = (enableKvOffload ? 1.35 : 1.0) * orchestrator.kvConcurrencyMult;
  const maxConcurrencyPerInstance = Math.max(
    1,
    Math.floor(((usableVramForKvGB * 1024) / Math.max(0.05, kvCachePerReqMB)) * kvBoostFactor)
  );

  // Decode speed bound by HBM/GDDR bandwidth reading active parameters per token (with realistic MFU/BW utilization)
  const activeParamBytes = model.activeParamsB * bytesPerParam;
  const totalHbmBwGBps = gpusPerInstance * server.hbmBandwidthTBps * 1000;
  const bwEfficiency = model.isMoE ? 0.56 : 0.65;
  const pdEfficiency = enablePdDisagg ? 1.28 : 1.0;
  // PCIe without NVLink/HCCS incurs ~18% all-reduce overhead when TP >= 4
  const pcieInterconnectPenalty = !server.hasNvlinkOrHccs && gpusPerInstance >= 4 ? 0.82 : 1.0;
  // Batch efficiency curve — throughput per instance scales with concurrency up to saturation
  const effectiveBatchFactor = model.isMoE ? 1.45 : 1.15;
  const singleStreamDecodeTps =
    ((totalHbmBwGBps * 0.62) / Math.max(0.5, activeParamBytes)) * pcieInterconnectPenalty;
  // Sustained multi-user decode throughput per instance
  const decodeTpsPerInstance = Math.max(
    10,
    ((totalHbmBwGBps * bwEfficiency) / Math.max(0.5, activeParamBytes * 0.42)) *
      pdEfficiency *
      effectiveBatchFactor *
      pcieInterconnectPenalty *
      orchestrator.decodeThroughputMult *
      (model.totalParamsB >= 400 ? 0.36 : model.totalParamsB >= 200 ? 0.52 : 0.72)
  );

  // Estimate per-user TPOT at ~60% of max concurrency (lower with PD disaggregation)
  const baseTpotMs = 1000 / Math.max(8, singleStreamDecodeTps * (enablePdDisagg ? 0.85 : 0.65));
  const estTpotMs = Math.max(8, Math.min(250, Math.round(baseTpotMs * 10) / 10));

  // Prefill speed bound by compute TFLOPS (supports asymmetric CED prefillActiveParamsB, e.g. DeepSeek-V4.1-Flash 8B/16B)
  const prefillActiveB = model.prefillActiveParamsB ?? model.activeParamsB;
  const precisionComputeScale =
    precision === 'BF16'
      ? 0.5
      : precision === 'FP4'
      ? server.supportsNativeFp4
        ? 1.55
        : 1.18
      : precision === 'INT4'
      ? 1.25
      : 1.0;
  const instanceTflops = gpusPerInstance * server.fp8TflopsPerGpu * precisionComputeScale;
  const mfu = (model.isMoE ? 0.34 : 0.44) * pcieInterconnectPenalty;
  const prefillTpsPerInstance = Math.max(
    500,
    (instanceTflops * 1e12 * mfu) / (2 * Math.max(1, prefillActiveB) * 1e9)
  );

  // TTFT includes queueing + single prompt prefill + KV transfer overhead if PD disagg, scaled by orchestrator prefix-cache routing
  const singlePrefillMs = (avgPromptTokens / (prefillTpsPerInstance * 0.35)) * 1000;
  const pdTransferMs = enablePdDisagg ? orchestrator.pdTransferOverheadMs : 0;
  const estTtftMs = Math.max(100, Math.round((singlePrefillMs + pdTransferMs + 80) * orchestrator.ttftLatencyMult));

  return {
    kvCachePerReqMB,
    weightVramPerInstanceGB,
    maxConcurrencyPerInstance,
    decodeTpsPerInstance,
    prefillTpsPerInstance,
    estTpotMs,
    estTtftMs,
  };
}

function evaluateSingleModelOnGpus(
  entryId: string,
  isPrimary: boolean,
  model: ModelSpec,
  server: ServerSpec,
  precision: SolutionInput['precision'],
  allocatedGpus: number,
  sharePct: number,
  dutyCycleHoursPerDay: number,
  opts: {
    targetConcurrency: number;
    avgPromptTokens: number;
    avgOutputTokens: number;
    enablePdDisagg: boolean;
    enableKvOffload: boolean;
    videoResolution?: '480P' | '720P' | '1080P';
    videoDurationSec?: number;
    imageResolution?: '1K' | '2K' | '4K';
    diffusionSteps?: number;
    dutyFraction?: number;
    orchestrator?: ClusterOrchestratorSpec;
    isMultiModelPool?: boolean;
    manualPrefillRatio?: number | null;
  }
): DeployedModelAllocation {
  const bytesPerParam = PRECISION_BYTES[precision];
  const modality = model.modality ?? 'llm';
  const dutyFraction = Math.max(0.05, Math.min(1, opts.dutyFraction ?? 1));
  const safeGpus = Math.max(0, allocatedGpus);
  const effectiveHours = dutyCycleHoursPerDay * dutyFraction;
  const orch = opts.orchestrator ?? BUILTIN_ORCHESTRATORS[0];
  const mmEff = opts.isMultiModelPool ? orch.multiModelEfficiency : 1.0;

  if (
    modality === 'embedding' ||
    modality === 'rerank' ||
    modality === 'ocr' ||
    modality === 'asr' ||
    modality === 'guard'
  ) {
    const extraVram = model.baseVramExtraGB ?? (modality === 'ocr' ? 3.5 : modality === 'guard' ? 2.5 : 1.5);
    const weightVramGB = Math.round((model.totalParamsB * bytesPerParam * 1.08 + extraVram) * 10) / 10;
    const vramFits = safeGpus >= 1 && safeGpus * server.vramPerGpuGB >= weightVramGB * 1.05;
    const minGpusPerInstance = Math.max(1, nextPow2(Math.ceil((weightVramGB / 0.85) / server.vramPerGpuGB)));
    const instanceCount = vramFits ? Math.max(1, Math.floor(safeGpus / minGpusPerInstance)) : 0;

    const precisionComputeScale =
      precision === 'BF16'
        ? 0.55
        : precision === 'FP4'
        ? server.supportsNativeFp4
          ? 1.5
          : 1.18
        : precision === 'INT4'
        ? 1.25
        : 1.0;
    const mfu = modality === 'asr' ? 0.35 : modality === 'ocr' ? 0.44 : 0.52;
    const instanceEffectiveTflops =
      minGpusPerInstance * server.fp8TflopsPerGpu * precisionComputeScale * mfu * orch.decodeThroughputMult * mmEff;
    const engineLabel =
      server.ecosystem === 'Domestic' ? 'MindIE / Triton' : model.recommendedEngine.split('/')[0].trim();

    if (modality === 'embedding') {
      const refTflops = model.tflopsPerUnitRef ?? 0.25; // per ~16 items batch
      const batchSec = Math.max(0.002, refTflops / Math.max(1, instanceEffectiveTflops));
      const qps = instanceCount > 0 ? Math.max(10, Math.round((instanceCount * 16) / batchSec)) : 0;
      const dailyWan = Math.round(((qps * effectiveHours * 3600) / 10000) * 10) / 10;
      return {
        entryId,
        isPrimary,
        model,
        precision,
        modality,
        modalityLabel: '向量嵌入 Embedding',
        allocatedGpus: safeGpus,
        sharePct: Math.round(sharePct * 10) / 10,
        weightVramGB,
        instanceCount,
        parallelismLabel: `DP${instanceCount} 向量批处理`,
        engineLabel,
        primaryThroughputValue: `${qps.toLocaleString()} 条/秒`,
        dailyCapacityValue: `${dailyWan.toLocaleString()} 万条/天`,
        latencyValue: `${Math.max(4, Math.round(batchSec * 1000 + 3))} ms/批`,
        vramFits,
        pdEnabled: false,
        prefillGpus: 0,
        decodeGpus: 0,
        kvOffloadEnabled: false,
      };
    }

    if (modality === 'rerank') {
      const refTflops = model.tflopsPerUnitRef ?? 0.35; // per ~16 query-doc pairs
      const batchSec = Math.max(0.003, refTflops / Math.max(1, instanceEffectiveTflops));
      const qps = instanceCount > 0 ? Math.max(10, Math.round((instanceCount * 16) / batchSec)) : 0;
      const dailyWan = Math.round(((qps * effectiveHours * 3600) / 10000) * 10) / 10;
      return {
        entryId,
        isPrimary,
        model,
        precision,
        modality,
        modalityLabel: '精排重排 Reranker',
        allocatedGpus: safeGpus,
        sharePct: Math.round(sharePct * 10) / 10,
        weightVramGB,
        instanceCount,
        parallelismLabel: `DP${instanceCount} 交叉精排`,
        engineLabel,
        primaryThroughputValue: `${qps.toLocaleString()} 对/秒`,
        dailyCapacityValue: `${dailyWan.toLocaleString()} 万次/天`,
        latencyValue: `${Math.max(6, Math.round(batchSec * 1000 + 5))} ms/次`,
        vramFits,
        pdEnabled: false,
        prefillGpus: 0,
        decodeGpus: 0,
        kvOffloadEnabled: false,
      };
    }

    if (modality === 'ocr') {
      const refTflops = model.tflopsPerUnitRef ?? 4.5; // per page
      const pageSec = Math.max(0.04, refTflops / Math.max(1, instanceEffectiveTflops));
      const pagesPerSec = instanceCount > 0 ? Math.max(1, Math.round((instanceCount / pageSec) * 10) / 10) : 0;
      const dailyWan = Math.round(((pagesPerSec * effectiveHours * 3600) / 10000) * 10) / 10;
      return {
        entryId,
        isPrimary,
        model,
        precision,
        modality,
        modalityLabel: '文档解析 OCR',
        allocatedGpus: safeGpus,
        sharePct: Math.round(sharePct * 10) / 10,
        weightVramGB,
        instanceCount,
        parallelismLabel: `DP${instanceCount} 文档流水线`,
        engineLabel,
        primaryThroughputValue: `${pagesPerSec.toLocaleString()} 页/秒`,
        dailyCapacityValue: `${dailyWan.toLocaleString()} 万页/天`,
        latencyValue: `${Math.max(40, Math.round(pageSec * 1000))} ms/页`,
        vramFits,
        pdEnabled: false,
        prefillGpus: 0,
        decodeGpus: 0,
        kvOffloadEnabled: false,
      };
    }

    if (modality === 'asr') {
      const refTflops = model.tflopsPerUnitRef ?? 18; // per 60s audio
      const unitLatencySec = Math.max(0.12, refTflops / Math.max(1, instanceEffectiveTflops));
      const rtf = Math.max(0.005, Math.round((unitLatencySec / 60) * 1000) / 1000);
      const maxConc = instanceCount > 0 ? Math.max(1, Math.floor((instanceCount * 0.9) / rtf)) : 0;
      const dailyAudioHours =
        instanceCount > 0 ? Math.round(((instanceCount * effectiveHours) / Math.max(0.01, rtf)) * 0.4 * 10) / 10 : 0;
      return {
        entryId,
        isPrimary,
        model,
        precision,
        modality,
        modalityLabel: '语音识别 ASR',
        allocatedGpus: safeGpus,
        sharePct: Math.round(sharePct * 10) / 10,
        weightVramGB,
        instanceCount,
        parallelismLabel: `DP${instanceCount} 高并发转写`,
        engineLabel,
        primaryThroughputValue: `${maxConc.toLocaleString()} 路并发`,
        dailyCapacityValue: `${dailyAudioHours.toLocaleString()} 小时/天`,
        latencyValue: `RTF ${rtf.toFixed(3)}×`,
        vramFits,
        pdEnabled: false,
        prefillGpus: 0,
        decodeGpus: 0,
        kvOffloadEnabled: false,
      };
    }

    // guard
    const refTflops = model.tflopsPerUnitRef ?? 3.2; // per ~8 moderation checks
    const batchSec = Math.max(0.006, refTflops / Math.max(1, instanceEffectiveTflops));
    const qps = instanceCount > 0 ? Math.max(5, Math.round((instanceCount * 8) / batchSec)) : 0;
    const dailyWan = Math.round(((qps * effectiveHours * 3600) / 10000) * 10) / 10;
    return {
      entryId,
      isPrimary,
      model,
      precision,
      modality,
      modalityLabel: '安全护栏 Guard',
      allocatedGpus: safeGpus,
      sharePct: Math.round(sharePct * 10) / 10,
      weightVramGB,
      instanceCount,
      parallelismLabel: `DP${instanceCount} 网关旁路审核`,
      engineLabel,
      primaryThroughputValue: `${qps.toLocaleString()} 次/秒`,
      dailyCapacityValue: `${dailyWan.toLocaleString()} 万次/天`,
      latencyValue: `${Math.max(8, Math.round(batchSec * 1000 + 4))} ms/次`,
      vramFits,
      pdEnabled: false,
      prefillGpus: 0,
      decodeGpus: 0,
      kvOffloadEnabled: false,
    };
  }

  if (modality === 'video' || modality === 'image' || modality === 'audio') {
    const isVideo = modality === 'video';
    const isImage = modality === 'image';
    const videoRes = opts.videoResolution ?? '720P';
    const videoDur = Math.max(2, opts.videoDurationSec ?? 5);
    const imageRes = opts.imageResolution ?? '1K';
    const defaultSteps = model.defaultSteps ?? (isVideo ? 30 : 24);
    const steps = Math.max(4, opts.diffusionSteps ?? defaultSteps);

    const resScale = isVideo
      ? videoRes === '1080P'
        ? 2.35
        : videoRes === '480P'
        ? 0.46
        : 1.0
      : isImage
      ? imageRes === '4K'
        ? 10.5
        : imageRes === '2K'
        ? 3.4
        : 1.0
      : 1.0;
    const durScale = isVideo ? videoDur / 5 : 1.0;
    const stepScale = steps / Math.max(1, defaultSteps);

    const extraVram =
      (model.baseVramExtraGB ?? (isVideo ? 16 : isImage ? 10 : 3)) *
      (isVideo ? Math.pow(resScale, 0.72) * Math.sqrt(durScale) : isImage ? Math.pow(resScale, 0.45) : 1.0);
    const weightVramGB = Math.round((model.totalParamsB * bytesPerParam * 1.06 + extraVram) * 10) / 10;
    const vramFits = safeGpus * server.vramPerGpuGB >= weightVramGB * 1.05;

    const minTotalVramNeededGB = weightVramGB / 0.85;
    let minGpusPerInstance = Math.max(1, nextPow2(Math.ceil(minTotalVramNeededGB / server.vramPerGpuGB)));
    if (isVideo && videoRes === '1080P' && minGpusPerInstance < 2 && server.gpuCount >= 2) {
      minGpusPerInstance = 2;
    }
    const instanceCount = vramFits ? Math.max(1, Math.floor(safeGpus / minGpusPerInstance)) : 0;

    const precisionComputeScale =
      precision === 'BF16'
        ? 0.52
        : precision === 'FP4'
        ? server.supportsNativeFp4
          ? 1.55
          : 1.18
        : precision === 'INT4'
        ? 1.25
        : 1.0;
    const pciePenalty = !server.hasNvlinkOrHccs && minGpusPerInstance >= 4 ? 0.85 : 1.0;
    const mfu = isVideo ? 0.46 : isImage ? 0.42 : 0.3;
    const instanceEffectiveTflops =
      minGpusPerInstance * server.fp8TflopsPerGpu * precisionComputeScale * mfu * pciePenalty * orch.diffusionThroughputMult * mmEff;
    const refTflops =
      (model.tflopsPerUnitRef ?? (isVideo ? 16000 : isImage ? 650 : 45)) * resScale * durScale * stepScale;
    const unitLatencySec = Math.max(
      isVideo ? 4 : isImage ? 0.4 : 0.3,
      Math.round((refTflops / Math.max(1, instanceEffectiveTflops)) * 100) / 100
    );

    const engineLabel =
      server.ecosystem === 'Domestic' ? 'MindIE / Diffusers' : model.recommendedEngine.split('/')[0].trim();

    if (isVideo) {
      const clipsPerHour = instanceCount > 0 ? Math.round((instanceCount * 3600) / Math.max(1, unitLatencySec)) : 0;
      const dailyClips = Math.round(clipsPerHour * effectiveHours);
      const spDegree = Math.min(safeGpus || 1, minGpusPerInstance);
      return {
        entryId,
        isPrimary,
        model,
        precision,
        modality,
        modalityLabel: '视频生成 DiT',
        allocatedGpus: safeGpus,
        sharePct: Math.round(sharePct * 10) / 10,
        weightVramGB,
        instanceCount,
        parallelismLabel:
          spDegree > 1 ? `Ulysses SP${spDegree} · DP${instanceCount}` : `DP${instanceCount} (xDiT)`,
        engineLabel,
        primaryThroughputValue: `${clipsPerHour.toLocaleString()} 条/小时`,
        dailyCapacityValue: `${dailyClips.toLocaleString()} 条/天`,
        latencyValue: `${unitLatencySec.toFixed(1)} 秒/条`,
        vramFits,
        pdEnabled: false,
        prefillGpus: 0,
        decodeGpus: 0,
        kvOffloadEnabled: false,
      };
    }

    if (isImage) {
      const imagesPerMin = instanceCount > 0 ? Math.round((instanceCount * 60) / Math.max(0.2, unitLatencySec)) : 0;
      const dailyImages = Math.round(imagesPerMin * 60 * effectiveHours);
      return {
        entryId,
        isPrimary,
        model,
        precision,
        modality,
        modalityLabel: '图像生成 DiT',
        allocatedGpus: safeGpus,
        sharePct: Math.round(sharePct * 10) / 10,
        weightVramGB,
        instanceCount,
        parallelismLabel: `DP${instanceCount} 批处理生图`,
        engineLabel,
        primaryThroughputValue: `${imagesPerMin.toLocaleString()} 张/分钟`,
        dailyCapacityValue: `${dailyImages.toLocaleString()} 张/天`,
        latencyValue: `${unitLatencySec.toFixed(2)} 秒/张`,
        vramFits,
        pdEnabled: false,
        prefillGpus: 0,
        decodeGpus: 0,
        kvOffloadEnabled: false,
      };
    }

    const rtf = Math.max(0.01, Math.round((unitLatencySec / 60) * 1000) / 1000);
    const maxConc = instanceCount > 0 ? Math.max(1, Math.floor((instanceCount * 0.85) / rtf)) : 0;
    const dailyAudioHours =
      instanceCount > 0 ? Math.round(((instanceCount * effectiveHours) / Math.max(0.02, rtf)) * 0.35 * 10) / 10 : 0;
    return {
      entryId,
      isPrimary,
      model,
      precision,
      modality,
      modalityLabel: '语音合成 TTS',
      allocatedGpus: safeGpus,
      sharePct: Math.round(sharePct * 10) / 10,
      weightVramGB,
      instanceCount,
      parallelismLabel: `DP${instanceCount} 高并发语音`,
      engineLabel,
      primaryThroughputValue: `${maxConc.toLocaleString()} 路并发`,
      dailyCapacityValue: `${dailyAudioHours.toLocaleString()} 小时/天`,
      latencyValue: `RTF ${rtf.toFixed(3)}×`,
      vramFits,
      pdEnabled: false,
      prefillGpus: 0,
      decodeGpus: 0,
      kvOffloadEnabled: false,
    };
  }

  // LLM / Omni
  const weightVramGB = Math.round(model.totalParamsB * bytesPerParam * 1.07 * 10) / 10;
  const vramFits = safeGpus * server.vramPerGpuGB >= weightVramGB * 1.05;
  const rawMinGpus = Math.ceil(weightVramGB / 0.8 / server.vramPerGpuGB);
  const minGpusPerInstance = Math.max(1, nextPow2(rawMinGpus));
  const instanceCount = vramFits ? Math.max(1, Math.floor(safeGpus / minGpusPerInstance)) : 0;
  const pdEnabled = opts.enablePdDisagg && instanceCount >= 2;
  let prefillGpus = 0;
  let decodeGpus = 0;
  if (pdEnabled) {
    const promptOutputRatio = opts.avgPromptTokens / Math.max(128, opts.avgOutputTokens);
    const autoPrefillShare = Math.min(0.55, Math.max(0.25, promptOutputRatio / (promptOutputRatio + 4.8)));
    const prefillShare =
      opts.manualPrefillRatio !== undefined && opts.manualPrefillRatio !== null
        ? opts.manualPrefillRatio
        : autoPrefillShare;
    const prefillInstances = Math.min(instanceCount - 1, Math.max(1, Math.round(instanceCount * prefillShare)));
    prefillGpus = Math.min(safeGpus - minGpusPerInstance, Math.max(minGpusPerInstance, prefillInstances * minGpusPerInstance));
    decodeGpus = Math.max(minGpusPerInstance, safeGpus - prefillGpus);
  }
  const kvOffloadEnabled = opts.enableKvOffload;

  const perf = calcInstancePerf(
    model,
    server,
    precision,
    Math.max(1, Math.min(minGpusPerInstance, Math.max(1, safeGpus))),
    pdEnabled,
    opts.enableKvOffload,
    opts.avgPromptTokens,
    opts.avgOutputTokens,
    orch
  );

  const sustainedDecodeTps = instanceCount > 0 ? Math.round(instanceCount * perf.decodeTpsPerInstance * mmEff) : 0;
  const ioMultiplier = 1 + (opts.avgPromptTokens / Math.max(64, opts.avgOutputTokens)) * 0.65;
  const sustainedTotalTps = Math.round(sustainedDecodeTps * Math.min(4.5, ioMultiplier));
  const dailyBillion = Math.round(((sustainedTotalTps * effectiveHours * 3600) / 1e8) * 100) / 100;
  const tpDegree = Math.min(server.gpuCount, minGpusPerInstance);
  const epDegree = model.isMoE ? minGpusPerInstance : 1;
  const engineLabel =
    server.ecosystem === 'Domestic'
      ? server.id.includes('910')
        ? 'MindIE (CANN 8.x)'
        : 'vLLM 国产适配版'
      : model.recommendedEngine.split('/')[0].trim();

  const baseParallelism = model.isMoE
    ? `TP${tpDegree} · EP${epDegree}${instanceCount > 1 ? ` · DP${instanceCount}` : ''}`
    : `TP${tpDegree}${instanceCount > 1 ? ` · DP${instanceCount}` : ''}`;

  return {
    entryId,
    isPrimary,
    model,
    precision,
    modality,
    modalityLabel: modality === 'omni' ? '全模态 / 视觉理解' : '大语言模型 LLM',
    allocatedGpus: safeGpus,
    sharePct: Math.round(sharePct * 10) / 10,
    weightVramGB,
    instanceCount,
    parallelismLabel: pdEnabled ? `${baseParallelism} · PD(P${prefillGpus}/D${decodeGpus})` : baseParallelism,
    engineLabel,
    primaryThroughputValue: `${sustainedTotalTps.toLocaleString()} tok/s`,
    dailyCapacityValue: `${dailyBillion} 亿/天`,
    latencyValue: `${perf.estTtftMs}ms / ${perf.estTpotMs}ms`,
    vramFits,
    pdEnabled,
    prefillGpus,
    decodeGpus,
    kvOffloadEnabled,
  };
}

function buildMultiModelAllocations(
  input: SolutionInput,
  primaryModel: ModelSpec,
  server: ServerSpec,
  totalGpus: number,
  allModels: ModelSpec[]
): {
  isMultiModel: boolean;
  multiModelMode: MultiModelMode;
  deployedModels: DeployedModelAllocation[];
} {
  const multiModelMode: MultiModelMode = input.multiModelMode ?? 'dedicated_pools';
  const extras: SecondaryModelEntry[] = input.additionalModels ?? [];
  const { orchestrator } = resolveOrchestrator(input.clusterOrchestrator);

  if (extras.length === 0) {
    const primaryAlloc = evaluateSingleModelOnGpus(
      'primary',
      true,
      primaryModel,
      server,
      input.precision,
      totalGpus,
      100,
      input.dutyCycleHoursPerDay,
      {
        targetConcurrency: input.targetConcurrency,
        avgPromptTokens: input.avgPromptTokens,
        avgOutputTokens: input.avgOutputTokens,
        enablePdDisagg: input.enablePdDisagg,
        enableKvOffload: input.enableKvOffload,
        videoResolution: input.videoResolution,
        videoDurationSec: input.videoDurationSec,
        imageResolution: input.imageResolution,
        diffusionSteps: input.diffusionSteps,
        dutyFraction: 1,
        orchestrator,
        isMultiModelPool: false,
        manualPrefillRatio: input.manualPrefillRatio,
      }
    );
    return { isMultiModel: false, multiModelMode, deployedModels: [primaryAlloc] };
  }

  // Normalize shares so primary keeps at least 10%
  const rawExtras = extras.map((e) => Math.max(1, e.gpuSharePct || 10));
  const rawSecSum = rawExtras.reduce((s, v) => s + v, 0);
  const scale = rawSecSum > 90 ? 90 / rawSecSum : 1;
  const normExtras = rawExtras.map((v) => v * scale);
  const normPrimary = Math.max(10, 100 - normExtras.reduce((s, v) => s + v, 0));
  const shares = [normPrimary, ...normExtras];

  // Partition GPUs for dedicated_pools (ensure >=1 GPU per model when totalGpus >= modelCount)
  let gpuCounts: number[];
  if (multiModelMode === 'shared_colocation') {
    gpuCounts = shares.map(() => totalGpus);
  } else if (totalGpus >= shares.length) {
    const exact = shares.map((pct) => (totalGpus * pct) / 100);
    const floors = exact.map((x) => Math.max(1, Math.floor(x)));
    let diff = totalGpus - floors.reduce((s, v) => s + v, 0);
    if (diff > 0) {
      const order = exact
        .map((x, idx) => ({ idx, rem: x - floors[idx] }))
        .sort((a, b) => b.rem - a.rem);
      let k = 0;
      while (diff > 0) {
        floors[order[k % order.length].idx] += 1;
        diff--;
        k++;
      }
    } else if (diff < 0) {
      const order = floors
        .map((v, idx) => ({ idx, v }))
        .sort((a, b) => b.v - a.v);
      let k = 0;
      while (diff < 0) {
        const targetIdx = order[k % order.length].idx;
        if (floors[targetIdx] > 1) {
          floors[targetIdx] -= 1;
          diff++;
        }
        k++;
        if (k > 1000) break;
      }
    }
    gpuCounts = floors;
  } else {
    gpuCounts = shares.map((pct) => Math.max(0, Math.round((totalGpus * pct) / 100)));
  }

  const primaryAlloc = evaluateSingleModelOnGpus(
    'primary',
    true,
    primaryModel,
    server,
    input.precision,
    gpuCounts[0],
    shares[0],
    input.dutyCycleHoursPerDay,
    {
      targetConcurrency: input.targetConcurrency,
      avgPromptTokens: input.avgPromptTokens,
      avgOutputTokens: input.avgOutputTokens,
      enablePdDisagg: input.enablePdDisagg,
      enableKvOffload: input.enableKvOffload,
      videoResolution: input.videoResolution,
      videoDurationSec: input.videoDurationSec,
      imageResolution: input.imageResolution,
      diffusionSteps: input.diffusionSteps,
      dutyFraction: multiModelMode === 'shared_colocation' ? shares[0] / 100 : 1,
      orchestrator,
      isMultiModelPool: true,
      manualPrefillRatio: input.manualPrefillRatio,
    }
  );

  const extraAllocs = extras.map((entry, idx) => {
    const m = allModels.find((item) => item.id === entry.modelId) ?? allModels[0];
    return evaluateSingleModelOnGpus(
      entry.id,
      false,
      m,
      server,
      entry.precision,
      gpuCounts[idx + 1],
      shares[idx + 1],
      input.dutyCycleHoursPerDay,
      {
        targetConcurrency: entry.targetConcurrency,
        avgPromptTokens: input.avgPromptTokens,
        avgOutputTokens: input.avgOutputTokens,
        enablePdDisagg: input.enablePdDisagg,
        enableKvOffload: input.enableKvOffload,
        videoResolution: entry.videoResolution ?? input.videoResolution ?? '720P',
        videoDurationSec: entry.videoDurationSec ?? input.videoDurationSec ?? 5,
        imageResolution: entry.imageResolution ?? input.imageResolution ?? '1K',
        diffusionSteps: m.defaultSteps ?? 28,
        dutyFraction: multiModelMode === 'shared_colocation' ? shares[idx + 1] / 100 : 1,
        orchestrator,
        isMultiModelPool: true,
        manualPrefillRatio: input.manualPrefillRatio,
      }
    );
  });

  return {
    isMultiModel: true,
    multiModelMode,
    deployedModels: [primaryAlloc, ...extraAllocs],
  };
}

export function calculateComputeSizing(
  input: SolutionInput,
  model: ModelSpec,
  server: ServerSpec,
  allModels: ModelSpec[] = BUILTIN_MODELS
): ComputeResult {
  const bytesPerParam = PRECISION_BYTES[input.precision];
  const modality = model.modality ?? 'llm';
  const { orchestrator, orchestratorGainSummary } = resolveOrchestrator(input.clusterOrchestrator);

  // === Non-LLM Branch: Embedding / Rerank / OCR / ASR / Guard ===
  if (
    modality === 'embedding' ||
    modality === 'rerank' ||
    modality === 'ocr' ||
    modality === 'asr' ||
    modality === 'guard'
  ) {
    const extraVram = model.baseVramExtraGB ?? (modality === 'ocr' ? 3.5 : modality === 'guard' ? 2.5 : 1.5);
    const weightVramPerInstanceGB = Math.round((model.totalParamsB * bytesPerParam * 1.08 + extraVram) * 10) / 10;
    const minGpusPerInstance = Math.max(1, nextPow2(Math.ceil((weightVramPerInstanceGB / 0.85) / server.vramPerGpuGB)));
    const serversPerInstance = Math.max(1, Math.ceil(minGpusPerInstance / server.gpuCount));
    const instancesPerServer =
      minGpusPerInstance < server.gpuCount ? Math.floor(server.gpuCount / minGpusPerInstance) : 1;

    const precisionComputeScale =
      input.precision === 'BF16'
        ? 0.55
        : input.precision === 'FP4'
        ? server.supportsNativeFp4
          ? 1.5
          : 1.18
        : input.precision === 'INT4'
        ? 1.25
        : 1.0;
    const mfu = modality === 'asr' ? 0.35 : modality === 'ocr' ? 0.44 : 0.52;
    const instanceEffectiveTflops =
      minGpusPerInstance * server.fp8TflopsPerGpu * precisionComputeScale * mfu * orchestrator.decodeThroughputMult;

    let totalGpuServers: number;
    let isServerCountOverridden = false;
    if (input.sizingMode === 'reverse') {
      totalGpuServers = Math.max(1, input.manualServerCount ?? 2);
    } else if (input.manualServerCount !== null && input.manualServerCount > 0) {
      totalGpuServers = input.manualServerCount;
      isServerCountOverridden = true;
    } else {
      const concPerInst = modality === 'asr' ? 16 : modality === 'ocr' ? 4 : 64;
      const reqInstances = Math.max(1, Math.ceil(input.targetConcurrency / concPerInst));
      const baseServers = Math.max(1, Math.ceil(reqInstances / instancesPerServer));
      totalGpuServers = baseServers + (input.enableHaRedundancy ? 1 : 0);
      if ((input.additionalModels?.length ?? 0) > 0) {
        const maxTry = Math.max(totalGpuServers, 64);
        while (totalGpuServers < maxTry) {
          const check = buildMultiModelAllocations(input, model, server, totalGpuServers * server.gpuCount, allModels);
          if (check.deployedModels.every((dm) => dm.vramFits)) break;
          totalGpuServers += 1;
        }
      }
    }

    const totalGpus = totalGpuServers * server.gpuCount;
    const totalVramGB = totalGpus * server.vramPerGpuGB;
    const totalHostRamGB = totalGpuServers * server.hostRamGB;
    const totalLocalNvmeTB = Math.round(totalGpuServers * server.localNvmeTB * 10) / 10;
    const instanceCount = totalGpuServers * instancesPerServer;
    const dutySeconds = input.dutyCycleHoursPerDay * 3600;
    const mgmtServerCount = totalGpuServers <= 2 ? 1 : Math.min(6, Math.max(2, Math.ceil(totalGpuServers / 12) + 1));
    const haSpareServers = input.enableHaRedundancy && totalGpuServers > 1 ? 1 : 0;

    let workload: ComputeResult['workload'];
    let sustainedTotalTps = 0;
    let latencyMs = 12;
    let maxConcurrency = Math.max(1, instanceCount * 16);
    let parallelismLabel = `DP${instanceCount}`;

    if (modality === 'embedding') {
      const refTflops = model.tflopsPerUnitRef ?? 0.25;
      const batchSec = Math.max(0.002, refTflops / Math.max(1, instanceEffectiveTflops));
      const qps = Math.max(10, Math.round((instanceCount * 16) / batchSec));
      const dailyWan = Math.round(((qps * dutySeconds) / 10000) * 10) / 10;
      sustainedTotalTps = Math.round(qps * 256);
      latencyMs = Math.max(4, Math.round(batchSec * 1000 + 3));
      maxConcurrency = Math.max(1, Math.round(qps * 0.25));
      parallelismLabel = `DP${instanceCount} 向量批处理`;
      workload = {
        modality,
        modalityLabel: '向量嵌入 Embedding',
        isDiffusion: false,
        primaryThroughputLabel: '向量化吞吐 (QPS)',
        primaryThroughputValue: `${qps.toLocaleString()} 条/秒`,
        dailyCapacityLabel: '日向量化能力',
        dailyCapacityValue: `${dailyWan.toLocaleString()} 万条/天`,
        dailyCapacityUnits: Math.max(1, dailyWan),
        dailyCapacityUnitLabel: '万条',
        latencyLabel: '单批延迟',
        latencyValue: `${latencyMs} ms/批`,
        secondaryMetricLabel: '并发实例数',
        secondaryMetricValue: `${instanceCount} 实例并行`,
        unitCostLabel: '百万条向量化成本',
        unitCostUnit: '百万条',
        defaultCloudUnitPriceRmb: 0.7,
      };
    } else if (modality === 'rerank') {
      const refTflops = model.tflopsPerUnitRef ?? 0.35;
      const batchSec = Math.max(0.003, refTflops / Math.max(1, instanceEffectiveTflops));
      const qps = Math.max(10, Math.round((instanceCount * 16) / batchSec));
      const dailyWan = Math.round(((qps * dutySeconds) / 10000) * 10) / 10;
      sustainedTotalTps = Math.round(qps * 128);
      latencyMs = Math.max(6, Math.round(batchSec * 1000 + 5));
      maxConcurrency = Math.max(1, Math.round(qps * 0.2));
      parallelismLabel = `DP${instanceCount} 交叉精排`;
      workload = {
        modality,
        modalityLabel: '精排重排 Reranker',
        isDiffusion: false,
        primaryThroughputLabel: '精排吞吐 (QPS)',
        primaryThroughputValue: `${qps.toLocaleString()} 对/秒`,
        dailyCapacityLabel: '日精排能力',
        dailyCapacityValue: `${dailyWan.toLocaleString()} 万次/天`,
        dailyCapacityUnits: Math.max(1, dailyWan),
        dailyCapacityUnitLabel: '万次',
        latencyLabel: '单次延迟',
        latencyValue: `${latencyMs} ms/次`,
        secondaryMetricLabel: '并发实例数',
        secondaryMetricValue: `${instanceCount} 实例并行`,
        unitCostLabel: '万次精排成本',
        unitCostUnit: '万次',
        defaultCloudUnitPriceRmb: 0.15,
      };
    } else if (modality === 'ocr') {
      const refTflops = model.tflopsPerUnitRef ?? 4.5;
      const pageSec = Math.max(0.04, refTflops / Math.max(1, instanceEffectiveTflops));
      const pagesPerSec = Math.max(1, Math.round((instanceCount / pageSec) * 10) / 10);
      const dailyWan = Math.round(((pagesPerSec * dutySeconds) / 10000) * 10) / 10;
      sustainedTotalTps = Math.round(pagesPerSec * 1024);
      latencyMs = Math.max(40, Math.round(pageSec * 1000));
      maxConcurrency = Math.max(1, Math.round(instanceCount * 4));
      parallelismLabel = `DP${instanceCount} 文档流水线`;
      workload = {
        modality,
        modalityLabel: '文档解析 OCR',
        isDiffusion: false,
        primaryThroughputLabel: '文档解析速率',
        primaryThroughputValue: `${pagesPerSec.toLocaleString()} 页/秒`,
        dailyCapacityLabel: '日解析能力',
        dailyCapacityValue: `${dailyWan.toLocaleString()} 万页/天`,
        dailyCapacityUnits: Math.max(1, dailyWan),
        dailyCapacityUnitLabel: '万页',
        latencyLabel: '单页耗时',
        latencyValue: `${latencyMs} ms/页`,
        secondaryMetricLabel: '并发实例数',
        secondaryMetricValue: `${instanceCount} 实例并行`,
        unitCostLabel: '千页解析成本',
        unitCostUnit: '千页',
        defaultCloudUnitPriceRmb: 1.5,
      };
    } else if (modality === 'asr') {
      const refTflops = model.tflopsPerUnitRef ?? 18;
      const unitLatencySec = Math.max(0.12, refTflops / Math.max(1, instanceEffectiveTflops));
      const rtf = Math.max(0.005, Math.round((unitLatencySec / 60) * 1000) / 1000);
      maxConcurrency = Math.max(1, Math.floor((instanceCount * 0.9) / rtf));
      const dailyAudioHours = Math.round(((instanceCount * input.dutyCycleHoursPerDay) / Math.max(0.01, rtf)) * 0.4 * 10) / 10;
      sustainedTotalTps = Math.round(maxConcurrency * 40);
      latencyMs = Math.round(unitLatencySec * 1000);
      parallelismLabel = `DP${instanceCount} 高并发转写`;
      workload = {
        modality,
        modalityLabel: '语音识别 ASR',
        isDiffusion: false,
        primaryThroughputLabel: '实时并发转写流',
        primaryThroughputValue: `${maxConcurrency.toLocaleString()} 路并发`,
        dailyCapacityLabel: '日转写音频时长',
        dailyCapacityValue: `${dailyAudioHours.toLocaleString()} 小时/天`,
        dailyCapacityUnits: Math.max(1, dailyAudioHours),
        dailyCapacityUnitLabel: '小时',
        latencyLabel: '实时率 (RTF)',
        latencyValue: `${rtf.toFixed(3)}×`,
        secondaryMetricLabel: '首字延迟估算',
        secondaryMetricValue: `${Math.round(unitLatencySec * 25 + 90)} ms`,
        unitCostLabel: '单小时转写成本',
        unitCostUnit: '小时',
        defaultCloudUnitPriceRmb: 2.0,
        audioRtf: rtf,
      };
    } else {
      const refTflops = model.tflopsPerUnitRef ?? 3.2;
      const batchSec = Math.max(0.006, refTflops / Math.max(1, instanceEffectiveTflops));
      const qps = Math.max(5, Math.round((instanceCount * 8) / batchSec));
      const dailyWan = Math.round(((qps * dutySeconds) / 10000) * 10) / 10;
      sustainedTotalTps = Math.round(qps * 128);
      latencyMs = Math.max(8, Math.round(batchSec * 1000 + 4));
      maxConcurrency = Math.max(1, Math.round(qps * 0.3));
      parallelismLabel = `DP${instanceCount} 网关旁路审核`;
      workload = {
        modality,
        modalityLabel: '安全护栏 Guard',
        isDiffusion: false,
        primaryThroughputLabel: '合规审核吞吐',
        primaryThroughputValue: `${qps.toLocaleString()} 次/秒`,
        dailyCapacityLabel: '日审核能力',
        dailyCapacityValue: `${dailyWan.toLocaleString()} 万次/天`,
        dailyCapacityUnits: Math.max(1, dailyWan),
        dailyCapacityUnitLabel: '万次',
        latencyLabel: '单次审核延迟',
        latencyValue: `${latencyMs} ms/次`,
        secondaryMetricLabel: '并发实例数',
        secondaryMetricValue: `${instanceCount} 实例并行`,
        unitCostLabel: '万次审核成本',
        unitCostUnit: '万次',
        defaultCloudUnitPriceRmb: 0.25,
      };
    }

    const dailyTokensBillion = Math.round(((sustainedTotalTps * dutySeconds) / 1e8) * 100) / 100;
    const recommendedEngine =
      server.ecosystem === 'Domestic' ? 'MindIE / Triton 国产适配' : model.recommendedEngine.split('/')[0].trim();
    const multiModel = buildMultiModelAllocations(input, model, server, totalGpus, allModels);
    const pdModels = multiModel.deployedModels.filter((dm) => dm.pdEnabled);
    const anyModelPd = pdModels.length > 0;
    const totalPdPrefillGpus = pdModels.reduce((s, dm) => s + dm.prefillGpus, 0);
    const totalPdDecodeGpus = pdModels.reduce((s, dm) => s + dm.decodeGpus, 0);

    return {
      model,
      server,
      precision: input.precision,
      workload,
      bytesPerParam,
      weightVramPerInstanceGB,
      kvCachePerReqMB: 0,
      minGpusPerInstance,
      serversPerInstance,
      totalGpuServers,
      totalGpus,
      totalVramGB,
      totalHostRamGB,
      totalLocalNvmeTB,
      isServerCountOverridden,
      isPrefillRatioOverridden: anyModelPd && input.manualPrefillRatio !== null,
      enablePdDisagg: anyModelPd,
      instanceCount,
      prefillServers: anyModelPd ? Math.max(1, Math.round(totalPdPrefillGpus / server.gpuCount)) : 0,
      decodeServers: anyModelPd ? Math.max(1, Math.round(totalPdDecodeGpus / server.gpuCount)) : 0,
      haSpareServers,
      parallelismLabel,
      tpDegree: 1,
      epDegree: 1,
      dpDegree: instanceCount,
      maxConcurrencyByVram: maxConcurrency,
      estimatedConcurrency: Math.min(maxConcurrency, input.targetConcurrency),
      estimatedTtftMs: latencyMs,
      estimatedTpotMs: Math.round(latencyMs * 10) / 10,
      sustainedDecodeTps: sustainedTotalTps,
      sustainedTotalTps,
      peakTotalTps: Math.round(sustainedTotalTps * 1.25),
      dailyTokensBillion,
      annualTokensTrillion: Math.round(((dailyTokensBillion * 365) / 10000) * 1000) / 1000,
      vramUtilizationPct: Math.min(
        96,
        Math.round((weightVramPerInstanceGB / Math.max(1, minGpusPerInstance * server.vramPerGpuGB)) * 100)
      ),
      meetsSlaConcurrency: true,
      meetsSlaLatency: true,
      recommendedEngine,
      orchestrator,
      orchestratorGainSummary,
      mgmtServerCount,
      isMultiModel: multiModel.isMultiModel,
      multiModelMode: multiModel.multiModelMode,
      deployedModels: multiModel.deployedModels,
    };
  }

  // === Non-LLM Branch: Video DiT / Image DiT / Audio TTS ===
  if (modality === 'video' || modality === 'image' || modality === 'audio') {
    const isVideo = modality === 'video';
    const isImage = modality === 'image';
    const videoRes = input.videoResolution ?? '720P';
    const videoDur = Math.max(2, input.videoDurationSec ?? 5);
    const imageRes = input.imageResolution ?? '1K';
    const defaultSteps = model.defaultSteps ?? (isVideo ? 30 : 24);
    const steps = Math.max(4, input.diffusionSteps ?? defaultSteps);

    const resScale = isVideo
      ? videoRes === '1080P'
        ? 2.35
        : videoRes === '480P'
        ? 0.46
        : 1.0
      : isImage
      ? imageRes === '4K'
        ? 10.5
        : imageRes === '2K'
        ? 3.4
        : 1.0
      : 1.0;
    const durScale = isVideo ? videoDur / 5 : 1.0;
    const stepScale = steps / Math.max(1, defaultSteps);

    const extraVram =
      (model.baseVramExtraGB ?? (isVideo ? 16 : isImage ? 10 : 3)) *
      (isVideo ? Math.pow(resScale, 0.72) * Math.sqrt(durScale) : isImage ? Math.pow(resScale, 0.45) : 1.0);
    const weightVramPerInstanceGB = model.totalParamsB * bytesPerParam * 1.06 + extraVram;

    const minTotalVramNeededGB = weightVramPerInstanceGB / 0.85;
    let minGpusPerInstance = Math.max(1, nextPow2(Math.ceil(minTotalVramNeededGB / server.vramPerGpuGB)));
    // For heavy 1080P video clips, allow Ulysses SP2/SP4 for acceptable latency
    if (isVideo && videoRes === '1080P' && minGpusPerInstance < 2 && server.gpuCount >= 2) {
      minGpusPerInstance = 2;
    }
    if (minGpusPerInstance > server.gpuCount) {
      minGpusPerInstance = Math.ceil(minGpusPerInstance / server.gpuCount) * server.gpuCount;
    }

    const serversPerInstance = Math.max(1, Math.ceil(minGpusPerInstance / server.gpuCount));
    const instancesPerServer =
      minGpusPerInstance < server.gpuCount ? Math.floor(server.gpuCount / minGpusPerInstance) : 1;

    const precisionComputeScale =
      input.precision === 'BF16'
        ? 0.52
        : input.precision === 'FP4'
        ? server.supportsNativeFp4
          ? 1.55
          : 1.18
        : input.precision === 'INT4'
        ? 1.25
        : 1.0;
    const pciePenalty = !server.hasNvlinkOrHccs && minGpusPerInstance >= 4 ? 0.85 : 1.0;
    const mfu = isVideo ? 0.46 : isImage ? 0.42 : 0.3;
    const instanceEffectiveTflops =
      minGpusPerInstance * server.fp8TflopsPerGpu * precisionComputeScale * mfu * pciePenalty * orchestrator.diffusionThroughputMult;

    const refTflops = (model.tflopsPerUnitRef ?? (isVideo ? 16000 : isImage ? 650 : 45)) * resScale * durScale * stepScale;
    const unitLatencySec = Math.max(
      isVideo ? 4 : isImage ? 0.4 : 0.3,
      Math.round((refTflops / Math.max(1, instanceEffectiveTflops)) * 100) / 100
    );

    let totalGpuServers: number;
    let isServerCountOverridden = false;
    if (input.sizingMode === 'reverse') {
      totalGpuServers = Math.max(1, input.manualServerCount ?? 4);
    } else if (input.manualServerCount !== null && input.manualServerCount > 0) {
      totalGpuServers = input.manualServerCount;
      isServerCountOverridden = true;
    } else {
      const reqInstances = Math.max(1, Math.ceil(input.targetConcurrency / (modality === 'audio' ? 8 : 1)));
      const baseServers =
        serversPerInstance > 1 ? reqInstances * serversPerInstance : Math.ceil(reqInstances / instancesPerServer);
      totalGpuServers = baseServers + (input.enableHaRedundancy ? serversPerInstance : 0);

      // In forward multi-model mode, ensure all co-deployed model pools fit in VRAM
      if ((input.additionalModels?.length ?? 0) > 0) {
        const maxTry = Math.max(totalGpuServers, 64);
        while (totalGpuServers < maxTry) {
          const check = buildMultiModelAllocations(input, model, server, totalGpuServers * server.gpuCount, allModels);
          if (check.deployedModels.every((dm) => dm.vramFits)) break;
          totalGpuServers += 1;
        }
      }
    }

    const totalGpus = totalGpuServers * server.gpuCount;
    const totalVramGB = totalGpus * server.vramPerGpuGB;
    const totalHostRamGB = totalGpuServers * server.hostRamGB;
    const totalLocalNvmeTB = Math.round(totalGpuServers * server.localNvmeTB * 10) / 10;
    const instanceCount =
      serversPerInstance > 1
        ? Math.max(1, Math.floor(totalGpuServers / serversPerInstance))
        : totalGpuServers * instancesPerServer;

    const dutySeconds = input.dutyCycleHoursPerDay * 3600;
    const mgmtServerCount = totalGpuServers <= 2 ? 1 : Math.min(6, Math.max(2, Math.ceil(totalGpuServers / 12) + 1));
    const haSpareServers = input.enableHaRedundancy && totalGpuServers > serversPerInstance ? serversPerInstance : 0;

    let workload: ComputeResult['workload'];
    let sustainedTotalTps = 0;
    let dailyTokensBillion = 0;
    let maxConcurrency = instanceCount;

    if (isVideo) {
      const clipsPerHour = Math.round((instanceCount * 3600) / Math.max(1, unitLatencySec));
      const dailyClips = Math.round(clipsPerHour * input.dutyCycleHoursPerDay);
      const dailyHours = Math.round(((dailyClips * videoDur) / 3600) * 10) / 10;
      // Equivalent visual tokens (~250 tok/sec of video latent roughly)
      sustainedTotalTps = Math.round((clipsPerHour / 3600) * videoDur * 1400);
      dailyTokensBillion = Math.round(((sustainedTotalTps * dutySeconds) / 1e8) * 100) / 100;
      workload = {
        modality,
        modalityLabel: '视频生成 DiT',
        isDiffusion: true,
        primaryThroughputLabel: '集群视频产能',
        primaryThroughputValue: `${clipsPerHour.toLocaleString()} 条/小时`,
        dailyCapacityLabel: '日产视频能力',
        dailyCapacityValue: `${dailyClips.toLocaleString()} 条/天`,
        dailyCapacityUnits: dailyClips,
        dailyCapacityUnitLabel: '条',
        latencyLabel: `单条耗时 (${videoRes}·${videoDur}s)`,
        latencyValue: `${unitLatencySec.toFixed(1)} 秒/条`,
        secondaryMetricLabel: '日产视频总时长',
        secondaryMetricValue: `${dailyHours} 小时/天`,
        unitCostLabel: '单条视频综合成本',
        unitCostUnit: '条',
        defaultCloudUnitPriceRmb: videoRes === '1080P' ? 3.5 : videoRes === '480P' ? 0.9 : 1.8,
        clipLatencySec: unitLatencySec,
        videoDailyHours: dailyHours,
      };
    } else if (isImage) {
      const imagesPerMin = Math.round((instanceCount * 60) / Math.max(0.2, unitLatencySec));
      const dailyImages = Math.round(imagesPerMin * 60 * input.dutyCycleHoursPerDay);
      const dailyKImages = Math.round((dailyImages / 1000) * 100) / 100;
      sustainedTotalTps = Math.round((imagesPerMin / 60) * 1024);
      dailyTokensBillion = Math.round(((sustainedTotalTps * dutySeconds) / 1e8) * 100) / 100;
      workload = {
        modality,
        modalityLabel: '图像生成 DiT',
        isDiffusion: true,
        primaryThroughputLabel: '集群出图产能',
        primaryThroughputValue: `${imagesPerMin.toLocaleString()} 张/分钟`,
        dailyCapacityLabel: '日产出图能力',
        dailyCapacityValue: `${dailyImages.toLocaleString()} 张/天`,
        dailyCapacityUnits: Math.max(0.1, dailyKImages),
        dailyCapacityUnitLabel: '千张',
        latencyLabel: `单张耗时 (${imageRes}·${steps}步)`,
        latencyValue: `${unitLatencySec.toFixed(2)} 秒/张`,
        secondaryMetricLabel: '并发生成实例',
        secondaryMetricValue: `${instanceCount} 路并行`,
        unitCostLabel: '千张出图综合成本',
        unitCostUnit: '千张',
        defaultCloudUnitPriceRmb: imageRes === '4K' ? 85 : imageRes === '2K' ? 50 : 35,
        clipLatencySec: unitLatencySec,
      };
    } else {
      // Audio / TTS: refTflops is per 60s of speech
      const rtf = Math.max(0.01, Math.round((unitLatencySec / 60) * 1000) / 1000);
      maxConcurrency = Math.max(1, Math.floor((instanceCount * 0.85) / rtf));
      const dailyAudioHours = Math.round(((instanceCount * input.dutyCycleHoursPerDay) / Math.max(0.02, rtf)) * 0.35 * 10) / 10;
      sustainedTotalTps = Math.round(maxConcurrency * 50);
      dailyTokensBillion = Math.round(((sustainedTotalTps * dutySeconds) / 1e8) * 100) / 100;
      workload = {
        modality,
        modalityLabel: '语音合成 TTS',
        isDiffusion: false,
        primaryThroughputLabel: '实时并发语音流',
        primaryThroughputValue: `${maxConcurrency.toLocaleString()} 路并发`,
        dailyCapacityLabel: '日产音频时长',
        dailyCapacityValue: `${dailyAudioHours.toLocaleString()} 小时/天`,
        dailyCapacityUnits: Math.max(1, dailyAudioHours),
        dailyCapacityUnitLabel: '小时',
        latencyLabel: '实时率 (RTF)',
        latencyValue: `${rtf.toFixed(3)}×`,
        secondaryMetricLabel: '首包延迟估算',
        secondaryMetricValue: `${Math.round(unitLatencySec * 40 + 120)} ms`,
        unitCostLabel: '单小时语音成本',
        unitCostUnit: '小时',
        defaultCloudUnitPriceRmb: 6.0,
        audioRtf: rtf,
      };
    }

    const spDegree = isVideo ? Math.min(server.gpuCount, minGpusPerInstance) : 1;
    const dpDegree = instanceCount;
    const parallelismLabel = isVideo
      ? spDegree > 1
        ? `Ulysses SP${spDegree} · DP${dpDegree}`
        : `DP${dpDegree} (xDiT 并行)`
      : isImage
      ? `DP${dpDegree} 批处理生图`
      : `DP${dpDegree} 高并发语音`;

    const recommendedEngine =
      server.ecosystem === 'Domestic' ? 'MindIE / Diffusers 国产适配' : model.recommendedEngine.split('/')[0].trim();

    const multiModel = buildMultiModelAllocations(input, model, server, totalGpus, allModels);
    const pdModels = multiModel.deployedModels.filter((dm) => dm.pdEnabled);
    const anyModelPd = pdModels.length > 0;
    const totalPdPrefillGpus = pdModels.reduce((s, dm) => s + dm.prefillGpus, 0);
    const totalPdDecodeGpus = pdModels.reduce((s, dm) => s + dm.decodeGpus, 0);
    const derivedPrefillServers = anyModelPd ? Math.max(1, Math.round(totalPdPrefillGpus / server.gpuCount)) : 0;
    const derivedDecodeServers = anyModelPd ? Math.max(1, Math.round(totalPdDecodeGpus / server.gpuCount)) : 0;

    return {
      model,
      server,
      precision: input.precision,
      workload,
      bytesPerParam,
      weightVramPerInstanceGB: Math.round(weightVramPerInstanceGB * 10) / 10,
      kvCachePerReqMB: 0,
      minGpusPerInstance,
      serversPerInstance,
      totalGpuServers,
      totalGpus,
      totalVramGB,
      totalHostRamGB,
      totalLocalNvmeTB,
      isServerCountOverridden,
      isPrefillRatioOverridden: anyModelPd && input.manualPrefillRatio !== null,
      enablePdDisagg: anyModelPd,
      instanceCount,
      prefillServers: derivedPrefillServers,
      decodeServers: derivedDecodeServers,
      haSpareServers,
      parallelismLabel,
      tpDegree: spDegree,
      epDegree: 1,
      dpDegree,
      maxConcurrencyByVram: maxConcurrency,
      estimatedConcurrency: Math.min(maxConcurrency, input.targetConcurrency),
      estimatedTtftMs: Math.round(unitLatencySec * 1000),
      estimatedTpotMs: Math.round(unitLatencySec * 10) / 10,
      sustainedDecodeTps: sustainedTotalTps,
      sustainedTotalTps,
      peakTotalTps: Math.round(sustainedTotalTps * 1.25),
      dailyTokensBillion,
      annualTokensTrillion: Math.round((dailyTokensBillion * 365) / 10000 * 1000) / 1000,
      vramUtilizationPct: Math.min(96, Math.round((weightVramPerInstanceGB / Math.max(1, minGpusPerInstance * server.vramPerGpuGB)) * 100)),
      meetsSlaConcurrency: true,
      meetsSlaLatency: true,
      recommendedEngine,
      orchestrator,
      orchestratorGainSummary,
      mgmtServerCount,
      ...multiModel,
    };
  }

  // === LLM / Omni Branch (KV-cache & Bandwidth/Compute Dual-Bound) ===
  const weightVramPerInstanceGB = model.totalParamsB * bytesPerParam * 1.07;

  // Minimum GPUs required to hold weights + at least ~20% KV cache headroom
  const minTotalVramNeededGB = weightVramPerInstanceGB / 0.8;
  const rawMinGpus = Math.ceil(minTotalVramNeededGB / server.vramPerGpuGB);
  let minGpusPerInstance = Math.max(1, nextPow2(rawMinGpus));
  // Align multi-node instances to whole servers
  if (minGpusPerInstance > server.gpuCount) {
    const minServers = Math.ceil(minGpusPerInstance / server.gpuCount);
    minGpusPerInstance = minServers * server.gpuCount;
  } else if (server.gpuCount === 16 && minGpusPerInstance === 8) {
    // Allow 8-card instance inside 16-card Ascend 910C node (2 instances/node)
    minGpusPerInstance = 8;
  } else if (minGpusPerInstance > 8 && server.gpuCount === 8) {
    minGpusPerInstance = Math.ceil(minGpusPerInstance / 8) * 8;
  }

  const serversPerInstance = Math.max(1, Math.ceil(minGpusPerInstance / server.gpuCount));
  const instancesPerServer = minGpusPerInstance < server.gpuCount ? Math.floor(server.gpuCount / minGpusPerInstance) : 1;

  const basePerf = calcInstancePerf(
    model,
    server,
    input.precision,
    minGpusPerInstance,
    input.enablePdDisagg,
    input.enableKvOffload,
    input.avgPromptTokens,
    input.avgOutputTokens,
    orchestrator
  );

  let totalGpuServers: number;
  let isServerCountOverridden = false;

  if (input.sizingMode === 'reverse') {
    totalGpuServers = Math.max(1, input.manualServerCount ?? 4);
  } else if (input.manualServerCount !== null && input.manualServerCount > 0) {
    totalGpuServers = input.manualServerCount;
    isServerCountOverridden = true;
  } else {
    // Forward sizing: meet BOTH concurrency VRAM requirement AND output throughput SLA
    const instancesForConcurrency = Math.ceil(
      input.targetConcurrency / Math.max(1, basePerf.maxConcurrencyPerInstance)
    );
    const targetDecodeTps = input.targetConcurrency * (1000 / Math.max(12, input.targetTpotMs)) * 0.72;
    const instancesForThroughput = Math.ceil(targetDecodeTps / Math.max(1, basePerf.decodeTpsPerInstance));
    const requiredInstances = Math.max(1, instancesForConcurrency, instancesForThroughput);

    let serversNeeded: number;
    if (serversPerInstance > 1) {
      serversNeeded = requiredInstances * serversPerInstance;
    } else {
      serversNeeded = Math.ceil(requiredInstances / instancesPerServer);
    }

    if (input.enablePdDisagg && serversNeeded < 2 * serversPerInstance) {
      serversNeeded = 2 * serversPerInstance;
    }
    const haExtra = input.enableHaRedundancy ? serversPerInstance : 0;
    totalGpuServers = serversNeeded + haExtra;

    // In forward multi-model mode, ensure all co-deployed model pools fit in VRAM
    if ((input.additionalModels?.length ?? 0) > 0) {
      const maxTry = Math.max(totalGpuServers, 64);
      while (totalGpuServers < maxTry) {
        const check = buildMultiModelAllocations(input, model, server, totalGpuServers * server.gpuCount, allModels);
        if (check.deployedModels.every((dm) => dm.vramFits)) break;
        totalGpuServers += 1;
      }
    }
  }

  const totalGpus = totalGpuServers * server.gpuCount;
  const totalVramGB = totalGpus * server.vramPerGpuGB;
  const totalHostRamGB = totalGpuServers * server.hostRamGB;
  const totalLocalNvmeTB = Math.round(totalGpuServers * server.localNvmeTB * 10) / 10;

  const instanceCount =
    serversPerInstance > 1
      ? Math.max(1, Math.floor(totalGpuServers / serversPerInstance))
      : totalGpuServers * instancesPerServer;

  const haSpareServers = input.enableHaRedundancy && totalGpuServers > serversPerInstance ? serversPerInstance : 0;

  // PD disaggregation split (only meaningful when >= 2 servers)
  const effectivePd = input.enablePdDisagg && totalGpuServers >= 2 * serversPerInstance;
  let prefillServers = 0;
  let decodeServers = 0;
  let isPrefillRatioOverridden = false;

  if (effectivePd) {
    // Optimal P:D ratio depends on prompt/output ratio
    const promptOutputRatio = input.avgPromptTokens / Math.max(128, input.avgOutputTokens);
    const autoPrefillShare = Math.min(0.55, Math.max(0.25, promptOutputRatio / (promptOutputRatio + 4.8)));
    const prefillShare = input.manualPrefillRatio !== null ? input.manualPrefillRatio : autoPrefillShare;
    isPrefillRatioOverridden = input.manualPrefillRatio !== null;

    const minPrefill = serversPerInstance;
    const rawPrefill = Math.round((totalGpuServers * prefillShare) / serversPerInstance) * serversPerInstance;
    prefillServers = Math.min(totalGpuServers - serversPerInstance, Math.max(minPrefill, rawPrefill));
    decodeServers = totalGpuServers - prefillServers;
  }

  // Parallelism label
  const tpDegree = Math.min(server.gpuCount, minGpusPerInstance);
  const epDegree = model.isMoE ? minGpusPerInstance : 1;
  const dpDegree = Math.max(1, Math.floor(totalGpus / minGpusPerInstance));
  const parallelismLabel = model.isMoE
    ? `TP${tpDegree} · EP${epDegree}${dpDegree > 1 ? ` · DP${dpDegree}` : ''}`
    : `TP${tpDegree}${dpDegree > 1 ? ` · DP${dpDegree}` : ''}`;

  // Effective cluster capacity
  const activeInstances = effectivePd
    ? Math.max(1, Math.floor((prefillServers + decodeServers) / serversPerInstance))
    : instanceCount;
  const effectiveDecodeFactor = effectivePd ? Math.max(0.7, (decodeServers / totalGpuServers) * 1.65) : 1.0;

  const maxConcurrencyByVram = Math.max(1, activeInstances * basePerf.maxConcurrencyPerInstance);
  const sustainedDecodeTps = Math.round(activeInstances * basePerf.decodeTpsPerInstance * effectiveDecodeFactor);
  // Total Tokens/s includes both input prompt tokens and generated output tokens
  const ioMultiplier = 1 + input.avgPromptTokens / Math.max(64, input.avgOutputTokens) * 0.65;
  const sustainedTotalTps = Math.round(sustainedDecodeTps * Math.min(4.5, ioMultiplier));
  const peakTotalTps = Math.round(sustainedTotalTps * 1.32);

  // Daily & annual production
  const dutySeconds = input.dutyCycleHoursPerDay * 3600;
  const dailyTokensBillion = Math.round(((sustainedTotalTps * dutySeconds) / 1e8) * 100) / 100; // 亿 Tokens/天
  const annualTokensTrillion = Math.round((dailyTokensBillion * 365) / 10000 * 1000) / 1000; // 万亿 Tokens/年

  const estimatedConcurrency =
    input.sizingMode === 'reverse'
      ? Math.min(maxConcurrencyByVram, Math.max(1, Math.round(maxConcurrencyByVram * 0.78)))
      : input.targetConcurrency;

  // Dynamic latency adjustment based on load ratio
  const loadRatio = input.targetConcurrency / Math.max(1, maxConcurrencyByVram);
  const latencyPenalty = loadRatio > 1 ? 1 + (loadRatio - 1) * 1.4 : loadRatio > 0.8 ? 1 + (loadRatio - 0.8) * 0.6 : 1;
  const estimatedTtftMs = Math.round(basePerf.estTtftMs * (effectivePd ? 0.85 : 1.0) * latencyPenalty);
  const estimatedTpotMs = Math.round(basePerf.estTpotMs * latencyPenalty * 10) / 10;

  const weightTotalGB = activeInstances * weightVramPerInstanceGB;
  const activeKvGB =
    ((input.sizingMode === 'reverse' ? estimatedConcurrency : input.targetConcurrency) *
      basePerf.kvCachePerReqMB) /
    1024;
  const vramUtilizationPct = Math.min(100, Math.round(((weightTotalGB + activeKvGB) / Math.max(1, totalVramGB)) * 100));

  const recommendedEngine =
    server.ecosystem === 'Domestic'
      ? server.id.includes('910')
        ? 'MindIE (CANN 8.x)'
        : 'vLLM 国产适配版'
      : input.inferenceEngine || model.recommendedEngine.split('/')[0].trim();

  // Management / Gateway / Scheduler nodes: minimum 2 for HA in multi-server clusters, 1 for compact
  const mgmtServerCount = totalGpuServers <= 2 ? 1 : Math.min(6, Math.max(2, Math.ceil(totalGpuServers / 12) + 1));

  const workload: ComputeResult['workload'] = {
    modality: model.modality ?? 'llm',
    modalityLabel: model.modality === 'omni' ? '全模态 / 视觉理解' : '大语言模型 LLM',
    isDiffusion: false,
    primaryThroughputLabel: '持续总吞吐',
    primaryThroughputValue: `${sustainedTotalTps.toLocaleString()} tok/s`,
    dailyCapacityLabel: '日产 Token 能力',
    dailyCapacityValue: `${dailyTokensBillion} 亿/天`,
    dailyCapacityUnits: Math.max(0.01, dailyTokensBillion * 100), // in Million Tokens
    dailyCapacityUnitLabel: 'M Tokens',
    latencyLabel: 'TTFT / TPOT',
    latencyValue: `${estimatedTtftMs}ms / ${estimatedTpotMs}ms`,
    secondaryMetricLabel: '显存最大并发',
    secondaryMetricValue: `${maxConcurrencyByVram.toLocaleString()} 路`,
    unitCostLabel: '单百万 Token 成本',
    unitCostUnit: 'M Tokens',
    defaultCloudUnitPriceRmb: 5.5,
  };

  const multiModel = buildMultiModelAllocations(input, model, server, totalGpus, allModels);
  const anyModelPd = multiModel.deployedModels.some((dm) => dm.pdEnabled);

  return {
    model,
    server,
    precision: input.precision,
    workload,
    bytesPerParam,
    weightVramPerInstanceGB: Math.round(weightVramPerInstanceGB * 10) / 10,
    kvCachePerReqMB:
      basePerf.kvCachePerReqMB < 10
        ? Math.round(basePerf.kvCachePerReqMB * 100) / 100
        : Math.round(basePerf.kvCachePerReqMB * 10) / 10,
    minGpusPerInstance,
    serversPerInstance,
    totalGpuServers,
    totalGpus,
    totalVramGB,
    totalHostRamGB,
    totalLocalNvmeTB,
    isServerCountOverridden,
    isPrefillRatioOverridden,
    enablePdDisagg: effectivePd || anyModelPd,
    instanceCount: activeInstances,
    prefillServers,
    decodeServers,
    haSpareServers,
    parallelismLabel,
    tpDegree,
    epDegree,
    dpDegree,
    maxConcurrencyByVram,
    estimatedConcurrency,
    estimatedTtftMs,
    estimatedTpotMs,
    sustainedDecodeTps,
    sustainedTotalTps,
    peakTotalTps,
    dailyTokensBillion,
    annualTokensTrillion,
    vramUtilizationPct,
    meetsSlaConcurrency: maxConcurrencyByVram >= input.targetConcurrency,
    meetsSlaLatency: estimatedTtftMs <= input.targetTtftMs && estimatedTpotMs <= input.targetTpotMs,
    recommendedEngine,
    orchestrator,
    orchestratorGainSummary,
    mgmtServerCount,
    ...multiModel,
  };
}

export function calculateNetworkDesign(
  input: SolutionInput,
  compute: ComputeResult,
  storageNodes: number,
  archiveNodes: number,
  switches: SwitchSpec[],
  estimatedRackCount: number
): NetworkResult {
  const { server, totalGpuServers, mgmtServerCount } = compute;
  const storageSw = findSwitchByFabric(switches, 'Eth-100G');
  const bizSw = findSwitchByFabric(switches, 'Eth-25G');
  const oobSw = findSwitchByFabric(switches, 'Eth-1G');

  // === 1. Compute RDMA Plane ===
  let computePlane: NetworkPlaneSummary;
  if (input.rdmaFabric === 'none' || totalGpuServers <= 1) {
    computePlane = {
      id: 'compute',
      name: '计算互联面 (RDMA)',
      enabled: false,
      fabricLabel: totalGpuServers <= 1 ? '单机内互联' : '未启用跨机RDMA',
      topologyLabel: server.interconnect,
      spineSwitch: null,
      spineCount: 0,
      leafSwitch: null,
      leafCount: 0,
      totalHostPorts: 0,
      totalBisectionTbps: 0,
      oversubscriptionLabel: '单机无阻塞',
      transceiverCount: 0,
      transceiverSpec: '-',
      cableCount: 0,
      cableSpec: '-',
      railsPerNode: 0,
      note: totalGpuServers <= 1 ? '单台服务器内部 NVLink/HCCS 互联，无需跨机计算交换机' : '建议开启 RDMA 计算网络以支持多机 TP/EP 与 PD 分离',
    };
  } else {
    const sw = findSwitchByFabric(switches, input.rdmaFabric);
    const totalHostPorts = totalGpuServers * server.rdmaNicCount;
    const speedGbps = sw.portSpeedGbps;
    const oversub = input.oversubscription;

    let leafCount = 0;
    let spineCount = 0;
    let spineSwitch: SwitchSpec | null = null;
    let topologyLabel = '';
    let railsPerNode = 0;
    let leafToSpineLinks = 0;

    if (input.topology === 'single_leaf' || (totalHostPorts <= sw.portCount && totalGpuServers <= 4)) {
      leafCount = totalHostPorts <= sw.portCount ? 1 : Math.ceil(totalHostPorts / sw.portCount);
      if (input.enableHaRedundancy && leafCount < 2 && server.rdmaNicCount >= 2) {
        leafCount = 2;
      }
      spineCount = 0;
      spineSwitch = null;
      topologyLabel = '单层 Leaf 汇聚';
      railsPerNode = Math.min(server.rdmaNicCount, leafCount);
    } else if (input.topology === 'rail_optimized') {
      railsPerNode = Math.min(8, server.rdmaNicCount);
      const downlinksPerLeaf = Math.floor(sw.portCount / (1 + 1 / oversub));
      const pods = Math.max(1, Math.ceil(totalGpuServers / Math.max(1, downlinksPerLeaf)));
      leafCount = railsPerNode * pods;
      const uplinksPerLeaf = Math.max(2, Math.ceil(Math.min(downlinksPerLeaf, Math.ceil(totalGpuServers / pods)) / oversub));
      leafToSpineLinks = leafCount * uplinksPerLeaf;
      spineCount = Math.max(2, Math.ceil(leafToSpineLinks / sw.portCount));
      // Make spine count even for symmetric redundancy
      if (spineCount % 2 !== 0) spineCount += 1;
      spineSwitch = sw;
      topologyLabel = `Rail-Optimized (${railsPerNode} Rails)`;
    } else {
      // Standard Spine-Leaf Fat-Tree
      const downlinksPerLeaf = Math.floor(sw.portCount / (1 + 1 / oversub));
      leafCount = Math.max(2, Math.ceil(totalHostPorts / Math.max(1, downlinksPerLeaf)));
      const uplinksPerLeaf = Math.max(2, Math.ceil(Math.min(downlinksPerLeaf, Math.ceil(totalHostPorts / leafCount)) / oversub));
      leafToSpineLinks = leafCount * uplinksPerLeaf;
      spineCount = Math.max(2, Math.ceil(leafToSpineLinks / sw.portCount));
      if (spineCount % 2 !== 0) spineCount += 1;
      spineSwitch = sw;
      topologyLabel = '标准 Spine-Leaf';
    }

    const totalLinks = totalHostPorts + leafToSpineLinks;
    const isIB = input.rdmaFabric.startsWith('IB');
    // Fiber links require 2 transceivers + 1 fiber patch cord; add 5% spare
    const transceiverCount = Math.ceil(totalLinks * 2 * 1.05);
    const cableCount = Math.ceil(totalLinks * 1.05);
    const totalBisectionTbps = Math.round(((totalHostPorts * speedGbps) / 1000) * 10) / 10;

    computePlane = {
      id: 'compute',
      name: '计算互联面 (RDMA)',
      enabled: true,
      fabricLabel: isIB ? `InfiniBand NDR ${speedGbps}G` : `RoCEv2 ${speedGbps}G 无损以太`,
      topologyLabel,
      spineSwitch,
      spineCount,
      leafSwitch: sw,
      leafCount,
      totalHostPorts,
      totalBisectionTbps,
      oversubscriptionLabel: spineCount > 0 ? `1:${oversub} ${oversub === 1 ? '无阻塞' : '收敛'}` : '单层线速',
      transceiverCount,
      transceiverSpec: isIB ? `${speedGbps}G OSFP 单模/多模光模块` : `${speedGbps}G QSFP-DD/OSFP 光模块`,
      cableCount,
      cableSpec: isIB ? 'MPO/APC 光纤跳线' : 'OM4/OS2 光纤跳线',
      railsPerNode,
      note:
        input.topology === 'rail_optimized'
          ? '同编号网卡直连同 Rail Leaf，大幅降低 All-Reduce/All-to-All 跨 Spine 跳数'
          : '标准 Clos 无收敛/可控收敛架构，扩展灵活',
    };
  }

  // === 2. Storage Plane ===
  let storagePlane: NetworkPlaneSummary;
  if (!input.enableDedicatedStoragePlane || (storageNodes === 0 && archiveNodes === 0)) {
    storagePlane = {
      id: 'storage',
      name: '高速存储面',
      enabled: false,
      fabricLabel: '复用业务/计算网',
      topologyLabel: '逻辑隔离 VLAN',
      spineSwitch: null,
      spineCount: 0,
      leafSwitch: null,
      leafCount: 0,
      totalHostPorts: 0,
      totalBisectionTbps: 0,
      oversubscriptionLabel: '-',
      transceiverCount: 0,
      transceiverSpec: '-',
      cableCount: 0,
      cableSpec: '-',
      railsPerNode: 0,
      note: '轻量场景复用现有交换平面，降低采购与布线成本',
    };
  } else {
    const gpuStoragePorts = totalGpuServers * server.storageNicCount;
    const storageNodePorts = (storageNodes + archiveNodes) * 2;
    const totalHostPorts = gpuStoragePorts + storageNodePorts;
    const leafCount = Math.max(2, Math.ceil(totalHostPorts / (storageSw.portCount - 4)) * 2 === 2 ? 2 : Math.ceil(totalHostPorts / 24));
    const evenLeaf = leafCount % 2 === 0 ? leafCount : leafCount + 1;
    const mlagLinks = evenLeaf > 2 ? evenLeaf * 2 : 4;
    const totalLinks = totalHostPorts + mlagLinks;
    storagePlane = {
      id: 'storage',
      name: '高速存储面',
      enabled: true,
      fabricLabel: '100G 无损以太网 (RoCE/TCP)',
      topologyLabel: evenLeaf <= 2 ? '双机冗余 M-LAG' : '分布式多Leaf汇聚',
      spineSwitch: null,
      spineCount: 0,
      leafSwitch: storageSw,
      leafCount: evenLeaf,
      totalHostPorts,
      totalBisectionTbps: Math.round(((totalHostPorts * storageSw.portSpeedGbps) / 1000) * 10) / 10,
      oversubscriptionLabel: '双归冗余',
      transceiverCount: Math.ceil(totalLinks * 2 * 1.05),
      transceiverSpec: '100G QSFP28 光模块',
      cableCount: Math.ceil(totalLinks * 1.05),
      cableSpec: '100G OM4/LC 光纤跳线',
      railsPerNode: 0,
      note: '独立承载模型权重冷启动加载与 L3 KV Cache 高速卸载',
    };
  }

  // === 2.5 Security Boundary, Token Gateway, Bastion & NMS Calculation ===
  const isCompact = totalGpuServers <= 2 && !input.enableHaRedundancy;
  const boundaryMode: NetworkBoundaryMode =
    input.networkBoundaryMode ?? (isCompact ? 'intranet_only' : 'dmz_hybrid');
  const enableGw = input.enableTokenGatewayHa ?? !isCompact;
  const enableFw = input.enablePerimeterFirewall ?? (boundaryMode !== 'intranet_only' || !isCompact);
  const enableBastion = input.enableBastionHost ?? !isCompact;
  const enableNms = input.enableNetworkMgmtNode ?? !isCompact;

  const tokenGatewayCount = enableGw ? Math.min(6, Math.max(2, Math.ceil(totalGpuServers / 8))) : 0;
  const firewallCount = enableFw
    ? input.enableHaRedundancy || boundaryMode !== 'intranet_only'
      ? 2
      : 1
    : 0;
  const bastionCount = enableBastion ? (boundaryMode === 'air_gapped' ? 2 : 1) : 0;
  const nmsNodeCount = enableNms ? (totalGpuServers >= 16 ? 2 : 1) : 0;
  const airGapGateCount = boundaryMode === 'air_gapped' ? 1 : 0;

  const extraBizPorts = (tokenGatewayCount + firewallCount + bastionCount + nmsNodeCount) * 2;
  const extraOobPorts = tokenGatewayCount + firewallCount + bastionCount + nmsNodeCount + airGapGateCount;

  const totalSecurityPowerKw =
    Math.round(
      (tokenGatewayCount * BUILTIN_SECURITY_APPLIANCES.tokenGateway.powerKw +
        firewallCount * BUILTIN_SECURITY_APPLIANCES.firewall.powerKw +
        bastionCount * BUILTIN_SECURITY_APPLIANCES.bastion.powerKw +
        nmsNodeCount * BUILTIN_SECURITY_APPLIANCES.nmsServer.powerKw +
        airGapGateCount * BUILTIN_SECURITY_APPLIANCES.airGapGate.powerKw) *
        100
    ) / 100;
  const totalSecurityWeightKg = Math.round(
    tokenGatewayCount * BUILTIN_SECURITY_APPLIANCES.tokenGateway.weightKg +
      firewallCount * BUILTIN_SECURITY_APPLIANCES.firewall.weightKg +
      bastionCount * BUILTIN_SECURITY_APPLIANCES.bastion.weightKg +
      nmsNodeCount * BUILTIN_SECURITY_APPLIANCES.nmsServer.weightKg +
      airGapGateCount * BUILTIN_SECURITY_APPLIANCES.airGapGate.weightKg
  );

  const boundaryLabel =
    boundaryMode === 'air_gapped'
      ? '物理气隙 / 等保三级专网'
      : boundaryMode === 'dmz_hybrid'
      ? '内外网混合 · DMZ 隔离'
      : '纯内网私有化';

  const security: NetworkSecuritySummary = {
    boundaryMode,
    boundaryLabel,
    tokenGatewayCount,
    firewallCount,
    bastionCount,
    nmsNodeCount,
    airGapGateCount,
    totalSecurityPowerKw,
    totalSecurityWeightKg,
    extraBizPorts,
    extraOobPorts,
    summaryNote:
      boundaryMode === 'air_gapped'
        ? '双层防护 + 单向光闸摆渡离线模型权重 + 双机堡垒机全量录屏审计'
        : boundaryMode === 'dmz_hybrid'
        ? '外网流量经 NGFW/WAF 进 DMZ Token 网关，算力节点严禁直连公网'
        : '纯内网访问模式，按需开启防火墙、独立网关与堡垒机',
  };

  // === 3. Business & Management Plane ===
  const bizHostPorts =
    totalGpuServers * 2 + mgmtServerCount * 2 + (storageNodes + archiveNodes) * 2 + extraBizPorts + 4; // 4 uplinks to core
  const bizLeafCount = Math.max(2, Math.ceil(bizHostPorts / (bizSw.portCount - 4)));
  const evenBizLeaf = bizLeafCount % 2 === 0 ? bizLeafCount : bizLeafCount + 1;
  const bizTotalLinks = bizHostPorts + 2;
  const businessPlane: NetworkPlaneSummary = {
    id: 'business',
    name: '业务与管理面',
    enabled: true,
    fabricLabel: '25G/100G 以太网',
    topologyLabel: '双归接入 M-LAG / 堆叠',
    spineSwitch: null,
    spineCount: 0,
    leafSwitch: bizSw,
    leafCount: evenBizLeaf,
    totalHostPorts: bizHostPorts,
    totalBisectionTbps: Math.round(((bizHostPorts * 25) / 1000) * 100) / 100,
    oversubscriptionLabel: '100G 双上行',
    transceiverCount: Math.ceil(bizTotalLinks * 2 * 1.05),
    transceiverSpec: '25G SFP28 光模块',
    cableCount: Math.ceil(bizTotalLinks * 1.05),
    cableSpec: '25G 光纤/DAC 跳线',
    railsPerNode: 0,
    note: '承载 API 北向流量、DMZ Token 网关、K8s 调度与监控遥测',
  };

  // === 4. OOB Management Plane ===
  const oobPorts =
    totalGpuServers +
    mgmtServerCount +
    storageNodes +
    archiveNodes +
    extraOobPorts +
    computePlane.leafCount +
    computePlane.spineCount +
    storagePlane.leafCount +
    businessPlane.leafCount;
  const oobCount = input.enableOobPlane ? Math.max(1, Math.min(estimatedRackCount, Math.ceil(oobPorts / 40))) : 0;
  const oobPlane: NetworkPlaneSummary = {
    id: 'oob',
    name: '带外管理面 (OOB)',
    enabled: input.enableOobPlane,
    fabricLabel: '1G 千兆电口专网',
    topologyLabel: '独立 BMC/IPMI 接入',
    spineSwitch: null,
    spineCount: 0,
    leafSwitch: input.enableOobPlane ? oobSw : null,
    leafCount: oobCount,
    totalHostPorts: input.enableOobPlane ? oobPorts : 0,
    totalBisectionTbps: 0,
    oversubscriptionLabel: '管理专网',
    transceiverCount: 0,
    transceiverSpec: 'RJ45 电口',
    cableCount: input.enableOobPlane ? Math.ceil(oobPorts * 1.1) : 0,
    cableSpec: 'CAT6 超六类网线',
    railsPerNode: 0,
    note: '与业务完全物理隔离，经堡垒机统一接入 BMC/IPMI/交换机带外口',
  };

  const planes = [computePlane, storagePlane, businessPlane, oobPlane];
  const totalSwitches = planes.reduce((s, p) => s + p.spineCount + p.leafCount, 0);
  const totalTransceivers = planes.reduce((s, p) => s + p.transceiverCount, 0);
  const totalCables = planes.reduce((s, p) => s + p.cableCount, 0);
  const totalSwitchPowerKw =
    Math.round(
      planes.reduce(
        (s, p) =>
          s +
          (p.spineSwitch ? p.spineCount * p.spineSwitch.powerKw : 0) +
          (p.leafSwitch ? p.leafCount * p.leafSwitch.powerKw : 0),
        0
      ) * 100
    ) / 100;
  const totalSwitchWeightKg = Math.round(
    planes.reduce(
      (s, p) =>
        s +
        (p.spineSwitch ? p.spineCount * p.spineSwitch.weightKg : 0) +
        (p.leafSwitch ? p.leafCount * p.leafSwitch.weightKg : 0),
      0
    )
  );

  return {
    computePlane,
    storagePlane,
    businessPlane,
    oobPlane,
    security,
    totalSwitches,
    totalTransceivers,
    totalCables,
    totalSwitchPowerKw,
    totalSwitchWeightKg,
  };
}

export function calculateStorageDesign(
  input: SolutionInput,
  compute: ComputeResult,
  storages: StorageSpec[]
): StorageResult {
  const storageSpec = storages.find((s) => s.id === input.storageId) ?? storages[0];
  const archiveSpec = storages.find((s) => s.tier === 'hybrid_archive') ?? storages[storages.length - 1];

  // Sum model weight warehouse across ALL co-deployed models
  const singleModelWeightTB = compute.deployedModels.reduce(
    (sum, dm) => sum + (dm.model.totalParamsB * PRECISION_BYTES[dm.precision]) / 1000,
    0
  );
  const requiredModelWeightTB = Math.round(singleModelWeightTB * input.modelVersionsCount * 1.5 * 10) / 10;
  const requiredKvOffloadTB = input.enableKvOffload ? input.kvOffloadCapacityTB : 0;
  // Audit logs or generated media assets footprint (primary + secondary video/image models)
  let requiredAuditTB: number;
  if (compute.workload.modality === 'video') {
    // ~18 MB per compressed 5s 720P MP4 asset
    const clipMB = (input.videoResolution === '1080P' ? 38 : input.videoResolution === '480P' ? 8 : 18) * ((input.videoDurationSec ?? 5) / 5);
    requiredAuditTB = Math.round(((compute.workload.dailyCapacityUnits * clipMB * input.auditRetentionDays) / (1024 * 1024)) * 100) / 100;
  } else if (compute.workload.modality === 'image') {
    // ~2.5 MB per generated high-res image (dailyCapacityUnits is K images)
    const imgMB = input.imageResolution === '4K' ? 8 : input.imageResolution === '2K' ? 4 : 2;
    requiredAuditTB = Math.round(((compute.workload.dailyCapacityUnits * 1000 * imgMB * input.auditRetentionDays) / (1024 * 1024)) * 100) / 100;
  } else {
    const dailyLogGB = (compute.dailyTokensBillion * 1e5 * 1.2) / (1024 * 1024);
    requiredAuditTB = Math.round(((dailyLogGB * input.auditRetentionDays) / 1024) * 100) / 100;
  }
  if (compute.isMultiModel) {
    for (const dm of compute.deployedModels) {
      if (dm.isPrimary) continue;
      if (dm.modality === 'video') {
        const dailyClips = Number(dm.dailyCapacityValue.replace(/[^\d.]/g, '')) || 0;
        const clipMB = (input.videoResolution === '1080P' ? 38 : input.videoResolution === '480P' ? 8 : 18) * ((input.videoDurationSec ?? 5) / 5);
        requiredAuditTB += (dailyClips * clipMB * input.auditRetentionDays) / (1024 * 1024);
      } else if (dm.modality === 'image') {
        const dailyImgs = Number(dm.dailyCapacityValue.replace(/[^\d.]/g, '')) || 0;
        const imgMB = input.imageResolution === '4K' ? 8 : input.imageResolution === '2K' ? 4 : 2;
        requiredAuditTB += (dailyImgs * imgMB * input.auditRetentionDays) / (1024 * 1024);
      }
    }
    requiredAuditTB = Math.round(requiredAuditTB * 100) / 100;
  }

  let parallelNodes: number;
  let isStorageNodesOverridden = false;
  if (input.manualStorageNodes !== null && input.manualStorageNodes >= 0) {
    parallelNodes = input.manualStorageNodes;
    isStorageNodesOverridden = true;
  } else {
    const capNeededTB = requiredModelWeightTB + requiredKvOffloadTB + 4;
    const nodesByCap = Math.ceil(capNeededTB / storageSpec.usableTBPerNode);
    // Bandwidth target: load model weights across cluster quickly (min 20 GB/s or 15% of cluster weight per sec)
    const targetReadGBps = Math.max(20, (singleModelWeightTB * 1000 * Math.max(1, compute.totalGpuServers / 4)) / 35);
    const nodesByBw = Math.ceil(targetReadGBps / storageSpec.readGBpsPerNode);
    parallelNodes = Math.max(compute.totalGpuServers <= 2 ? 1 : 2, nodesByCap, nodesByBw);
    if (compute.totalGpuServers > 2 && parallelNodes > 8) {
      parallelNodes = Math.min(24, parallelNodes);
    }
  }

  const archiveNodes = Math.max(0, input.archiveNodes);
  const l3UsableTB = parallelNodes * storageSpec.usableTBPerNode;
  const l4UsableTB = archiveNodes * archiveSpec.usableTBPerNode;
  const totalUsableTB = l3UsableTB + l4UsableTB;

  const aggregateReadGBps =
    parallelNodes * storageSpec.readGBpsPerNode + (parallelNodes === 0 ? compute.totalLocalNvmeTB * 0.2 : 0);
  const aggregateWriteGBps = parallelNodes * storageSpec.writeGBpsPerNode;

  // Cold start time: broadcasting model weights to GPU servers
  const totalWeightToLoadGB = singleModelWeightTB * 1000 * Math.max(1, Math.min(compute.totalGpuServers, 4));
  const modelColdStartSec =
    aggregateReadGBps > 0 ? Math.max(5, Math.round(totalWeightToLoadGB / (aggregateReadGBps * 0.72))) : 90;

  const kvCacheHitBoostPct = input.enableKvOffload ? (parallelNodes >= 2 ? 42 : 28) : 0;

  const l1CapacityTB = Math.round((compute.totalVramGB / 1024) * 100) / 100;
  const l1BwGBps = Math.round(compute.totalGpus * compute.server.hbmBandwidthTBps * 1000);
  const l2CapacityTB = Math.round(((compute.totalHostRamGB * 0.5) / 1024) * 100) / 100;
  const l2BwGBps = Math.round(compute.totalGpuServers * 320); // ~320 GB/s DDR5 per dual-socket host

  const tiers: StorageTierInfo[] = [
    {
      tier: 'L1',
      name: 'L1 · GPU HBM 显存池',
      medium: `${compute.server.gpuModel} HBM`,
      capacityTB: l1CapacityTB,
      bandwidthGBps: l1BwGBps,
      latencyLabel: '< 1 μs',
      role: '模型权重常驻 + 活跃热 KV Cache',
      color: '#2563eb',
    },
    {
      tier: 'L2',
      name: 'L2 · 主机内存 KV 缓存',
      medium: 'DDR5 主机内存 (50%可用)',
      capacityTB: l2CapacityTB,
      bandwidthGBps: l2BwGBps,
      latencyLabel: '5 - 20 μs',
      role: input.enableKvOffload ? 'Prefix/历史多轮对话 KV 快速换入' : '推理请求缓冲与临时张量',
      color: '#0891b2',
    },
    {
      tier: 'L3',
      name: 'L3 · 全闪并行存储池',
      medium: storageSpec.name,
      capacityTB: l3UsableTB,
      bandwidthGBps: Math.round(aggregateReadGBps),
      latencyLabel: '100 - 400 μs',
      role: `模型权重分发 · ${input.enableKvOffload ? '共享 KV Offload' : 'Checkpoint / 本地镜像'}`,
      color: '#4f46e5',
    },
    {
      tier: 'L4',
      name: 'L4 · 温冷归档与审计池',
      medium: archiveNodes > 0 ? archiveSpec.name : '本地盘/复用L3空间',
      capacityTB: archiveNodes > 0 ? l4UsableTB : Math.round(requiredAuditTB * 1.5),
      bandwidthGBps: archiveNodes > 0 ? Math.round(archiveNodes * archiveSpec.readGBpsPerNode) : 4,
      latencyLabel: '5 - 20 ms',
      role: `Token 审计留存 (${input.auditRetentionDays}天) · 评测微调回流`,
      color: '#64748b',
    },
  ];

  return {
    storageSpec,
    archiveSpec,
    parallelNodes,
    isStorageNodesOverridden,
    archiveNodes,
    requiredModelWeightTB,
    requiredKvOffloadTB,
    requiredAuditTB,
    totalUsableTB,
    aggregateReadGBps: Math.round(aggregateReadGBps),
    aggregateWriteGBps: Math.round(aggregateWriteGBps),
    modelColdStartSec,
    kvCacheHitBoostPct,
    tiers,
    softwareStack: storageSpec.softwareStack,
  };
}

function makeRackSignature(rack: RackDefinition): string {
  const counts = new Map<string, number>();
  for (const u of rack.units) {
    const key = `${u.category}:${u.heightU}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return `${rack.role}|${Array.from(counts.entries())
    .sort()
    .map(([k, v]) => `${k}=${v}`)
    .join(',')}`;
}

export function calculateRackLayout(
  input: SolutionInput,
  compute: ComputeResult,
  network: NetworkResult,
  storage: StorageResult
): { racks: RackDefinition[]; dcInfra: DcInfraSummary } {
  const { server, totalGpuServers, mgmtServerCount } = compute;
  const maxU = input.rackHeightU;
  const usableU = maxU - 2; // reserve 2U for PDU/cable trays
  const powerEnvelope = input.rackPowerLimitKw * 0.94; // slight headroom for safety

  // Build equipment queues
  const gpuItems: RackUnitItem[] = [];
  for (let i = 0; i < totalGpuServers; i++) {
    let cat: RackUnitItem['category'] = 'gpu_server';
    let roleTag = '统一推理';
    if (compute.enablePdDisagg) {
      if (i < compute.prefillServers) {
        cat = 'prefill_server';
        roleTag = 'Prefill 预填充';
      } else {
        cat = 'decode_server';
        roleTag = 'Decode 解码';
      }
    }
    gpuItems.push({
      id: `gpu-${i + 1}`,
      startU: 1,
      heightU: server.unitHeightU,
      category: cat,
      label: `GPU-${String(i + 1).padStart(2, '0')} · ${server.gpuCount}×${server.gpuModel}`,
      sublabel: `${roleTag} · ${server.typicalPowerKw} kW`,
      detail: `${server.name} | 显存 ${server.gpuCount * server.vramPerGpuGB}GB | 功耗 典型${server.typicalPowerKw}kW / 峰值${server.maxPowerKw}kW | ${server.unitHeightU}U`,
      powerKw: server.typicalPowerKw,
      weightKg: server.weightKg,
      cooling: server.cooling,
      portSummary: `${server.rdmaNicCount}×${server.rdmaNicSpeedGbps}G RDMA + ${server.storageNicCount}×${server.storageNicSpeedGbps}G 存储`,
    });
  }

  const coreSwitches: RackUnitItem[] = [];
  if (network.computePlane.spineSwitch && network.computePlane.spineCount > 0) {
    for (let i = 0; i < network.computePlane.spineCount; i++) {
      const sw = network.computePlane.spineSwitch;
      coreSwitches.push({
        id: `c-spine-${i + 1}`,
        startU: 1,
        heightU: sw.unitHeightU,
        category: 'spine_switch',
        label: `RDMA Spine-${i + 1}`,
        sublabel: `${sw.portCount}×${sw.portSpeedGbps}G`,
        detail: `${sw.name} | ${sw.powerKw} kW | ${sw.referenceModel}`,
        powerKw: sw.powerKw,
        weightKg: sw.weightKg,
        portSummary: `${sw.portCount}×${sw.portSpeedGbps}G`,
      });
    }
  }
  const leafSwitches: RackUnitItem[] = [];
  if (network.computePlane.leafSwitch && network.computePlane.leafCount > 0) {
    for (let i = 0; i < network.computePlane.leafCount; i++) {
      const sw = network.computePlane.leafSwitch;
      leafSwitches.push({
        id: `c-leaf-${i + 1}`,
        startU: 1,
        heightU: sw.unitHeightU,
        category: 'leaf_switch',
        label: network.computePlane.railsPerNode > 1 ? `Leaf Rail-${(i % network.computePlane.railsPerNode) + 1}` : `RDMA Leaf-${i + 1}`,
        sublabel: `${sw.portCount}×${sw.portSpeedGbps}G`,
        detail: `${sw.name} | ${sw.powerKw} kW | ${sw.referenceModel}`,
        powerKw: sw.powerKw,
        weightKg: sw.weightKg,
        portSummary: `${sw.portCount}×${sw.portSpeedGbps}G`,
      });
    }
  }
  const stSwitches: RackUnitItem[] = [];
  if (network.storagePlane.leafSwitch && network.storagePlane.leafCount > 0) {
    for (let i = 0; i < network.storagePlane.leafCount; i++) {
      const sw = network.storagePlane.leafSwitch;
      stSwitches.push({
        id: `s-leaf-${i + 1}`,
        startU: 1,
        heightU: sw.unitHeightU,
        category: 'storage_switch',
        label: `存储 Leaf-${i + 1}`,
        sublabel: `${sw.portCount}×${sw.portSpeedGbps}G`,
        detail: `${sw.name} | ${sw.powerKw} kW`,
        powerKw: sw.powerKw,
        weightKg: sw.weightKg,
      });
    }
  }
  const bizSwitches: RackUnitItem[] = [];
  if (network.businessPlane.leafSwitch && network.businessPlane.leafCount > 0) {
    for (let i = 0; i < network.businessPlane.leafCount; i++) {
      const sw = network.businessPlane.leafSwitch;
      bizSwitches.push({
        id: `b-leaf-${i + 1}`,
        startU: 1,
        heightU: sw.unitHeightU,
        category: 'biz_switch',
        label: `业务/管理 Leaf-${i + 1}`,
        sublabel: `${sw.portCount}×${sw.portSpeedGbps}G`,
        detail: `${sw.name} | ${sw.powerKw} kW`,
        powerKw: sw.powerKw,
        weightKg: sw.weightKg,
      });
    }
  }
  const oobSwitches: RackUnitItem[] = [];
  if (network.oobPlane.leafSwitch && network.oobPlane.leafCount > 0) {
    for (let i = 0; i < network.oobPlane.leafCount; i++) {
      const sw = network.oobPlane.leafSwitch;
      oobSwitches.push({
        id: `oob-${i + 1}`,
        startU: 1,
        heightU: sw.unitHeightU,
        category: 'oob_switch',
        label: `带外 OOB-${i + 1}`,
        sublabel: '48×1G BMC',
        detail: `${sw.name} | ${sw.powerKw} kW`,
        powerKw: sw.powerKw,
        weightKg: sw.weightKg,
      });
    }
  }

  const mgmtItems: RackUnitItem[] = [];
  for (let i = 0; i < mgmtServerCount; i++) {
    mgmtItems.push({
      id: `mgmt-${i + 1}`,
      startU: 1,
      heightU: BUILTIN_MGMT_SERVER.unitHeightU,
      category: 'mgmt_server',
      label: `K8s/管理-${String(i + 1).padStart(2, '0')}`,
      sublabel: i === 0 ? 'Scheduler / 控制面' : '平台控制冗余',
      detail: `${BUILTIN_MGMT_SERVER.name} | ${BUILTIN_MGMT_SERVER.cpuCores}核 ${BUILTIN_MGMT_SERVER.ramGB}GB | ${BUILTIN_MGMT_SERVER.powerKw} kW`,
      powerKw: BUILTIN_MGMT_SERVER.powerKw,
      weightKg: BUILTIN_MGMT_SERVER.weightKg,
    });
  }

  // Security Boundary, Token Gateway, Bastion & NMS rack items
  const secTopItems: RackUnitItem[] = [];
  for (let i = 0; i < network.security.firewallCount; i++) {
    const fw = BUILTIN_SECURITY_APPLIANCES.firewall;
    secTopItems.push({
      id: `sec-fw-${i + 1}`,
      startU: 1,
      heightU: fw.unitHeightU,
      category: 'firewall_appliance',
      label: `NGFW/WAF-${i + 1}`,
      sublabel: '边界防火墙 HA',
      detail: `${fw.name} | ${fw.powerKw} kW | ${fw.referenceModel}`,
      powerKw: fw.powerKw,
      weightKg: fw.weightKg,
    });
  }
  for (let i = 0; i < network.security.airGapGateCount; i++) {
    const ag = BUILTIN_SECURITY_APPLIANCES.airGapGate;
    secTopItems.push({
      id: `sec-ag-${i + 1}`,
      startU: 1,
      heightU: ag.unitHeightU,
      category: 'firewall_appliance',
      label: `单向光闸/网闸-${i + 1}`,
      sublabel: '等保三级摆渡',
      detail: `${ag.name} | ${ag.powerKw} kW | ${ag.referenceModel}`,
      powerKw: ag.powerKw,
      weightKg: ag.weightKg,
    });
  }
  for (let i = 0; i < network.security.bastionCount; i++) {
    const bst = BUILTIN_SECURITY_APPLIANCES.bastion;
    secTopItems.push({
      id: `sec-bst-${i + 1}`,
      startU: 1,
      heightU: bst.unitHeightU,
      category: 'bastion_host',
      label: `堡垒机 Bastion-${i + 1}`,
      sublabel: 'MFA / 录屏审计',
      detail: `${bst.name} | ${bst.powerKw} kW | ${bst.referenceModel}`,
      powerKw: bst.powerKw,
      weightKg: bst.weightKg,
    });
  }

  const secBottomItems: RackUnitItem[] = [];
  for (let i = 0; i < network.security.tokenGatewayCount; i++) {
    const gw = BUILTIN_SECURITY_APPLIANCES.tokenGateway;
    secBottomItems.push({
      id: `sec-gw-${i + 1}`,
      startU: 1,
      heightU: gw.unitHeightU,
      category: 'token_gateway',
      label: `Token 网关-${String(i + 1).padStart(2, '0')}`,
      sublabel: 'DMZ 接入 / 计量限流',
      detail: `${gw.name} | ${gw.powerKw} kW | ${gw.referenceModel}`,
      powerKw: gw.powerKw,
      weightKg: gw.weightKg,
    });
  }
  for (let i = 0; i < network.security.nmsNodeCount; i++) {
    const nms = BUILTIN_SECURITY_APPLIANCES.nmsServer;
    secBottomItems.push({
      id: `sec-nms-${i + 1}`,
      startU: 1,
      heightU: nms.unitHeightU,
      category: 'nms_server',
      label: `网管 NMS/UFM-${i + 1}`,
      sublabel: '遥测 / 监控告警',
      detail: `${nms.name} | ${nms.powerKw} kW | ${nms.referenceModel}`,
      powerKw: nms.powerKw,
      weightKg: nms.weightKg,
    });
  }

  const stItems: RackUnitItem[] = [];
  for (let i = 0; i < storage.parallelNodes; i++) {
    stItems.push({
      id: `st-${i + 1}`,
      startU: 1,
      heightU: storage.storageSpec.unitHeightU,
      category: 'storage_node',
      label: `并行存储-${String(i + 1).padStart(2, '0')}`,
      sublabel: `${storage.storageSpec.usableTBPerNode}TB NVMe · ${storage.storageSpec.readGBpsPerNode}GB/s`,
      detail: `${storage.storageSpec.name} | ${storage.storageSpec.powerKw} kW`,
      powerKw: storage.storageSpec.powerKw,
      weightKg: storage.storageSpec.weightKg,
    });
  }

  const archItems: RackUnitItem[] = [];
  for (let i = 0; i < storage.archiveNodes; i++) {
    archItems.push({
      id: `arch-${i + 1}`,
      startU: 1,
      heightU: storage.archiveSpec.unitHeightU,
      category: 'archive_node',
      label: `归档审计-${String(i + 1).padStart(2, '0')}`,
      sublabel: `${storage.archiveSpec.usableTBPerNode}TB S3`,
      detail: `${storage.archiveSpec.name} | ${storage.archiveSpec.powerKw} kW`,
      powerKw: storage.archiveSpec.powerKw,
      weightKg: storage.archiveSpec.weightKg,
    });
  }

  // Helper to stack top-down switches & bottom-up servers cleanly
  const allItems = [
    ...coreSwitches,
    ...leafSwitches,
    ...stSwitches,
    ...bizSwitches,
    ...oobSwitches,
    ...secTopItems,
    ...secBottomItems,
    ...mgmtItems,
    ...stItems,
    ...archItems,
    ...gpuItems,
  ];
  const totalAllU = allItems.reduce((s, it) => s + it.heightU, 0);
  const totalAllPower = allItems.reduce((s, it) => s + it.powerKw, 0);

  const racks: RackDefinition[] = [];

  const finalizeRack = (
    index: number,
    name: string,
    role: RackDefinition['role'],
    roleLabel: string,
    topItems: RackUnitItem[],
    bottomItems: RackUnitItem[]
  ): RackDefinition => {
    const placed: RackUnitItem[] = [];
    // Bottom items placed from U=2 upward (reserve U=1 for floor plinth/cable)
    let bottomCursor = 2;
    for (const it of bottomItems) {
      if (bottomCursor + it.heightU - 1 > maxU) continue;
      placed.push({ ...it, startU: bottomCursor });
      bottomCursor += it.heightU;
    }
    // Top items placed from maxU downward (switches at top-of-rack)
    let topCursor = maxU;
    for (const it of topItems) {
      const startU = topCursor - it.heightU + 1;
      if (startU < 1) continue;
      placed.push({ ...it, startU });
      topCursor = startU - 1;
    }
    const usedU = placed.reduce((s, it) => s + it.heightU, 0);
    const totalPowerKw = Math.round(placed.reduce((s, it) => s + it.powerKw, 0) * 100) / 100;
    const maxPowerKw =
      Math.round(
        placed.reduce((s, it) => {
          if (it.category === 'gpu_server' || it.category === 'prefill_server' || it.category === 'decode_server') {
            return s + server.maxPowerKw;
          }
          return s + it.powerKw * 1.15;
        }, 0) * 100
      ) / 100;
    const totalWeightKg = Math.round(placed.reduce((s, it) => s + it.weightKg, 0) + 110); // +110kg rack frame
    const def: RackDefinition = {
      id: `rack-${index}`,
      index,
      name,
      role,
      roleLabel,
      heightU: maxU,
      powerLimitKw: input.rackPowerLimitKw,
      coolingType: input.coolingType,
      usedU,
      totalPowerKw,
      maxPowerKw,
      totalWeightKg,
      units: placed.sort((a, b) => b.startU - a.startU),
      signature: '',
    };
    def.signature = makeRackSignature(def);
    return def;
  };

  // Case 1: Single unified compact rack if everything fits comfortably
  if (totalGpuServers <= 2 && totalAllU <= maxU - 2 && totalAllPower <= powerEnvelope) {
    racks.push(
      finalizeRack(
        1,
        '融合算力一体柜 #01',
        'unified',
        '融合一体柜',
        [...coreSwitches, ...leafSwitches, ...stSwitches, ...bizSwitches, ...oobSwitches, ...secTopItems],
        [...gpuItems, ...stItems, ...archItems, ...secBottomItems, ...mgmtItems]
      )
    );
  } else {
    // Case 2: Dedicated Compute Racks + Network/Storage Core Racks
    const computeTopSwitches = [...oobSwitches];
    const remainingOob: RackUnitItem[] = [];
    // Compute how many GPU servers fit per rack (guard against power > rackPowerLimitKw)
    const swReserveU = 2; // space for potential ToR switch/patch
    const maxByU = Math.max(1, Math.floor((usableU - swReserveU) / server.unitHeightU));
    const maxByPower = Math.max(1, Math.floor((powerEnvelope - 0.1) / server.typicalPowerKw));
    const serversPerRack = Math.max(1, Math.min(maxByU, maxByPower));

    const computeRackCount = Math.ceil(gpuItems.length / serversPerRack);
    const placedGpuRacks: RackUnitItem[][] = [];
    for (let i = 0; i < computeRackCount; i++) {
      placedGpuRacks.push(gpuItems.slice(i * serversPerRack, (i + 1) * serversPerRack));
    }

    // Core/Network/Storage rack bin-packing
    const coreTopQueue = [...coreSwitches, ...leafSwitches, ...stSwitches, ...bizSwitches, ...secTopItems];
    const coreBottomQueue = [...secBottomItems, ...mgmtItems, ...stItems, ...archItems];

    // Add 1 OOB switch per compute rack if available
    const rackOobLists: RackUnitItem[][] = placedGpuRacks.map(() => {
      const o = computeTopSwitches.shift();
      return o ? [o] : [];
    });
    remainingOob.push(...computeTopSwitches);

    // Pack Core Racks (switches top + mgmt/storage bottom)
    let coreIdx = 1;
    const allCoreTop = [...coreTopQueue, ...remainingOob];
    while (allCoreTop.length > 0 || coreBottomQueue.length > 0) {
      const topBatch: RackUnitItem[] = [];
      const botBatch: RackUnitItem[] = [];
      let curU = 0;
      let curKw = 0;

      // Reserve switches first (up to 16U)
      while (allCoreTop.length > 0) {
        const next = allCoreTop[0];
        if (topBatch.length > 0 && (curU + next.heightU > usableU || curKw + next.powerKw > powerEnvelope)) break;
        if (topBatch.length > 0 && topBatch.reduce((s, x) => s + x.heightU, 0) + next.heightU > usableU - 8 && coreBottomQueue.length > 0) break;
        topBatch.push(allCoreTop.shift()!);
        curU += next.heightU;
        curKw += next.powerKw;
      }

      while (coreBottomQueue.length > 0) {
        const next = coreBottomQueue[0];
        if (botBatch.length > 0 && (curU + next.heightU > usableU || curKw + next.powerKw > powerEnvelope)) break;
        if (curU + next.heightU > usableU || (botBatch.length > 0 && curKw + next.powerKw > powerEnvelope)) break;
        botBatch.push(coreBottomQueue.shift()!);
        curU += next.heightU;
        curKw += next.powerKw;
      }

      // Safety fallback if nothing added
      if (topBatch.length === 0 && botBatch.length === 0) {
        if (allCoreTop.length > 0) topBatch.push(allCoreTop.shift()!);
        else if (coreBottomQueue.length > 0) botBatch.push(coreBottomQueue.shift()!);
      }

      const role: RackDefinition['role'] = topBatch.length === 0 ? 'storage' : 'core';
      const label = role === 'storage' ? `存储扩展柜 #${String(coreIdx).padStart(2, '0')}` : `核心汇聚柜 #${String(coreIdx).padStart(2, '0')}`;
      racks.push(finalizeRack(racks.length + 1, label, role, role === 'storage' ? '存储机柜' : '网络与控制核心', topBatch, botBatch));
      coreIdx++;
    }

    // Add compute racks
    placedGpuRacks.forEach((gpus, idx) => {
      racks.push(
        finalizeRack(
          racks.length + 1,
          `算力机柜 #${String(idx + 1).padStart(2, '0')}`,
          'compute',
          'GPU 算力机柜',
          rackOobLists[idx] ?? [],
          gpus
        )
      );
    });
  }

  const totalItTypicalPowerKw = Math.round(racks.reduce((s, r) => s + r.totalPowerKw, 0) * 100) / 100;
  const totalItMaxPowerKw = Math.round(racks.reduce((s, r) => s + r.maxPowerKw, 0) * 100) / 100;
  const facilityPowerKw = Math.round(totalItTypicalPowerKw * input.pue * 100) / 100;
  const upsCapacityKva = Math.ceil((totalItMaxPowerKw * 1.15) / 0.9);
  const coolingLoadKw = Math.round(totalItMaxPowerKw * 1.08 * 10) / 10;
  const coolingLoadRT = Math.round((coolingLoadKw / 3.517) * 10) / 10;
  const totalWeightKg = racks.reduce((s, r) => s + r.totalWeightKg, 0);
  // Typical data center footprint ~ 3.2 m² per rack including hot/cold aisles
  const estimatedAreaSqm = Math.round(racks.length * 3.2 * 10) / 10;
  const avgPowerPerRackKw = Math.round((totalItTypicalPowerKw / Math.max(1, racks.length)) * 10) / 10;
  const maxPowerPerRackKw = Math.round(Math.max(...racks.map((r) => r.totalPowerKw), 0) * 10) / 10;
  const avgFloorLoadKgPerSqm = Math.round(totalWeightKg / Math.max(1, estimatedAreaSqm));

  const dcInfra: DcInfraSummary = {
    totalRacks: racks.length,
    computeRacks: racks.filter((r) => r.role === 'compute').length,
    coreRacks: racks.filter((r) => r.role === 'core' || r.role === 'storage').length,
    unifiedRacks: racks.filter((r) => r.role === 'unified').length,
    totalItTypicalPowerKw,
    totalItMaxPowerKw,
    facilityPowerKw,
    upsCapacityKva,
    coolingLoadKw,
    coolingLoadRT,
    totalWeightKg,
    estimatedAreaSqm,
    avgPowerPerRackKw,
    maxPowerPerRackKw,
    avgFloorLoadKgPerSqm,
    rackSpecLabel: `${maxU}U · 限功率 ${input.rackPowerLimitKw}kW`,
    pue: input.pue,
    coolingType: input.coolingType,
  };

  return { racks, dcInfra };
}

export function calculateBomAndTco(
  input: SolutionInput,
  compute: ComputeResult,
  network: NetworkResult,
  storage: StorageResult,
  dcInfra: DcInfraSummary,
  priceBook: Record<string, number> = {}
): { bom: BomItem[]; tco: TcoResult } {
  const categoryLabels: Record<BomCategory, string> = {
    compute: '算力服务器',
    software: '软件与调度',
    network: '网络交换机',
    optics: '光模块与线缆',
    storage: '存储系统',
    security: '安全与网管',
    mgmt: '网关与管理',
    infra: '机柜与配套',
  };

  const rows: Omit<BomItem, 'unitPriceWan' | 'hasPrice' | 'isPriceOverridden' | 'subtotalWan'>[] = [];
  const pushRow = (
    key: string,
    category: BomCategory,
    name: string,
    spec: string,
    quantity: number,
    unit: string,
    defaultUnitPriceWan: number,
    remarks: string
  ) => {
    if (quantity <= 0) return;
    rows.push({
      key,
      category,
      categoryLabel: categoryLabels[category],
      name,
      spec,
      quantity,
      unit,
      defaultUnitPriceWan,
      remarks,
    });
  };

  // Compute
  pushRow(
    `srv-${compute.server.id}`,
    'compute',
    compute.server.name,
    `${compute.server.gpuCount}×${compute.server.gpuModel} | ${compute.server.unitHeightU}U | ${compute.server.typicalPowerKw}kW`,
    compute.totalGpuServers,
    '台',
    compute.server.unitPriceWan,
    compute.enablePdDisagg
      ? `Prefill ${compute.prefillServers}台 / Decode ${compute.decodeServers}台`
      : `共 ${compute.totalGpus} 张算力卡`
  );

  // Cluster Software (billed per GPU/NPU compute node)
  pushRow(
    'sw-cluster-node',
    'software',
    `推理集群调度软件 (${compute.orchestrator.shortName})`,
    `按计算节点授权 · ${compute.orchestrator.name}`,
    compute.totalGpuServers,
    '节点',
    0,
    '按 GPU/NPU 计算服务器节点数计价（万元/节点）'
  );

  // Switches
  for (const plane of [network.computePlane, network.storagePlane, network.businessPlane, network.oobPlane]) {
    if (!plane.enabled) continue;
    if (plane.spineSwitch && plane.spineCount > 0) {
      pushRow(
        `sw-spine-${plane.id}`,
        'network',
        `${plane.name} · Spine 交换机`,
        plane.spineSwitch.name,
        plane.spineCount,
        '台',
        plane.spineSwitch.unitPriceWan,
        plane.spineSwitch.referenceModel
      );
    }
    if (plane.leafSwitch && plane.leafCount > 0) {
      pushRow(
        `sw-leaf-${plane.id}`,
        'network',
        `${plane.name} · Leaf/接入交换机`,
        plane.leafSwitch.name,
        plane.leafCount,
        '台',
        plane.leafSwitch.unitPriceWan,
        plane.leafSwitch.referenceModel
      );
    }
  }

  // Optics & cables (rough realistic prices in 万元)
  if (network.computePlane.enabled && network.computePlane.transceiverCount > 0) {
    const is400G = input.rdmaFabric.includes('400G');
    const isIB = input.rdmaFabric.startsWith('IB');
    const opticUnitWan = is400G ? (isIB ? 0.42 : 0.34) : 0.16;
    pushRow(
      'opt-compute',
      'optics',
      `计算面光模块 (${network.computePlane.transceiverSpec})`,
      is400G ? '400G 高速光模块 (含5%备件)' : '200G 高速光模块 (含5%备件)',
      network.computePlane.transceiverCount,
      '只',
      opticUnitWan,
      '服务器↔Leaf 与 Leaf↔Spine'
    );
    pushRow(
      'cbl-compute',
      'optics',
      `计算面光纤跳线`,
      network.computePlane.cableSpec,
      network.computePlane.cableCount,
      '根',
      0.035,
      '含 5% 冗余余量'
    );
  }
  if (network.storagePlane.enabled && network.storagePlane.transceiverCount > 0) {
    pushRow(
      'opt-storage',
      'optics',
      '存储面 100G 光模块',
      network.storagePlane.transceiverSpec,
      network.storagePlane.transceiverCount,
      '只',
      0.09,
      '含 5% 备件'
    );
  }
  if (network.businessPlane.transceiverCount > 0) {
    pushRow(
      'opt-biz',
      'optics',
      '业务面 25G 光模块及跳线',
      '25G SFP28 + 光纤套装',
      network.businessPlane.transceiverCount,
      '只',
      0.045,
      '含 5% 备件'
    );
  }
  if (network.oobPlane.cableCount > 0) {
    pushRow(
      'cbl-oob',
      'optics',
      '带外 CAT6 网线及标签辅材',
      '超六类屏蔽网线 (含理线)',
      network.oobPlane.cableCount,
      '根',
      0.008,
      'BMC / IPMI 管理专网'
    );
  }

  // Storage
  if (storage.parallelNodes > 0) {
    pushRow(
      `st-${storage.storageSpec.id}`,
      'storage',
      storage.storageSpec.name,
      `可用 ${storage.storageSpec.usableTBPerNode}TB/台 · 读 ${storage.storageSpec.readGBpsPerNode}GB/s`,
      storage.parallelNodes,
      '台',
      storage.storageSpec.unitPriceWan,
      storage.softwareStack
    );
  }
  if (storage.archiveNodes > 0) {
    pushRow(
      `st-arch`,
      'storage',
      storage.archiveSpec.name,
      `可用 ${storage.archiveSpec.usableTBPerNode}TB/台 · 混闪归档`,
      storage.archiveNodes,
      '台',
      storage.archiveSpec.unitPriceWan,
      `审计保留 ${input.auditRetentionDays} 天`
    );
  }

  // Security Boundary, Token Gateway, Bastion & NMS
  if (network.security.tokenGatewayCount > 0) {
    const gw = BUILTIN_SECURITY_APPLIANCES.tokenGateway;
    pushRow('sec-token-gw', 'security', gw.name, gw.referenceModel, network.security.tokenGatewayCount, '台', gw.unitPriceWan, gw.remarks);
  }
  if (network.security.firewallCount > 0) {
    const fw = BUILTIN_SECURITY_APPLIANCES.firewall;
    pushRow('sec-firewall', 'security', fw.name, fw.referenceModel, network.security.firewallCount, '台', fw.unitPriceWan, fw.remarks);
  }
  if (network.security.bastionCount > 0) {
    const bst = BUILTIN_SECURITY_APPLIANCES.bastion;
    pushRow('sec-bastion', 'security', bst.name, bst.referenceModel, network.security.bastionCount, '台', bst.unitPriceWan, bst.remarks);
  }
  if (network.security.nmsNodeCount > 0) {
    const nms = BUILTIN_SECURITY_APPLIANCES.nmsServer;
    pushRow('sec-nms', 'security', nms.name, nms.referenceModel, network.security.nmsNodeCount, '台', nms.unitPriceWan, nms.remarks);
  }
  if (network.security.airGapGateCount > 0) {
    const ag = BUILTIN_SECURITY_APPLIANCES.airGapGate;
    pushRow('sec-airgap', 'security', ag.name, ag.referenceModel, network.security.airGapGateCount, '套', ag.unitPriceWan, ag.remarks);
  }

  // Mgmt / Control
  pushRow(
    'mgmt-nodes',
    'mgmt',
    BUILTIN_MGMT_SERVER.name,
    `${BUILTIN_MGMT_SERVER.cpuCores}核 ${BUILTIN_MGMT_SERVER.ramGB}GB · 2U`,
    compute.mgmtServerCount,
    '台',
    BUILTIN_MGMT_SERVER.unitPriceWan,
    network.security.tokenGatewayCount > 0 ? 'K8s 控制面 / 调度引擎' : 'K8s 控制面 / 复用简易网关'
  );

  // Racks & PDU / Infrastructure
  const rackPriceWan = input.coolingType === 'liquid' ? 9.5 : 3.2;
  pushRow(
    'infra-racks',
    'infra',
    `${input.rackHeightU}U ${input.coolingType === 'liquid' ? '液冷机柜及CDU分水器' : '标准高密服务器机柜'}`,
    `600/800×1200mm · 双路工业PDU`,
    dcInfra.totalRacks,
    '套',
    rackPriceWan,
    `整柜限功率 ${input.rackPowerLimitKw} kW`
  );

  // Compute finalized BOM strictly from user-supplied prices (project override -> global priceBook -> unpriced)
  const bom: BomItem[] = rows.map((r) => {
    const hasOverride =
      Object.prototype.hasOwnProperty.call(input.priceOverrides, r.key) &&
      Number.isFinite(input.priceOverrides[r.key]);
    const hasBookPrice =
      Object.prototype.hasOwnProperty.call(priceBook, r.key) &&
      Number.isFinite(priceBook[r.key]);
    const hasPrice = hasOverride || hasBookPrice;
    const unitPriceWan = hasOverride
      ? input.priceOverrides[r.key]
      : hasBookPrice
      ? priceBook[r.key]
      : null;
    const subtotalWan = unitPriceWan !== null ? Math.round(unitPriceWan * r.quantity * 100) / 100 : null;
    return {
      ...r,
      unitPriceWan,
      hasPrice,
      isPriceOverridden: hasOverride,
      subtotalWan,
    };
  });

  const pricedItemCount = bom.filter((b) => b.hasPrice).length;
  const totalItemCount = bom.length;
  const hasPricing = pricedItemCount > 0;

  const capexByCategory: Record<BomCategory, number> = {
    compute: 0,
    software: 0,
    network: 0,
    optics: 0,
    storage: 0,
    security: 0,
    mgmt: 0,
    infra: 0,
  };
  let capexWan = 0;
  for (const item of bom) {
    const val = item.subtotalWan ?? 0;
    capexByCategory[item.category] = Math.round((capexByCategory[item.category] + val) * 100) / 100;
    capexWan += val;
  }
  capexWan = Math.round(capexWan * 100) / 100;
  const softwareCapexWan = capexByCategory.software;
  const hardwareCapexWan = Math.round((capexWan - softwareCapexWan) * 100) / 100;

  // OPEX & TCO
  const annualKwh = dcInfra.facilityPowerKw * 24 * 365;
  const annualPowerOpexWan = hasPricing ? Math.round(((annualKwh * input.electricityPriceRmb) / 10000) * 100) / 100 : 0;
  const annualOmOpexWan = hasPricing ? Math.round((capexWan * (input.annualOmRatePct / 100)) * 100) / 100 : 0;
  const annualOpexWan = hasPricing ? Math.round((annualPowerOpexWan + annualOmOpexWan) * 100) / 100 : 0;
  const totalOpexWan = hasPricing ? Math.round(annualOpexWan * input.depreciationYears * 100) / 100 : 0;
  const totalTcoWan = hasPricing ? Math.round((capexWan + totalOpexWan) * 100) / 100 : 0;
  const monthlyTotalCostWan = hasPricing ? Math.round((totalTcoWan / (input.depreciationYears * 12)) * 100) / 100 : 0;

  // Annual production in active modality units (M Tokens / video clips / K images / audio hours)
  const annualUnits = Math.max(1, compute.workload.dailyCapacityUnits * 365);
  const annualTcoRmb = hasPricing ? (totalTcoWan / input.depreciationYears) * 10000 : 0;
  const selfUnitCostRmb = hasPricing ? Math.round((annualTcoRmb / annualUnits) * 100) / 100 : 0;
  const cloudUnitCostRmb = input.cloudApiPricePerMTokens;
  const costPerMillionTokensRmb = selfUnitCostRmb;
  const cloudCostPerMillionTokensRmb = cloudUnitCostRmb;

  const annualCloudApiCostWan = Math.round(((annualUnits * cloudUnitCostRmb) / 10000) * 100) / 100;
  const annualSavingsWan = hasPricing ? Math.round((annualCloudApiCostWan - annualOpexWan) * 100) / 100 : 0;
  const savingsPct =
    hasPricing && cloudUnitCostRmb > 0
      ? Math.round(((cloudUnitCostRmb - selfUnitCostRmb) / cloudUnitCostRmb) * 1000) / 10
      : 0;
  const paybackMonths =
    hasPricing && annualSavingsWan > 0 ? Math.round((capexWan / (annualSavingsWan / 12)) * 10) / 10 : null;

  const utilizationCurve = [25, 50, 75, 100].map((u) => {
    const scale = u / 100;
    const dTokens = Math.round(compute.dailyTokensBillion * scale * 100) / 100;
    const scaledAnnualUnits = Math.max(1, annualUnits * scale);
    return {
      utilizationPct: u,
      dailyTokensBillion: dTokens,
      selfCostPerM: hasPricing ? Math.round((annualTcoRmb / scaledAnnualUnits) * 100) / 100 : 0,
      cloudCostPerM: cloudUnitCostRmb,
    };
  });

  return {
    bom,
    tco: {
      hasPricing,
      pricedItemCount,
      totalItemCount,
      hardwareCapexWan,
      softwareCapexWan,
      capexWan,
      capexByCategory,
      annualPowerOpexWan,
      annualOmOpexWan,
      annualOpexWan,
      totalOpexWan,
      totalTcoWan,
      depreciationYears: input.depreciationYears,
      monthlyTotalCostWan,
      costPerMillionTokensRmb,
      cloudCostPerMillionTokensRmb,
      unitCostLabel: compute.workload.unitCostLabel,
      unitCostUnit: compute.workload.unitCostUnit,
      selfUnitCostRmb,
      cloudUnitCostRmb,
      annualCloudApiCostWan,
      annualSavingsWan,
      savingsPct,
      paybackMonths,
      utilizationCurve,
    },
  };
}

export function runDiagnostics(
  input: SolutionInput,
  compute: ComputeResult,
  network: NetworkResult,
  storage: StorageResult,
  dcInfra: DcInfraSummary
): DiagnosticItem[] {
  const items: DiagnosticItem[] = [];

  // 1. VRAM Fit Check
  const weightFits = compute.totalVramGB >= compute.weightVramPerInstanceGB * 1.1;
  if (!weightFits) {
    items.push({
      id: 'diag-vram',
      level: 'error',
      category: '显存容量',
      title: '总显存不足以加载模型权重',
      detail: `当前总显存 ${compute.totalVramGB} GB，单实例权重约需 ${compute.weightVramPerInstanceGB} GB（需预留 KV Cache 空间）。`,
      suggestion: '增加服务器台数、切换更高显存机型，或将精度从 BF16 切换为 FP8 / INT4。',
    });
  } else if (!compute.meetsSlaConcurrency && input.sizingMode === 'reverse') {
    items.push({
      id: 'diag-conc',
      level: 'warn',
      category: '并发容量',
      title: '低于目标并发基准',
      detail: `当前硬件显存估算最大并发 ${compute.maxConcurrencyByVram}，低于参考目标 ${input.targetConcurrency}。`,
      suggestion: '建议开启 KV Cache 多级卸载，或适当增加算力节点。',
    });
  } else {
    items.push({
      id: 'diag-vram-ok',
      level: 'pass',
      category: '显存与并发',
      title: '显存容量与并发余量健康',
      detail: `总显存 ${compute.totalVramGB} GB（利用率约 ${compute.vramUtilizationPct}%），估算最大并发可达 ${compute.maxConcurrencyByVram}。`,
    });
  }

  // 2. Cooling vs Power Density Check
  if (compute.server.cooling === 'liquid' && input.coolingType === 'air') {
    items.push({
      id: 'diag-cool-mismatch',
      level: 'error',
      category: '散热匹配',
      title: '液冷服务器配置了风冷机柜环境',
      detail: `${compute.server.name} 要求液冷散热，当前方案制冷方式设置为风冷。`,
      suggestion: '请将「制冷方式」切换为液冷，并确认机房 CDU 与二次侧管路条件。',
    });
  } else if (input.coolingType === 'air' && dcInfra.maxPowerPerRackKw > 26) {
    items.push({
      id: 'diag-air-high-density',
      level: 'warn',
      category: '机柜功耗',
      title: '风冷单柜功率密度偏高',
      detail: `最高单柜典型功耗 ${dcInfra.maxPowerPerRackKw} kW，常规精密空调机房可能存在局部热点。`,
      suggestion: '建议调低「单柜限功率」至 22-25 kW 分散布置，或规划冷通道封闭/液冷方案。',
    });
  } else {
    items.push({
      id: 'diag-cool-ok',
      level: 'pass',
      category: '散热与功耗',
      title: '单柜功耗密度与制冷模式匹配',
      detail: `最高单柜典型功耗 ${dcInfra.maxPowerPerRackKw} kW（限额 ${input.rackPowerLimitKw} kW），${input.coolingType === 'liquid' ? '液冷' : '风冷'}模式合理。`,
    });
  }

  // 3. Single server exceeds rack power limit guard
  if (compute.server.typicalPowerKw > input.rackPowerLimitKw) {
    items.push({
      id: 'diag-srv-pwr',
      level: 'error',
      category: '供电异常',
      title: '单台服务器功耗超出单柜限额',
      detail: `单台典型功耗 ${compute.server.typicalPowerKw} kW 大于单柜限功率 ${input.rackPowerLimitKw} kW。`,
      suggestion: '请提高单柜限功率或更换低功耗机型。',
    });
  }

  // 4. Network RDMA & PD Disaggregation Check
  if (compute.enablePdDisagg && !network.computePlane.enabled) {
    items.push({
      id: 'diag-pd-net',
      level: 'error',
      category: '网络拓扑',
      title: 'PD 分离需要高速跨机 RDMA 网络',
      detail: 'Prefill 与 Decode 实例间需高频传输 KV Cache，当前未配置独立计算 RDMA 网络。',
      suggestion: '建议启用 IB NDR 400G 或 RoCEv2 200G/400G 计算网络。',
    });
  } else if (compute.serversPerInstance > 1 && input.rdmaFabric === 'none') {
    items.push({
      id: 'diag-mp-rdma',
      level: 'error',
      category: '网络拓扑',
      title: '跨机模型并行必须配置 RDMA 网络',
      detail: `${compute.model.name} 单实例需跨 ${compute.serversPerInstance} 台服务器部署，缺少高速互联将导致性能急剧下降。`,
      suggestion: '请启用 400G/200G IB 或 RoCEv2 计算网络并选择 Rail-Optimized 拓扑。',
    });
  } else if (network.computePlane.enabled && input.oversubscription > 1 && input.enablePdDisagg) {
    items.push({
      id: 'diag-oversub',
      level: 'warn',
      category: '网络收敛比',
      title: `计算面收敛比为 1:${input.oversubscription}`,
      detail: '大规模 MoE EP 并行与 PD 分离在跨 Leaf 通信时可能受上行带宽瓶颈影响。',
      suggestion: '若预算允许，推荐将计算面收敛比调整为 1:1 无阻塞架构。',
    });
  } else {
    items.push({
      id: 'diag-net-ok',
      level: 'pass',
      category: '组网架构',
      title: '多平面组网规划合理',
      detail: `${network.computePlane.fabricLabel} · ${network.computePlane.topologyLabel}，共 ${network.totalSwitches} 台交换机。`,
    });
  }

  // 5. Storage Cold Start Check
  if (storage.parallelNodes === 0 && compute.totalGpuServers >= 4) {
    items.push({
      id: 'diag-st-none',
      level: 'warn',
      category: '存储架构',
      title: '未配置独立共享并行存储',
      detail: '多台算力节点仅依赖本地 NVMe 盘，模型版本更新与弹性扩缩容分发效率较低。',
      suggestion: '建议至少配置 2 台全闪并行存储节点作为统一模型仓与 KV 卸载池。',
    });
  } else if (storage.modelColdStartSec > 45) {
    items.push({
      id: 'diag-st-bw',
      level: 'warn',
      category: '存储带宽',
      title: `模型冷启动加载预估 ${storage.modelColdStartSec}s 偏慢`,
      detail: `当前 L3 存储聚合读带宽 ${storage.aggregateReadGBps} GB/s，对于超大参数量模型扩容偏慢。`,
      suggestion: '可增加并行存储节点数，或启用本地 NVMe 预热缓存。',
    });
  } else {
    items.push({
      id: 'diag-st-ok',
      level: 'pass',
      category: '存储性能',
      title: `冷启动预估 ${storage.modelColdStartSec}s，满足敏捷调度`,
      detail: `L3 可用容量 ${storage.totalUsableTB} TB，聚合读带宽 ${storage.aggregateReadGBps} GB/s。`,
    });
  }

  // 6. Ecosystem software stack alignment
  items.push({
    id: 'diag-sw',
    level: 'pass',
    category: '软件生态',
    title: `${compute.server.ecosystem === 'Domestic' ? '国产信创' : 'NVIDIA'} 推理软件栈建议`,
    detail: `推荐技术栈：${compute.server.recommendedSoftware}。`,
  });

  // 7. FP4 hardware affinity check
  if (input.precision === 'FP4' && !compute.server.supportsNativeFp4) {
    items.push({
      id: 'diag-fp4-compat',
      level: 'warn',
      category: '精度亲和度',
      title: '当前算力卡不支持硬件原生 FP4',
      detail: `${compute.server.name} 需回退至软件反量化/FP8 计算，无法发挥 Blackwell 原生 FP4 吞吐优势。`,
      suggestion: '推荐切换为 RTX PRO 6000 Blackwell 或 B200 机型，或将量化精度调回 FP8。',
    });
  } else if (input.precision === 'FP4' && compute.server.supportsNativeFp4) {
    items.push({
      id: 'diag-fp4-ok',
      level: 'pass',
      category: '精度亲和度',
      title: 'Blackwell 原生 FP4 硬件加速已激活',
      detail: `显存占用较 FP8 进一步降低约 48%，单卡 Prefill 计算密度显著提升。`,
    });
  }

  // 8. PCIe interconnect topology check
  if (compute.server.formFactor === 'PCIe' && !compute.server.hasNvlinkOrHccs && compute.tpDegree >= 4) {
    items.push({
      id: 'diag-pcie-p2p',
      level: 'warn',
      category: 'PCIe 互联',
      title: `无 NVLink 桥 PCIe 节点采用 TP${compute.tpDegree} 并行`,
      detail: `卡间 All-Reduce 依赖 PCIe ${compute.server.pcieGen ?? 5}.0 Switch P2P 转发，相比 SXM NVLink 存在约 15%-20% 通信开销。`,
      suggestion: '建议优先开启 PCIe Switch 1:1 拓扑、避免跨 CPU Socket 通信，并尝试使用 TP2/TP4 + DP 或 MoE EP 降低同步延迟。',
    });
  } else if (compute.server.formFactor === 'PCIe' && compute.server.hasNvlinkOrHccs) {
    items.push({
      id: 'diag-pcie-nvl-ok',
      level: 'pass',
      category: 'PCIe 互联',
      title: 'PCIe NVL 机型配备高速 NVLink 桥',
      detail: `${compute.server.interconnect}，兼顾风冷机房部署与卡间高带宽张量并行。`,
    });
  }

  // 9. Multi-modal DiT specific advisories
  if (compute.workload.modality === 'video') {
    items.push({
      id: 'diag-video-opt',
      level: 'pass',
      category: '视频生成优化',
      title: `视频 DiT 推荐启用 xDiT Ulysses SP / TeaCache`,
      detail: `当前按 ${input.videoResolution ?? '720P'} · ${input.videoDurationSec ?? 5}s · ${input.diffusionSteps ?? 30}步测算，单条约 ${compute.workload.latencyValue}；配合 TeaCache/蒸馏可进一步提速 1.5–2×。`,
    });
    if (storage.requiredAuditTB > storage.totalUsableTB * 0.5) {
      items.push({
        id: 'diag-video-storage',
        level: 'warn',
        category: '视频素材归档',
        title: `成品视频留存容量预估达 ${storage.requiredAuditTB} TB`,
        detail: `按保留 ${input.auditRetentionDays} 天估算，建议扩充 L4 S3 归档节点或接入对象存储生命周期自动转冷。`,
      });
    }
  } else if (compute.workload.modality === 'image') {
    items.push({
      id: 'diag-image-opt',
      level: 'pass',
      category: '图像生成优化',
      title: `图像 DiT 支持多实例 DP 并发批处理`,
      detail: `当前 ${input.imageResolution ?? '1K'} · ${input.diffusionSteps ?? 28}步出图，产能约 ${compute.workload.primaryThroughputValue}。`,
    });
  }

  // 10. Multi-Model Co-Deployment Checks
  if (compute.isMultiModel) {
    const failedPools = compute.deployedModels.filter((dm) => !dm.vramFits);
    if (failedPools.length > 0) {
      items.push({
        id: 'diag-multimodel-vram',
        level: 'error',
        category: '多模型混部',
        title: `${failedPools.length} 个混部模型算力池显存不足`,
        detail: failedPools
          .map(
            (dm) =>
              `${dm.model.name.split('(')[0].trim()} 分配 ${dm.allocatedGpus} 卡（可用 ${dm.allocatedGpus * compute.server.vramPerGpuGB}GB），权重约需 ${dm.weightVramGB}GB`
          )
          .join('；'),
        suggestion: '请提高该模型的算力占比、增加服务器台数、降低精度为 FP4/FP8，或切换为「分时显存混部」模式。',
      });
    } else if (compute.multiModelMode === 'shared_colocation') {
      const totalWeightGB = compute.deployedModels.reduce((s, dm) => s + dm.weightVramGB, 0);
      const hostRamWarn = totalWeightGB > compute.totalHostRamGB * 0.75;
      items.push({
        id: 'diag-multimodel-coloc',
        level: hostRamWarn ? 'warn' : 'pass',
        category: '分时显存混部',
        title: hostRamWarn
          ? '多模型总权重接近主机 DDR5 内存池上限'
          : `已启用 ${compute.deployedModels.length} 款模型分时显存换入换出`,
        detail: `共部署 ${compute.deployedModels.length} 款模型，权重合计 ${Math.round(totalWeightGB)} GB，主机 DDR5 内存池 ${compute.totalHostRamGB} GB；建议配置统一 Sleep-Wake / 权重常驻内存缓存。`,
        suggestion: hostRamWarn ? '建议扩大服务器主机内存配置或改为「独立算力池」模式降低切换延迟。' : undefined,
      });
    } else {
      items.push({
        id: 'diag-multimodel-ok',
        level: 'pass',
        category: '多模型混部',
        title: `同框架 ${compute.deployedModels.length} 款模型独立算力池分配健康`,
        detail: '建议在 Kubernetes / Volcano 上配合统一 AI 网关（Model-ID Router）做 GPU 物理池化隔离与队列限流。',
      });
    }
  }

  // 11. Network Security Boundary, Bastion & Consumer GPU Checks
  if (network.security.boundaryMode === 'dmz_hybrid' && network.security.firewallCount === 0) {
    items.push({
      id: 'diag-dmz-nofw',
      level: 'error',
      category: '网络安全边界',
      title: '外网混合接入缺少边界 NGFW/WAF 防火墙防护',
      detail: '当前设置为「内外网混合 · DMZ 隔离」但未启用边界防火墙，存在公网直接渗透内网算力集群的风险。',
      suggestion: '请立即启用「边界下一代防火墙 NGFW/WAF」，或切换为「纯内网私有化」模式。',
    });
  } else if (network.security.firewallCount > 0 && network.security.bastionCount > 0 && network.security.tokenGatewayCount > 0) {
    items.push({
      id: 'diag-sec-ok',
      level: 'pass',
      category: '安全与网管',
      title: `${network.security.boundaryLabel} 安全闭环已就绪`,
      detail: `已配置 Token 网关 ${network.security.tokenGatewayCount}台、NGFW/WAF ${network.security.firewallCount}台、堡垒机 ${network.security.bastionCount}台、网管 NMS ${network.security.nmsNodeCount}台${network.security.airGapGateCount > 0 ? '、单向光闸 1套' : ''}。`,
      suggestion: compute.totalGpuServers >= 16 ? '超大规模对外运营可考虑在 Token 网关前端增配硬件负载均衡 (ADC/F5)。' : undefined,
    });
  }

  if ((compute.totalGpuServers >= 4 || network.oobPlane.enabled) && network.security.bastionCount === 0) {
    items.push({
      id: 'diag-no-bastion',
      level: 'warn',
      category: '等保审计',
      title: '缺少运维安全审计堡垒机 (Bastion)',
      detail: '多机集群或带外管理网若无堡垒机统一接入与操作录屏审计，不满足等保 2.0 运维安全要求。',
      suggestion: '建议开启「运维审计堡垒机」，统一纳管 SSH、交换机 CLI 与 BMC 带外口。',
    });
  }

  if (compute.server.isConsumerGpu) {
    items.push({
      id: 'diag-consumer-gpu',
      level: 'warn',
      category: '消费级显卡提示',
      title: `当前采用消费级 PCIe 显卡 (${compute.server.gpuModel})`,
      detail: '性价比极高，但需关注涡轮散热风道噪音、PCIe 无 NVLink 跨卡带宽、非 ECC 显存及机房 7×24 满载质保/厂商授权合规性。',
      suggestion: '生产核心对外 SLA 业务建议对比评估 RTX PRO 6000 Blackwell 或 L40S 企业级卡。',
    });
  }

  // 12. Cluster Orchestration Platform Checks
  const orch = compute.orchestrator;
  if (orch.ecosystemCompat !== 'all' && orch.ecosystemCompat !== compute.server.ecosystem) {
    items.push({
      id: 'diag-orch-compat',
      level: 'error',
      category: '集群调度平台',
      title: `${orch.shortName} 与当前${compute.server.ecosystem === 'Domestic' ? '国产信创' : 'NVIDIA'}硬件生态不兼容`,
      detail: `当前选择的「${orch.name}」仅支持 ${orch.ecosystemCompat} 生态，无法在 ${compute.server.name} 上发挥预期调度能力。`,
      suggestion:
        compute.server.ecosystem === 'Domestic'
          ? '推荐切换为「华为 MindIE Motor」或全生态兼容的「GPUStack」。'
          : '推荐切换为「NVIDIA Dynamo」、「SGLang + Mooncake」或「GPUStack」。',
    });
  } else if (orch.id === 'bare_baseline' && (compute.totalGpuServers >= 4 || compute.isMultiModel)) {
    items.push({
      id: 'diag-orch-bare',
      level: 'warn',
      category: '集群调度平台',
      title: '当前为「裸跑 / 原生 K8s 轮询」基线，未释放集群调度红利',
      detail: '多机或混部集群缺少 KV-Aware 路由、前缀缓存池化与零拷贝 PD 传输，存在明显算力闲置与尾延迟波动。',
      suggestion: compute.isMultiModel
        ? '多模型混部强烈推荐升级为「GPUStack」（混部效率提升至 97%）。'
        : compute.server.ecosystem === 'Domestic'
        ? '国产昇腾推荐升级为「华为 MindIE Motor」。'
        : 'NVIDIA 大集群推荐升级为「NVIDIA Dynamo」或「SGLang + Mooncake」（预计吞吐 +26%~34%）。',
    });
  } else if (orch.id !== 'bare_baseline') {
    items.push({
      id: 'diag-orch-ok',
      level: 'pass',
      category: '集群调度平台',
      title: `已启用 ${orch.shortName} 调度优化`,
      detail: `${compute.orchestratorGainSummary}；${orch.summary}`,
    });
  }

  // 13. HA Redundancy
  if (!input.enableHaRedundancy && compute.totalGpuServers >= 2) {
    items.push({
      id: 'diag-ha',
      level: 'warn',
      category: '高可用性',
      title: '未开启 N+1 节点冗余',
      detail: '单台算力服务器宕机或维护将直接影响集群整体 Token 吞吐 SLA。',
      suggestion: '生产核心业务建议开启「N+1 高可用冗余」。',
    });
  }

  return items;
}

export function calculateSolution(
  input: SolutionInput,
  catalog: CatalogData = getDefaultCatalog(),
  priceBook: Record<string, number> = {}
): CalculatedSolution {
  const model = catalog.models.find((m) => m.id === input.modelId) ?? catalog.models[0];
  const server = catalog.servers.find((s) => s.id === input.serverId) ?? catalog.servers[0];

  const compute = calculateComputeSizing(input, model, server, catalog.models);
  const storage = calculateStorageDesign(input, compute, catalog.storages);
  // Rough rack count first for OOB switch calculation
  const roughRackEstimate = Math.max(
    1,
    Math.ceil(compute.totalGpuServers / Math.max(1, Math.floor((input.rackHeightU - 4) / server.unitHeightU))) +
      (compute.totalGpuServers > 2 ? 1 : 0)
  );
  const network = calculateNetworkDesign(input, compute, storage.parallelNodes, storage.archiveNodes, catalog.switches, roughRackEstimate);
  const { racks, dcInfra } = calculateRackLayout(input, compute, network, storage);
  const { bom, tco } = calculateBomAndTco(input, compute, network, storage, dcInfra, priceBook);
  const diagnostics = runDiagnostics(input, compute, network, storage, dcInfra);

  return {
    input,
    compute,
    network,
    storage,
    racks,
    dcInfra,
    bom,
    tco,
    diagnostics,
  };
}
