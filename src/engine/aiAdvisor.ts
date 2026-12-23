import { BUILTIN_ORCHESTRATORS } from '../data/catalog';
import type { CatalogData } from './calculator';
import type {
  AiChatMessage,
  AiProviderConfig,
  AiRecommendation,
  AiSettingsState,
  ClusterOrchestratorId,
  NetworkBoundaryMode,
  Precision,
  SecondaryModelEntry,
  SolutionInput,
} from '../types';
import { WIZARD_RELIABILITY_TIERS } from './wizardHelpers';

export const BUILTIN_AI_PROVIDERS: AiProviderConfig[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek 官方',
    isPreset: true,
    protocol: 'openai_compatible',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
    note: '国内直连低价高智能，推荐填写 DeepSeek Platform API Key',
  },
  {
    id: 'dashscope',
    name: '阿里云百炼 (Qwen)',
    isPreset: true,
    protocol: 'openai_compatible',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKey: '',
    model: 'qwen4-max',
    note: '支持通义千问 Qwen4 / Qwen3.8 全系列（OpenAI 兼容接口）',
  },
  {
    id: 'zhipu',
    name: '智谱 BigModel (GLM)',
    isPreset: true,
    protocol: 'openai_compatible',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    apiKey: '',
    model: 'glm-5.4',
    note: '智谱开放平台 API（GLM-5.4 / GLM-5.3）',
  },
  {
    id: 'moonshot',
    name: '月之暗面 (Kimi)',
    isPreset: true,
    protocol: 'openai_compatible',
    baseUrl: 'https://api.moonshot.cn/v1',
    apiKey: '',
    model: 'kimi-k3.1-pro',
    note: '长上下文分析能力强（Kimi K3.1 Pro / K2.7）',
  },
  {
    id: 'minimax',
    name: 'MiniMax 开放平台',
    isPreset: true,
    protocol: 'openai_compatible',
    baseUrl: 'https://api.minimax.chat/v1',
    apiKey: '',
    model: 'MiniMax-M3.1-Flash',
    note: 'MiniMax 官方 OpenAI 兼容接口（M3.1 Flash / M3）',
  },
  {
    id: 'volcengine',
    name: '火山方舟 (豆包 Ark)',
    isPreset: true,
    protocol: 'openai_compatible',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    apiKey: '',
    model: 'doubao-seed-2-1-pro',
    note: '可填 Endpoint ID（ep-xxx）或模型 ID',
  },
  {
    id: 'openai',
    name: 'OpenAI 官方',
    isPreset: true,
    protocol: 'openai_compatible',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-6.2-sol',
    note: '支持 GPT-6.3 Astra / GPT-6.2 Sol（需可访问 OpenAI 或中转 Base URL）',
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    isPreset: true,
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    apiKey: '',
    model: 'claude-sonnet-5-6',
    note: '原生 x-api-key 协议（Claude 5.6 / Fable 5.2），建议开启「本地代理防跨域」',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    isPreset: true,
    protocol: 'openai_compatible',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    apiKey: '',
    model: 'gemini-helium',
    note: 'Google 官方 OpenAI 兼容接口（Gemini Helium / Gemini 4 Neon）',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter 聚合',
    isPreset: true,
    protocol: 'openai_compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: '',
    model: 'deepseek/deepseek-chat',
    note: '一个 Key 调用全球 200+ 主流云端模型',
  },
  {
    id: 'ollama',
    name: '本地 Ollama / 私有 vLLM',
    isPreset: true,
    protocol: 'openai_compatible',
    baseUrl: 'http://127.0.0.1:11434/v1',
    apiKey: 'ollama',
    model: 'qwen2.5:14b',
    note: '完全离线内网可用，可自定义为企业内部 vLLM/SGLang 地址',
  },
];

export function isProviderConfigured(provider: AiProviderConfig | undefined): boolean {
  if (!provider || !provider.baseUrl.trim() || !provider.model.trim()) return false;
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)/i.test(provider.baseUrl);
  return isLocal || provider.apiKey.trim().length > 0;
}

