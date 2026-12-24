import { describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES, createInputFromTemplate } from '../data/templates';
import { calculateSolution } from './calculator';
import {
  buildAssetDepreciationSchedule,
  calculateFactoryRoi,
  DEFAULT_FACTORY_ROI_CONFIG,
  solveIrrPct,
} from './roiCalculator';

describe('Token Factory ROI Calculator', () => {
  const baseTemplate = BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-dsv41-rtxpro6000')!;

  it('stays unpriced with zero fabricated CAPEX when solution BOM has no prices and no manual override', () => {
    const input = createInputFromTemplate(baseTemplate);
    const sol = calculateSolution(input);
    const res = calculateFactoryRoi(sol, DEFAULT_FACTORY_ROI_CONFIG);

    expect(res.hasPricing).toBe(false);
    expect(res.capexSource).toBe('none');
    expect(res.totalInitialCapexWan).toBe(0);
    expect(res.verdictLevel).toBe('unpriced');
    expect(res.sensitivityMatrix).toHaveLength(0);
    expect(res.staticPaybackMonths).toBeNull();
  });

  it('conserves total depreciation (cost - salvage) across straight-line, DDB, and sum-of-years methods', () => {
    const cost = 1000;
    const life = 4;
    const salvagePct = 10;
    const expectedDepSum = cost * (1 - salvagePct / 100);

    for (const method of ['straight_line', 'double_declining', 'sum_of_years'] as const) {
      const sch = buildAssetDepreciationSchedule(cost, life, salvagePct, life, method);
      const totalDep = sch.deps.reduce((a, b) => a + b, 0);
      expect(totalDep).toBeCloseTo(expectedDepSum, 4);
      expect(sch.bookEnds[life - 1]).toBeCloseTo(cost * (salvagePct / 100), 4);
    }

    // Accelerated methods front-load Year 1 depreciation above straight-line
    const sl = buildAssetDepreciationSchedule(cost, life, salvagePct, life, 'straight_line');
    const ddb = buildAssetDepreciationSchedule(cost, life, salvagePct, life, 'double_declining');
    const soy = buildAssetDepreciationSchedule(cost, life, salvagePct, life, 'sum_of_years');
    expect(ddb.deps[0]).toBeGreaterThan(sl.deps[0]);
    expect(soy.deps[0]).toBeGreaterThan(sl.deps[0]);
  });

  it('links BOM prices, splits IT vs cooling PUE power costs, and increases power monotonically with PUE/tariff', () => {
    const input = createInputFromTemplate(baseTemplate);
    const pricedSol = calculateSolution(input, undefined, {
      [`srv-${input.serverId}`]: 82,
      'sw-cluster-node': 3,
      'infra-racks': 3.2,
    });

    const baseRes = calculateFactoryRoi(pricedSol, {
      ...DEFAULT_FACTORY_ROI_CONFIG,
      contingencyPct: 5,
      facilityFitoutWan: 20,
      integrationFeeWan: 10,
      pueOverride: 1.38,
      electricityPriceRmb: 0.72,
    });

    expect(baseRes.hasPricing).toBe(true);
    expect(baseRes.capexSource).toBe('bom');
    expect(baseRes.gpuHardwareCapexWan).toBe(pricedSol.tco.capexByCategory.compute);
    expect(baseRes.totalPowerCostWan).toBeCloseTo(
      baseRes.totalItPowerCostWan + baseRes.totalCoolingPowerCostWan,
      1
    );
    expect(baseRes.totalCoolingPowerCostWan).toBeGreaterThan(0);

    const higherPue = calculateFactoryRoi(pricedSol, {
      ...DEFAULT_FACTORY_ROI_CONFIG,
      pueOverride: 1.75,
      electricityPriceRmb: 1.05,
    });
    expect(higherPue.totalPowerCostWan).toBeGreaterThan(baseRes.totalPowerCostWan);
    expect(higherPue.totalCoolingPowerCostWan).toBeGreaterThan(baseRes.totalCoolingPowerCostWan);
  });

  it('solves IRR reliably and matches expected breakeven/sensitivity/scenario ordering', () => {
    // Textbook cashflow: -100, +60, +60 => IRR ~ 13.1%
    const irr = solveIrrPct([-100, 60, 60]);
    expect(irr).not.toBeNull();
    expect(irr!).toBeCloseTo(13.1, 0);
    expect(solveIrrPct([-100, -10, -20])).toBeNull();

    const input = createInputFromTemplate(baseTemplate);
    const pricedSol = calculateSolution(input, undefined, {
      [`srv-${input.serverId}`]: 82,
      'sw-cluster-node': 3,
    });

    const res = calculateFactoryRoi(pricedSol, {
      ...DEFAULT_FACTORY_ROI_CONFIG,
      revenueMode: 'sell_tokens',
      sellThroughPct: 80,
      channelFeePct: 5,
      badDebtPct: 2,
      utilizationPct: 65,
      equityPct: 60,
      interestRatePct: 5,
    });

    expect(res.debtCapexWan).toBeGreaterThan(0);
    expect(res.totalInterestWan).toBeGreaterThan(0);
    expect(res.sensitivityMatrix).toHaveLength(25);
    expect(res.breakevenUnitPriceRmb).not.toBeNull();
    expect(res.breakevenUnitPriceRmb!).toBeGreaterThan(0);

    // Scenarios must be strictly ordered: pessimistic <= base <= optimistic
    const [pess, base, opt] = res.scenarios;
    expect(pess.annualizedRoiPct).toBeLessThanOrEqual(base.annualizedRoiPct);
    expect(base.annualizedRoiPct).toBeLessThanOrEqual(opt.annualizedRoiPct);
  });
});
