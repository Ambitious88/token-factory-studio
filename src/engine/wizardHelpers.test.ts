import { describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES, createInputFromTemplate } from '../data/templates';
import { calculateSolution, getDefaultCatalog } from './calculator';
import {
  buildAutoFixPatch,
  estimateHardwareStyleCards,
  WIZARD_HARDWARE_STYLES,
  WIZARD_RELIABILITY_TIERS,
  WIZARD_SCENARIOS,
} from './wizardHelpers';

describe('Wizard presets & auto-fix helpers', () => {
  it('generates zero error diagnostics for every scenario under default RTX PRO 6000 + standard tier', () => {
    const baseTemplate = BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-dsv41-rtxpro6000')!;
    const standardTier = WIZARD_RELIABILITY_TIERS.find((t) => t.id === 'standard')!;

    for (const sc of WIZARD_SCENARIOS) {
      const input = createInputFromTemplate(baseTemplate);
      Object.assign(input, sc.buildPatch(input));
      Object.assign(input, standardTier.buildPatch('NVIDIA', sc.id === 'llm'));
      const sol = calculateSolution(input);
      const errors = sol.diagnostics.filter((d) => d.level === 'error');
      expect(errors, `scenario ${sc.id} produced errors: ${errors.map((e) => e.id).join(',')}`).toHaveLength(0);
    }
  });

  it('never assigns IB-NDR-400G to Domestic ecosystem on flagship tier', () => {
    const domHw = WIZARD_HARDWARE_STYLES.find((h) => h.id === 'domestic')!;
    const flagship = WIZARD_RELIABILITY_TIERS.find((t) => t.id === 'flagship')!;
    const patch = flagship.buildPatch(domHw.ecosystem, true);
    expect(patch.rdmaFabric).not.toBe('IB-NDR-400G');
    expect(patch.rdmaFabric).toBe('RoCE-400G');
  });

  it('buildAutoFixPatch resolves liquid-cooling mismatch and insufficient VRAM errors', () => {
    const base = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-glm53-h200-pd')!);
    base.serverId = 'nv-8xb200-liquid';
    base.coolingType = 'air';
    base.rackPowerLimitKw = 12;
    const broken = calculateSolution(base);
    expect(broken.diagnostics.some((d) => d.id === 'diag-cool-mismatch' && d.level === 'error')).toBe(true);

    const fix = buildAutoFixPatch(broken);
    expect(fix).not.toBeNull();
    const fixed = calculateSolution({ ...base, ...fix });
    expect(fixed.diagnostics.some((d) => d.id === 'diag-cool-mismatch')).toBe(false);
    expect(fixed.diagnostics.some((d) => d.id === 'diag-srv-pwr')).toBe(false);

    // Insufficient VRAM on co-deployed model pool
    const mmBase = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-multimodal-aigc-factory')!);
    mmBase.manualServerCount = 1;
    mmBase.additionalModels = [
      { id: 'mm-dsv41', modelId: 'deepseek-v41-flash', precision: 'FP4', gpuSharePct: 15, targetConcurrency: 64 },
    ];
    const mmBroken = calculateSolution(mmBase);
    expect(mmBroken.diagnostics.some((d) => d.id === 'diag-multimodel-vram' && d.level === 'error')).toBe(true);
    const mmFix = buildAutoFixPatch(mmBroken);
    expect(mmFix).not.toBeNull();
    const mmFixed = calculateSolution({ ...mmBase, ...mmFix });
    expect(mmFixed.diagnostics.some((d) => d.id === 'diag-multimodel-vram')).toBe(false);

    // DMZ hybrid without firewall triggers error & auto-fix enables it
    const fwBase = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-dsv41-rtxpro6000')!);
    fwBase.networkBoundaryMode = 'dmz_hybrid';
    fwBase.enablePerimeterFirewall = false;
    const fwBroken = calculateSolution(fwBase);
    expect(fwBroken.diagnostics.some((d) => d.id === 'diag-dmz-nofw' && d.level === 'error')).toBe(true);
    const fwFix = buildAutoFixPatch(fwBroken);
    expect(fwFix).not.toBeNull();
    const fwFixed = calculateSolution({ ...fwBase, ...fwFix });
    expect(fwFixed.diagnostics.some((d) => d.id === 'diag-dmz-nofw')).toBe(false);

    // Orchestrator ecosystem mismatch auto-fix
    const orchBase = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-domestic-910c')!);
    orchBase.clusterOrchestrator = 'nvidia_dynamo';
    const orchBroken = calculateSolution(orchBase);
    expect(orchBroken.diagnostics.some((d) => d.id === 'diag-orch-compat' && d.level === 'error')).toBe(true);
    const orchFix = buildAutoFixPatch(orchBroken);
    expect(orchFix?.clusterOrchestrator).toBe('mindie_motor');
    const orchFixed = calculateSolution({ ...orchBase, ...orchFix });
    expect(orchFixed.diagnostics.some((d) => d.id === 'diag-orch-compat')).toBe(false);
  });

  it('dynamically computes different server counts per chip style for the same demand', () => {
    const catalog = getDefaultCatalog();
    const base = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-dsv41-rtxpro6000')!);
    base.targetConcurrency = 512;
    base.sizingMode = 'forward';
    base.manualServerCount = null;

    const estimates = estimateHardwareStyleCards(base, catalog);
    expect(estimates.nv_consumer.serverCount).toBeGreaterThan(estimates.nv_flagship.serverCount);
    expect(estimates.nv_pcie.totalGpus).toBeGreaterThan(0);
    expect(estimates.domestic.serverId).toBe('dm-16x910c-a3');

    // Multi-model 4-model mixed factory should auto-scale forward so all pools fit
    const mixed = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-dsv41-rtxpro6000')!);
    const mixedScenario = WIZARD_SCENARIOS.find((s) => s.id === 'mixed')!;
    Object.assign(mixed, mixedScenario.buildPatch(mixed));
    mixed.targetConcurrency = 256;
    const mixedEstimates = estimateHardwareStyleCards(mixed, catalog);
    expect(mixedEstimates.nv_pcie.allPoolsFit).toBe(true);
    expect(mixedEstimates.nv_flagship.allPoolsFit).toBe(true);
  });

  it('resets locked reverse/8-server template state to forward auto-sizing on every scenario patch', () => {
    const catalog = getDefaultCatalog();
    const locked = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-dsv41-rtxpro6000')!);
    locked.sizingMode = 'reverse';
    locked.manualServerCount = 8;

    for (const sc of WIZARD_SCENARIOS) {
      const patched = { ...locked, ...sc.buildPatch(locked) };
      expect(patched.sizingMode).toBe('forward');
      expect(patched.manualServerCount).toBeNull();
    }

    // Switching from video scenario across different hardware styles must produce matching dynamic server counts
    const videoInput = {
      ...locked,
      ...WIZARD_SCENARIOS.find((s) => s.id === 'video')!.buildPatch(locked),
      targetConcurrency: 16,
    };
    const est = estimateHardwareStyleCards(videoInput, catalog);
    const consumerSol = calculateSolution({
      ...videoInput,
      serverId: est.nv_consumer.serverId,
      sizingMode: 'forward',
      manualServerCount: null,
      precision: 'FP8',
    }, catalog);
    const flagshipSol = calculateSolution({
      ...videoInput,
      serverId: est.nv_flagship.serverId,
      sizingMode: 'forward',
      manualServerCount: null,
      precision: 'FP8',
    }, catalog);
    expect(consumerSol.compute.totalGpuServers).toBe(est.nv_consumer.serverCount);
    expect(flagshipSol.compute.totalGpuServers).toBe(est.nv_flagship.serverCount);
    expect(consumerSol.compute.totalGpuServers).not.toBe(flagshipSol.compute.totalGpuServers);
  });
});
