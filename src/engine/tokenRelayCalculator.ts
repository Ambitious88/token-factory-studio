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
  avgTokensPerSec: number;
  peakTokensPerSec: number;
  estPeakConcurrency: number;
  // Client financial comparison
  officialMonthlyRmb: number;
  officialAnnualWan: number;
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
  localMonthlyAmortizedRmb: number;
  localAnnualAmortizedWan: number;
  localMonthlyOpexOnlyRmb: number;
  paybackMonthsVsRelay: number | null;
  breakevenMonthlyTokensBillion: number | null;
  curve36m: CumulativePoint[];
  // 6-dimension decision engine
  relayScore: number;
  localScore: number;
  verdict: 'relay' | 'local' | 'hybrid';
  verdictTitle: string;
  verdictSummary: string;
  factors: DecisionFactor[];
}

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

  const docInM = config.enableDocScene ? (config.docCountPerMonth * config.docAvgCharsInput * 1.5) / 1e6 : 0;
  const docOutM = config.enableDocScene ? (config.docCountPerMonth * config.docAvgCharsOutput * 1.5) / 1e6 : 0;

  const directInM = config.enableDirectScene ? Math.max(0, config.directMonthlyInputM) : 0;
  const directOutM = config.enableDirectScene ? Math.max(0, config.directMonthlyOutputM) : 0;

  const scenes: SceneTokenBreakdown[] = [
    { id: 'chat', label: '对话 / 客服 / RAG', enabled: config.enableChatScene, inputM: Math.round(chatInM * 10) / 10, outputM: Math.round(chatOutM * 10) / 10, totalM: Math.round((chatInM + chatOutM) * 10) / 10 },
    { id: 'agent', label: '编程 Copilot / Agent', enabled: config.enableAgentScene, inputM: Math.round(agentInM * 10) / 10, outputM: Math.round(agentOutM * 10) / 10, totalM: Math.round((agentInM + agentOutM) * 10) / 10 },
    { id: 'doc', label: '文档摘要 / 批处理', enabled: config.enableDocScene, inputM: Math.round(docInM * 10) / 10, outputM: Math.round(docOutM * 10) / 10, totalM: Math.round((docInM + docOutM) * 10) / 10 },
    { id: 'direct', label: '直接录入月账单', enabled: config.enableDirectScene, inputM: Math.round(directInM * 10) / 10, outputM: Math.round(directOutM * 10) / 10, totalM: Math.round((directInM + directOutM) * 10) / 10 },
  ];

  const totalMonthlyInputM = Math.round((chatInM + agentInM + docInM + directInM) * 100) / 100;
  const totalMonthlyOutputM = Math.round((chatOutM + agentOutM + docOutM + directOutM) * 100) / 100;
  const totalMonthlyTokensM = Math.round((totalMonthlyInputM + totalMonthlyOutputM) * 100) / 100;
  const totalMonthlyBillion = Math.round((totalMonthlyTokensM / 100) * 100) / 100;

  const hitRatio = Math.max(0, Math.min(0.85, config.promptCacheHitPct / 100));
  const cachedInputM = Math.round(totalMonthlyInputM * hitRatio * 100) / 100;
  const uncachedInputM = Math.round((totalMonthlyInputM - cachedInputM) * 100) / 100;

  // Estimate active throughput assuming ~10 effective business hours/day across 22 workdays
  const activeSecondsPerMonth = 22 * 10 * 3600;
  const avgTokensPerSec = Math.round((totalMonthlyTokensM * 1e6) / activeSecondsPerMonth);
  const peakTokensPerSec = Math.round(avgTokensPerSec * config.peakToAvgRatio);
  const estPeakConcurrency =
    totalMonthlyTokensM <= 0 ? 0 : Math.max(1, Math.round(peakTokensPerSec / 35));

  // Client spending (RMB / month)
  const officialNoCacheMonthlyRmb =
    totalMonthlyInputM * config.officialInputPricePerM + totalMonthlyOutputM * config.officialOutputPricePerM;
  const officialMonthlyRmb = Math.round(
    uncachedInputM * config.officialInputPricePerM +
      cachedInputM * config.officialCachePricePerM +
      totalMonthlyOutputM * config.officialOutputPricePerM
  );
  const relayMonthlyRmb = Math.round(
    uncachedInputM * config.relayInputPricePerM +
      cachedInputM * config.relayCachePricePerM +
      totalMonthlyOutputM * config.relayOutputPricePerM
  );
  const cacheSavingsVsNoCacheRmb = Math.max(
    0,
    Math.round(
      officialNoCacheMonthlyRmb -
        (uncachedInputM * config.officialInputPricePerM +
          cachedInputM * config.officialCachePricePerM +
          totalMonthlyOutputM * config.officialOutputPricePerM)
    )
  );

  const clientRelaySavingsRmb = Math.round(officialMonthlyRmb - relayMonthlyRmb);
  const clientRelaySavingsPct =
    officialMonthlyRmb > 0 ? Math.round((clientRelaySavingsRmb / officialMonthlyRmb) * 1000) / 10 : 0;
  const blendedRelayPricePerM =
    totalMonthlyTokensM > 0 ? Math.round((relayMonthlyRmb / totalMonthlyTokensM) * 100) / 100 : 0;

  // Seller internal margin
  const upstreamMonthlyRmb = Math.round(
    uncachedInputM * config.upstreamInputCostPerM +
      cachedInputM * config.upstreamCacheCostPerM +
      totalMonthlyOutputM * config.upstreamOutputCostPerM
  );
  const sellerMonthlyGrossProfitRmb = Math.round(relayMonthlyRmb - upstreamMonthlyRmb);
  const sellerGrossMarginPct =
    relayMonthlyRmb > 0 ? Math.round((sellerMonthlyGrossProfitRmb / relayMonthlyRmb) * 1000) / 10 : 0;
  const sellerAnnualArrWan = Math.round(((relayMonthlyRmb * 12) / 10000) * 100) / 100;

  // Local On-Premise Deployment
  const hasLocalPricing =
    config.localCapexWan !== null && Number.isFinite(config.localCapexWan) && config.localCapexWan > 0;
  const capexWan = hasLocalPricing ? config.localCapexWan! : 0;
  const depYears = Math.max(1, config.localDepreciationYears || 3);
  const localMonthlyOpexOnlyRmb = hasLocalPricing
    ? Math.round(((config.localAnnualPowerWan + config.localAnnualOpsWan) / 12) * 10000)
    : 0;
  const localMonthlyAmortizedRmb = hasLocalPricing
    ? Math.round(((capexWan / depYears + config.localAnnualPowerWan + config.localAnnualOpsWan) / 12) * 10000)
    : 0;

  const monthlyDiffVsLocalOpex = relayMonthlyRmb - localMonthlyOpexOnlyRmb;
  const paybackMonthsVsRelay =
    hasLocalPricing && monthlyDiffVsLocalOpex > 0
      ? Math.round(((capexWan * 10000) / monthlyDiffVsLocalOpex) * 10) / 10
      : null;

  const breakevenMonthlyTokensBillion =
    hasLocalPricing && blendedRelayPricePerM > 0
      ? Math.round(((localMonthlyAmortizedRmb / blendedRelayPricePerM) / 100) * 100) / 100
      : null;

  const months = [0, 3, 6, 9, 12, 18, 24, 30, 36];
  const curve36m: CumulativePoint[] = months.map((m) => ({
    month: m,
    officialCumWan: Math.round(((officialMonthlyRmb * m) / 10000) * 100) / 100,
    relayCumWan: Math.round(((relayMonthlyRmb * m) / 10000) * 100) / 100,
    localCumWan: hasLocalPricing
      ? Math.round((capexWan + (localMonthlyOpexOnlyRmb * m) / 10000) * 100) / 100
      : null,
  }));

  // 6-Dimension Decision Engine
  let relayScore = 0;
  let localScore = 0;
  const factors: DecisionFactor[] = [];

  // 1. Data compliance
  if (config.complianceLevel === 'strict_airgap') {
    localScore += 40;
    factors.push({
      dimension: '数据合规与隐私',
      winner: 'local',
      reason: '涉密/严禁出网场景必须本地私有化隔离部署，不可依赖公网中转。',
    });
  } else if (config.complianceLevel === 'sensitive_maskable') {
    relayScore += 10;
    localScore += 10;
    factors.push({
      dimension: '数据合规与隐私',
      winner: 'hybrid',
      reason: '敏感数据脱敏后可走企业中转，核心涉密库建议本地部署。',
    });
  } else {
    relayScore += 20;
    factors.push({
      dimension: '数据合规与隐私',
      winner: 'relay',
      reason: '一般商业数据无出网限制，中转 Token 接入最省心。',
    });
  }

  // 2. Financial breakeven
  if (hasLocalPricing) {
    if (paybackMonthsVsRelay !== null && paybackMonthsVsRelay <= 18) {
      localScore += 25;
      factors.push({
        dimension: '财务回本周期',
        winner: 'local',
        reason: `当前月消耗下，本地部署约 ${paybackMonthsVsRelay} 个月即可相对中转回本，长期更省钱。`,
      });
    } else if (paybackMonthsVsRelay !== null && paybackMonthsVsRelay <= 30) {
      localScore += 12;
      relayScore += 12;
      factors.push({
        dimension: '财务回本周期',
        winner: 'hybrid',
        reason: `回本周期约 ${paybackMonthsVsRelay} 个月（临界区间），建议先买中转跑通再分期买卡。`,
      });
    } else {
      relayScore += 25;
      factors.push({
        dimension: '财务回本周期',
        winner: 'relay',
        reason:
          breakevenMonthlyTokensBillion !== null
            ? `当前 ${totalMonthlyBillion} 亿/月低于盈亏临界点（${breakevenMonthlyTokensBillion} 亿/月），买中转 Token 更划算。`
            : '当前月度账单低于本地月均运维电费，强烈建议买中转 Token。',
      });
    }
  } else {
    relayScore += 10;
    factors.push({
      dimension: '财务回本周期',
      winner: 'relay',
      reason: '尚未填入本地一次性硬件投入，填报后可精确计算回本交叉月份与 Token 临界点。',
    });
  }

  // 3. Traffic pattern
  if (config.trafficPattern === 'bursty') {
    relayScore += 15;
    factors.push({
      dimension: '流量峰谷特征',
      winner: 'relay',
      reason: '强突发潮汐流量若买满本地卡将长期闲置，按量中转弹性最佳。',
    });
  } else if (config.trafficPattern === 'steady') {
    localScore += 15;
    factors.push({
      dimension: '流量峰谷特征',
      winner: 'local',
      reason: '7×24 平稳满载流量能最大化摊薄本地硬件折旧与单位 Token 成本。',
    });
  } else {
    relayScore += 8;
    localScore += 8;
    factors.push({
      dimension: '流量峰谷特征',
      winner: 'hybrid',
      reason: '工作日白天集中型可基线跑本地、高峰溢出走中转 Token 削峰填谷。',
    });
  }

  // 4. Model flexibility
  if (config.modelNeed === 'need_closed_flagship') {
    relayScore += 15;
    factors.push({
      dimension: '模型选型需求',
      winner: 'relay',
      reason: '需要随时调用最新闭源旗舰（Claude/GPT/Gemini）必须依托中转聚合平台。',
    });
  } else {
    localScore += 12;
    factors.push({
      dimension: '模型选型需求',
      winner: 'local',
      reason: '开源主力模型即可满足业务，本地权重可控且无供应商停服风险。',
    });
  }

  // 5. IT/GPU Ops capability
  if (config.opsCapability === 'no_gpu_ops') {
    relayScore += 15;
    factors.push({
      dimension: 'IT 运维能力',
      winner: 'relay',
      reason: '无专职 GPU 运维团队，本地化易遇到显存/驱程/升级维护痛点，优先买中转。',
    });
  } else if (config.opsCapability === 'pro_ai_team') {
    localScore += 12;
    factors.push({
      dimension: 'IT 运维能力',
      winner: 'local',
      reason: '具备专业 AI 平台团队，可充分释放本地推理调度与量化优化红利。',
    });
  } else {
    relayScore += 6;
    localScore += 6;
    factors.push({
      dimension: 'IT 运维能力',
      winner: 'hybrid',
      reason: '基础 IT 团队适合轻量化一体机或先走零运维中转服务。',
    });
  }

  // 6. Launch urgency
  if (config.launchUrgency === 'immediate') {
    relayScore += 10;
    factors.push({
      dimension: '上线交付周期',
      winner: 'relay',
      reason: '本周立即上线只能先接入中转 API，边跑业务边积累真实 Token 账单。',
    });
  } else {
    localScore += 8;
    factors.push({
      dimension: '上线交付周期',
      winner: 'local',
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
    verdictSummary = '客户既要求涉密严禁出网，又需要闭源旗舰能力。建议用本地服务器隔离运行核心敏感任务，一般办公/研发场景走企业中转 Token。';
  } else if (config.complianceLevel === 'strict_airgap' || normLocal >= 62) {
    verdict = 'local';
    verdictTitle = '强烈推荐：本地私有化部署';
    verdictSummary =
      config.complianceLevel === 'strict_airgap'
        ? '数据合规为硬红线，建议直接推进私有化集群或算力一体机落地，并附带专业运维方案。'
        : '客户用量与稳定性足以摊薄本地硬件投入，长期持有成本明显低于按量购买 Token。';
  } else if (normRelay >= 62) {
    verdict = 'relay';
    verdictTitle = '强烈推荐：购买中转 Token（按量/包月）';
    verdictSummary =
      '当前阶段购买中转 Token 综合成本更低、上线更快且零运维风险。建议先签约 3–6 个月中转套餐，待月用量逼近临界点再引导升级本地部署。';
  } else {
    verdict = 'hybrid';
    verdictTitle = '推荐混合架构：基线跑本地 + 潮汐/旗舰走中转 Token';
    verdictSummary =
      '客户兼具本地化诉求与弹性/多模型需求。最稳妥的落地方案是「先用中转 Token 验证用量 + 逐步落地核心本地算力」，实现成本与合规双赢。';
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
    avgTokensPerSec,
    peakTokensPerSec,
    estPeakConcurrency,
    officialMonthlyRmb,
    officialAnnualWan: Math.round(((officialMonthlyRmb * 12) / 10000) * 100) / 100,
    relayMonthlyRmb,
    relayAnnualWan: Math.round(((relayMonthlyRmb * 12) / 10000) * 100) / 100,
    clientRelaySavingsRmb,
    clientRelaySavingsPct,
    blendedRelayPricePerM,
    upstreamMonthlyRmb,
    sellerMonthlyGrossProfitRmb,
    sellerGrossMarginPct,
    sellerAnnualArrWan,
    hasLocalPricing,
    localMonthlyAmortizedRmb,
    localAnnualAmortizedWan: Math.round(((localMonthlyAmortizedRmb * 12) / 10000) * 100) / 100,
    localMonthlyOpexOnlyRmb,
    paybackMonthsVsRelay,
    breakevenMonthlyTokensBillion,
    curve36m,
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
      `1. 用量核定：按您当前开启的业务场景，月均消耗约 ${result.totalMonthlyBillion} 亿 Tokens（Input ${result.totalMonthlyInputM.toLocaleString()}M / Output ${result.totalMonthlyOutputM.toLocaleString()}M），开启 ${config.promptCacheHitPct}% 前缀缓存后，仅缓存一项每月即可帮您省约 ¥${result.cacheSavingsVsNoCacheRmb.toLocaleString()}。`,
      `2. 账单对比：若直连官方 API 约 ¥${result.officialMonthlyRmb.toLocaleString()}/月（¥${result.officialAnnualWan}万/年）；改用我方企业中转仅需约 ¥${result.relayMonthlyRmb.toLocaleString()}/月（¥${result.relayAnnualWan}万/年），每月立省 ¥${result.clientRelaySavingsRmb.toLocaleString()}（降幅 ${result.clientRelaySavingsPct}%）。`,
      result.hasLocalPricing
        ? `3. 本地部署对比：按本地一次性投入 ¥${config.localCapexWan}万测算，月均摊销约 ¥${result.localMonthlyAmortizedRmb.toLocaleString()}，盈亏平衡临界点约 ${result.breakevenMonthlyTokensBillion ?? '-'} 亿/月，相对中转${result.paybackMonthsVsRelay !== null ? `回本周期约 ${result.paybackMonthsVsRelay} 个月` : '暂无法回本'}。`
        : `3. 本地部署对比：如需同步评估私有化买卡，只需在左侧填入本地一次性投入金额，即可实时算出回本交叉月份。`,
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
      ? `本地部署：CAPEX ¥${config.localCapexWan}万，月均摊销 ¥${result.localMonthlyAmortizedRmb}/月，回本周期=${result.paybackMonthsVsRelay ?? '无法回本'}个月，盈亏临界点=${result.breakevenMonthlyTokensBillion}亿/月。`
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
