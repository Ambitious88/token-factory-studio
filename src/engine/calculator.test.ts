import { describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES, createInputFromTemplate } from '../data/templates';
import { calculateSolution } from './calculator';

describe('TokenFactory calculation engine', () => {
  it('computes DeepSeek-V4.1-Flash CSA2 ultra-low KV cache and CED asymmetric prefill', () => {
    const v41Input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-dsv41-rtxpro6000')!);
    const v41Res = calculateSolution(v41Input);

    expect(v41Res.compute.model.id).toBe('deepseek-v41-flash');
    expect(v41Res.compute.model.kvType).toBe('CSA2');
    expect(v41Res.compute.server.formFactor).toBe('PCIe');
    expect(v41Res.compute.server.supportsNativeFp4).toBe(true);
    expect(v41Res.diagnostics.some((d) => d.id === 'diag-fp4-ok' && d.level === 'pass')).toBe(true);
    // 5K tokens * ~890 B/tok => < 10 MB!
    expect(v41Res.compute.kvCachePerReqMB).toBeLessThan(10);

    // Compare against classic DeepSeek-R1 MLA KV footprint
    const r1Input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-dsv41-rtxpro6000')!);
    r1Input.modelId = 'deepseek-r1-671b';
    const r1Res = calculateSolution(r1Input);
    expect(v41Res.compute.kvCachePerReqMB).toBeLessThan(r1Res.compute.kvCachePerReqMB / 15);
  });

  it('computes GLM-5.3 744B on 4x H200 with PD disaggregation', () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-glm53-h200-pd')!);
    const res = calculateSolution(input);

    expect(res.compute.totalGpuServers).toBe(4);
    expect(res.compute.totalGpus).toBe(32);
    expect(res.compute.totalVramGB).toBe(32 * 141);
    expect(res.compute.enablePdDisagg).toBe(true);
    expect(res.compute.prefillServers + res.compute.decodeServers).toBe(4);
    expect(res.compute.sustainedTotalTps).toBeGreaterThan(500);
    // Default mode has NO built-in pricing unless user supplies it
    expect(res.tco.hasPricing).toBe(false);
    expect(res.tco.capexWan).toBe(0);
    // With user-supplied server + software-per-node priceBook
    const priced = calculateSolution(input, undefined, {
      [`srv-${input.serverId}`]: 245,
      'sw-cluster-node': 4,
    });
    expect(priced.tco.hasPricing).toBe(true);
    expect(priced.tco.hardwareCapexWan).toBe(4 * 245);
    expect(priced.tco.softwareCapexWan).toBe(4 * 4);
    expect(priced.tco.capexWan).toBe(4 * 245 + 4 * 4);
  });

  it('derives servers in forward mode for target concurrency & SLA', () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-glm53-h200-pd')!);
    input.sizingMode = 'forward';
    input.manualServerCount = null;
    input.targetConcurrency = 512;
    const res = calculateSolution(input);

    expect(res.compute.totalGpuServers).toBeGreaterThanOrEqual(2);
    expect(res.compute.isServerCountOverridden).toBe(false);
    expect(res.compute.maxConcurrencyByVram).toBeGreaterThanOrEqual(512);
  });

  it('consolidates compact Qwen4-35B-A3B deployment into a single unified rack', () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-compact-qwen4')!);
    const res = calculateSolution(input);

    expect(res.racks.length).toBe(1);
    expect(res.racks[0].role).toBe('unified');
    expect(res.racks[0].usedU).toBeLessThanOrEqual(input.rackHeightU);
    expect(res.racks[0].totalPowerKw).toBeLessThanOrEqual(input.rackPowerLimitKw);
  });

  it('never violates rack height U or power limit when packing 16x H20', () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-128-h20-roce')!);
    const res = calculateSolution(input);

    expect(res.racks.length).toBeGreaterThan(2);
    for (const rack of res.racks) {
      expect(rack.usedU).toBeLessThanOrEqual(rack.heightU);
      expect(rack.totalPowerKw).toBeLessThanOrEqual(rack.powerLimitKw);
    }
    expect(res.network.computePlane.spineCount).toBeGreaterThanOrEqual(2);
    expect(res.network.computePlane.leafCount).toBeGreaterThanOrEqual(8);
  });

  it('guards against server power exceeding rack limit without crashing', () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-glm53-h200-pd')!);
    input.serverId = 'nv-8xb200-liquid';
    input.coolingType = 'air';
    input.rackPowerLimitKw = 10;
    const res = calculateSolution(input);

    expect(res.racks.length).toBeGreaterThanOrEqual(4);
    expect(res.diagnostics.some((d) => d.id === 'diag-cool-mismatch' && d.level === 'error')).toBe(true);
    expect(res.diagnostics.some((d) => d.id === 'diag-srv-pwr' && d.level === 'error')).toBe(true);
  });

  it('computes Domestic Ascend 910C template with DeepSeek-V4.1-Flash', () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-domestic-910c')!);
    const res = calculateSolution(input);

    expect(res.compute.server.ecosystem).toBe('Domestic');
    expect(res.compute.totalGpus).toBe(64);
    expect(res.compute.recommendedEngine).toContain('MindIE');
    expect(res.compute.model.id).toBe('deepseek-v41-flash');
  });

  it('applies BOM price overrides and warns on FP4 for non-Blackwell GPU', () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-glm53-h200-pd')!);
    const srvKey = `srv-${input.serverId}`;
    const base = calculateSolution(input, undefined, { [srvKey]: 240, 'sw-cluster-node': 5 });
    input.priceOverrides = { [srvKey]: 100 };
    input.precision = 'FP4';
    const overridden = calculateSolution(input, undefined, { [srvKey]: 240, 'sw-cluster-node': 5 });

    expect(overridden.tco.hasPricing).toBe(true);
    expect(overridden.tco.softwareCapexWan).toBe(4 * 5);
    expect(overridden.tco.capexWan).toBeLessThan(base.tco.capexWan);
    expect(overridden.diagnostics.some((d) => d.id === 'diag-fp4-compat' && d.level === 'warn')).toBe(true);
  });

  it('sizes Wan2.6 open-source video DiT factory with clip latency and MP4 archive footprint', () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-wan26-video-factory')!);
    const res = calculateSolution(input);

    expect(res.compute.workload.modality).toBe('video');
    expect(res.compute.workload.isDiffusion).toBe(true);
    expect(res.compute.workload.clipLatencySec).toBeGreaterThan(2);
    expect(res.compute.workload.dailyCapacityUnits).toBeGreaterThan(100);
    expect(res.tco.unitCostUnit).toBe('条');
    expect(res.storage.requiredAuditTB).toBeGreaterThan(0.5);
  });

  it('sizes FLUX.2 image DiT factory and Fun-CosyVoice 3.0 audio TTS factory', () => {
    const imgInput = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-flux2-image-factory')!);
    const imgRes = calculateSolution(imgInput);
    expect(imgRes.compute.workload.modality).toBe('image');
    expect(imgRes.tco.unitCostUnit).toBe('千张');
    expect(imgRes.compute.workload.clipLatencySec).toBeGreaterThan(0.3);

    const audioInput = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-flux2-image-factory')!);
    audioInput.modelId = 'cosyvoice3-15b';
    const audioRes = calculateSolution(audioInput);
    expect(audioRes.compute.workload.modality).toBe('audio');
    expect(audioRes.tco.unitCostUnit).toBe('小时');
    expect(audioRes.compute.workload.audioRtf).toBeGreaterThan(0);
  });

  it('sizes MiniMax H3 (海螺 3.0) standalone video generation factory', () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-wan26-video-factory')!);
    input.modelId = 'minimax-h3-33b';
    const res = calculateSolution(input);

    expect(res.compute.model.id).toBe('minimax-h3-33b');
    expect(res.compute.model.nativeAudio).toBe(true);
    expect(res.compute.workload.modality).toBe('video');
    expect(res.compute.isMultiModel).toBe(false);
    expect(res.compute.deployedModels.length).toBe(1);
    expect(res.compute.deployedModels[0].vramFits).toBe(true);
  });

  it('sizes 4-model co-deployment factory (MiniMax H3 + DeepSeek-V4.1 + FLUX.2 + CosyVoice)', () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-multimodal-aigc-factory')!);
    const res = calculateSolution(input);

    expect(res.compute.isMultiModel).toBe(true);
    expect(res.compute.multiModelMode).toBe('dedicated_pools');
    expect(res.compute.deployedModels.length).toBe(4);
    const totalAllocated = res.compute.deployedModels.reduce((sum, dm) => sum + dm.allocatedGpus, 0);
    expect(totalAllocated).toBe(64);
    expect(res.compute.deployedModels.every((dm) => dm.vramFits)).toBe(true);
    expect(res.diagnostics.some((d) => d.id === 'diag-multimodel-ok' && d.level === 'pass')).toBe(true);

    // Compare storage model warehouse footprint against single-model MiniMax H3
    const singleInput = structuredClone(input);
    singleInput.additionalModels = [];
    const singleRes = calculateSolution(singleInput);
    expect(res.storage.requiredModelWeightTB).toBeGreaterThan(singleRes.storage.requiredModelWeightTB);
  });

  it('flags error diagnostic when a co-deployed model pool has insufficient VRAM', () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-multimodal-aigc-factory')!);
    input.manualServerCount = 1; // Only 8 GPUs for 4 models (DeepSeek-V4.1 needs >2 GPUs)
    input.additionalModels = [
      { id: 'mm-dsv41', modelId: 'deepseek-v41-flash', precision: 'FP4', gpuSharePct: 15, targetConcurrency: 64 },
    ];
    const mmFix = calculateSolution(input);
    expect(mmFix.compute.isMultiModel).toBe(true);
    expect(mmFix.compute.deployedModels.some((dm) => !dm.vramFits)).toBe(true);
    expect(mmFix.diagnostics.some((d) => d.id === 'diag-multimodel-vram' && d.level === 'error')).toBe(true);
  });

  it('includes Token Gateway HA, NGFW Firewall, Bastion Host, and NMS in dmz_hybrid and air_gapped modes', () => {
    const dmzInput = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-dsv41-rtxpro6000')!);
    const dmzRes = calculateSolution(dmzInput);

    expect(dmzRes.network.security.boundaryMode).toBe('dmz_hybrid');
    expect(dmzRes.network.security.tokenGatewayCount).toBeGreaterThanOrEqual(2);
    expect(dmzRes.network.security.firewallCount).toBe(2);
    expect(dmzRes.network.security.bastionCount).toBe(1);
    expect(dmzRes.network.security.nmsNodeCount).toBeGreaterThanOrEqual(1);
    expect(dmzRes.bom.some((b) => b.category === 'security')).toBe(true);
    expect(dmzRes.diagnostics.some((d) => d.id === 'diag-sec-ok' && d.level === 'pass')).toBe(true);

    // Air-gapped domestic template adds air-gap gate + dual bastion
    const agInput = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-domestic-910c')!);
    const agRes = calculateSolution(agInput);
    expect(agRes.network.security.boundaryMode).toBe('air_gapped');
    expect(agRes.network.security.airGapGateCount).toBe(1);
    expect(agRes.network.security.bastionCount).toBe(2);
    expect(agRes.bom.some((b) => b.key === 'sec-airgap')).toBe(true);
  });

  it('sizes consumer PCIe RTX 5090 and RTX 4090 48G servers with consumer-card diagnostic advisory', () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-compact-qwen4')!);
    input.serverId = 'nv-8xrtx5090-pcie';
    input.manualServerCount = 2;
    const res5090 = calculateSolution(input);
    expect(res5090.compute.server.isConsumerGpu).toBe(true);
    expect(res5090.compute.server.supportsNativeFp4).toBe(true);
    expect(res5090.compute.totalGpus).toBe(16);
    expect(res5090.diagnostics.some((d) => d.id === 'diag-consumer-gpu' && d.level === 'warn')).toBe(true);

    input.serverId = 'nv-8xrtx4090-48g-pcie';
    input.precision = 'FP8';
    const res4090 = calculateSolution(input);
    expect(res4090.compute.server.isConsumerGpu).toBe(true);
    expect(res4090.compute.totalVramGB).toBe(16 * 48);
  });

  it('couples cluster orchestrator multipliers (bare baseline vs GPUStack / NVIDIA Dynamo / Mooncake) and checks ecosystem compatibility', () => {
    const bareInput = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-glm53-h200-pd')!);
    bareInput.clusterOrchestrator = 'bare_baseline';
    const bareRes = calculateSolution(bareInput);
    expect(bareRes.compute.orchestrator.id).toBe('bare_baseline');
    expect(bareRes.diagnostics.some((d) => d.id === 'diag-orch-bare' && d.level === 'warn')).toBe(true);

    const dynamoInput = structuredClone(bareInput);
    dynamoInput.clusterOrchestrator = 'nvidia_dynamo';
    const dynamoRes = calculateSolution(dynamoInput);
    expect(dynamoRes.compute.sustainedTotalTps).toBeGreaterThan(bareRes.compute.sustainedTotalTps * 1.2);
    expect(dynamoRes.compute.estimatedTtftMs).toBeLessThan(bareRes.compute.estimatedTtftMs);
    expect(dynamoRes.diagnostics.some((d) => d.id === 'diag-orch-ok' && d.level === 'pass')).toBe(true);

    const mooncakeInput = structuredClone(bareInput);
    mooncakeInput.clusterOrchestrator = 'sglang_mooncake';
    const mooncakeRes = calculateSolution(mooncakeInput);
    expect(mooncakeRes.compute.maxConcurrencyByVram).toBeGreaterThan(bareRes.compute.maxConcurrencyByVram);

    const gpustackInput = structuredClone(bareInput);
    gpustackInput.clusterOrchestrator = 'gpustack';
    const gpustackRes = calculateSolution(gpustackInput);
    expect(gpustackRes.compute.sustainedTotalTps).toBeGreaterThan(bareRes.compute.sustainedTotalTps);

    // Ecosystem mismatch check: NVIDIA Dynamo on Domestic Ascend 910C
    const domInput = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-domestic-910c')!);
    domInput.clusterOrchestrator = 'nvidia_dynamo';
    const domBad = calculateSolution(domInput);
    expect(domBad.diagnostics.some((d) => d.id === 'diag-orch-compat' && d.level === 'error')).toBe(true);
  });

  it('keeps PD disaggregation and KV offload enabled for LLM pools in multi-model co-deployment', () => {
    // 1. Primary LLM + secondary Video/Image with PD & KV offload enabled
    const llmMixed = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-dsv41-rtxpro6000')!);
    llmMixed.manualServerCount = 12;
    llmMixed.sizingMode = 'reverse';
    llmMixed.enablePdDisagg = true;
    llmMixed.enableKvOffload = true;
    llmMixed.additionalModels = [
      { id: 'mm-vid', modelId: 'minimax-h3-33b', precision: 'FP8', gpuSharePct: 30, targetConcurrency: 8 },
      { id: 'mm-img', modelId: 'flux2-dev-32b', precision: 'FP8', gpuSharePct: 15, targetConcurrency: 8, imageResolution: '1K' },
    ];
    const llmRes = calculateSolution(llmMixed);
    expect(llmRes.compute.isMultiModel).toBe(true);
    expect(llmRes.compute.enablePdDisagg).toBe(true);
    const primaryLlm = llmRes.compute.deployedModels[0];
    expect(primaryLlm.pdEnabled).toBe(true);
    expect(primaryLlm.prefillGpus).toBeGreaterThan(0);
    expect(primaryLlm.decodeGpus).toBeGreaterThan(0);
    expect(primaryLlm.prefillGpus + primaryLlm.decodeGpus).toBe(primaryLlm.allocatedGpus);
    expect(primaryLlm.kvOffloadEnabled).toBe(true);
    expect(llmRes.compute.deployedModels[1].pdEnabled).toBe(false);
    expect(llmRes.compute.deployedModels[2].pdEnabled).toBe(false);

    // 2. Primary Video (MiniMax H3) + secondary LLM (DeepSeek-V4.1) with PD & KV offload enabled
    const vidMixed = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-multimodal-aigc-factory')!);
    vidMixed.manualServerCount = 12;
    vidMixed.sizingMode = 'reverse';
    vidMixed.enablePdDisagg = true;
    vidMixed.enableKvOffload = true;
    vidMixed.additionalModels = [
      { id: 'mm-dsv41', modelId: 'deepseek-v41-flash', precision: 'FP4', gpuSharePct: 40, targetConcurrency: 256 },
    ];
    const vidRes = calculateSolution(vidMixed);
    expect(vidRes.compute.isMultiModel).toBe(true);
    expect(vidRes.compute.enablePdDisagg).toBe(true);
    expect(vidRes.compute.deployedModels[0].pdEnabled).toBe(false);
    const secLlm = vidRes.compute.deployedModels[1];
    expect(secLlm.pdEnabled).toBe(true);
    expect(secLlm.prefillGpus).toBeGreaterThan(0);
    expect(secLlm.decodeGpus).toBeGreaterThan(0);
    expect(secLlm.prefillGpus + secLlm.decodeGpus).toBe(secLlm.allocatedGpus);
    expect(secLlm.kvOffloadEnabled).toBe(true);
  });

  it('supports 6-model enterprise RAG + compliance factory with embedding, rerank, OCR, and guard', () => {
    const ragInput = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-dsv41-rtxpro6000')!);
    ragInput.manualServerCount = 16;
    ragInput.sizingMode = 'reverse';
    ragInput.enablePdDisagg = true;
    ragInput.enableKvOffload = true;
    ragInput.multiModelMode = 'dedicated_pools';
    ragInput.additionalModels = [
      { id: 'mm-coder', modelId: 'qwen3-coder-30b-a3b', precision: 'FP8', gpuSharePct: 15, targetConcurrency: 128 },
      { id: 'mm-emb', modelId: 'bge-m3', precision: 'BF16', gpuSharePct: 8, targetConcurrency: 256 },
      { id: 'mm-rerank', modelId: 'bge-reranker-v2-m3', precision: 'BF16', gpuSharePct: 8, targetConcurrency: 256 },
      { id: 'mm-ocr', modelId: 'deepseek-ocr-3b', precision: 'BF16', gpuSharePct: 12, targetConcurrency: 64 },
      { id: 'mm-guard', modelId: 'qwen3guard-8b', precision: 'FP8', gpuSharePct: 8, targetConcurrency: 256 },
    ];

    const res = calculateSolution(ragInput);
    expect(res.compute.isMultiModel).toBe(true);
    expect(res.compute.deployedModels.length).toBe(6);

    const [dsv41, coder, emb, rerank, ocr, guard] = res.compute.deployedModels;
    expect(dsv41.vramFits).toBe(true);
    expect(coder.vramFits).toBe(true);
    expect(emb.vramFits).toBe(true);
    expect(rerank.vramFits).toBe(true);
    expect(ocr.vramFits).toBe(true);
    expect(guard.vramFits).toBe(true);

    // Distinct throughput units per modality
    expect(emb.primaryThroughputValue).toContain('条/秒');
    expect(rerank.primaryThroughputValue).toContain('对/秒');
    expect(ocr.primaryThroughputValue).toContain('页/秒');
    expect(guard.primaryThroughputValue).toContain('次/秒');

    // Only LLM models should enable PD disaggregation
    expect(dsv41.pdEnabled).toBe(true);
    expect(coder.pdEnabled).toBe(true);
    expect(emb.pdEnabled).toBe(false);
    expect(rerank.pdEnabled).toBe(false);
    expect(ocr.pdEnabled).toBe(false);
    expect(guard.pdEnabled).toBe(false);
  });
});
