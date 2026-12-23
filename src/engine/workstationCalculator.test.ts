import { describe, expect, it } from 'vitest';
import { calculateWorkstation, DEFAULT_WORKSTATION_CONFIG } from './workstationCalculator';

describe('Creator Workstation Configurator (MiniMax H3 · ComfyUI)', () => {
  it('evaluates default i5-14600K + 64GB DDR5 + RTX 4090 + H3-22B Pruned INT8 (~21GB) with realistic calibrated timing', () => {
    const res = calculateWorkstation(DEFAULT_WORKSTATION_CONFIG);
    expect(res.cpu.id).toBe('cpu-i5-14600k');
    expect(res.ramCompatible).toBe(true);
    expect(res.matrix).toHaveLength(9);
    expect(res.companionModels.length).toBe(4);
    expect(res.companionModels[0].diskGB).toBe(21);
    expect(res.roi).toBeNull();
    expect(res.precisionComparison).toHaveLength(6);

    const c720_5 = res.matrix.find((m) => m.resolution === '720P' && m.durationSec === 5)!;
    const c720_15 = res.matrix.find((m) => m.resolution === '720P' && m.durationSec === 15)!;
    expect(c720_5.clipLatencySec).toBeGreaterThanOrEqual(150);
    expect(c720_5.clipLatencySec).toBeLessThanOrEqual(420);
    expect(c720_15.clipLatencySec).toBeGreaterThan(c720_5.clipLatencySec * 4);

    // RTX 5090 should be faster than RTX 4090 in real ComfyUI benchmark scaling
    const res5090 = calculateWorkstation({ ...DEFAULT_WORKSTATION_CONFIG, gpuId: 'gpu-5090-32g' });
    const c720_5_5090 = res5090.matrix.find((m) => m.resolution === '720P' && m.durationSec === 5)!;
    expect(c720_5_5090.clipLatencySec).toBeLessThan(c720_5.clipLatencySec * 0.85);

    // Real-machine calibration scales s/it across the matrix
    const calibrated = calculateWorkstation({ ...DEFAULT_WORKSTATION_CONFIG, measured720p5sSecPerIt: 12 });
    const cal720 = calibrated.matrix.find((m) => m.resolution === '720P' && m.durationSec === 5)!;
    expect(calibrated.isCalibrated).toBe(true);
    expect(cal720.secPerIt).toBeCloseTo(12, 0);
  });

  it('detects CPU/RAM incompatibility and PCIe lane starvation on multi-GPU desktop CPU', () => {
    const badRam = calculateWorkstation({
      ...DEFAULT_WORKSTATION_CONFIG,
      cpuId: 'cpu-tr-9985wx',
      ramTypeId: 'ddr4_3200_udimm',
    });
    expect(badRam.ramCompatible).toBe(false);
    expect(badRam.overallHealth).toBe('error');
    expect(badRam.diagnostics.some((d) => d.id === 'ws-ram-compat' && d.level === 'error')).toBe(true);

    const pcieStarved = calculateWorkstation({
      ...DEFAULT_WORKSTATION_CONFIG,
      cpuId: 'cpu-i5-14600k',
      gpuCount: 4,
    });
    expect(pcieStarved.pcieLanesPerGpu).toBeLessThan(8);
    expect(pcieStarved.diagnostics.some((d) => d.id === 'ws-pcie-bottleneck')).toBe(true);
  });

  it('reduces VRAM when VL offload is enabled and speeds up latency with SageAttention + TeaCache', () => {
    const resident = calculateWorkstation({
      ...DEFAULT_WORKSTATION_CONFIG,
      vlOffloadAfterEncode: false,
      enableSageAttention: false,
      enableTeaCache: false,
    });
    const tuned = calculateWorkstation({
      ...DEFAULT_WORKSTATION_CONFIG,
      vlOffloadAfterEncode: true,
      enableSageAttention: true,
      enableTeaCache: true,
    });

    expect(tuned.baseResidentVramGB).toBeLessThan(resident.baseResidentVramGB);
    const r720 = resident.matrix.find((m) => m.resolution === '720P' && m.durationSec === 5)!;
    const t720 = tuned.matrix.find((m) => m.resolution === '720P' && m.durationSec === 5)!;
    expect(t720.clipLatencySec).toBeLessThan(r720.clipLatencySec);
  });

  it('computes ROI payback only when manual workstationPriceWan is supplied', () => {
    const priced = calculateWorkstation({
      ...DEFAULT_WORKSTATION_CONFIG,
      workstationPriceWan: 3.5,
      cloudPricePerClipRmb: 1.8,
      utilizationPct: 60,
    });
    expect(priced.roi).not.toBeNull();
    expect(priced.roi!.paybackMonths).toBeGreaterThan(0);
    expect(priced.roi!.selfCostPerClipRmb).toBeGreaterThan(0);
  });

  it('accounts for per-worker system RAM offload in multi_worker multi-GPU mode', () => {
    const tightRam = calculateWorkstation({
      ...DEFAULT_WORKSTATION_CONFIG,
      cpuId: 'cpu-tr-9985wx',
      ramTypeId: 'ddr5_5600_rdimm',
      ramCapacityGB: 64,
      gpuId: 'gpu-4090-24g',
      gpuCount: 4,
      multiGpuMode: 'multi_worker',
      h3VariantId: 'h3_33b_official',
      h3Precision: 'FP8',
      enableBlockSwap: true,
    });
    const plentyRam = calculateWorkstation({
      ...DEFAULT_WORKSTATION_CONFIG,
      cpuId: 'cpu-tr-9985wx',
      ramTypeId: 'ddr5_5600_rdimm',
      ramCapacityGB: 256,
      gpuId: 'gpu-4090-24g',
      gpuCount: 4,
      multiGpuMode: 'multi_worker',
      h3VariantId: 'h3_33b_official',
      h3Precision: 'FP8',
      enableBlockSwap: true,
    });
    const tight720 = tightRam.matrix.find((m) => m.resolution === '720P' && m.durationSec === 5)!;
    const plenty720 = plentyRam.matrix.find((m) => m.resolution === '720P' && m.durationSec === 5)!;
    expect(tight720.vramStatus).toBe('oom');
    expect(plenty720.vramStatus).toBe('block_swap');
  });
});
