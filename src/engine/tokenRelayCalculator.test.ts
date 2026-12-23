import { describe, expect, it } from 'vitest';
import { calculateTokenRelayEconomics, DEFAULT_TOKEN_RELAY_CONFIG } from './tokenRelayCalculator';

describe('Token Relay Economics & Local vs Cloud Decision Engine', () => {
  it('sums multi-scene monthly tokens, applies prompt cache savings, and hides local pricing by default', () => {
    const res = calculateTokenRelayEconomics(DEFAULT_TOKEN_RELAY_CONFIG);
    expect(res.totalMonthlyTokensM).toBeGreaterThan(500);
    expect(res.cachedInputM).toBeCloseTo(res.totalMonthlyInputM * 0.4, 1);
    expect(res.relayMonthlyRmb).toBeLessThan(res.officialMonthlyRmb);
    expect(res.clientRelaySavingsPct).toBeGreaterThan(0);
    expect(res.sellerGrossMarginPct).toBeGreaterThan(0);
    expect(res.hasLocalPricing).toBe(false);
    expect(res.paybackMonthsVsRelay).toBeNull();
    expect(res.curve36m.every((p) => p.localCumWan === null)).toBe(true);
  });

  it('computes breakeven monthly token threshold and payback months when localCapexWan is provided', () => {
    const res = calculateTokenRelayEconomics({
      ...DEFAULT_TOKEN_RELAY_CONFIG,
      enableDirectScene: true,
      directMonthlyInputM: 8000,
      directMonthlyOutputM: 3000,
      localCapexWan: 120,
    });
    expect(res.hasLocalPricing).toBe(true);
    expect(res.paybackMonthsVsRelay).not.toBeNull();
    expect(res.paybackMonthsVsRelay!).toBeGreaterThan(0);
    expect(res.breakevenMonthlyTokensBillion).not.toBeNull();
    expect(res.breakevenMonthlyTokensBillion!).toBeGreaterThan(0);
    expect(res.curve36m.every((p) => p.localCumWan !== null)).toBe(true);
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