function normalizeEndpoint(baseUrl: string, protocol: AiProviderConfig['protocol']): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (protocol === 'anthropic') {
    return clean.endsWith('/messages') ? clean : `${clean}/messages`;
  }
  return clean.endsWith('/chat/completions') ? clean : `${clean}/chat/completions`;
}

export async function sendLlmRequest(
  provider: AiProviderConfig,
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  useLocalProxy: boolean
): Promise<string> {
  const targetUrl = normalizeEndpoint(provider.baseUrl, provider.protocol);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let bodyObj: Record<string, unknown>;

  if (provider.protocol === 'anthropic') {
    headers['x-api-key'] = provider.apiKey.trim();
    headers['anthropic-version'] = '2023-06-01';
    const sysText = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const conv = messages.filter((m) => m.role !== 'system');
    bodyObj = {
      model: provider.model.trim(),
      max_tokens: 1800,
      ...(sysText ? { system: sysText } : {}),
      messages: conv,
    };
  } else {
    if (provider.apiKey.trim()) {
      headers['Authorization'] = `Bearer ${provider.apiKey.trim()}`;
    }
    bodyObj = {
      model: provider.model.trim(),
      messages,
      temperature: 0.3,
      max_tokens: 1800,
    };
  }

  const bodyStr = JSON.stringify(bodyObj);
  let status = 0;
  let text = '';

  const desktopLlm = typeof window !== 'undefined' ? window.__TOKEN_FACTORY_DESKTOP__?.llm : undefined;
  if (desktopLlm?.proxyRequest) {
    const res = await desktopLlm.proxyRequest({
      targetUrl,
      method: 'POST',
      headers,
      body: bodyStr,
    });
    status = res.status;
    text = res.text;
  } else if (useLocalProxy && typeof window !== 'undefined') {
    const res = await fetch('/api/llm-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUrl, method: 'POST', headers, body: bodyStr }),
    });
    status = res.status;
    text = await res.text();
  } else {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: bodyStr,
    });
    status = res.status;
    text = await res.text();
  }

  if (status < 200 || status >= 300) {
    throw new Error(`HTTP ${status}: ${text.slice(0, 260)}`);
  }

  let data: {
    choices?: { message?: { content?: string } }[];
    content?: { type?: string; text?: string }[];
  };
  try {
    data = JSON.parse(text) as {
      choices?: { message?: { content?: string } }[];
      content?: { type?: string; text?: string }[];
    };
  } catch {
    throw new Error(`接口返回非 JSON 内容（HTTP ${status}）：${text.slice(0, 140)}`);
  }

  if (provider.protocol === 'anthropic') {
    const reply = data.content?.find((c) => c.type === 'text')?.text;
    if (!reply) throw new Error('Anthropic 返回内容为空');
    return reply;
  }

  const reply = data.choices?.[0]?.message?.content;
  if (!reply) throw new Error('模型返回内容为空，请检查 Model ID 与接口返回格式');
  return reply;
}

