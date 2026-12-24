import type { AiSettingsState, TokenRelayConfig } from '../types';
import { isProviderConfigured, sendLlmRequest } from './aiAdvisor';

export interface TokenPricePreset {
  id: string;
  label: string;
  officialInputPricePerM: number;
  officialOutputPricePerM: number;
  officialCachePricePerM: number;
  relayInputPricePerM: number;
  relayOutputPricePerM: number;
  relayCachePricePerM: number;
  upstreamInputCostPerM: number;
  upstreamOutputCostPerM: number;
  upstreamCacheCostPerM: number;
}

export const TOKEN_PRICE_PRESETS: TokenPricePreset[] = [
  {
    id: 'deepseek_v41',
    label: 'DeepSeek-V4.1 / V3 级开源主力',
    officialInputPricePerM: 2.0,
    officialOutputPricePerM: 8.0,
    officialCachePricePerM: 0.4,
    relayInputPricePerM: 1.6,
    relayOutputPricePerM: 6.4,
    relayCachePricePerM: 0.32,
    upstreamInputCostPerM: 1.1,
    upstreamOutputCostPerM: 4.4,
    upstreamCacheCostPerM: 0.22,
  },
  {
    id: 'qwen_glm_flagship',
    label: 'Qwen4 / GLM-5 级企业旗舰',
    officialInputPricePerM: 4.0,
    officialOutputPricePerM: 12.0,
    officialCachePricePerM: 0.8,
    relayInputPricePerM: 3.2,
    relayOutputPricePerM: 9.6,
    relayCachePricePerM: 0.64,
    upstreamInputCostPerM: 2.2,
    upstreamOutputCostPerM: 6.6,
    upstreamCacheCostPerM: 0.44,
  },
  {
    id: 'claude_gpt_flagship',
    label: 'Claude / GPT 海外闭源旗舰',
    officialInputPricePerM: 21.0,
    officialOutputPricePerM: 105.0,
    officialCachePricePerM: 2.1,
    relayInputPricePerM: 15.0,
    relayOutputPricePerM: 75.0,
    relayCachePricePerM: 1.5,
    upstreamInputCostPerM: 10.5,
    upstreamOutputCostPerM: 52.5,
    upstreamCacheCostPerM: 1.05,
  },
];

export interface LocalCapexPreset {
  id: string;
  label: string;
  localCapexWan: number;
  localDepreciationYears: number;
  localAnnualPowerWan: number;
  localAnnualOpsWan: number;
  note: string;
}

export const LOCAL_CAPEX_PRESETS: LocalCapexPreset[] = [
  {
    id: 'workstation_single',
    label: '单机工作站 (~20万)',
    localCapexWan: 20,
    localDepreciationYears: 3,
    localAnnualPowerWan: 0.6,
    localAnnualOpsWan: 1.2,
    note: '适合 30–100 人团队轻量私有化（如单/双卡工作站）',
  },
  {
    id: 'server_8gpu',
    label: '单台8卡企业机 (~80万)',
    localCapexWan: 80,
    localDepreciationYears: 3,
    localAnnualPowerWan: 4.5,
    localAnnualOpsWan: 6,
    note: '适合中小规模高并发主力开源模型',
  },
  {
    id: 'cluster_multi',
    label: '多机智算集群 (~300万)',
    localCapexWan: 300,
    localDepreciationYears: 4,
    localAnnualPowerWan: 18,
    localAnnualOpsWan: 24,
    note: '适合满载千亿 MoE / 集团级 Token 工厂',
  },
];

/** Modern Chinese LLM tokenizers (DeepSeek / Qwen / GLM / GPT o200k) average ~0.7 tokens per Chinese character. */
export const TOKENS_PER_CHINESE_CHAR = 0.7;

export const DEFAULT_TOKEN_RELAY_CONFIG: TokenRelayConfig = {
  enableChatScene: true,
  chatDau: 200,
  chatTurnsPerUserPerDay: 15,
  chatAvgInputTokens: 3000,
  chatAvgOutputTokens: 600,
  chatWorkDaysPerMonth: 22,
  enableAgentScene: true,
  agentUsers: 30,
  agentCallsPerDay: 40,
  agentAvgInputTokens: 12000,
  agentAvgOutputTokens: 1200,
  agentMultiStepMultiplier: 2,
  agentWorkDaysPerMonth: 22,
  enableDocScene: false,
  docCountPerMonth: 5000,
  docAvgCharsInput: 4000,
  docAvgCharsOutput: 500,
  enableDirectScene: false,
  directMonthlyInputM: 500,
  directMonthlyOutputM: 150,
  promptCacheHitPct: 40,
  peakToAvgRatio: 3.0,
  pricePresetLabel: TOKEN_PRICE_PRESETS[0].label,
  officialInputPricePerM: TOKEN_PRICE_PRESETS[0].officialInputPricePerM,
  officialOutputPricePerM: TOKEN_PRICE_PRESETS[0].officialOutputPricePerM,
  officialCachePricePerM: TOKEN_PRICE_PRESETS[0].officialCachePricePerM,
  relayInputPricePerM: TOKEN_PRICE_PRESETS[0].relayInputPricePerM,
  relayOutputPricePerM: TOKEN_PRICE_PRESETS[0].relayOutputPricePerM,
  relayCachePricePerM: TOKEN_PRICE_PRESETS[0].relayCachePricePerM,
  showInternalMargin: false,
  upstreamInputCostPerM: TOKEN_PRICE_PRESETS[0].upstreamInputCostPerM,
  upstreamOutputCostPerM: TOKEN_PRICE_PRESETS[0].upstreamOutputCostPerM,
  upstreamCacheCostPerM: TOKEN_PRICE_PRESETS[0].upstreamCacheCostPerM,
  localCapexWan: null,
  localDepreciationYears: 3,
  localAnnualPowerWan: 6,
  localAnnualOpsWan: 12,
  complianceLevel: 'sensitive_maskable',
  trafficPattern: 'workday',
  modelNeed: 'need_closed_flagship',
  opsCapability: 'basic_it',
  launchUrgency: 'immediate',
};

