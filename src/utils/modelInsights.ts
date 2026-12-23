import { PRECISION_BYTES } from '../data/catalog';
import type { ModelModality, ModelSpec, Precision, ServerSpec } from '../types';

export interface ModelPrecisionVram {
  precision: Precision;
  weightVramGB: number;
  minHardwareHint: string;
  isDefault: boolean;
}

export interface ModelProfile {
  modality: ModelModality;
  modalityLabel: string;
  scenarios: string[];
  highlights: string[];
  deploymentAdvice: string;
  vramTable: ModelPrecisionVram[];
  recommendedCompanionIds: string[];
}

const MODALITY_LABELS: Record<ModelModality, string> = {
  llm: '大语言模型 LLM',
  omni: '全模态 Omni / VLM',
  embedding: '向量嵌入 Embedding',
  rerank: '精排重排 Reranker',
  ocr: '文档解析 OCR',
  guard: '安全护栏 Guardrail',
  video: '视频生成 Video DiT',
  image: '图像生成 Image DiT',
  audio: '语音合成 TTS',
  asr: '语音识别 ASR',
};

function getMinHardwareHint(weightVramGB: number): string {
  const needed = weightVramGB / 0.82; // leave headroom for KV/activations
  if (needed <= 22) return '单卡 24GB 即可（RTX 4090 / L4）';
  if (needed <= 30) return '单卡 32GB 即可（RTX 5090）';
  if (needed <= 76) return '单卡 80–96GB（RTX PRO 6000 / A100 / H100）';
  if (needed <= 135) return '单卡 141–192GB（H200 / B200）或 2×96GB';
  if (needed <= 340) return '单台 4–8×RTX PRO 6000（PCIe）或 4×H200';
  if (needed <= 720) return '单台 8×H200 SXM（1.1TB）或 8×B200';
  return '多台 8×H200 / B200 或 16×昇腾 910C 集群';
}

function getBaseScenarios(model: ModelSpec, modality: ModelModality): string[] {
  if (model.category === 'Code') {
    return ['IDE 实时代码补全 (FIM)', '仓库级 Agent 编程', '自动化 Code Review', '单测生成与 Bug 修复'];
  }
  switch (modality) {
    case 'llm':
      if (model.isClosedSource) {
        return ['企业级旗舰推理与规划', '复杂代码 / Agent 编排', '多模态与长文深度分析', '云端高并发 API 调用'];
      }
      if (model.maxContextK >= 500) {
        return ['企业私有对话 / 知识库', '1M 超长文档研报分析', '多步骤 AI Agent 规划', '研发编程 Copilot'];
      }
      if (model.totalParamsB <= 40) {
        return ['部门级低延迟对话助手', '单卡私有化 PoC 验证', '工具调用 / Function Call', '高并发客服问答'];
      }
      return ['企业级智能问答中台', '公文写作与摘要', '智能体工作流编排', '研发辅助与推理'];
    case 'omni':
      return ['音视频实时互动助手', '图文音多模态理解', '智能座舱 / 陪伴机器人', '多模态客服质检'];
    case 'embedding':
      return ['企业 RAG 知识库向量化', '语义搜索与相似匹配', '跨模态以图搜图', '文档去重与聚类'];
    case 'rerank':
      return ['RAG 召回结果精排', '企业搜索相关性打分', '智能客服候选答案排序', '长合同条款精准匹配'];
    case 'ocr':
      return ['复杂表格 / 财报解析', '学术公式转 Markdown', '扫描件合同结构化抽取', '知识库批量 PDF 入库'];
    case 'guard':
      return ['Token 网关旁路合规审核', '越狱与提示注入拦截', '政企/金融内容风控', '多模态图文安全分类'];
    case 'video':
      return ['AI 短剧 / 漫剧批量出片', '电商广告短视频生成', '图生视频 / 首尾帧控制', '分镜动态预演'];
    case 'image':
      return ['电商商品海报批量出图', '中文微字排版与品牌设计', '多参考图一致性视觉', '创意分镜与原画'];
    case 'audio':
      return ['短剧 / 有声书情感配音', '3 秒零样本音色克隆', '方言与多语种播报', '智能外呼语音合成'];
    case 'asr':
      return ['智能呼叫中心实时转写', '会议纪要自动生成', '短视频字幕自动提取', '方言与情感语音识别'];
  }
}

function getCompanionIds(model: ModelSpec, modality: ModelModality): string[] {
  if (modality === 'llm' || modality === 'omni') {
    return ['bge-m3', 'bge-reranker-v2-m3', 'deepseek-ocr-3b', 'qwen3guard-8b'].filter((id) => id !== model.id);
  }
  if (modality === 'embedding') {
    return ['deepseek-v41-flash', 'bge-reranker-v2-m3', 'deepseek-ocr-3b'].filter((id) => id !== model.id);
  }
  if (modality === 'rerank') {
    return ['deepseek-v41-flash', 'bge-m3', 'deepseek-ocr-3b'].filter((id) => id !== model.id);
  }
  if (modality === 'ocr') {
    return ['deepseek-v41-flash', 'bge-m3', 'bge-reranker-v2-m3'].filter((id) => id !== model.id);
  }
  if (modality === 'guard') {
    return ['deepseek-v41-flash', 'qwen3-coder-30b-a3b', 'bge-m3'].filter((id) => id !== model.id);
  }
  if (modality === 'video') {
    return ['deepseek-v41-flash', 'flux2-dev-32b', 'cosyvoice3-15b'].filter((id) => id !== model.id);
  }
  if (modality === 'image') {
    return ['minimax-h3-33b', 'deepseek-v41-flash', 'qwen3guard-8b'].filter((id) => id !== model.id);
  }
  if (modality === 'audio') {
    return ['deepseek-v41-flash', 'whisper-large-v3-turbo', 'minimax-h3-33b'].filter((id) => id !== model.id);
  }
  // asr
  return ['deepseek-v41-flash', 'cosyvoice3-15b', 'qwen3guard-8b'].filter((id) => id !== model.id);
}