export async function testProviderConnection(
  provider: AiProviderConfig,
  useLocalProxy: boolean
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const start = Date.now();
  try {
    const reply = await sendLlmRequest(
      provider,
      [{ role: 'user', content: '请只回复 OK' }],
      useLocalProxy
    );
    return {
      ok: true,
      latencyMs: Date.now() - start,
      message: `连接成功（${Date.now() - start}ms）：${reply.slice(0, 40)}`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

function buildAdvisorSystemPrompt(catalog: CatalogData): string {
  const modelLines = catalog.models
    .filter((m) => !m.isClosedSource)
    .map((m) => `- ${m.id} | ${m.name.split('(')[0].trim()} | ${m.modality ?? 'llm'} | ${m.totalParamsB}B | 默认精度:${m.defaultPrecision}`)
    .join('\n');
  const serverLines = catalog.servers
    .map((s) => `- ${s.id} | ${s.name.split('(')[0].trim()} | ${s.ecosystem} | ${s.formFactor} | ${s.gpuCount}x${s.vramPerGpuGB}GB | 典型${s.typicalPowerKw}kW | 约${s.unitPriceWan}万/台 | ${s.cooling}${s.isConsumerGpu ? ' | 消费级' : ''}`)
    .join('\n');

  return `你是资深「Token 工厂与智算解决方案架构师」。用户会用大白话描述业务场景、人数、预算、视频/生图/对话/混部诉求、内外网安全合规等。
请你先用简洁友好的中文做 3~5 句业务需求拆解和选型建议，然后在回复末尾输出**唯一一个** \`\`\`json ... \`\`\` 代码块，严格按以下 schema 返回推荐参数（只能从下方清单中选 ID，严禁编造 ID）：

可用模型清单 (modelId):
${modelLines}

可用服务器清单 (serverId):
${serverLines}

JSON 格式示例：
\`\`\`json
{
  "analysisSummary": "一句话总结核心推荐理由",
  "scenarioId": "llm | video | image | audio | mixed",
  "modelId": "deepseek-v41-flash",
  "precision": "FP4 | FP8 | BF16 | INT4",
  "multiModelMode": "dedicated_pools | shared_colocation",
  "additionalModels": [
    { "modelId": "flux2-dev-32b", "precision": "FP8", "gpuSharePct": 20, "targetConcurrency": 16 }
  ],
  "serverId": "nv-8xrtxpro6000-pcie",
  "sizingMode": "forward | reverse",
  "manualServerCount": 4,
  "targetConcurrency": 256,
  "dutyCycleHoursPerDay": 16,
  "coolingType": "air | liquid",
  "networkBoundaryMode": "intranet_only | dmz_hybrid | air_gapped",
  "enableTokenGatewayHa": true,
  "enablePerimeterFirewall": true,
  "enableBastionHost": true,
  "enableNetworkMgmtNode": true,
  "clusterOrchestrator": "bare_baseline | gpustack | nvidia_dynamo | sglang_mooncake | llmd_aibrix | mindie_motor",
  "reliabilityTier": "economy | standard | flagship",
  "customerName": "可选客户简称",
  "projectTitle": "推荐方案标题",
  "reasoningBullets": ["理由1", "理由2", "理由3"]
}
\`\`\``;
}

export function sanitizeAiRecommendation(
  raw: Record<string, unknown>,
  catalog: CatalogData,
  fallbackInput: SolutionInput,
  source: 'cloud' | 'local_heuristic'
): AiRecommendation {
  const deployableModels = catalog.models.filter((m) => !m.isClosedSource);
  const validModelIds = new Set(deployableModels.map((m) => m.id));
  const validPrecisions = new Set<Precision>(['FP4', 'FP8', 'BF16', 'INT4']);
  const validScenarios = new Set<AiRecommendation['scenarioId']>(['llm', 'video', 'image', 'audio', 'mixed']);
  const validBoundaries = new Set<NetworkBoundaryMode>(['intranet_only', 'dmz_hybrid', 'air_gapped']);
  const validTiers = new Set<AiRecommendation['reliabilityTier']>(['economy', 'standard', 'flagship']);
  const validOrchs = new Set<ClusterOrchestratorId>(BUILTIN_ORCHESTRATORS.map((o) => o.id));

  const fallbackModelId = validModelIds.has(fallbackInput.modelId)
    ? fallbackInput.modelId
    : deployableModels[0]?.id ?? catalog.models[0].id;
  const modelId =
    typeof raw.modelId === 'string' && validModelIds.has(raw.modelId)
      ? raw.modelId
      : fallbackModelId;
  const chosenModel = deployableModels.find((m) => m.id === modelId) ?? deployableModels[0] ?? catalog.models[0];

  const server =
    catalog.servers.find((s) => s.id === raw.serverId) ??
    catalog.servers.find((s) => s.id === fallbackInput.serverId) ??
    catalog.servers[0];

  const precision: Precision =
    typeof raw.precision === 'string' && validPrecisions.has(raw.precision as Precision)
      ? (raw.precision as Precision)
      : chosenModel.defaultPrecision;

  const rawExtras = Array.isArray(raw.additionalModels) ? raw.additionalModels : [];
  const additionalModels: SecondaryModelEntry[] = rawExtras
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .filter((item) => typeof item.modelId === 'string' && validModelIds.has(item.modelId) && item.modelId !== modelId)
    .slice(0, 4)
    .map((item, idx) => {
      const m = catalog.models.find((c) => c.id === item.modelId)!;
      const p: Precision =
        typeof item.precision === 'string' && validPrecisions.has(item.precision as Precision)
          ? (item.precision as Precision)
          : m.defaultPrecision;
      return {
        id: `ai-mm-${idx + 1}-${m.id}`,
        modelId: m.id,
        precision: p,
        gpuSharePct: Math.min(50, Math.max(5, Number(item.gpuSharePct) || 15)),
        targetConcurrency: Math.max(4, Number(item.targetConcurrency) || 32),
      };
    });

  const scenarioRaw = raw.scenarioId as AiRecommendation['scenarioId'];
  const scenarioId: AiRecommendation['scenarioId'] = validScenarios.has(scenarioRaw)
    ? scenarioRaw
    : additionalModels.length >= 2
    ? 'mixed'
    : chosenModel.modality === 'video'
    ? 'video'
    : chosenModel.modality === 'image'
    ? 'image'
    : chosenModel.modality === 'audio'
    ? 'audio'
    : 'llm';

  const boundaryRaw = raw.networkBoundaryMode as NetworkBoundaryMode;
  const networkBoundaryMode: NetworkBoundaryMode = validBoundaries.has(boundaryRaw)
    ? boundaryRaw
    : 'dmz_hybrid';

  const tierRaw = raw.reliabilityTier as AiRecommendation['reliabilityTier'];
  const reliabilityTier: AiRecommendation['reliabilityTier'] = validTiers.has(tierRaw) ? tierRaw : 'standard';

  const orchRaw = raw.clusterOrchestrator as ClusterOrchestratorId;
  const clusterOrchestrator: ClusterOrchestratorId = validOrchs.has(orchRaw)
    ? orchRaw
    : server.ecosystem === 'Domestic'
    ? 'mindie_motor'
    : 'gpustack';

  const sizingMode = raw.sizingMode === 'forward' ? 'forward' : 'reverse';
  const serverCountRaw = Number(raw.manualServerCount);
  const manualServerCount =
    sizingMode === 'forward' && (raw.manualServerCount === null || raw.manualServerCount === undefined)
      ? null
      : Number.isFinite(serverCountRaw) && serverCountRaw >= 1
      ? Math.min(64, Math.max(1, Math.round(serverCountRaw)))
      : 4;

  const isCompact = (manualServerCount ?? 4) <= 2 && networkBoundaryMode === 'intranet_only';
  const enablePerimeterFirewall =
    typeof raw.enablePerimeterFirewall === 'boolean'
      ? raw.enablePerimeterFirewall
      : networkBoundaryMode !== 'intranet_only';
  const enableTokenGatewayHa =
    typeof raw.enableTokenGatewayHa === 'boolean' ? raw.enableTokenGatewayHa : !isCompact;
  const enableBastionHost =
    typeof raw.enableBastionHost === 'boolean'
      ? raw.enableBastionHost
      : networkBoundaryMode === 'air_gapped' || !isCompact;
  const enableNetworkMgmtNode =
    typeof raw.enableNetworkMgmtNode === 'boolean' ? raw.enableNetworkMgmtNode : !isCompact;

  const reasoningBullets = Array.isArray(raw.reasoningBullets)
    ? raw.reasoningBullets.filter((b): b is string => typeof b === 'string' && b.trim().length > 0).slice(0, 5)
    : [];

  return {
    analysisSummary:
      typeof raw.analysisSummary === 'string' && raw.analysisSummary.trim()
        ? raw.analysisSummary.trim()
        : `推荐采用 ${server.name.split('(')[0].trim()} 承载 ${chosenModel.name.split('(')[0].trim()}，匹配「${networkBoundaryMode}」安全边界。`,
    scenarioId,
    modelId,
    precision,
    additionalModels,
    multiModelMode: raw.multiModelMode === 'shared_colocation' ? 'shared_colocation' : 'dedicated_pools',
    serverId: server.id,
    sizingMode: raw.sizingMode === 'forward' ? 'forward' : 'reverse',
    manualServerCount,
    targetConcurrency: Math.min(2048, Math.max(16, Number(raw.targetConcurrency) || 256)),
    dutyCycleHoursPerDay: Math.min(24, Math.max(4, Number(raw.dutyCycleHoursPerDay) || 16)),
    coolingType: server.cooling === 'liquid' ? 'liquid' : raw.coolingType === 'liquid' ? 'liquid' : 'air',
    networkBoundaryMode,
    enableTokenGatewayHa,
    enablePerimeterFirewall: networkBoundaryMode === 'dmz_hybrid' ? true : enablePerimeterFirewall,
    enableBastionHost,
    enableNetworkMgmtNode,
    clusterOrchestrator,
    reliabilityTier,
    customerName: typeof raw.customerName === 'string' && raw.customerName.trim() ? raw.customerName.trim() : undefined,
    projectTitle: typeof raw.projectTitle === 'string' && raw.projectTitle.trim() ? raw.projectTitle.trim() : undefined,
    reasoningBullets:
      reasoningBullets.length > 0
        ? reasoningBullets
        : ['已按白名单校验全部模型与服务器 ID', '安全边界与防火墙/堡垒机已自动对齐'],
    source,
  };
}

/**
 * Local zero-API-key heuristic advisor so beginners can immediately test the full
 * natural-language -> auto-select wizard flow before configuring a cloud API key.
 */
export function analyzeBusinessScenarioLocally(
  userText: string,
  catalog: CatalogData,
  currentInput: SolutionInput
): { replyText: string; recommendation: AiRecommendation } {
  const t = userText.toLowerCase();

  // Detect scenario & multi-model mix
  const wantsVideo = /视频|短剧|漫剧|海螺|h3|wan|电影/.test(t);
  const wantsImage = /出图|生图|海报|电商|flux|摄影|4k/.test(t);
  const wantsAudio = /语音|配音|克隆|tts|有声|cosyvoice/.test(t);
  const wantsLlm = /代码|编程|客服|知识库|问答|对话|rag|agent|deepseek|大模型/.test(t);
  const wantsMixed = /混部|多模型|融合|一站式|四模型|同时/.test(t) || ([wantsVideo, wantsImage, wantsAudio, wantsLlm].filter(Boolean).length >= 2);

  let scenarioId: AiRecommendation['scenarioId'] = 'llm';
  let modelId = 'deepseek-v41-flash';
  let precision: Precision = 'FP4';
  let additionalModels: SecondaryModelEntry[] = [];
  let projectTitle = '企业智能助手 AI 工厂方案';

  if (wantsMixed) {
    scenarioId = 'mixed';
    modelId = 'minimax-h3-33b';
    precision = 'FP8';
    projectTitle = '全能 AIGC 融合工厂方案（AI 智能推荐）';
    additionalModels = [
      { id: 'ai-mm-dsv41', modelId: 'deepseek-v41-flash', precision: 'FP4', gpuSharePct: 25, targetConcurrency: 128 },
      { id: 'ai-mm-flux2', modelId: 'flux2-dev-32b', precision: 'FP8', gpuSharePct: 15, targetConcurrency: 16 },
      { id: 'ai-mm-cosy', modelId: 'cosyvoice3-15b', precision: 'BF16', gpuSharePct: 10, targetConcurrency: 64 },
    ];
  } else if (wantsVideo) {
    scenarioId = 'video';
    modelId = 'minimax-h3-33b';
    precision = 'FP8';
    projectTitle = 'AI 短剧与音视频生成工厂方案';
  } else if (wantsImage) {
    scenarioId = 'image';
    modelId = 'flux2-dev-32b';
    precision = 'FP8';
    projectTitle = '电商海报与 4K 视觉出图工厂方案';
  } else if (wantsAudio) {
    scenarioId = 'audio';
    modelId = 'cosyvoice3-15b';
    precision = 'BF16';
    projectTitle = '语音克隆与有声配音中心方案';
  }

  // Detect hardware preference
  const wantsDomestic = /国产|信创|昇腾|910|政务|央企|国企|金融/.test(t);
  const wants5090 = /5090|消费级|预算有限|极客|便宜|低成本/.test(t);
  const wants4090 = /4090/.test(t);
  const wantsFlagship = /h200|b200|液冷|旗舰|超算|满血/.test(t);

  let serverId = 'nv-8xrtxpro6000-pcie';
  let coolingType: 'air' | 'liquid' = 'air';
  if (wantsDomestic) {
    serverId = 'dm-16x910c-a3';
    if (precision === 'FP4') precision = 'FP8';
  } else if (wants5090) {
    serverId = 'nv-8xrtx5090-pcie';
  } else if (wants4090) {
    serverId = 'nv-8xrtx4090-48g-pcie';
    if (precision === 'FP4') precision = 'FP8';
  } else if (wantsFlagship) {
    serverId = /液冷|b200/.test(t) ? 'nv-8xb200-liquid' : 'nv-8xh200-sxm';
    coolingType = /液冷|b200/.test(t) ? 'liquid' : 'air';
  }

  // Detect scale from user headcount or budget
  const budgetMatch = userText.match(/预算[^\d]{0,6}(\d+(?:\.\d+)?)\s*万/);
  const peopleMatch = userText.match(/(\d+)\s*人/);
  const srvPrice = catalog.servers.find((s) => s.id === serverId)?.unitPriceWan ?? 82;

  let sizingMode: 'forward' | 'reverse' = 'forward';
  let manualServerCount: number | null = null;
  let targetConcurrency = 256;
  if (peopleMatch) {
    const people = Number(peopleMatch[1]);
    targetConcurrency = Math.min(1024, Math.max(64, Math.round(people * 0.45)));
  } else if (wantsMixed || wantsVideo) {
    targetConcurrency = 256;
  }
  if (budgetMatch) {
    const budgetWan = Number(budgetMatch[1]);
    const usableForServers = budgetWan * 0.72; // leave ~28% for network/storage/security/racks
    sizingMode = 'reverse';
    manualServerCount = Math.max(1, Math.min(32, Math.floor(usableForServers / Math.max(10, srvPrice))));
    if (wantsMixed && manualServerCount < 4) {
      manualServerCount = 4;
    }
  }

  // Detect security boundary
  let networkBoundaryMode: NetworkBoundaryMode = 'dmz_hybrid';
  if (/等保三级|气隙|物理隔离|涉密|军工|涉政|政务/.test(t)) {
    networkBoundaryMode = 'air_gapped';
  } else if (/纯内网|内网|不出网|不上公网|局域网/.test(t)) {
    networkBoundaryMode = 'intranet_only';
  } else if (/外网|公网|对外|maas|运营|saas/.test(t)) {
    networkBoundaryMode = 'dmz_hybrid';
  }

  const refServers = manualServerCount ?? (targetConcurrency >= 500 ? 8 : targetConcurrency <= 96 ? 2 : 4);
  const reliabilityTier: AiRecommendation['reliabilityTier'] =
    networkBoundaryMode === 'air_gapped' || refServers >= 8 ? 'flagship' : refServers <= 2 ? 'economy' : 'standard';

  const clusterOrchestrator: ClusterOrchestratorId = wantsDomestic
    ? 'mindie_motor'
    : wantsMixed || wants5090 || wants4090 || wantsVideo || wantsImage || wantsAudio || refServers <= 2
    ? 'gpustack'
    : refServers >= 8
    ? 'nvidia_dynamo'
    : 'sglang_mooncake';

  const reasoningBullets: string[] = [
    `识别业务场景为「${scenarioId === 'mixed' ? '多模型融合 AIGC 混部' : scenarioId === 'video' ? '音视频生成工厂' : scenarioId === 'image' ? '商业视觉出图工厂' : scenarioId === 'audio' ? '语音克隆配音中心' : '企业对话与代码助手'}」`,
    `推荐硬件为 ${catalog.servers.find((s) => s.id === serverId)?.name.split('(')[0].trim()}（${coolingType === 'liquid' ? '液冷' : '风冷'} · ${manualServerCount ? `按预算配 ${manualServerCount} 台` : '切换芯片自动重算台数'}）`,
    `安全边界设为「${networkBoundaryMode === 'air_gapped' ? '物理气隙 / 等保三级专网（含单向光闸+双堡垒机）' : networkBoundaryMode === 'dmz_hybrid' ? '内外网混合 DMZ（防火墙+Token网关+堡垒机）' : '纯内网私有化'}」`,
  ];
  if (budgetMatch) {
    reasoningBullets.push(`已按约 ¥${budgetMatch[1]} 万总预算预留 28% 网络/存储/安全配套后反推服务器台数`);
  }

  const recommendation = sanitizeAiRecommendation(
    {
      analysisSummary: `根据你的描述，推荐采用 ${catalog.servers.find((s) => s.id === serverId)?.name.split('(')[0].trim()}${manualServerCount ? ` × ${manualServerCount} 台` : '（按并发自动推算台数）'} 运行 ${catalog.models.find((m) => m.id === modelId)?.name.split('(')[0].trim()}${additionalModels.length > 0 ? ` 等 ${additionalModels.length + 1} 款混部模型` : ''}，安全采用${networkBoundaryMode === 'air_gapped' ? '等保三级气隙隔离' : networkBoundaryMode === 'dmz_hybrid' ? 'DMZ 内外网混合防护' : '纯内网隔离'}。`,
      scenarioId,
      modelId,
      precision,
      additionalModels,
      multiModelMode: wantsMixed && refServers < 6 ? 'shared_colocation' : 'dedicated_pools',
      serverId,
      sizingMode,
      manualServerCount,
      targetConcurrency,
      dutyCycleHoursPerDay: wantsMixed || wantsVideo ? 20 : 16,
      coolingType,
      networkBoundaryMode,
      enableTokenGatewayHa: networkBoundaryMode !== 'intranet_only' || refServers >= 4,
      enablePerimeterFirewall: networkBoundaryMode !== 'intranet_only',
      enableBastionHost: networkBoundaryMode === 'air_gapped' || refServers >= 4,
      enableNetworkMgmtNode: refServers >= 4 || networkBoundaryMode === 'air_gapped',
      clusterOrchestrator,
      reliabilityTier,
      projectTitle,
      reasoningBullets,
    },
    catalog,
    currentInput,
    'local_heuristic'
  );

  const replyText =
    `已为你完成【本地规则需求分析】（当前未配置云端 API Key，点击右上角「配置供应商」后可切换 DeepSeek / Qwen / Claude 等大模型进行深度多轮分析）：\n\n` +
    recommendation.reasoningBullets.map((b) => `• ${b}`).join('\n') +
    `\n\n你可以直接点击下方推荐卡片「一键应用并直达总览」或「应用并逐步微调」！`;

  return { replyText, recommendation };
}

export function extractJsonBlock(text: string): Record<string, unknown> | null {
  const fenced = text.match(/```json\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : null;
  if (!candidate) return null;
  try {
    const parsed = JSON.parse(candidate.trim());
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function analyzeBusinessScenarioWithAi(
  chatHistory: AiChatMessage[],
  catalog: CatalogData,
  currentInput: SolutionInput,
  settings: AiSettingsState
): Promise<{ replyText: string; recommendation?: AiRecommendation; usedSource: 'cloud' | 'local_heuristic' }> {
  const activeProvider = settings.providers.find((p) => p.id === settings.activeProviderId) ?? settings.providers[0];
  const latestUserMsg = [...chatHistory].reverse().find((m) => m.role === 'user')?.content ?? '';

  if (!isProviderConfigured(activeProvider)) {
    const local = analyzeBusinessScenarioLocally(latestUserMsg, catalog, currentInput);
    return { ...local, usedSource: 'local_heuristic' };
  }

  const sysPrompt = buildAdvisorSystemPrompt(catalog);
  const apiMessages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: sysPrompt },
    ...chatHistory.slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    })),
  ];

  const rawReply = await sendLlmRequest(activeProvider, apiMessages, settings.useLocalProxy);
  const jsonBlock = extractJsonBlock(rawReply);
  const cleanText = rawReply.replace(/```json[\s\S]*?```/gi, '').trim();

  if (jsonBlock) {
    const rec = sanitizeAiRecommendation(jsonBlock, catalog, currentInput, 'cloud');
    return { replyText: cleanText || rec.analysisSummary, recommendation: rec, usedSource: 'cloud' };
  }

  // Fallback parse: still return natural language response smoothly
  return { replyText: cleanText, usedSource: 'cloud' };
}

export function recommendationToInputPatch(
  rec: AiRecommendation,
  catalog: CatalogData
): Partial<SolutionInput> {
  const srv = catalog.servers.find((s) => s.id === rec.serverId) ?? catalog.servers[0];
  const model = catalog.models.find((m) => m.id === rec.modelId) ?? catalog.models[0];
  const tier = WIZARD_RELIABILITY_TIERS.find((t) => t.id === rec.reliabilityTier) ?? WIZARD_RELIABILITY_TIERS[1];
  const isLlm = (model.modality ?? 'llm') === 'llm';
  const tierPatch = tier.buildPatch(srv.ecosystem, isLlm);

  return {
    ...tierPatch,
    modelId: rec.modelId,
    precision: rec.precision,
    additionalModels: rec.additionalModels,
    multiModelMode: rec.multiModelMode,
    serverId: rec.serverId,
    sizingMode: rec.sizingMode,
    manualServerCount: rec.manualServerCount,
    targetConcurrency: rec.targetConcurrency,
    dutyCycleHoursPerDay: rec.dutyCycleHoursPerDay,
    coolingType: rec.coolingType,
    rackPowerLimitKw: rec.coolingType === 'liquid' ? 50 : 26,
    pue: rec.coolingType === 'liquid' ? 1.18 : 1.38,
    networkBoundaryMode: rec.networkBoundaryMode,
    enableTokenGatewayHa: rec.enableTokenGatewayHa,
    enablePerimeterFirewall: rec.enablePerimeterFirewall,
    enableBastionHost: rec.enableBastionHost,
    enableNetworkMgmtNode: rec.enableNetworkMgmtNode,
    ...(rec.clusterOrchestrator ? { clusterOrchestrator: rec.clusterOrchestrator } : {}),
    ...(srv.ecosystem === 'Domestic' ? { inferenceEngine: 'MindIE' } : {}),
    ...(rec.customerName ? { customerName: rec.customerName } : {}),
    ...(rec.projectTitle ? { projectTitle: rec.projectTitle, name: rec.projectTitle } : {}),
    cloudApiPricePerMTokens:
      model.modality === 'video' ? 1.8 : model.modality === 'image' ? 35 : model.modality === 'audio' ? 6.0 : 5.5,
  };
}