export interface SceneTokenBreakdown {
  id: 'chat' | 'agent' | 'doc' | 'direct';
  label: string;
  enabled: boolean;
  inputM: number;
  outputM: number;
  totalM: number;
}

export interface CumulativePoint {
  month: number;
  officialCumWan: number;
  relayCumWan: number;
  localCumWan: number | null;
}

export interface DecisionFactor {
  dimension: string;
  winner: 'relay' | 'local' | 'hybrid';
  reason: string;
  relayPts: number;
  localPts: number;
}

export interface CurveInsights {
  headline: string;
  bullets: string[];
  summaryVerdict: string;
  tone: 'local' | 'relay' | 'hybrid';
}

export interface TokenRelayResult {
  scenes: SceneTokenBreakdown[];
  totalMonthlyInputM: number;
  totalMonthlyOutputM: number;
  totalMonthlyTokensM: number;
  totalMonthlyBillion: number;
  cachedInputM: number;
  uncachedInputM: number;
  cacheSavingsVsNoCacheRmb: number;
  relayCacheSavingsRmb: number;
  avgTokensPerSec: number;
  peakTokensPerSec: number;
  estPeakConcurrency: number;
  // Client financial comparison
  officialMonthlyRmb: number;
  officialAnnualWan: number;
  blendedOfficialPricePerM: number;
  relayMonthlyRmb: number;
  relayAnnualWan: number;
  clientRelaySavingsRmb: number;
  clientRelaySavingsPct: number;
  blendedRelayPricePerM: number;
  // Seller internal margin (only displayed when showInternalMargin = true)
  upstreamMonthlyRmb: number;
  sellerMonthlyGrossProfitRmb: number;
  sellerGrossMarginPct: number;
  sellerAnnualArrWan: number;
  // Local on-premise comparison (strictly gated on localCapexWan > 0)
  hasLocalPricing: boolean;
  localCapexWan: number;
  localMonthlyAmortizedRmb: number;
  localAnnualAmortizedWan: number;
  localMonthlyOpexOnlyRmb: number;
  localAmortizedUnitPricePerM: number | null;
  paybackMonthsVsRelay: number | null;
  paybackMonthsVsOfficial: number | null;
  breakevenMonthlyTokensBillion: number | null;
  opexFloorTokensBillion: number | null;
  horizonMonths: number;
  curve36m: CumulativePoint[];
  curveHorizon: CumulativePoint[];
  horizonSavingsLocalVsRelayWan: number | null;
  horizonSavingsLocalVsOfficialWan: number | null;
  curveInsights: CurveInsights;
  // 6-dimension decision engine
  relayScore: number;
  localScore: number;
  verdict: 'relay' | 'local' | 'hybrid';
  verdictTitle: string;
  verdictSummary: string;
  factors: DecisionFactor[];
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
const r1 = (n: number): number => Math.round(n * 10) / 10;

export function calculateTokenRelayEconomics(config: TokenRelayConfig): TokenRelayResult {
  const chatInM = config.enableChatScene
    ? (config.chatDau * config.chatTurnsPerUserPerDay * config.chatWorkDaysPerMonth * config.chatAvgInputTokens) / 1e6
    : 0;
  const chatOutM = config.enableChatScene
    ? (config.chatDau * config.chatTurnsPerUserPerDay * config.chatWorkDaysPerMonth * config.chatAvgOutputTokens) / 1e6
    : 0;

  const agentInM = config.enableAgentScene
    ? (config.agentUsers *
        config.agentCallsPerDay *
        config.agentWorkDaysPerMonth *
        config.agentMultiStepMultiplier *
        config.agentAvgInputTokens) /
      1e6
    : 0;
  const agentOutM = config.enableAgentScene
    ? (config.agentUsers *
        config.agentCallsPerDay *
        config.agentWorkDaysPerMonth *
        config.agentMultiStepMultiplier *
        config.agentAvgOutputTokens) /
      1e6
    : 0;

  const docInM = config.enableDocScene
    ? (config.docCountPerMonth * config.docAvgCharsInput * TOKENS_PER_CHINESE_CHAR) / 1e6
    : 0;
  const docOutM = config.enableDocScene
    ? (config.docCountPerMonth * config.docAvgCharsOutput * TOKENS_PER_CHINESE_CHAR) / 1e6
    : 0;

  const directInM = config.enableDirectScene ? Math.max(0, config.directMonthlyInputM) : 0;
  const directOutM = config.enableDirectScene ? Math.max(0, config.directMonthlyOutputM) : 0;

  const scenes: SceneTokenBreakdown[] = [
    { id: 'chat', label: '对话 / 客服 / RAG', enabled: config.enableChatScene, inputM: r1(chatInM), outputM: r1(chatOutM), totalM: r1(chatInM + chatOutM) },
    { id: 'agent', label: '编程 Copilot / Agent', enabled: config.enableAgentScene, inputM: r1(agentInM), outputM: r1(agentOutM), totalM: r1(agentInM + agentOutM) },
    { id: 'doc', label: '文档摘要 / 批处理', enabled: config.enableDocScene, inputM: r1(docInM), outputM: r1(docOutM), totalM: r1(docInM + docOutM) },
    { id: 'direct', label: '直接录入月账单', enabled: config.enableDirectScene, inputM: r1(directInM), outputM: r1(directOutM), totalM: r1(directInM + directOutM) },
  ];

  const totalMonthlyInputM = r2(chatInM + agentInM + docInM + directInM);
  const totalMonthlyOutputM = r2(chatOutM + agentOutM + docOutM + directOutM);
  const totalMonthlyTokensM = r2(totalMonthlyInputM + totalMonthlyOutputM);
  const totalMonthlyBillion = r2(totalMonthlyTokensM / 100);

  const hitRatio = Math.max(0, Math.min(0.85, config.promptCacheHitPct / 100));
  const cachedInputM = r2(totalMonthlyInputM * hitRatio);
  const uncachedInputM = r2(totalMonthlyInputM - cachedInputM);

  // Dynamic effective business seconds respecting workdays & traffic pattern
  const enabledDays = [
    config.enableChatScene ? config.chatWorkDaysPerMonth : 0,
    config.enableAgentScene ? config.agentWorkDaysPerMonth : 0,
    config.enableDirectScene ? 22 : 0,
  ].filter((d) => d > 0);
  const effectiveWorkDays =
    config.trafficPattern === 'steady'
      ? 30
      : enabledDays.length > 0
      ? Math.max(...enabledDays)
      : 22;
  const effectiveHoursPerDay =
    config.trafficPattern === 'steady' ? 16 : config.trafficPattern === 'bursty' ? 8 : 10;
  const activeSecondsPerMonth = effectiveWorkDays * effectiveHoursPerDay * 3600;
  const avgTokensPerSec = Math.round((totalMonthlyTokensM * 1e6) / Math.max(1, activeSecondsPerMonth));
  const peakTokensPerSec = Math.round(avgTokensPerSec * config.peakToAvgRatio);
  const estPeakConcurrency =
    totalMonthlyTokensM <= 0 ? 0 : Math.max(1, Math.round(peakTokensPerSec / 35));

  // Client spending (RMB / month)
  const officialNoCacheMonthlyRmb =
    totalMonthlyInputM * config.officialInputPricePerM + totalMonthlyOutputM * config.officialOutputPricePerM;
  const officialMonthlyExact =
    uncachedInputM * config.officialInputPricePerM +
    cachedInputM * config.officialCachePricePerM +
    totalMonthlyOutputM * config.officialOutputPricePerM;
  const officialMonthlyRmb = Math.round(officialMonthlyExact);

  const relayNoCacheMonthlyRmb =
    totalMonthlyInputM * config.relayInputPricePerM + totalMonthlyOutputM * config.relayOutputPricePerM;
  const relayMonthlyExact =
    uncachedInputM * config.relayInputPricePerM +
    cachedInputM * config.relayCachePricePerM +
    totalMonthlyOutputM * config.relayOutputPricePerM;
  const relayMonthlyRmb = Math.round(relayMonthlyExact);

  const cacheSavingsVsNoCacheRmb = Math.max(0, Math.round(officialNoCacheMonthlyRmb - officialMonthlyExact));
  const relayCacheSavingsRmb = Math.max(0, Math.round(relayNoCacheMonthlyRmb - relayMonthlyExact));

  const clientRelaySavingsRmb = Math.round(officialMonthlyRmb - relayMonthlyRmb);
  const clientRelaySavingsPct =
    officialMonthlyRmb > 0 ? r1((clientRelaySavingsRmb / officialMonthlyRmb) * 100) : 0;
  const blendedOfficialPricePerM = totalMonthlyTokensM > 0 ? r2(officialMonthlyExact / totalMonthlyTokensM) : 0;
  const blendedRelayPricePerM = totalMonthlyTokensM > 0 ? r2(relayMonthlyExact / totalMonthlyTokensM) : 0;

  // Seller internal margin
  const upstreamMonthlyRmb = Math.round(
    uncachedInputM * config.upstreamInputCostPerM +
      cachedInputM * config.upstreamCacheCostPerM +
      totalMonthlyOutputM * config.upstreamOutputCostPerM
  );
  const sellerMonthlyGrossProfitRmb = Math.round(relayMonthlyRmb - upstreamMonthlyRmb);
  const sellerGrossMarginPct =
    relayMonthlyRmb > 0 ? r1((sellerMonthlyGrossProfitRmb / relayMonthlyRmb) * 100) : 0;
  const sellerAnnualArrWan = r2((relayMonthlyRmb * 12) / 10000);

  // Local On-Premise Deployment
  const hasLocalPricing =
    config.localCapexWan !== null && Number.isFinite(config.localCapexWan) && config.localCapexWan > 0;
  const capexWan = hasLocalPricing ? config.localCapexWan! : 0;
  const depYears = Math.max(1, config.localDepreciationYears || 3);
  const depMonths = depYears * 12;
  const horizonMonths = Math.max(36, depMonths);

  const localMonthlyOpexExact = hasLocalPricing
    ? ((config.localAnnualPowerWan + config.localAnnualOpsWan) / 12) * 10000
    : 0;
  const localMonthlyOpexOnlyRmb = Math.round(localMonthlyOpexExact);

  const localMonthlyAmortExact = hasLocalPricing
    ? ((capexWan / depYears + config.localAnnualPowerWan + config.localAnnualOpsWan) / 12) * 10000
    : 0;
  const localMonthlyAmortizedRmb = Math.round(localMonthlyAmortExact);

  const localAmortizedUnitPricePerM =
    hasLocalPricing && totalMonthlyTokensM > 0 ? r2(localMonthlyAmortExact / totalMonthlyTokensM) : null;

  const monthlyDiffVsRelay = relayMonthlyExact - localMonthlyOpexExact;
  const paybackExactVsRelay =
    hasLocalPricing && monthlyDiffVsRelay > 0 ? (capexWan * 10000) / monthlyDiffVsRelay : null;
  const paybackMonthsVsRelay = paybackExactVsRelay !== null ? r1(paybackExactVsRelay) : null;

  const monthlyDiffVsOfficial = officialMonthlyExact - localMonthlyOpexExact;
  const paybackExactVsOfficial =
    hasLocalPricing && monthlyDiffVsOfficial > 0 ? (capexWan * 10000) / monthlyDiffVsOfficial : null;
  const paybackMonthsVsOfficial = paybackExactVsOfficial !== null ? r1(paybackExactVsOfficial) : null;

  const blendedRelayExact = totalMonthlyTokensM > 0 ? relayMonthlyExact / totalMonthlyTokensM : 0;
  const breakevenMonthlyTokensBillion =
    hasLocalPricing && blendedRelayExact > 0
      ? r2(localMonthlyAmortExact / blendedRelayExact / 100)
      : null;
  const opexFloorTokensBillion =
    hasLocalPricing && blendedRelayExact > 0
      ? r2(localMonthlyOpexExact / blendedRelayExact / 100)
      : null;

  const buildCurve = (monthsList: number[]): CumulativePoint[] =>
    monthsList.map((m) => ({
      month: m,
      officialCumWan: r2((officialMonthlyRmb * m) / 10000),
      relayCumWan: r2((relayMonthlyRmb * m) / 10000),
      localCumWan: hasLocalPricing ? r2(capexWan + (localMonthlyOpexOnlyRmb * m) / 10000) : null,
    }));

  const curve36m = buildCurve([0, 3, 6, 9, 12, 18, 24, 30, 36]);
  const horizonSteps =
    horizonMonths >= 60
      ? Array.from(new Set([0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, horizonMonths])).sort((a, b) => a - b)
      : horizonMonths >= 48
      ? Array.from(new Set([0, 6, 12, 18, 24, 30, 36, 42, 48, horizonMonths])).sort((a, b) => a - b)
      : [0, 3, 6, 9, 12, 18, 24, 30, 36];
  const curveHorizon = buildCurve(horizonSteps);

  const officialAtHorizonWan = r2((officialMonthlyRmb * horizonMonths) / 10000);
  const relayAtHorizonWan = r2((relayMonthlyRmb * horizonMonths) / 10000);
  const localAtHorizonWan = hasLocalPricing
    ? r2(capexWan + (localMonthlyOpexOnlyRmb * horizonMonths) / 10000)
    : null;
  const horizonSavingsLocalVsRelayWan =
    localAtHorizonWan !== null ? r2(relayAtHorizonWan - localAtHorizonWan) : null;
  const horizonSavingsLocalVsOfficialWan =
    localAtHorizonWan !== null ? r2(officialAtHorizonWan - localAtHorizonWan) : null;

  // Dynamic Curve Interpretation Panel Data
  const curveBullets: string[] = [];
  let curveHeadline = '';
  let curveSummaryVerdict = '';
  let curveTone: CurveInsights['tone'] = 'relay';

  curveBullets.push(
    `斜率（月持续支出）：官方直连 ¥${(officialMonthlyRmb / 10000).toFixed(2)}万/月（均价 ¥${blendedOfficialPricePerM}/M），我方中转 ¥${(relayMonthlyRmb / 10000).toFixed(2)}万/月（均价 ¥${blendedRelayPricePerM}/M）${
      hasLocalPricing
        ? `；本地部署起点为一次性硬件投入 ¥${capexWan}万，之后每期仅新增固定电费+运维 ¥${(localMonthlyOpexOnlyRmb / 10000).toFixed(2)}万/月。`
        : '；填入左侧本地投入后将显示本地起点与斜率。'
    }`
  );

  if (hasLocalPricing) {
    if (paybackMonthsVsRelay !== null && paybackMonthsVsRelay <= depMonths) {
      const fastThreshold = Math.min(24, depMonths * 0.67);
      curveHeadline = `第 ${paybackMonthsVsRelay} 个月实现相对中转回本（${depYears} 年折旧期内净省 ¥${horizonSavingsLocalVsRelayWan} 万）`;
      curveTone =
        paybackMonthsVsRelay <= 12 || paybackMonthsVsRelay <= fastThreshold
          ? 'local'
          : 'hybrid';
      curveBullets.push(
        `回本交叉点：相对官方直连于第 ${paybackMonthsVsOfficial ?? '-'} 个月交叉回本；相对我方中转于第 ${paybackMonthsVsRelay} 个月交叉回本（早于 ${depMonths} 个月折旧期末）。`
      );
      curveBullets.push(
        `${horizonMonths} 个月累计账单：官方 ¥${officialAtHorizonWan}万 vs 中转 ¥${relayAtHorizonWan}万 vs 本地 ¥${localAtHorizonWan}万；本地折合综合单价 ¥${localAmortizedUnitPricePerM ?? '-'}/M。`
      );
      curveSummaryVerdict =
        paybackMonthsVsRelay <= 18
          ? `交叉点落在前 18 个月内，紫线很快下穿绿线，长期来看本地化部署具有显著成本优势。`
          : `紫线虽在折旧期内（${depMonths} 个月）下穿绿线，但前期资金占用较高，建议业务用量稳定后再推进买卡。`;
    } else if (paybackMonthsVsRelay !== null) {
      curveHeadline = `相对中转需 ${paybackMonthsVsRelay} 个月回本（晚于 ${depMonths} 个月折旧期），当前阶段买中转更划算`;
      curveTone = 'relay';
      curveBullets.push(
        `回本交叉点：相对官方直连 ${paybackMonthsVsOfficial !== null ? `需 ${paybackMonthsVsOfficial} 个月` : '暂不交叉'}，相对我方中转需 ${paybackMonthsVsRelay} 个月（超出 ${depMonths} 个月折旧期）。`
      );
      curveBullets.push(
        `${horizonMonths} 个月累计账单：本地仍比中转多花 ¥${Math.abs(horizonSavingsLocalVsRelayWan ?? 0)}万（折旧盈亏点需达 ${breakevenMonthlyTokensBillion ?? '-'} 亿/月，当前仅 ${totalMonthlyBillion} 亿/月）。`
      );
      curveSummaryVerdict = `虽然月度中转账单高于本地月运维（门槛 ${opexFloorTokensBillion ?? '-'} 亿/月），但节省差额难以在 ${depYears} 年折旧期内收回 ¥${capexWan}万硬件本金。`;
    } else {
      curveHeadline = `月度中转账单（¥${relayMonthlyRmb.toLocaleString()}）低于本地月固定电费+运维（¥${localMonthlyOpexOnlyRmb.toLocaleString()}），永不交叉`;
      curveTone = 'relay';
      curveBullets.push(
        `斜率对比：紫线斜率（¥${(localMonthlyOpexOnlyRmb / 10000).toFixed(2)}万/月）比绿线（¥${(relayMonthlyRmb / 10000).toFixed(2)}万/月）更陡，两条线随时间只会越拉越开，无法回本。`
      );
      curveBullets.push(
        `启动临界参考：月用量至少需突破 ${opexFloorTokensBillion ?? '-'} 亿/月才能覆盖本地月运维电费；需达到 ${breakevenMonthlyTokensBillion ?? '-'} 亿/月才可在 ${depYears} 年折旧期内打平。`
      );
      curveSummaryVerdict = `建议优先购买中转 Token（或核查是否高估了小规模集群的年电费/运维成本，如单机工作站可点左侧一键预设）。`;
    }
  } else {
    const official36 = r2((officialMonthlyRmb * 36) / 10000);
    const relay36 = r2((relayMonthlyRmb * 36) / 10000);
    curveHeadline = `36 个月累计：中转比官方直连累计节省 ¥${r2(official36 - relay36)} 万（降幅 ${clientRelaySavingsPct}%）`;
    curveTone = 'relay';
    curveBullets.push(
      `暂未绘制本地部署曲线：请在左侧「本地私有化对比投入」中填入 CAPEX 或点击一键预设（如单机工作站 ¥20万 / 单台8卡机 ¥80万），即可实时标出两条交叉回本点。`
    );
    curveSummaryVerdict = `绿线始终位于灰线下方，${clientRelaySavingsPct}% 折扣随用量线性放大。`;
  }

  const curveInsights: CurveInsights = {
    headline: curveHeadline,
    bullets: curveBullets,
    summaryVerdict: curveSummaryVerdict,
    tone: curveTone,
  };

  // -------------------------------------------------------
  // Balanced Symmetric 6-Dimension Decision Engine
  // -------------------------------------------------------
  let relayScore = 0;
  let localScore = 0;
  const factors: DecisionFactor[] = [];

  // 1. Data compliance (hard guardrail on strict_airgap; gentle tie/edge otherwise)
  if (config.complianceLevel === 'strict_airgap') {
    localScore += 40;
    factors.push({
      dimension: '数据合规与隐私',
      winner: 'local',
      relayPts: 0,
      localPts: 40,
      reason: '涉密/严禁出网场景必须本地私有化隔离部署，不可依赖公网中转。',
    });
  } else if (config.complianceLevel === 'sensitive_maskable') {
    relayScore += 10;
    localScore += 10;
    factors.push({
      dimension: '数据合规与隐私',
      winner: 'hybrid',
      relayPts: 10,
      localPts: 10,
      reason: '敏感数据脱敏后可走企业中转，核心涉密库建议本地部署。',
    });
  } else {
    relayScore += 15;
    factors.push({
      dimension: '数据合规与隐私',
      winner: 'relay',
      relayPts: 15,
      localPts: 0,
      reason: '一般商业数据无出网硬限制，接入中转 API 更轻快，但不排斥算账划算时本地化。',
    });
  }

  // 2. Financial breakeven & Token volume scaling (primary commercial driver!)
  if (hasLocalPricing) {
    const ultraFastCutoff = 6;
    const fastCutoff = 12;
    const goodCutoff = Math.min(24, depMonths * 0.67);
    if (paybackExactVsRelay !== null && paybackExactVsRelay <= ultraFastCutoff) {
      localScore += 60;
      factors.push({
        dimension: '财务回本周期',
        winner: 'local',
        relayPts: 0,
        localPts: 60,
        reason: `超大用量极速回本：仅需约 ${paybackMonthsVsRelay} 个月即可收回硬件成本，折旧期内净省 ¥${horizonSavingsLocalVsRelayWan} 万，强烈建议转本地化。`,
      });
    } else if (paybackExactVsRelay !== null && paybackExactVsRelay <= fastCutoff) {
      localScore += 45;
      factors.push({
        dimension: '财务回本周期',
        winner: 'local',
        relayPts: 0,
        localPts: 45,
        reason: `高用量快速回本：约 ${paybackMonthsVsRelay} 个月即可相对中转收回硬件成本，折旧期内净省 ¥${horizonSavingsLocalVsRelayWan} 万。`,
      });
    } else if (paybackExactVsRelay !== null && paybackExactVsRelay <= goodCutoff) {
      localScore += 32;
      factors.push({
        dimension: '财务回本周期',
        winner: 'local',
        relayPts: 0,
        localPts: 32,
        reason: `约 ${paybackMonthsVsRelay} 个月回本（显著早于 ${depMonths} 个月折旧期），${horizonMonths} 个月累计省 ¥${horizonSavingsLocalVsRelayWan} 万。`,
      });
    } else if (paybackExactVsRelay !== null && paybackExactVsRelay <= depMonths) {
      localScore += 14;
      relayScore += 14;
      factors.push({
        dimension: '财务回本周期',
        winner: 'hybrid',
        relayPts: 14,
        localPts: 14,
        reason: `回本约 ${paybackMonthsVsRelay} 个月（位于 ${depMonths} 个月折旧期临界区间），建议先中转跑稳再分批采购。`,
      });
    } else if (paybackExactVsRelay !== null) {
      relayScore += 28;
      factors.push({
        dimension: '财务回本周期',
        winner: 'relay',
        relayPts: 28,
        localPts: 0,
        reason: `回本需 ${paybackMonthsVsRelay} 个月（超出 ${depMonths} 个月折旧期），当前 ${totalMonthlyBillion} 亿/月低于折旧盈亏点（${breakevenMonthlyTokensBillion ?? '-'} 亿/月）。`,
      });
    } else {
      relayScore += 30;
      factors.push({
        dimension: '财务回本周期',
        winner: 'relay',
        relayPts: 30,
        localPts: 0,
        reason: `当前月账单低于本地月固定电费运维（需 ≥ ${opexFloorTokensBillion ?? '-'} 亿/月才能覆盖月度固定开销），强烈建议买中转。`,
      });
    }
  } else {
    factors.push({
      dimension: '财务回本周期',
      winner: 'hybrid',
      relayPts: 0,
      localPts: 0,
      reason: '尚未填入本地投入，本维度暂不计分；填报后将按折旧期严格计算回本与临界点。',
    });
  }

  // 3. Traffic pattern (symmetric ±15)
  if (config.trafficPattern === 'bursty') {
    relayScore += 15;
    factors.push({
      dimension: '流量峰谷特征',
      winner: 'relay',
      relayPts: 15,
      localPts: 0,
      reason: '强突发潮汐流量若买满本地卡将长期闲置，按量中转弹性最佳。',
    });
  } else if (config.trafficPattern === 'steady') {
    localScore += 15;
    factors.push({
      dimension: '流量峰谷特征',
      winner: 'local',
      relayPts: 0,
      localPts: 15,
      reason: '7×16h+ 平稳满载流量能最大化摊薄本地硬件折旧与单位 Token 成本。',
    });
  } else {
    relayScore += 7;
    localScore += 7;
    factors.push({
      dimension: '流量峰谷特征',
      winner: 'hybrid',
      relayPts: 7,
      localPts: 7,
      reason: '工作日白天集中型可基线跑本地、高峰溢出走中转 Token 削峰填谷。',
    });
  }

  // 4. Model flexibility (symmetric ±15)
  if (config.modelNeed === 'need_closed_flagship') {
    relayScore += 15;
    factors.push({
      dimension: '模型选型需求',
      winner: 'relay',
      relayPts: 15,
      localPts: 0,
      reason: '需要随时调用最新闭源旗舰（Claude/GPT/Gemini）必须依托中转聚合平台。',
    });
  } else {
    localScore += 15;
    factors.push({
      dimension: '模型选型需求',
      winner: 'local',
      relayPts: 0,
      localPts: 15,
      reason: '开源主力模型即可满足业务，本地权重完全可控且无供应商停服/调价风险。',
    });
  }

  // 5. IT/GPU Ops capability (symmetric ±15)
  if (config.opsCapability === 'no_gpu_ops') {
    relayScore += 15;
    factors.push({
      dimension: 'IT 运维能力',
      winner: 'relay',
      relayPts: 15,
      localPts: 0,
      reason: '无专职 GPU 运维团队，本地化易遇到显存/驱动/升级维护痛点，优先买中转。',
    });
  } else if (config.opsCapability === 'pro_ai_team') {
    localScore += 15;
    factors.push({
      dimension: 'IT 运维能力',
      winner: 'local',
      relayPts: 0,
      localPts: 15,
      reason: '具备专业 AI 平台团队，可充分释放本地推理调度与量化优化红利。',
    });
  } else {
    relayScore += 7;
    localScore += 7;
    factors.push({
      dimension: 'IT 运维能力',
      winner: 'hybrid',
      relayPts: 7,
      localPts: 7,
      reason: '基础 IT 团队适合轻量化一体机或先走零运维中转服务。',
    });
  }

  // 6. Launch urgency (symmetric ±10)
  if (config.launchUrgency === 'immediate') {
    relayScore += 10;
    factors.push({
      dimension: '上线交付周期',
      winner: 'relay',
      relayPts: 10,
      localPts: 0,
      reason: '本周立即上线只能先接入中转 API，边跑业务边积累真实 Token 账单。',
    });
  } else {
    localScore += 10;
    factors.push({
      dimension: '上线交付周期',
      winner: 'local',
      relayPts: 0,
      localPts: 10,
      reason: '允许 1–2 个月硬件采购与机房上架周期，可从容规划私有化集群。',
    });
  }

  const maxScore = Math.max(1, relayScore + localScore);
  const normRelay = Math.round((relayScore / maxScore) * 100);
  const normLocal = 100 - normRelay;

  let verdict: 'relay' | 'local' | 'hybrid';
  let verdictTitle: string;
  let verdictSummary: string;

  if (config.complianceLevel === 'strict_airgap' && config.modelNeed === 'need_closed_flagship') {
    verdict = 'hybrid';
    verdictTitle = '推荐混合架构：涉密业务本地部署 + 非涉密旗舰走中转';
    verdictSummary =
      '受「涉密禁出网 + 闭源旗舰」硬约束强制降级为混合架构（本地分项得分虽占优，但需通过脱敏/边界网关隔离调用外部旗舰）。';
    const modelFactor = factors.find((f) => f.dimension === '模型选型需求');
    if (modelFactor) {
      modelFactor.winner = 'hybrid';
      modelFactor.reason = '涉密硬红线下需与外部旗舰解耦，建议仅非涉密场景走中转或替换为开源模型。';
    }
  } else if (config.complianceLevel === 'strict_airgap' || normLocal >= 60) {
    verdict = 'local';
    verdictTitle = '强烈推荐：本地私有化部署';
    verdictSummary =
      config.complianceLevel === 'strict_airgap'
        ? '数据合规为硬红线，建议直接推进私有化集群或算力一体机落地，并附带专业运维方案。'
        : hasLocalPricing && paybackMonthsVsRelay !== null
        ? `当前用量下相对中转仅需约 ${paybackMonthsVsRelay} 个月回本，长期持有成本显著低于按量购买 Token。`
        : '业务特征与运维条件高度匹配本地化部署，建议填入本地投入验证回本交叉点。';
  } else if (normRelay >= 60) {
    verdict = 'relay';
    verdictTitle = '强烈推荐：购买中转 Token（按量/包月）';
    verdictSummary =
      '当前阶段购买中转 Token 综合成本更低、上线更快且零运维风险。建议先签约 3–6 个月中转套餐，待月用量逼近临界点再引导升级本地部署。';
  } else {
    verdict = 'hybrid';
    verdictTitle = '推荐混合架构：基线跑本地 + 潮汐/旗舰走中转 Token';
    verdictSummary =
      '客户兼具本地化性价比诉求与弹性/闭源模型需求。最稳妥的落地方案是「核心开源基线本地跑 + 高峰或闭源旗舰走中转」。';
  }

  return {
    scenes,
    totalMonthlyInputM,
    totalMonthlyOutputM,
    totalMonthlyTokensM,
    totalMonthlyBillion,
    cachedInputM,
    uncachedInputM,
    cacheSavingsVsNoCacheRmb,
    relayCacheSavingsRmb,
    avgTokensPerSec,
    peakTokensPerSec,
    estPeakConcurrency,
    officialMonthlyRmb,
    officialAnnualWan: r2((officialMonthlyRmb * 12) / 10000),
    blendedOfficialPricePerM,
    relayMonthlyRmb,
    relayAnnualWan: r2((relayMonthlyRmb * 12) / 10000),
    clientRelaySavingsRmb,
    clientRelaySavingsPct,
    blendedRelayPricePerM,
    upstreamMonthlyRmb,
    sellerMonthlyGrossProfitRmb,
    sellerGrossMarginPct,
    sellerAnnualArrWan,
    hasLocalPricing,
    localCapexWan: capexWan,
    localMonthlyAmortizedRmb,
    localAnnualAmortizedWan: r2((localMonthlyAmortizedRmb * 12) / 10000),
    localMonthlyOpexOnlyRmb,
    localAmortizedUnitPricePerM,
    paybackMonthsVsRelay,
    paybackMonthsVsOfficial,
    breakevenMonthlyTokensBillion,
    opexFloorTokensBillion,
    horizonMonths,
    curve36m,
    curveHorizon,
    horizonSavingsLocalVsRelayWan,
    horizonSavingsLocalVsOfficialWan,
    curveInsights,
    relayScore: normRelay,
    localScore: normLocal,
    verdict,
    verdictTitle,
    verdictSummary,
    factors,
  };
}

export async function analyzeTokenRelayWithAi(
  config: TokenRelayConfig,
  result: TokenRelayResult,
  aiSettings: AiSettingsState
): Promise<{ source: 'cloud' | 'local_fallback'; providerName: string; content: string }> {
  const activeProvider =
    aiSettings.providers.find((p) => p.id === aiSettings.activeProviderId) ?? aiSettings.providers[0];

  if (!isProviderConfigured(activeProvider)) {
    const lines = [
      `【面向客户沟通话术 · 本地生成（未配置云端模型 Key）】`,
      `1. 用量核定：按您当前开启的业务场景，月均消耗约 ${result.totalMonthlyBillion} 亿 Tokens（Input ${result.totalMonthlyInputM.toLocaleString()}M / Output ${result.totalMonthlyOutputM.toLocaleString()}M），开启 ${config.promptCacheHitPct}% 前缀缓存后，官方口径每月省约 ¥${result.cacheSavingsVsNoCacheRmb.toLocaleString()}（中转口径省约 ¥${result.relayCacheSavingsRmb.toLocaleString()}）。`,
      `2. 账单对比：若直连官方 API 约 ¥${result.officialMonthlyRmb.toLocaleString()}/月（¥${result.officialAnnualWan}万/年）；改用我方企业中转仅需约 ¥${result.relayMonthlyRmb.toLocaleString()}/月（¥${result.relayAnnualWan}万/年），每月立省 ¥${result.clientRelaySavingsRmb.toLocaleString()}（降幅 ${result.clientRelaySavingsPct}%）。`,
      result.hasLocalPricing
        ? `3. 本地部署对比：按一次性投入 ¥${config.localCapexWan}万、${config.localDepreciationYears}年折旧测算，月均摊销 ¥${result.localMonthlyAmortizedRmb.toLocaleString()}（折合 ¥${result.localAmortizedUnitPricePerM ?? '-'}/M），运维保本门槛 ${result.opexFloorTokensBillion ?? '-'} 亿/月、折旧回本临界点 ${result.breakevenMonthlyTokensBillion ?? '-'} 亿/月；相对中转${result.paybackMonthsVsRelay !== null ? `约 ${result.paybackMonthsVsRelay} 个月回本` : '暂无法回本'}。`
        : `3. 本地部署对比：如需同步评估私有化买卡，只需在左侧填入本地一次性投入金额或点选预设规模，即可实时算出回本交叉月份。`,
      `4. 选型建议：${result.verdictTitle}。${result.verdictSummary}`,
    ];
    return {
      source: 'local_fallback',
      providerName: '本地话术生成（未配置云端 Key）',
      content: lines.join('\n'),
    };
  }

  const systemPrompt =
    '你是资深 AI 解决方案售前总监。请根据提供的客户每月 Token 用量、三方费用对比和 6 维选型评估结果，生成一段简洁、专业、可直接发给客户老板/CIO 的中文汇报建议（300字以内，包含：用量结论、帮客户算清的省钱账、本地 vs 中转决策建议、下一步合作推进路径）。注意：绝不要泄露我方上游成本或毛利率。';

  const userPrompt = [
    `月总消耗：${result.totalMonthlyBillion} 亿 Tokens（Input ${result.totalMonthlyInputM}M / Output ${result.totalMonthlyOutputM}M，缓存命中 ${config.promptCacheHitPct}%，峰值并发约 ${result.estPeakConcurrency} 路）。`,
    `费用对比（面向客户）：官方直连 ¥${result.officialMonthlyRmb}/月（年 ¥${result.officialAnnualWan}万）；我方中转 ¥${result.relayMonthlyRmb}/月（年 ¥${result.relayAnnualWan}万，省 ${result.clientRelaySavingsPct}%）。`,
    result.hasLocalPricing
      ? `本地部署：CAPEX ¥${config.localCapexWan}万（${config.localDepreciationYears}年折旧），月均摊销 ¥${result.localMonthlyAmortizedRmb}/月（均价 ¥${result.localAmortizedUnitPricePerM}/M），相对中转回本=${result.paybackMonthsVsRelay ?? '无法回本'}个月，折旧临界点=${result.breakevenMonthlyTokensBillion}亿/月。`
      : `本地部署：暂未填报 CAPEX。`,
    `决策结论：${result.verdictTitle}（中转得分 ${result.relayScore} / 本地得分 ${result.localScore}）。`,
    `关键因素：${result.factors.map((f) => `${f.dimension}=${f.winner}`).join('；')}`,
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