export function getModelProfile(model: ModelSpec): ModelProfile {
  const modality: ModelModality = model.modality ?? 'llm';
  const modalityLabel = MODALITY_LABELS[modality];
  const scenarios = getBaseScenarios(model, modality);

  if (model.isClosedSource) {
    const closedHighlights: string[] = [
      '闭源商用模型：仅提供云端官方 API / 生态网关调用，不支持下载权重至本地 GPU',
      `计费模式：${model.apiPricingHint || '按调用量计费（官方 / 中转 API）'}`,
    ];
    if (model.maxContextK >= 1000) {
      closedHighlights.push(`超长上下文窗口：${model.maxContextK / 1000}M Tokens`);
    } else if (model.maxContextK > 0) {
      closedHighlights.push(`最大上下文窗口：${model.maxContextK}K Tokens`);
    }
    if (model.isMultimodal) {
      closedHighlights.push('原生多模态输入理解能力');
    }
    if (model.nativeAudio) {
      closedHighlights.push('原生音画同步 / 音频直出能力');
    }
    closedHighlights.push(`接入方式：${model.recommendedEngine}`);

    return {
      modality,
      modalityLabel,
      scenarios,
      highlights: closedHighlights,
      deploymentAdvice:
        '该模型未开放权重，无法直接部署于本地服务器。若业务允许数据出域或需调用顶级闭源能力，建议前往「Token 算账」测算官方直连与中转 Token 成本；若涉密/需内网私有化部署，请优先评估右侧推荐的开源平替模型。',
      vramTable: [],
      recommendedCompanionIds: model.openSourceAlternatives ?? getCompanionIds(model, modality),
    };
  }

  const highlights: string[] = [];
  if (model.isMoE) {
    highlights.push(`MoE 稀疏架构：总参 ${model.totalParamsB}B / 单 Token 激活 ${model.activeParamsB}B`);
  } else {
    highlights.push(`Dense 稠密架构：${model.totalParamsB}B 参数规模`);
  }
  if (model.prefillActiveParamsB) {
    highlights.push(`非对称 CED 编解码：${model.prefillActiveParamsB}B 预填充 / ${model.activeParamsB}B 解码`);
  }
  if (model.engramParamsB) {
    highlights.push(`Engram ${model.engramParamsB}B 稀疏条件记忆模块`);
  }
  if (model.maxContextK >= 1000) {
    highlights.push(`原生超长上下文：${model.maxContextK / 1000}M Tokens`);
  } else if (model.maxContextK > 0) {
    highlights.push(`最大上下文窗口：${model.maxContextK}K Tokens`);
  }
  if (model.isMultimodal) {
    highlights.push('原生多模态输入理解能力');
  }
  if (model.nativeAudio) {
    highlights.push('原生音画同步 / 音频直出能力');
  }
  if (model.kvType === 'CSA2' || model.kvType === 'MLA') {
    highlights.push(`${model.kvType} 极致 KV Cache 压缩，显著提升高并发`);
  }
  highlights.push(`推荐推理引擎：${model.recommendedEngine}`);

  const vramTable: ModelPrecisionVram[] = model.supportedPrecisions.map((precision) => {
    const bpp = PRECISION_BYTES[precision];
    const extra = model.baseVramExtraGB ?? 0;
    const weightVramGB = Math.round((model.totalParamsB * bpp * 1.07 + extra) * 10) / 10;
    return {
      precision,
      weightVramGB,
      minHardwareHint: getMinHardwareHint(weightVramGB),
      isDefault: precision === model.defaultPrecision,
    };
  });

  const deploymentAdvice =
    modality === 'llm' || modality === 'omni'
      ? model.totalParamsB >= 200
        ? '建议搭配 SGLang / GPUStack 开启 PD 分离与 KV 多级卸载，可显著降低长文本首字延迟（TTFT）并提升并发吞吐。'
        : '轻量高性价比模型，单卡或双卡即可高并发部署，适合作为部门主力助手或与旗舰大模型混部降低日常调用成本。'
      : modality === 'embedding' || modality === 'rerank' || modality === 'guard' || modality === 'asr'
      ? '显存占用极低，适合仅分配 5%–15% 算力池（或 1 张卡多实例 DP）与主力 LLM 同集群混部，一站式补齐 RAG / 合规 / 语音链路。'
      : modality === 'ocr'
      ? '建议部署为文档入库异步流水线，配合 Embedding 与 Reranker 模型构建高精度知识库预处理中心。'
      : '生成式扩散/音频模型建议独立算力池部署（DP 多实例），视频模型 1080P 长片段可按 Ulysses SP2/SP4 并行加速。';

  return {
    modality,
    modalityLabel,
    scenarios,
    highlights,
    deploymentAdvice,
    vramTable,
    recommendedCompanionIds: getCompanionIds(model, modality),
  };
}

export function buildCatalogExportJson(models: ModelSpec[], servers: ServerSpec[]): string {
  const payload = {
    patchVersion: new Date().toISOString().slice(0, 10),
    description: 'TokenFactory Studio 模型与服务器目录导出模板（修改后可通过「导入本地 JSON」或托管为在线热更新包）',
    models,
    servers,
  };
  return JSON.stringify(payload, null, 2);
}
