import React, { useState } from 'react';
import {
  ArrowRight,
  Bot,
  Loader2,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { analyzeBusinessScenarioWithAi, isProviderConfigured } from '../../engine/aiAdvisor';
import type { CatalogData } from '../../engine/calculator';
import type {
  AiChatMessage,
  AiRecommendation,
  AiSettingsState,
  SolutionInput,
} from '../../types';

interface AiAdvisorPanelProps {
  messages: AiChatMessage[];
  onMessagesChange: (next: AiChatMessage[]) => void;
  aiSettings: AiSettingsState;
  catalog: CatalogData;
  currentInput: SolutionInput;
  onApplyRecommendation: (rec: AiRecommendation, target: 'summary' | 'step2') => void;
  compact?: boolean;
}

const SAMPLE_PROMPTS = [
  '300人软件公司做私有代码助手，纯内网不出网，预算300万',
  '短剧工厂四模型混部（H3+V4.1+FLUX+配音），支持外网访问',
  '预算有限想用 RTX 5090 搭电商 4K 海报出图工厂',
  '政务信创中心，要求国产昇腾芯片和等保三级物理隔离',
];

export const AiAdvisorPanel: React.FC<AiAdvisorPanelProps> = ({
  messages,
  onMessagesChange,
  aiSettings,
  catalog,
  currentInput,
  onApplyRecommendation,
  compact = false,
}) => {
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);

  const activeProvider =
    aiSettings.providers.find((p) => p.id === aiSettings.activeProviderId) ?? aiSettings.providers[0];
  const cloudReady = isProviderConfigured(activeProvider);

  const handleSend = async (rawText?: string) => {
    const text = (rawText ?? draft).trim();
    if (!text || loading) return;

    const userMsg: AiChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    onMessagesChange(nextHistory);
    setDraft('');
    setLoading(true);

    try {
      const res = await analyzeBusinessScenarioWithAi(nextHistory, catalog, currentInput, aiSettings);
      const botMsg: AiChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: res.replyText,
        createdAt: new Date().toISOString(),
        recommendation: res.recommendation,
      };
      onMessagesChange([...nextHistory, botMsg]);
    } catch (err) {
      const errMsg: AiChatMessage = {
        id: `msg-e-${Date.now()}`,
        role: 'assistant',
        content: `调用「${activeProvider.name}」失败：${err instanceof Error ? err.message : String(err)}。请检查右上角 ⚙️ 模型设置的 URL / API Key / Model ID 或开启「本地代理防跨域」。`,
        createdAt: new Date().toISOString(),
        error: true,
      };
      onMessagesChange([...nextHistory, errMsg]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`neural-card border-beam rounded-2xl overflow-hidden flex flex-col ${compact ? 'h-full' : ''}`}>
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="truncate">AI 业务场景分析智能体</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[9.5px] font-semibold shrink-0 ${
                  cloudReady
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {cloudReady ? `云端: ${activeProvider.name}` : '免 Key 本地分析模式'}
              </span>
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
              用白话描述人数、业务、预算与内外网要求，自动为你选好后面所有方案参数
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => onMessagesChange([])}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              title="清空对话"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Chat Transcript */}
      <div className={`p-3.5 space-y-3 overflow-y-auto ${compact ? 'flex-1 min-h-0' : 'max-h-[300px] min-h-[160px]'}`}>
        {messages.length === 0 ? (
          <div className="space-y-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              可以直接点选下面 4 个典型客户需求试试看，或者自己输入描述：
            </div>
            <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-2'} gap-2`}>
              {SAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void handleSend(prompt)}
                  className="text-left px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-white/5 hover:border-rose-400 dark:hover:border-amber-400/60 text-[11.5px] text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 inline mr-1.5 text-rose-500 dark:text-amber-400" />
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col gap-2 ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950 font-medium'
                    : m.error
                    ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200'
                    : 'bg-white/85 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-100'
                }`}
              >
                {m.content}
              </div>

              {m.recommendation && (
                <div className="w-full max-w-[96%] rounded-xl border border-indigo-200/90 dark:border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-950/35 p-3 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      AI 推荐方案配置卡
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 text-[9.5px] font-mono text-indigo-700 dark:text-indigo-300">
                      {m.recommendation.source === 'cloud' ? '云端大模型生成' : '本地规则引擎'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="rounded-lg bg-white/75 dark:bg-slate-900/60 px-2.5 py-1.5">
                      <div className="text-[9.5px] text-slate-400">推荐模型</div>
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {catalog.models.find((item) => item.id === m.recommendation!.modelId)?.name.split('(')[0].trim()}
                        {m.recommendation.additionalModels.length > 0 && ` +${m.recommendation.additionalModels.length}混部`}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/75 dark:bg-slate-900/60 px-2.5 py-1.5">
                      <div className="text-[9.5px] text-slate-400">算力规格</div>
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {m.recommendation.manualServerCount ?? 4}台 · {catalog.servers.find((s) => s.id === m.recommendation!.serverId)?.gpuModel}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/75 dark:bg-slate-900/60 px-2.5 py-1.5">
                      <div className="text-[9.5px] text-slate-400">散热方式</div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {m.recommendation.coolingType === 'liquid' ? '高密液冷' : '普通风冷'}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/75 dark:bg-slate-900/60 px-2.5 py-1.5">
                      <div className="text-[9.5px] text-slate-400">安全边界</div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {m.recommendation.networkBoundaryMode === 'air_gapped'
                          ? '等保三级气隙'
                          : m.recommendation.networkBoundaryMode === 'dmz_hybrid'
                          ? 'DMZ 内外网'
                          : '纯内网'}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      id="btn-ai-apply-summary"
                      onClick={() => onApplyRecommendation(m.recommendation!, 'summary')}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white dark:bg-amber-400 dark:hover:bg-amber-300 dark:text-slate-950 text-[11px] font-bold shadow-xs cursor-pointer"
                    >
                      <span>一键应用并直达总览</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      id="btn-ai-apply-step"
                      onClick={() => onApplyRecommendation(m.recommendation!, 'step2')}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-indigo-300 dark:border-indigo-600 bg-white/80 dark:bg-slate-900/60 text-[11px] font-semibold text-indigo-700 dark:text-indigo-200 hover:opacity-90 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>应用并逐步微调</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500 dark:text-amber-400" />
            <span>正在分析业务需求并匹配最合理的硬件与安全架构…</span>
          </div>
        )}
      </div>

      {/* Input Box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="p-3 border-t border-slate-200/70 dark:border-white/10 flex items-center gap-2 shrink-0 bg-white/40 dark:bg-slate-950/30"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="例如：我们是 500 人电商公司，想做私有客服 + 4K 出图，预算 400 万…"
          className="flex-1 rounded-full border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-900 px-4 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40 dark:focus:ring-amber-400/40"
        />
        <button
          type="submit"
          disabled={!draft.trim() || loading}
          className="flex items-center gap-1 px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-600 text-white dark:bg-amber-400 dark:hover:bg-amber-300 dark:text-slate-950 text-xs font-bold disabled:opacity-45 shrink-0 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>分析</span>
        </button>
      </form>
    </div>
  );
};
