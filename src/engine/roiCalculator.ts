import * as XLSX from 'xlsx';
import type {
  AiSettingsState,
  CalculatedSolution,
  FactoryRoiConfig,
  RoiDepreciationMethod,
} from '../types';
import { isProviderConfigured, sendLlmRequest } from './aiAdvisor';

export const DEFAULT_FACTORY_ROI_CONFIG: FactoryRoiConfig = {
  manualCapexOverrideWan: null,
  facilityFitoutWan: 0,
  integrationFeeWan: 0,
  contingencyPct: 5,

  horizonYears: 3,
  depreciationMethod: 'straight_line',
  gpuDepreciationYears: null,
  gpuSalvagePct: 5,
  infraDepreciationYears: 5,
  infraSalvagePct: 10,
  softwareAmortizationYears: 3,
  includeTerminalValue: true,

  electricityPriceRmb: null,
  pueOverride: null,
  touPriceFactor: 1.0,
  idlePowerRatioPct: 38,
  operatingDaysPerYear: 365,
  operatingHoursPerDay: null,
  annualPowerEscalationPct: 2,

  rackLeasePerRackMonthRmb: 0,
  annualBandwidthWan: 0,
  annualOmRatePct: null,
  firstYearWarrantyFree: true,
  annualSoftwareSubWan: 0,
  opsHeadcount: 1,
  opsAnnualSalaryWan: 24,
  annualInsuranceAuditWan: 0,
  opexEscalationPct: 2,

  revenueMode: 'replace_cloud',
  utilizationPct: 65,
  availabilityPct: 99.5,
  rampYear1Pct: 70,
  rampYear2Pct: 90,
  rampYear3PlusPct: 100,
  selfUseSharePct: 60,
  cloudBenchPriceOverride: null,
  sellUnitPriceRmb: null,
  sellThroughPct: 85,
  annualApiPriceDecayPct: 5,
  channelFeePct: 3,
  badDebtPct: 1,
  extraAnnualValueWan: 0,

  equityPct: 100,
  interestRatePct: 4.5,
  discountRatePct: 8,
  taxRatePct: 15,
};

export interface AssetDepreciationRow {
  year: number;
  gpuDepWan: number;
  infraDepWan: number;
  softwareDepWan: number;
  totalDepWan: number;
  gpuBookEndWan: number;
  infraBookEndWan: number;
  softwareBookEndWan: number;
  totalBookEndWan: number;
  effectiveDepRatePct: number;
}

export interface RoiYearlyRow {
  year: number; // 0..horizonYears
  label: string;
  rampPct: number;
  effectiveUtilPct: number;
  annualOutputUnits: number; // in modality units (M Tokens / clips / K images / audio hours)
  annualTokensBillion: number;
  effectiveUnitPriceRmb: number;
  grossRevenueWan: number;
  selfUseValueWan: number;
  commercialSalesWan: number;
  extraValueWan: number;
  channelDeductionsWan: number;
  netRevenueWan: number;
  itPowerKwh: number;
  coolingPowerKwh: number;
  itPowerCostWan: number;
  coolingPowerCostWan: number;
  totalPowerCostWan: number;
  rackLeaseWan: number;
  bandwidthWan: number;
  omCostWan: number;
  softwareSubWan: number;
  opsStaffWan: number;
  insuranceAuditWan: number;
  totalOpexWan: number;
  ebitdaWan: number;
  depreciationWan: number;
  depTaxShieldWan: number;
  ebitWan: number;
  interestWan: number;
  ebtWan: number;
  taxWan: number;
  netProfitWan: number;
  principalRepayWan: number;
  terminalRecoveryWan: number;
  netCashFlowWan: number;
  cumulativeCashFlowWan: number;
  discountedCashFlowWan: number;
  cumulativeDiscountedWan: number;
}

export interface RoiUnitEconomics {
  unitLabel: string;
  costUnit: string;
  depPerUnit: number;
  itPowerPerUnit: number;
  coolingPowerPerUnit: number;
  colocBandwidthPerUnit: number;
  omSoftwarePerUnit: number;
  opsStaffPerUnit: number;
  otherFinancePerUnit: number;
  totalCostPerUnit: number;
  effectivePricePerUnit: number;
  grossMarginPerUnit: number;
  grossMarginPct: number;
}

export interface RoiSensitivityCell {
  utilizationPct: number;
  priceMult: number;
  priceRmb: number;
  annualizedRoiPct: number;
  paybackMonths: number | null;
  status: 'strong' | 'positive' | 'marginal' | 'loss';
}

export interface RoiScenarioSummary {
  id: 'pessimistic' | 'base' | 'optimistic';
  label: string;
  assumptionNote: string;
  annualizedRoiPct: number;
  totalNetProfitWan: number;
  npvWan: number;
  irrPct: number | null;
  staticPaybackMonths: number | null;
}

export interface FactoryRoiResult {
  hasPricing: boolean;
  capexSource: 'bom' | 'manual_override' | 'none';
  pricedBomItems: number;
  totalBomItems: number;

  // Initial CAPEX breakdown (万元)
  gpuHardwareCapexWan: number;
  infraHardwareCapexWan: number;
  softwareCapexWan: number;
  fitoutAndIntegrationWan: number;
  contingencyWan: number;
  totalInitialCapexWan: number;
  equityCapexWan: number;
  debtCapexWan: number;

  // Key synced effective parameters
  effectiveGpuDepYears: number;
  effectiveElectricityPriceRmb: number;
  effectivePue: number;
  effectiveOmRatePct: number;
  effectiveOperatingHours: number;
  effectiveCloudBenchPrice: number;
  effectiveSellUnitPrice: number;
  effectiveItPowerKwAvg: number;
  effectiveTotalPowerKwAvg: number;
  depreciationMethodLabel: string;

  // Aggregated lifecycle metrics
  horizonYears: number;
  avgAnnualDepRatePct: number;
  totalDepreciationWan: number;
  terminalRecoveryWan: number;
  totalDepTaxShieldWan: number;
  totalNetRevenueWan: number;
  totalPowerCostWan: number;
  totalItPowerCostWan: number;
  totalCoolingPowerCostWan: number;
  totalOpexWan: number;
  totalEbitdaWan: number;
  totalInterestWan: number;
  totalTaxWan: number;
  totalNetProfitWan: number;
  avgAnnualNetProfitWan: number;
  avgAnnualPowerWan: number;
  avgMonthlyPowerWan: number;
  powerShareOfOpexPct: number;
  depShareOfTotalCostPct: number;

  // Headline Financial KPIs
  grossMarginPct: number;
  netMarginPct: number;
  lifecycleRoiPct: number;
  annualizedRoiPct: number;
  staticPaybackMonths: number | null;
  discountedPaybackMonths: number | null;
  npvWan: number;
  irrPct: number | null;
  profitabilityIndex: number | null;

  // Break-even metrics (steady-state annualized)
  breakevenUtilizationPct: number | null;
  breakevenUnitPriceRmb: number | null;
  breakevenDailyUnits: number;

  // Verdict
  verdictLevel: 'excellent' | 'viable' | 'caution' | 'loss' | 'unpriced';
  verdictTitle: string;
  verdictSummary: string;

