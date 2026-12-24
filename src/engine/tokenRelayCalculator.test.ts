import { describe, expect, it } from 'vitest';
import {
  calculateTokenRelayEconomics,
  DEFAULT_TOKEN_RELAY_CONFIG,
  TOKENS_PER_CHINESE_CHAR,
} from './tokenRelayCalculator';

describe('Token Relay Economics & Local vs Cloud Decision Engine', () => {
  it('sums multi-scene monthly tokens, applies prompt cache savings, and leaves unpriced local neutral (0:0)', () => {
    const res = calculateTokenRelayEconomics(DEFAULT_TOKEN_RELAY_CONFIG);
    expect(res.totalMonthlyTokensM).toBeGreaterThan(500);
    expect(res.cachedInputM).toBeCloseTo(res.totalMonthlyInputM * 0.4, 1);
    expect(res.relayMonthlyRmb).toBeLessThan(res.officialMonthlyRmb);
    expect(res.clientRelaySavingsPct).toBeGreaterThan(0);
    expect(res.relayCacheSavingsRmb).toBeGreaterThan(0);
    expect(res.sellerGrossMarginPct).toBeGreaterThan(0);
    expect(res.hasLocalPricing).toBe(false);
    expect(res.paybackMonthsVsRelay).toBeNull();
    expect(res.paybackMonthsVsOfficial).toBeNull();
    expect(res.curve36m.every((p) => p.localCumWan === null)).toBe(true);
    const finFactor = res.factors.find((f) => f.dimension === '财务回本周期')!;
    expect(finFactor.relayPts).toBe(0);
    expect(finFactor.localPts).toBe(0);
  });

  it('uses modern 0.7 tokens/Chinese-char tokenizer ratio for document batching and adjusts concurrency for steady pattern', () => {
    const docOnly = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      enableChatScene: false,
      enableAgentScene: false,
      enableDocScene: true,
      enableDirectScene: false,
      docCountPerMonth: 1000,
      docAvgCharsInput: 1000,
      docAvgCharsOutput: 200,
    });
    expect(docOnly.totalMonthlyInputM).toBeCloseTo(TOKENS_PER_CHINESE_CHAR * 1, 2);
    expect(docOnly.totalMonthlyOutputM).toBeCloseTo(TOKENS_PER_CHINESE_CHAR * 0.2, 2);

    const steady = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      trafficPattern: 'steady',
    });
    const bursty = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      trafficPattern: 'bursty',
    });
    expect(bursty.estPeakConcurrency).toBeGreaterThan(steady.estPeakConcurrency);
  });

  it('computes dynamic horizon curves, dual payback markers, opex floor, and curve insights', () => {
    const res = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      enableDirectScene: true,
      directMonthlyInputM: 8000,
      directMonthlyOutputM: 3000,
      localCapexWan: 120,
      localDepreciationYears: 5,
    });
    expect(res.hasLocalPricing).toBe(true);
    expect(res.horizonMonths).toBe(60);
    expect(res.curveHorizon[res.curveHorizon.length - 1].month).toBe(60);
    expect(res.paybackMonthsVsRelay).not.toBeNull();
    expect(res.paybackMonthsVsOfficial).not.toBeNull();
    expect(res.paybackMonthsVsOfficial!).toBeLessThanOrEqual(res.paybackMonthsVsRelay!);
    expect(res.opexFloorTokensBillion).not.toBeNull();
    expect(res.breakevenMonthlyTokensBillion!).toBeGreaterThan(res.opexFloorTokensBillion!);
    expect(res.curve36m.every((p) => p.localCumWan !== null)).toBe(true);
    expect(res.curveInsights.bullets.length).toBeGreaterThanOrEqual(3);
  });

  it('recommends local cleanly for fast-payback workloads without requiring strict_airgap', () => {
    const fastLocal = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      enableDirectScene: true,
      directMonthlyInputM: 35000,
      directMonthlyOutputM: 15000,
      localCapexWan: 100,
      complianceLevel: 'general',
      trafficPattern: 'workday',
      modelNeed: 'open_source_ok',
      opsCapability: 'basic_it',
      launchUrgency: 'immediate',
    });
    expect(fastLocal.paybackMonthsVsRelay!).toBeLessThanOrEqual(12);
    expect(fastLocal.verdict).toBe('local');
    expect(fastLocal.localScore).toBeGreaterThanOrEqual(60);

    // Even with DEFAULT 5 constraints (including need_closed_flagship & immediate launch),
    // ultra-high volume with <= 6m payback still recommends local deployment.
    const defaultUltraHigh = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      enableDirectScene: true,
      directMonthlyInputM: 60000,
      directMonthlyOutputM: 30000,
      localCapexWan: 100,
    });
    expect(defaultUltraHigh.paybackMonthsVsRelay!).toBeLessThanOrEqual(6);
    expect(defaultUltraHigh.verdict).toBe('local');
    expect(defaultUltraHigh.localScore).toBeGreaterThanOrEqual(60);

    // High-volume + bursty traffic with closed-flagship need stays in hybrid rather than pure local
    const burstyHigh = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      enableDirectScene: true,
      directMonthlyInputM: 25000,
      directMonthlyOutputM: 10000,
      localCapexWan: 100,
      trafficPattern: 'bursty',
      modelNeed: 'need_closed_flagship',
    });
    expect(burstyHigh.verdict).toBe('hybrid');

    // strict_airgap + need_closed_flagship marks model dimension as hybrid
    const airgapClosed = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      complianceLevel: 'strict_airgap',
      modelNeed: 'need_closed_flagship',
    });
    expect(airgapClosed.verdict).toBe('hybrid');
    expect(airgapClosed.factors.find((f) => f.dimension === '模型选型需求')?.winner).toBe('hybrid');
  });

  it('avoids contradictory breakeven message when 5-year depreciation payback is between 30 and 60 months', () => {
    const res = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      enableChatScene: false,
      enableAgentScene: false,
      enableDirectScene: true,
      directMonthlyInputM: 15000,
      directMonthlyOutputM: 5000,
      localCapexWan: 120,
      localDepreciationYears: 5,
      localAnnualPowerWan: 6,
      localAnnualOpsWan: 12,
    });
    expect(res.paybackMonthsVsRelay!).toBeGreaterThan(30);
    expect(res.paybackMonthsVsRelay!).toBeLessThanOrEqual(60);
    const finFactor = res.factors.find((f) => f.dimension === '财务回本周期')!;
    expect(finFactor.winner).toBe('hybrid');
    expect(finFactor.reason).not.toContain('低于盈亏临界点');
    expect(res.curveInsights.headline).toContain('折旧期内净省');
  });

  it('recommends local or hybrid for strict_airgap and relay for bursty low-volume no-ops clients', () => {
    const airgap = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      complianceLevel: 'strict_airgap',
      modelNeed: 'open_source_ok',
    });
    expect(airgap.verdict).toBe('local');

    const burstySmall = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      enableAgentScene: false,
      chatDau: 30,
      complianceLevel: 'general',
      trafficPattern: 'bursty',
      modelNeed: 'need_closed_flagship',
      opsCapability: 'no_gpu_ops',
      launchUrgency: 'immediate',
      localCapexWan: 200,
    });
    expect(burstySmall.verdict).toBe('relay');
  });

  it('reports zero peak concurrency when all usage scenes are disabled', () => {
    const idle = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      enableChatScene: false,
      enableAgentScene: false,
      enableDocScene: false,
      enableDirectScene: false,
    });
    expect(idle.totalMonthlyTokensM).toBe(0);
    expect(idle.estPeakConcurrency).toBe(0);
  });
});