  // Schedules & breakdowns
  depreciationSchedule: AssetDepreciationRow[];
  yearlyRows: RoiYearlyRow[];
  unitEconomics: RoiUnitEconomics;
  sensitivityMatrix: RoiSensitivityCell[];
  sensitivityUtils: number[];
  sensitivityMults: number[];
  scenarios: RoiScenarioSummary[];
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round1 = (n: number): number => Math.round(n * 10) / 10;

export const DEPRECIATION_METHOD_LABELS: Record<RoiDepreciationMethod, string> = {
  straight_line: '直线法（平均年限法）',
  double_declining: '双倍余额递减法（加速折旧）',
  sum_of_years: '年数总和法（加速折旧）',
};

/**
 * Computes annual depreciation amounts & ending book values for a single asset class.
 * Invariant: sum of depreciation over full useful life equals (cost - salvage).
 */
export function buildAssetDepreciationSchedule(
  originalCost: number,
  lifeYears: number,
  salvagePct: number,
  horizonYears: number,
  method: RoiDepreciationMethod
): { deps: number[]; bookEnds: number[]; salvageTarget: number } {
  const cost = Math.max(0, originalCost);
  const life = Math.max(1, Math.round(lifeYears));
  const clampedSalvage = Math.max(0, Math.min(50, salvagePct)) / 100;
  const salvageTarget = cost * clampedSalvage;
  const depreciableBase = Math.max(0, cost - salvageTarget);

  const fullLifeDeps: number[] = new Array(life).fill(0);

  if (cost > 0 && depreciableBase > 0) {
    if (method === 'straight_line' || life === 1) {
      const annual = depreciableBase / life;
      for (let y = 0; y < life; y += 1) {
        fullLifeDeps[y] = annual;
      }
    } else if (method === 'sum_of_years') {
      const denom = (life * (life + 1)) / 2;
      for (let y = 0; y < life; y += 1) {
        fullLifeDeps[y] = depreciableBase * ((life - y) / denom);
      }
    } else {
      // Double Declining Balance with switch to straight-line for the final 2 years
      const ddbRate = 2 / life;
      let book = cost;
      for (let y = 0; y < life; y += 1) {
        const remainingYears = life - y;
        let dep: number;
        if (remainingYears <= 2) {
          dep = Math.max(0, (book - salvageTarget) / remainingYears);
        } else {
          dep = Math.min(book - salvageTarget, book * ddbRate);
          dep = Math.max(0, dep);
        }
        fullLifeDeps[y] = dep;
        book -= dep;
      }
    }
  }

  const deps: number[] = [];
  const bookEnds: number[] = [];
  let runningBook = cost;
  for (let y = 0; y < horizonYears; y += 1) {
    const dep = y < life ? fullLifeDeps[y] : 0;
    runningBook = Math.max(salvageTarget, runningBook - dep);
    if (y === life - 1 && cost > 0) {
      runningBook = salvageTarget;
    }
    deps.push(dep);
    bookEnds.push(runningBook);
  }

  return { deps, bookEnds, salvageTarget };
}

/**
 * Robust IRR solver using bisection on NPV(r) = 0 across [-80%, 500%] (expanding to 1500% if needed).
 * Returns annualized percentage (e.g. 24.5 for 24.5%), or null when no unique sign-change root exists.
 */
export function solveIrrPct(cashFlows: number[]): number | null {
  if (cashFlows.length < 2) return null;
  const hasNeg = cashFlows.some((cf) => cf < 0);
  const hasPos = cashFlows.some((cf) => cf > 0);
  if (!hasNeg || !hasPos) return null;

  const npvAt = (r: number) =>
    cashFlows.reduce((acc, cf, t) => acc + cf / Math.pow(1 + r, t), 0);

  let lo = -0.8;
  let hi = 5.0;
  let fLo = npvAt(lo);
  let fHi = npvAt(hi);

  if (fLo * fHi > 0) {
    // Expand upper bound once for ultra-fast payback token factories
    hi = 15.0;
    fHi = npvAt(hi);
    if (fLo * fHi > 0) return null;
  }

  for (let iter = 0; iter < 80; iter += 1) {
    const mid = (lo + hi) / 2;
    const fMid = npvAt(mid);
    if (Math.abs(fMid) < 1e-6) {
      return round1(mid * 100);
    }
    if (fLo * fMid <= 0) {
      hi = mid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return round1(((lo + hi) / 2) * 100);
}

function calcPaybackMonths(cumulativeValues: number[]): number | null {
  // cumulativeValues[0] is Year 0 (<= 0), cumulativeValues[1..H] are end of Year 1..H
  for (let y = 1; y < cumulativeValues.length; y += 1) {
    const prev = cumulativeValues[y - 1];
    const curr = cumulativeValues[y];
    if (prev < 0 && curr >= 0 && curr - prev > 0) {
      const frac = -prev / (curr - prev);
      return round1((y - 1 + frac) * 12);
    }
  }
  return null;
}

function runCoreModel(
  solution: CalculatedSolution,
  config: FactoryRoiConfig,
  overrideUtilPct?: number,
  overridePriceMult?: number,
  skipExtras = false
): Omit<FactoryRoiResult, 'sensitivityMatrix' | 'sensitivityUtils' | 'sensitivityMults' | 'scenarios'> {
  const { input, compute, dcInfra, tco } = solution;

  const hasBomPricing = tco.hasPricing && tco.capexWan > 0;
  const hasManualOverride =
    config.manualCapexOverrideWan !== null &&
    Number.isFinite(config.manualCapexOverrideWan) &&
    config.manualCapexOverrideWan > 0;
  const hasPricing = hasBomPricing || hasManualOverride;
  const capexSource: FactoryRoiResult['capexSource'] = hasManualOverride
    ? 'manual_override'
    : hasBomPricing
    ? 'bom'
    : 'none';

  // Split CAPEX cleanly into GPU/compute vs infra/network/storage/security vs software
  let gpuHardwareCapexWan = 0;
  let infraHardwareCapexWan = 0;
  let softwareCapexWan = 0;
  if (hasManualOverride) {
    const totalManual = config.manualCapexOverrideWan!;
    gpuHardwareCapexWan = totalManual * 0.78;
    infraHardwareCapexWan = totalManual * 0.17;
    softwareCapexWan = totalManual * 0.05;
  } else if (hasBomPricing) {
    gpuHardwareCapexWan = tco.capexByCategory.compute ?? 0;
    softwareCapexWan = tco.capexByCategory.software ?? 0;
    infraHardwareCapexWan = Math.max(0, tco.hardwareCapexWan - gpuHardwareCapexWan);
  }

  const fitoutWan = Math.max(0, config.facilityFitoutWan);
  const integrationWan = Math.max(0, config.integrationFeeWan);
  const fitoutAndIntegrationWan = fitoutWan + integrationWan;
  const contingencyBase = gpuHardwareCapexWan + infraHardwareCapexWan + fitoutWan;
  const contingencyWan = hasPricing ? contingencyBase * (Math.max(0, config.contingencyPct) / 100) : 0;

  // Capitalize fitout & contingency proportionally into infra, integration into software amortization
  const gpuAssetCostWan = gpuHardwareCapexWan;
  const infraAssetCostWan = infraHardwareCapexWan + fitoutWan + contingencyWan;
  const softwareAssetCostWan = softwareCapexWan + integrationWan;
  const totalInitialCapexWan = gpuAssetCostWan + infraAssetCostWan + softwareAssetCostWan;

  const equityRatio = Math.max(0.1, Math.min(1, config.equityPct / 100));
  const equityCapexWan = totalInitialCapexWan * equityRatio;
  const debtCapexWan = totalInitialCapexWan - equityCapexWan;

  // Synced defaults from active solution
  const horizonYears = Math.max(1, Math.min(10, Math.round(config.horizonYears || 3)));
  const effectiveGpuDepYears = Math.max(1, Math.round(config.gpuDepreciationYears ?? input.depreciationYears ?? 3));
  const infraDepYears = Math.max(1, Math.round(config.infraDepreciationYears || 5));
  const swAmortYears = Math.max(1, Math.round(config.softwareAmortizationYears || 3));

  const effectiveElectricityPriceRmb = Math.max(0, config.electricityPriceRmb ?? input.electricityPriceRmb);
  const effectivePue = Math.max(1.0, config.pueOverride ?? dcInfra.pue ?? input.pue);
  const effectiveOmRatePct = Math.max(0, config.annualOmRatePct ?? input.annualOmRatePct);
  const effectiveOperatingHours = Math.max(1, Math.min(24, config.operatingHoursPerDay ?? input.dutyCycleHoursPerDay));
  const effectiveDays = Math.max(1, Math.min(366, config.operatingDaysPerYear || 365));
  const annualHours = effectiveOperatingHours * effectiveDays;
  const touFactor = Math.max(0.3, Math.min(2.0, config.touPriceFactor || 1.0));
  const idleRatio = Math.max(0.1, Math.min(0.9, config.idlePowerRatioPct / 100));

  const baseCloudBench = Math.max(0, config.cloudBenchPriceOverride ?? input.cloudApiPricePerMTokens);
  const baseSellPrice = Math.max(0, config.sellUnitPriceRmb ?? round2(baseCloudBench * 0.8));
  const priceMult = overridePriceMult ?? 1.0;
  const effectiveCloudBenchPrice = baseCloudBench * priceMult;
  const effectiveSellUnitPrice = baseSellPrice * priceMult;

  const targetUtilPct = Math.max(1, Math.min(100, overrideUtilPct ?? config.utilizationPct));
  const availabilityRatio = Math.max(0.5, Math.min(1, config.availabilityPct / 100));
  const sellThroughRatio = Math.max(0.1, Math.min(1, config.sellThroughPct / 100));
  const selfUseShare = Math.max(0, Math.min(1, config.selfUseSharePct / 100));
  const channelDeductionRate = (Math.max(0, config.channelFeePct) + Math.max(0, config.badDebtPct)) / 100;
  const discountRate = Math.max(0, config.discountRatePct / 100);
  const taxRate = Math.max(0, Math.min(0.5, config.taxRatePct / 100));

  // Build depreciation schedules
  const gpuSch = buildAssetDepreciationSchedule(
    gpuAssetCostWan,
    effectiveGpuDepYears,
    config.gpuSalvagePct,
    horizonYears,
    config.depreciationMethod
  );
  const infraSch = buildAssetDepreciationSchedule(
    infraAssetCostWan,
    infraDepYears,
    config.infraSalvagePct,
    horizonYears,
    config.depreciationMethod
  );
  const swSch = buildAssetDepreciationSchedule(
    softwareAssetCostWan,
    swAmortYears,
    0,
    horizonYears,
    'straight_line'
  );

  const depreciationSchedule: AssetDepreciationRow[] = [];
  for (let y = 0; y < horizonYears; y += 1) {
    const gDep = gpuSch.deps[y];
    const iDep = infraSch.deps[y];
    const sDep = swSch.deps[y];
    const totDep = gDep + iDep + sDep;
    const gEnd = gpuSch.bookEnds[y];
    const iEnd = infraSch.bookEnds[y];
    const sEnd = swSch.bookEnds[y];
    const totEnd = gEnd + iEnd + sEnd;
    depreciationSchedule.push({
      year: y + 1,
      gpuDepWan: round2(gDep),
      infraDepWan: round2(iDep),
      softwareDepWan: round2(sDep),
      totalDepWan: round2(totDep),
      gpuBookEndWan: round2(gEnd),
      infraBookEndWan: round2(iEnd),
      softwareBookEndWan: round2(sEnd),
      totalBookEndWan: round2(totEnd),
      effectiveDepRatePct: totalInitialCapexWan > 0 ? round1((totDep / totalInitialCapexWan) * 100) : 0,
    });
  }

  // Annual debt service (level payment amortization over horizonYears)
  const loanRate = Math.max(0, config.interestRatePct / 100);
  const annualDebtPayment =
    debtCapexWan > 0
      ? loanRate > 0
        ? (debtCapexWan * (loanRate * Math.pow(1 + loanRate, horizonYears))) /
          (Math.pow(1 + loanRate, horizonYears) - 1)
        : debtCapexWan / horizonYears
      : 0;
  let remainingDebt = debtCapexWan;

  // Baseline daily theoretical capacity at 100% duty hours matching effectiveOperatingHours
  const hourRatio = effectiveOperatingHours / Math.max(1, input.dutyCycleHoursPerDay);
  const maxDailyUnits = compute.workload.dailyCapacityUnits * hourRatio;
  const maxDailyTokensBillion = compute.dailyTokensBillion * hourRatio;

  const yearlyRows: RoiYearlyRow[] = [
    {
      year: 0,
      label: '第 0 年（初始投入）',
      rampPct: 0,
      effectiveUtilPct: 0,
      annualOutputUnits: 0,
      annualTokensBillion: 0,
      effectiveUnitPriceRmb: 0,
      grossRevenueWan: 0,
      selfUseValueWan: 0,
      commercialSalesWan: 0,
      extraValueWan: 0,
      channelDeductionsWan: 0,
      netRevenueWan: 0,
      itPowerKwh: 0,
      coolingPowerKwh: 0,
      itPowerCostWan: 0,
      coolingPowerCostWan: 0,
      totalPowerCostWan: 0,
      rackLeaseWan: 0,
      bandwidthWan: 0,
      omCostWan: 0,
      softwareSubWan: 0,
      opsStaffWan: 0,
      insuranceAuditWan: 0,
      totalOpexWan: 0,
      ebitdaWan: 0,
      depreciationWan: 0,
      depTaxShieldWan: 0,
      ebitWan: 0,
      interestWan: 0,
      ebtWan: 0,
      taxWan: 0,
      netProfitWan: 0,
      principalRepayWan: 0,
      terminalRecoveryWan: 0,
      netCashFlowWan: round2(-equityCapexWan),
      cumulativeCashFlowWan: round2(-equityCapexWan),
      discountedCashFlowWan: round2(-equityCapexWan),
      cumulativeDiscountedWan: round2(-equityCapexWan),
    },
  ];

  let cumCf = -equityCapexWan;
  let cumDcf = -equityCapexWan;
  let totalDep = 0;
  let totalDepTaxShield = 0;
  let totalNetRev = 0;
  let totalItPowerCost = 0;
  let totalCoolingPowerCost = 0;
  let totalOpex = 0;
  let totalEbitda = 0;
  let totalInterest = 0;
  let totalTax = 0;
  let totalNetProfit = 0;
  let totalEffectiveItKw = 0;
  let totalUnitsAllYears = 0;
  let totalRevenueWeightedSum = 0;
  let terminalRecoveryWan = 0;

  // Unit economics accumulators (sum across years)
  let sumColocBw = 0;
  let sumOmSw = 0;
  let sumOpsStaff = 0;
  let sumOtherFin = 0;

  const cashFlowVector: number[] = [-equityCapexWan];

  for (let y = 1; y <= horizonYears; y += 1) {
    const rampPct =
      y === 1 ? config.rampYear1Pct : y === 2 ? config.rampYear2Pct : config.rampYear3PlusPct;
    const effectiveUtilPct = Math.min(100, (targetUtilPct * Math.max(0, rampPct)) / 100);
    const effectiveUtilRatio = effectiveUtilPct / 100;

    // Effective annual production (in modality units: M Tokens / video clips / K images / audio hours)
    const annualOutputUnits = maxDailyUnits * effectiveDays * effectiveUtilRatio * availabilityRatio;
    const annualTokensBillion = maxDailyTokensBillion * effectiveDays * effectiveUtilRatio * availabilityRatio;

    // Price decay stress test over time
    const decayFactor = Math.pow(1 - Math.max(0, config.annualApiPriceDecayPct) / 100, y - 1);
    const yrCloudPrice = effectiveCloudBenchPrice * decayFactor;
    const yrSellPrice = effectiveSellUnitPrice * decayFactor;

    let selfUseValueWan = 0;
    let commercialSalesWan = 0;
    let blendedUnitPrice = yrCloudPrice;
    if (config.revenueMode === 'replace_cloud') {
      selfUseValueWan = (annualOutputUnits * yrCloudPrice) / 10000;
      blendedUnitPrice = yrCloudPrice;
    } else if (config.revenueMode === 'sell_tokens') {
      const billedUnits = annualOutputUnits * sellThroughRatio;
      commercialSalesWan = (billedUnits * yrSellPrice) / 10000;
      blendedUnitPrice = yrSellPrice * sellThroughRatio;
    } else {
      const selfUnits = annualOutputUnits * selfUseShare;
      const commUnits = annualOutputUnits * (1 - selfUseShare) * sellThroughRatio;
      selfUseValueWan = (selfUnits * yrCloudPrice) / 10000;
      commercialSalesWan = (commUnits * yrSellPrice) / 10000;
      blendedUnitPrice = selfUseShare * yrCloudPrice + (1 - selfUseShare) * sellThroughRatio * yrSellPrice;
    }

    const extraValueWan = Math.max(0, config.extraAnnualValueWan);
    const grossRevenueWan = selfUseValueWan + commercialSalesWan + extraValueWan;
    const channelDeductionsWan =
      config.revenueMode === 'replace_cloud' ? 0 : commercialSalesWan * channelDeductionRate;
    const netRevenueWan = grossRevenueWan - channelDeductionsWan;

    // Electricity & Cooling (PUE overhead separated explicitly)
    const loadFactor = idleRatio + (1 - idleRatio) * effectiveUtilRatio;
    const effectiveItKw = dcInfra.totalItTypicalPowerKw * loadFactor;
    const itPowerKwh = effectiveItKw * annualHours;
    const coolingPowerKwh = itPowerKwh * Math.max(0, effectivePue - 1);
    const powerEsc = Math.pow(1 + Math.max(0, config.annualPowerEscalationPct) / 100, y - 1);
    const yrElecPrice = effectiveElectricityPriceRmb * touFactor * powerEsc;
    const itPowerCostWan = (itPowerKwh * yrElecPrice) / 10000;
    const coolingPowerCostWan = (coolingPowerKwh * yrElecPrice) / 10000;
    const totalPowerCostWan = itPowerCostWan + coolingPowerCostWan;

    // Other annual OPEX with inflation
    const opexEsc = Math.pow(1 + Math.max(0, config.opexEscalationPct) / 100, y - 1);
    const rackLeaseWan = ((config.rackLeasePerRackMonthRmb * dcInfra.totalRacks * 12) / 10000) * opexEsc;
    const bandwidthWan = Math.max(0, config.annualBandwidthWan) * opexEsc;
    const omBaseWan = gpuAssetCostWan + infraHardwareCapexWan;
    const omCostWan =
      hasPricing && !(config.firstYearWarrantyFree && y === 1)
        ? omBaseWan * (effectiveOmRatePct / 100) * opexEsc
        : 0;
    const softwareSubWan = Math.max(0, config.annualSoftwareSubWan) * opexEsc;
    const opsStaffWan = Math.max(0, config.opsHeadcount) * Math.max(0, config.opsAnnualSalaryWan) * opexEsc;
    const insuranceAuditWan = Math.max(0, config.annualInsuranceAuditWan) * opexEsc;

    const totalOpexWan =
      totalPowerCostWan + rackLeaseWan + bandwidthWan + omCostWan + softwareSubWan + opsStaffWan + insuranceAuditWan;
    const ebitdaWan = netRevenueWan - totalOpexWan;

    // Depreciation & Tax Shield
    const depreciationWan = depreciationSchedule[y - 1].totalDepWan;
    const ebitWan = ebitdaWan - depreciationWan;

    // Financing
    const interestWan = debtCapexWan > 0 ? remainingDebt * loanRate : 0;
    const principalRepayWan =
      debtCapexWan > 0
        ? y === horizonYears
          ? remainingDebt
          : Math.min(remainingDebt, Math.max(0, annualDebtPayment - interestWan))
        : 0;
    remainingDebt = Math.max(0, remainingDebt - principalRepayWan);

    const ebtWan = ebitWan - interestWan;
    const taxWan = ebtWan > 0 ? ebtWan * taxRate : 0;
    const depTaxShieldWan = Math.min(Math.max(0, ebitdaWan - interestWan), depreciationWan) * taxRate;
    const netProfitWan = ebtWan - taxWan;

    // Terminal salvage / remaining book value recovery at end of evaluation horizon
    const yrTerminal =
      y === horizonYears && config.includeTerminalValue ? depreciationSchedule[y - 1].totalBookEndWan : 0;
    terminalRecoveryWan += yrTerminal;

    const netCashFlowWan = netProfitWan + depreciationWan - principalRepayWan + yrTerminal;
    cumCf += netCashFlowWan;
    const dcf = netCashFlowWan / Math.pow(1 + discountRate, y);
    cumDcf += dcf;

    cashFlowVector.push(netCashFlowWan);

    totalDep += depreciationWan;
    totalDepTaxShield += depTaxShieldWan;
    totalNetRev += netRevenueWan;
    totalItPowerCost += itPowerCostWan;
    totalCoolingPowerCost += coolingPowerCostWan;
    totalOpex += totalOpexWan;
    totalEbitda += ebitdaWan;
    totalInterest += interestWan;
    totalTax += taxWan;
    totalNetProfit += netProfitWan;
    totalEffectiveItKw += effectiveItKw;
    totalUnitsAllYears += annualOutputUnits;
    totalRevenueWeightedSum += annualOutputUnits * blendedUnitPrice;

    sumColocBw += rackLeaseWan + bandwidthWan;
    sumOmSw += omCostWan + softwareSubWan;
    sumOpsStaff += opsStaffWan;
    sumOtherFin += insuranceAuditWan + interestWan;

    yearlyRows.push({
      year: y,
      label: `第 ${y} 年`,
      rampPct: round1(rampPct),
      effectiveUtilPct: round1(effectiveUtilPct),
      annualOutputUnits: round1(annualOutputUnits),
      annualTokensBillion: round2(annualTokensBillion),
      effectiveUnitPriceRmb: round2(blendedUnitPrice),
      grossRevenueWan: round2(grossRevenueWan),
      selfUseValueWan: round2(selfUseValueWan),
      commercialSalesWan: round2(commercialSalesWan),
      extraValueWan: round2(extraValueWan),
      channelDeductionsWan: round2(channelDeductionsWan),
      netRevenueWan: round2(netRevenueWan),
      itPowerKwh: Math.round(itPowerKwh),
      coolingPowerKwh: Math.round(coolingPowerKwh),
      itPowerCostWan: round2(itPowerCostWan),
      coolingPowerCostWan: round2(coolingPowerCostWan),
      totalPowerCostWan: round2(totalPowerCostWan),
      rackLeaseWan: round2(rackLeaseWan),
      bandwidthWan: round2(bandwidthWan),
      omCostWan: round2(omCostWan),
      softwareSubWan: round2(softwareSubWan),
      opsStaffWan: round2(opsStaffWan),
      insuranceAuditWan: round2(insuranceAuditWan),
      totalOpexWan: round2(totalOpexWan),
      ebitdaWan: round2(ebitdaWan),
      depreciationWan: round2(depreciationWan),
      depTaxShieldWan: round2(depTaxShieldWan),
      ebitWan: round2(ebitWan),
      interestWan: round2(interestWan),
      ebtWan: round2(ebtWan),
      taxWan: round2(taxWan),
      netProfitWan: round2(netProfitWan),
      principalRepayWan: round2(principalRepayWan),
      terminalRecoveryWan: round2(yrTerminal),
      netCashFlowWan: round2(netCashFlowWan),
      cumulativeCashFlowWan: round2(cumCf),
      discountedCashFlowWan: round2(dcf),
      cumulativeDiscountedWan: round2(cumDcf),
    });
  }

  const totalPowerCostWan = totalItPowerCost + totalCoolingPowerCost;
  const totalCostBeforeTax = totalOpex + totalDep + totalInterest;
  const avgAnnualNetProfitWan = totalNetProfit / horizonYears;
  const avgAnnualPowerWan = totalPowerCostWan / horizonYears;
  const avgMonthlyPowerWan = avgAnnualPowerWan / 12;
  const effectiveItPowerKwAvg = totalEffectiveItKw / horizonYears;
  const effectiveTotalPowerKwAvg = effectiveItPowerKwAvg * effectivePue;

  // Headline Financial KPIs
  const lifecycleRoiPct =
    hasPricing && totalInitialCapexWan > 0 ? round1((totalNetProfit / totalInitialCapexWan) * 100) : 0;
  const annualizedRoiPct = round1(lifecycleRoiPct / horizonYears);
  const grossMarginPct = totalNetRev > 0 ? round1(((totalNetRev - totalOpex) / totalNetRev) * 100) : 0;
  const netMarginPct = totalNetRev > 0 ? round1((totalNetProfit / totalNetRev) * 100) : 0;
  const powerShareOfOpexPct = totalOpex > 0 ? round1((totalPowerCostWan / totalOpex) * 100) : 0;
  const depShareOfTotalCostPct = totalCostBeforeTax > 0 ? round1((totalDep / totalCostBeforeTax) * 100) : 0;
  const avgAnnualDepRatePct =
    totalInitialCapexWan > 0 ? round1((totalDep / horizonYears / totalInitialCapexWan) * 100) : 0;

  const npvWan = hasPricing ? round2(cumDcf) : 0;
  const irrPct = hasPricing ? solveIrrPct(cashFlowVector) : null;
  const pvInflows = cashFlowVector.slice(1).reduce((s, cf, i) => s + cf / Math.pow(1 + discountRate, i + 1), 0);
  const profitabilityIndex = hasPricing && equityCapexWan > 0 ? round2(pvInflows / equityCapexWan) : null;

  const staticPaybackMonths = hasPricing
    ? calcPaybackMonths(yearlyRows.map((r) => r.cumulativeCashFlowWan))
    : null;
  const discountedPaybackMonths = hasPricing
    ? calcPaybackMonths(yearlyRows.map((r) => r.cumulativeDiscountedWan))
    : null;

  // Unit Economics (RMB per unit across lifecycle)
  const unitDenom = Math.max(1e-6, totalUnitsAllYears);
  const depPerUnit = round2((totalDep * 10000) / unitDenom);
  const itPowerPerUnit = round2((totalItPowerCost * 10000) / unitDenom);
  const coolingPowerPerUnit = round2((totalCoolingPowerCost * 10000) / unitDenom);
  const colocBandwidthPerUnit = round2((sumColocBw * 10000) / unitDenom);
  const omSoftwarePerUnit = round2((sumOmSw * 10000) / unitDenom);
  const opsStaffPerUnit = round2((sumOpsStaff * 10000) / unitDenom);
  const otherFinancePerUnit = round2((sumOtherFin * 10000) / unitDenom);
  const totalCostPerUnit = round2((totalCostBeforeTax * 10000) / unitDenom);
  const effectivePricePerUnit = totalUnitsAllYears > 0 ? round2(totalRevenueWeightedSum / totalUnitsAllYears) : 0;
  const grossMarginPerUnit = round2(effectivePricePerUnit - totalCostPerUnit);
  const unitGrossMarginPct =
    effectivePricePerUnit > 0 ? round1((grossMarginPerUnit / effectivePricePerUnit) * 100) : 0;

  const unitEconomics: RoiUnitEconomics = {
    unitLabel: compute.workload.unitCostLabel,
    costUnit: compute.workload.unitCostUnit,
    depPerUnit,
    itPowerPerUnit,
    coolingPowerPerUnit,
    colocBandwidthPerUnit,
    omSoftwarePerUnit,
    opsStaffPerUnit,
    otherFinancePerUnit,
    totalCostPerUnit,
    effectivePricePerUnit,
    grossMarginPerUnit,
    grossMarginPct: unitGrossMarginPct,
  };

  // Break-even calculations (avoid recursion when building sensitivity/scenarios)
  let breakevenUtilizationPct: number | null = null;
  let breakevenUnitPriceRmb: number | null = null;
  let breakevenDailyUnits = 0;

  if (hasPricing && !skipExtras) {
    // 1. Break-even unit price at current utilization (accounts for sell-through, hybrid share & channel deductions)
    const netCostToCoverWan = Math.max(0, totalCostBeforeTax - config.extraAnnualValueWan * horizonYears);
    const revenueFactor =
      config.revenueMode === 'replace_cloud'
        ? 1
        : config.revenueMode === 'sell_tokens'
        ? sellThroughRatio * Math.max(0.2, 1 - channelDeductionRate)
        : selfUseShare + (1 - selfUseShare) * sellThroughRatio * Math.max(0.2, 1 - channelDeductionRate);
    const effectiveDenomUnits = totalUnitsAllYears * revenueFactor;
    breakevenUnitPriceRmb =
      effectiveDenomUnits > 0 ? round2((netCostToCoverWan * 10000) / effectiveDenomUnits) : null;

    // 2. Break-even utilization via binary search (totalNetProfit == 0)
    const testProfit = (u: number) => runCoreModel(solution, config, u, priceMult, true).totalNetProfitWan;
    const pLow = testProfit(1);
    const pHigh = testProfit(100);
    if (pLow >= 0) {
      breakevenUtilizationPct = 1;
    } else if (pHigh < 0) {
      breakevenUtilizationPct = null;
    } else {
      let lo = 1;
      let hi = 100;
      for (let i = 0; i < 24; i += 1) {
        const mid = (lo + hi) / 2;
        if (testProfit(mid) >= 0) hi = mid;
        else lo = mid;
      }
      breakevenUtilizationPct = round1(hi);
    }
    if (breakevenUtilizationPct !== null) {
      breakevenDailyUnits = round1(maxDailyUnits * (breakevenUtilizationPct / 100) * availabilityRatio);
    }
  }

  // Verdict
  let verdictLevel: FactoryRoiResult['verdictLevel'];
  let verdictTitle: string;
  let verdictSummary: string;
  if (!hasPricing) {
    verdictLevel = 'unpriced';
    verdictTitle = '尚未录入硬件/软件价格，请先填报价格表或输入模拟 CAPEX';
    verdictSummary = '为避免参考价误导投资决策，本系统不会自动填入隐藏报价。请点击「打开价格表」录入单价，或在左侧填写「临时模拟总投入」即可立即测算。';
  } else if (totalNetProfit > 0 && annualizedRoiPct >= 20 && (staticPaybackMonths ?? 999) <= 24) {
    verdictLevel = 'excellent';
    verdictTitle = `项目投资回报优异：年化 ROI ${annualizedRoiPct}% · 约 ${staticPaybackMonths} 个月回本`;
    verdictSummary = `NPV 为 ¥${npvWan.toLocaleString()} 万${irrPct !== null ? `，IRR 达 ${irrPct}%` : ''}。综合单位成本 ¥${totalCostPerUnit}/${compute.workload.unitCostUnit} 明显低于目标单价，具备强商业盈利或降本价值。`;
  } else if (totalNetProfit > 0 && npvWan >= 0) {
    verdictLevel = 'viable';
    verdictTitle = `项目经济性可行：年化 ROI ${annualizedRoiPct}% · 盈亏平衡利用率 ${breakevenUtilizationPct ?? '-'}%`;
    verdictSummary = `在 ${horizonYears} 年评估期内可实现累计净利润 ¥${round2(totalNetProfit).toLocaleString()} 万，建议持续提升夜间闲时利用率或引入混合对外售卖策略缩短回本周期。`;
  } else if (totalNetProfit > 0) {
    verdictLevel = 'caution';
    verdictTitle = `盈利偏薄（未覆盖 ${config.discountRatePct}% 资金折现成本）`;
    verdictSummary = `会计口径虽盈利 ¥${round2(totalNetProfit).toLocaleString()} 万，但考虑折现率后 NPV 为 ¥${npvWan.toLocaleString()} 万。建议优化利用率、压降电费或重新谈判硬件采购价。`;
  } else {
    verdictLevel = 'loss';
    verdictTitle = `当前假设下未达盈亏平衡（累计亏损 ¥${Math.abs(round2(totalNetProfit)).toLocaleString()} 万）`;
    verdictSummary =
      breakevenUnitPriceRmb !== null
        ? `当前收益无法覆盖折旧与电费运维支出；需将等效单价提升至 ≥ ¥${breakevenUnitPriceRmb}/${compute.workload.unitCostUnit}，或降低初始投入 / 改用中转 API。`
        : '请检查利用率和对标单价设定。';
  }

  return {
    hasPricing,
    capexSource,
    pricedBomItems: tco.pricedItemCount,
    totalBomItems: tco.totalItemCount,
    gpuHardwareCapexWan: round2(gpuAssetCostWan),
    infraHardwareCapexWan: round2(infraAssetCostWan),
    softwareCapexWan: round2(softwareAssetCostWan),
    fitoutAndIntegrationWan: round2(fitoutAndIntegrationWan),
    contingencyWan: round2(contingencyWan),
    totalInitialCapexWan: round2(totalInitialCapexWan),
    equityCapexWan: round2(equityCapexWan),
    debtCapexWan: round2(debtCapexWan),
    effectiveGpuDepYears,
    effectiveElectricityPriceRmb: round2(effectiveElectricityPriceRmb),
    effectivePue: round2(effectivePue),
    effectiveOmRatePct: round1(effectiveOmRatePct),
    effectiveOperatingHours,
    effectiveCloudBenchPrice: round2(effectiveCloudBenchPrice),
    effectiveSellUnitPrice: round2(effectiveSellUnitPrice),
    effectiveItPowerKwAvg: round2(effectiveItPowerKwAvg),
    effectiveTotalPowerKwAvg: round2(effectiveTotalPowerKwAvg),
    depreciationMethodLabel: DEPRECIATION_METHOD_LABELS[config.depreciationMethod],
    horizonYears,
    avgAnnualDepRatePct,
    totalDepreciationWan: round2(totalDep),
    terminalRecoveryWan: round2(terminalRecoveryWan),
    totalDepTaxShieldWan: round2(totalDepTaxShield),
    totalNetRevenueWan: round2(totalNetRev),
    totalPowerCostWan: round2(totalPowerCostWan),
    totalItPowerCostWan: round2(totalItPowerCost),
    totalCoolingPowerCostWan: round2(totalCoolingPowerCost),
    totalOpexWan: round2(totalOpex),
    totalEbitdaWan: round2(totalEbitda),
    totalInterestWan: round2(totalInterest),
    totalTaxWan: round2(totalTax),
    totalNetProfitWan: round2(totalNetProfit),
    avgAnnualNetProfitWan: round2(avgAnnualNetProfitWan),
    avgAnnualPowerWan: round2(avgAnnualPowerWan),
    avgMonthlyPowerWan: round2(avgMonthlyPowerWan),
    powerShareOfOpexPct,
    depShareOfTotalCostPct,
    grossMarginPct,
    netMarginPct,
    lifecycleRoiPct,
    annualizedRoiPct,
    staticPaybackMonths,
    discountedPaybackMonths,
    npvWan,
    irrPct,
    profitabilityIndex,
    breakevenUtilizationPct,
    breakevenUnitPriceRmb,
    breakevenDailyUnits,
    verdictLevel,
    verdictTitle,
    verdictSummary,
    depreciationSchedule,
    yearlyRows,
    unitEconomics,
  };
}

export function calculateFactoryRoi(
  solution: CalculatedSolution,
  config: FactoryRoiConfig
): FactoryRoiResult {
  const core = runCoreModel(solution, config);

  const sensitivityUtils = [35, 50, 65, 80, 95];
  const sensitivityMults = [0.6, 0.8, 1.0, 1.2, 1.4];
  const sensitivityMatrix: RoiSensitivityCell[] = [];

  if (core.hasPricing) {
    const baseRefPrice =
      config.revenueMode === 'sell_tokens' ? core.effectiveSellUnitPrice : core.effectiveCloudBenchPrice;
    for (const u of sensitivityUtils) {
      for (const m of sensitivityMults) {
        const res = runCoreModel(solution, config, u, m, true);
        const status: RoiSensitivityCell['status'] =
          res.annualizedRoiPct >= 20
            ? 'strong'
            : res.annualizedRoiPct >= 5
            ? 'positive'
            : res.annualizedRoiPct >= 0
            ? 'marginal'
            : 'loss';
        sensitivityMatrix.push({
          utilizationPct: u,
          priceMult: m,
          priceRmb: round2(baseRefPrice * m),
          annualizedRoiPct: res.annualizedRoiPct,
          paybackMonths: res.staticPaybackMonths,
          status,
        });
      }
    }
  }

  const pessCfg: FactoryRoiConfig = {
    ...config,
    utilizationPct: Math.max(15, config.utilizationPct - 20),
    annualApiPriceDecayPct: Math.min(30, config.annualApiPriceDecayPct + 5),
    electricityPriceRmb: round2(core.effectiveElectricityPriceRmb * 1.1),
  };
  const optCfg: FactoryRoiConfig = {
    ...config,
    utilizationPct: Math.min(98, config.utilizationPct + 15),
    annualApiPriceDecayPct: Math.max(0, config.annualApiPriceDecayPct - 3),
    electricityPriceRmb: round2(core.effectiveElectricityPriceRmb * 0.9),
  };

  const pessRes = core.hasPricing ? runCoreModel(solution, pessCfg, undefined, 0.85, true) : core;
  const optRes = core.hasPricing ? runCoreModel(solution, optCfg, undefined, 1.15, true) : core;

  const scenarios: RoiScenarioSummary[] = [
    {
      id: 'pessimistic',
      label: '保守情景（压力测试）',
      assumptionNote: `利用率 ${pessCfg.utilizationPct}% · 单价 -15% · 电价 +10% · 年降价 +5%`,
      annualizedRoiPct: pessRes.annualizedRoiPct,
      totalNetProfitWan: pessRes.totalNetProfitWan,
      npvWan: pessRes.npvWan,
      irrPct: pessRes.irrPct,
      staticPaybackMonths: pessRes.staticPaybackMonths,
    },
    {
      id: 'base',
      label: '基准情景（当前设定）',
      assumptionNote: `利用率 ${config.utilizationPct}% · ${core.depreciationMethodLabel}`,
      annualizedRoiPct: core.annualizedRoiPct,
      totalNetProfitWan: core.totalNetProfitWan,
      npvWan: core.npvWan,
      irrPct: core.irrPct,
      staticPaybackMonths: core.staticPaybackMonths,
    },
    {
      id: 'optimistic',
      label: '乐观情景（高效运营）',
      assumptionNote: `利用率 ${optCfg.utilizationPct}% · 单价 +15% · 电价 -10% · 年降价 -3%`,
      annualizedRoiPct: optRes.annualizedRoiPct,
      totalNetProfitWan: optRes.totalNetProfitWan,
      npvWan: optRes.npvWan,
      irrPct: optRes.irrPct,
      staticPaybackMonths: optRes.staticPaybackMonths,
    },
  ];

  return {
    ...core,
    sensitivityMatrix,
    sensitivityUtils,
    sensitivityMults,
    scenarios,
  };
}

export async function analyzeFactoryRoiWithAi(
  solution: CalculatedSolution,
  config: FactoryRoiConfig,
  result: FactoryRoiResult,
  aiSettings: AiSettingsState
): Promise<{ source: 'cloud' | 'local_fallback'; providerName: string; content: string }> {
  const activeProvider =
    aiSettings.providers.find((p) => p.id === aiSettings.activeProviderId) ?? aiSettings.providers[0];

  if (!isProviderConfigured(activeProvider)) {
    const lines = [
      `【Token 工厂投资评审建议 · 本地 CFO 规则生成（未配置云端 Key）】`,
      `1. 投资概况：初始总投入 ¥${result.totalInitialCapexWan.toLocaleString()} 万（算力 ¥${result.gpuHardwareCapexWan}万 / 配套与改造 ¥${result.infraHardwareCapexWan}万 / 软件 ¥${result.softwareCapexWan}万），评估周期 ${result.horizonYears} 年，采用${result.depreciationMethodLabel}（综合年折旧率约 ${result.avgAnnualDepRatePct}%）。`,
      `2. 回报结论：${result.verdictTitle}。NPV = ¥${result.npvWan.toLocaleString()} 万${result.irrPct !== null ? `，IRR = ${result.irrPct}%` : ''}，静态回本 ${result.staticPaybackMonths ?? '未回本'} 个月，折现回本 ${result.discountedPaybackMonths ?? '未回本'} 个月。`,
      `3. 成本结构诊断：折旧占全成本 ${result.depShareOfTotalCostPct}%，电费（含 PUE ${result.effectivePue}）占 OPEX ${result.powerShareOfOpexPct}%（年均电费 ¥${result.avgAnnualPowerWan} 万）。${result.depShareOfTotalCostPct >= 60 ? '当前属典型重资产高折旧模型，拉升有效利用率（尤其夜间批处理）是压降单价的第一杠杆。' : '电费与运维占比偏高，建议优先评估液冷降 PUE 或利用峰谷电价调度。'}`,
      `4. 风控建议：当前盈亏平衡利用率为 ${result.breakevenUtilizationPct !== null ? `${result.breakevenUtilizationPct}%` : '超出100%'}、保本单价 ¥${result.breakevenUnitPriceRmb ?? '-'}/${result.unitEconomics.costUnit}；保守情景下年化 ROI 为 ${result.scenarios[0].annualizedRoiPct}%。建议签约前锁定核心客户基线用量，或采用「自用+闲时售卖」混合模式提升稼动率。`,
    ];
    return {
      source: 'local_fallback',
      providerName: '本地财务规则分析（未配置云端 Key）',
      content: lines.join('\n'),
    };
  }

  const sysPrompt =
    '你是资深智算中心与 AI 基础设施投资财务顾问（CFO/投资总监视角）。请根据提供的 Token 工厂投入产出比（ROI）测算结果，输出简洁专业、可直接用于董事会汇报的中文投资评审意见（350字以内，包含：1. 投资可行性结论 2. 折旧/电费/OPEX 最大敏感因子 3. 风险点提示 4. 切实可行的提效降本建议）。';

  const userPrompt = [
    `方案：${solution.input.name}（${solution.compute.totalGpuServers}台/${solution.compute.totalGpus}卡 ${solution.compute.server.gpuModel}，模型 ${solution.compute.model.name}）`,
    `总投入 CAPEX：¥${result.totalInitialCapexWan}万（硬件算力 ¥${result.gpuHardwareCapexWan}万 / 网络存储配套 ¥${result.infraHardwareCapexWan}万 / 软件 ¥${result.softwareCapexWan}万），自有资金 ${config.equityPct}%，贷款利率 ${config.interestRatePct}%，折现率 ${config.discountRatePct}%，税率 ${config.taxRatePct}%。`,
    `折旧：${result.depreciationMethodLabel}，GPU ${result.effectiveGpuDepYears}年折旧/残值${config.gpuSalvagePct}%，综合年折旧率 ${result.avgAnnualDepRatePct}%，折旧占全成本 ${result.depShareOfTotalCostPct}%。`,
    `电费与OPEX：电价 ¥${result.effectiveElectricityPriceRmb}/kWh × 峰谷系数 ${config.touPriceFactor}，PUE ${result.effectivePue}，年均电费 ¥${result.avgAnnualPowerWan}万（占OPEX ${result.powerShareOfOpexPct}%），年均OPEX ¥${round2(result.totalOpexWan / result.horizonYears)}万。`,
    `收益模式：${config.revenueMode}，目标利用率 ${config.utilizationPct}%，年降价假设 ${config.annualApiPriceDecayPct}%。`,
    `核心结果：生命周期净利润 ¥${result.totalNetProfitWan}万，年化ROI ${result.annualizedRoiPct}%，静态回本 ${result.staticPaybackMonths ?? '未回本'}个月，折现回本 ${result.discountedPaybackMonths ?? '未回本'}个月，NPV ¥${result.npvWan}万，IRR ${result.irrPct ?? '无解'}%，盈亏平衡利用率 ${result.breakevenUtilizationPct ?? '超100%'}%，保本单价 ¥${result.breakevenUnitPriceRmb ?? '-'}/${result.unitEconomics.costUnit}。`,
    `三情景年化ROI：保守 ${result.scenarios[0].annualizedRoiPct}% / 基准 ${result.scenarios[1].annualizedRoiPct}% / 乐观 ${result.scenarios[2].annualizedRoiPct}%。`,
  ].join('\n');

  const content = await sendLlmRequest(
    activeProvider,
    [
      { role: 'system', content: sysPrompt },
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

export function exportFactoryRoiToExcel(
  solution: CalculatedSolution,
  config: FactoryRoiConfig,
  result: FactoryRoiResult
): string {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Executive Summary
  const summaryRows: (string | number)[][] = [
    ['Token工厂投入产出比 (ROI) 测算报告', ''],
    ['方案名称', solution.input.name],
    ['客户名称', solution.input.customerName],
    ['生成日期', new Date().toLocaleString('zh-CN')],
    ['算力规格', `${solution.compute.totalGpuServers}台 / ${solution.compute.totalGpus}卡 ${solution.compute.server.gpuModel}`],
    ['主力模型', `${solution.compute.model.name} (${solution.compute.precision})`],
    ['', ''],
    ['一、初始投资 (CAPEX)', '数值 (万元)'],
    ['GPU/NPU 算力服务器', result.gpuHardwareCapexWan],
    ['网络/存储/安全/机柜及改造', result.infraHardwareCapexWan],
    ['软件授权与集成实施', result.softwareCapexWan],
    ['不可预见费 (已计入配套)', result.contingencyWan],
    ['初始总投入 (Total CAPEX)', result.totalInitialCapexWan],
    ['自有资金 / 融资贷款', `¥${result.equityCapexWan}万 / ¥${result.debtCapexWan}万`],
    ['', ''],
    ['二、核心财务评价指标', '测算结果'],
    ['评估周期', `${result.horizonYears} 年`],
    ['折旧方法', result.depreciationMethodLabel],
    ['综合年化折旧率', `${result.avgAnnualDepRatePct}%`],
    ['生命周期净收入 / 替代价值', `¥${result.totalNetRevenueWan} 万`],
    ['生命周期累计电费 (含 PUE)', `¥${result.totalPowerCostWan} 万（IT ¥${result.totalItPowerCostWan}万 + 制冷 ¥${result.totalCoolingPowerCostWan}万）`],
    ['生命周期总 OPEX', `¥${result.totalOpexWan} 万`],
    ['生命周期总折旧 / 折旧税盾', `¥${result.totalDepreciationWan} 万 / ¥${result.totalDepTaxShieldWan} 万`],
    ['生命周期累计净利润', `¥${result.totalNetProfitWan} 万`],
    ['生命周期 ROI / 年化 ROI', `${result.lifecycleRoiPct}% / ${result.annualizedRoiPct}%`],
    ['静态回本周期 / 折现回本周期', `${result.staticPaybackMonths ?? '未回本'} 月 / ${result.discountedPaybackMonths ?? '未回本'} 月`],
    [`净现值 NPV (WACC ${config.discountRatePct}%)`, `¥${result.npvWan} 万`],
    ['内部收益率 IRR', result.irrPct !== null ? `${result.irrPct}%` : '无解'],
    ['盈亏平衡利用率 / 保本单价', `${result.breakevenUtilizationPct ?? '超100%'}% / ¥${result.breakevenUnitPriceRmb ?? '-'} / ${result.unitEconomics.costUnit}`],
    ['', ''],
    ['三、单位全成本拆解', `元 / ${result.unitEconomics.costUnit}`],
    ['资产折旧摊销', result.unitEconomics.depPerUnit],
    ['IT 算力电费', result.unitEconomics.itPowerPerUnit],
    ['制冷 / PUE 附加电费', result.unitEconomics.coolingPowerPerUnit],
    ['IDC 托管与公网带宽', result.unitEconomics.colocBandwidthPerUnit],
    ['硬件维保与软件订阅', result.unitEconomics.omSoftwarePerUnit],
    ['专职运维人力', result.unitEconomics.opsStaffPerUnit],
    ['保险审计与财务利息', result.unitEconomics.otherFinancePerUnit],
    ['单位全成本合计', result.unitEconomics.totalCostPerUnit],
    ['等效收益单价', result.unitEconomics.effectivePricePerUnit],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 30 }, { wch: 44 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'ROI总览与指标');

  // Sheet 2: Yearly P&L & Cashflow
  const pnlHeaders = [
    '年度', '爬坡率(%)', '有效利用率(%)', `产出(${result.unitEconomics.costUnit})`, '等效单价',
    '净收入(万)', 'IT电费(万)', '制冷电费(万)', '总OPEX(万)', 'EBITDA(万)',
    '折旧(万)', '折旧税盾(万)', '利息(万)', '所得税(万)', '净利润(万)',
    '期末残值回收(万)', '净现金流(万)', '累计现金流(万)', '折现现金流(万)', '累计折现(万)',
  ];
  const pnlRows = result.yearlyRows.map((r) => [
    r.label, r.rampPct, r.effectiveUtilPct, r.annualOutputUnits, r.effectiveUnitPriceRmb,
    r.netRevenueWan, r.itPowerCostWan, r.coolingPowerCostWan, r.totalOpexWan, r.ebitdaWan,
    r.depreciationWan, r.depTaxShieldWan, r.interestWan, r.taxWan, r.netProfitWan,
    r.terminalRecoveryWan, r.netCashFlowWan, r.cumulativeCashFlowWan, r.discountedCashFlowWan, r.cumulativeDiscountedWan,
  ]);
  const wsPnl = XLSX.utils.aoa_to_sheet([pnlHeaders, ...pnlRows]);
  wsPnl['!cols'] = pnlHeaders.map((_, i) => ({ wch: i === 0 ? 18 : 13 }));
  XLSX.utils.book_append_sheet(wb, wsPnl, '年度损益与现金流');

  // Sheet 3: Depreciation & OPEX
  const depRows: (string | number)[][] = [
    ['年度', 'GPU算力折旧(万)', '网络存储配套折旧(万)', '软件摊销(万)', '合计折旧(万)', '综合折旧率(%)', 'GPU期末净值(万)', '配套期末净值(万)', '软件期末净值(万)', '总账面净值(万)'],
    ...result.depreciationSchedule.map((d) => [
      `第 ${d.year} 年`, d.gpuDepWan, d.infraDepWan, d.softwareDepWan, d.totalDepWan,
      d.effectiveDepRatePct, d.gpuBookEndWan, d.infraBookEndWan, d.softwareBookEndWan, d.totalBookEndWan,
    ]),
  ];
  const wsDep = XLSX.utils.aoa_to_sheet(depRows);
  wsDep['!cols'] = depRows[0].map(() => ({ wch: 16 }));
  XLSX.utils.book_append_sheet(wb, wsDep, '分类折旧明细');

  // Sheet 4: Sensitivity Matrix
  const sensHeader = ['利用率 \\ 单价系数', ...result.sensitivityMults.map((m) => `${Math.round(m * 100)}%`)];
  const sensRows = result.sensitivityUtils.map((u) => [
    `${u}%`,
    ...result.sensitivityMults.map((m) => {
      const cell = result.sensitivityMatrix.find((c) => c.utilizationPct === u && c.priceMult === m);
      return cell ? `ROI ${cell.annualizedRoiPct}% (${cell.paybackMonths ? `${cell.paybackMonths}月` : '未回本'})` : '-';
    }),
  ]);
  const wsSens = XLSX.utils.aoa_to_sheet([sensHeader, ...sensRows]);
  wsSens['!cols'] = sensHeader.map((_, i) => ({ wch: i === 0 ? 18 : 22 }));
  XLSX.utils.book_append_sheet(wb, wsSens, '敏感性分析矩阵');

  const safeName = solution.input.name.replace(/[<>:"/\\|?*\s]+/g, '_').slice(0, 60) || 'token_factory';
  const fileName = `${safeName}_Token工厂ROI测算.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}
