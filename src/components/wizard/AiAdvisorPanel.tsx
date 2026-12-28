import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Send,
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
import { AiApprovalGate } from '../ui/AiApprovalGate';
import { AiHonestThinking, type ThinkingStepItem } from '../ui/AiHonestThinking';

interface AiAdvisorPanelProps {
  messages: AiChatMessage[];
  onMessagesChange: (next: AiChatMessage[]) => void;
  aiSettings: AiSettingsState;
  catalog: CatalogData;
  currentInput: SolutionInput;
  onApplyRecommendation: (rec: AiRecommendation, target: 'summary' | 'step2') => void;
  onUndoApply?: (previousSnapshot: SolutionInput) => void;
  compact?: boolean;
}

const SAMPLE_PROMPTS = [
  '300人软件公司做私有代码助手，纯内网不出网，预算300万',
  '短剧工厂四模型混部（H3+V4.1+FLUX+配音），支持外网访问',
  '预算有限想用 RTX 5090 搭电商 4K 海报出图工厂',
  '政务信创中心，要求国产昇腾芯片和等保三级物理隔离',
];

const THINKING_PLAN = [
  { id: 'parse', label: '解析业务规模、并发预期与预算边界' },
  { id: 'model', label: '匹配主力与多模态混部模型及显存开销' },
  { id: 'infra', label: '校验算力节点、散热方式与等保安全隔离' },
  { id: 'pack', label: '生成可审阅的架构变更配置卡' },
];

export const AiAdvisorPanel: React.FC<AiAdvisorPanelProps> = ({
  messages,
  onMessagesChange,
  aiSettings,
  catalog,
  currentInput,
  onApplyRecommendation,
  onUndoApply,
  compact = false,
}) => {
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [thinkingSteps, setThinkingSteps] = useState<ThinkingStepItem[]>([]);
  const [thinkingTotalMs, setThinkingTotalMs] = useState(0);

  const cancelledRef = useRef(false);
  const timerRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const activeProvider =
    aiSettings.providers.find((p) => p.id === aiSettings.activeProviderId) ?? aiSettings.providers[0];
  const cloudReady = isProviderConfigured(activeProvider);

  const stopThinkingClock = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = 0;
    }
  };

  const handleStop = () => {
    cancelledRef.current = true;
    stopThinkingClock();
    setLoading(false);
    setThinkingSteps((prev) =>
      prev.map((s) => (s.status === 'active' ? { ...s, status: 'pending' } : s))
    );
  };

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
    cancelledRef.current = false;

    const startedAt = performance.now();
    setThinkingTotalMs(0);
    setThinkingSteps(
      THINKING_PLAN.map((p, idx) => ({
        id: p.id,
        label: p.label,
        status: idx === 0 ? 'active' : 'pending',
      }))
    );

    stopThinkingClock();
    timerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      setThinkingTotalMs(elapsed);
      const stageIdx = Math.min(THINKING_PLAN.length - 1, Math.floor(elapsed / 380));
      setThinkingSteps(
        THINKING_PLAN.map((p, idx) => ({
          id: p.id,
          label: p.label,
          status: idx < stageIdx ? 'done' : idx === stageIdx ? 'active' : 'pending',
          durationMs: idx < stageIdx ? 380 : idx === stageIdx ? Math.max(80, elapsed - idx * 380) : undefined,
        }))
      );
    }, 90);

    try {
      const res = await analyzeBusinessScenarioWithAi(nextHistory, catalog, currentInput, aiSettings);
      if (cancelledRef.current) return;

      const finalElapsed = Math.max(240, performance.now() - startedAt);
      stopThinkingClock();
      setThinkingTotalMs(finalElapsed);
      const perStep = Math.round(finalElapsed / THINKING_PLAN.length);
      setThinkingSteps(
        THINKING_PLAN.map((p) => ({
          id: p.id,
          label: p.label,
          status: 'done',
          durationMs: perStep,
        }))
      );

      const botMsg: AiChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: res.replyText,
        createdAt: new Date().toISOString(),
        recommendation: res.recommendation,
      };
      onMessagesChange([...nextHistory, botMsg]);
    } catch (err) {
      if (cancelledRef.current) return;
      stopThinkingClock();
      setThinkingSteps([]);
      const errMsg: AiChatMessage = {
        id: `msg-e-${Date.now()}`,
        role: 'assistant',
        content: `调用「${activeProvider.name}」失败：${err instanceof Error ? err.message : String(err)}。请检查右上角 ⚙️ 模型设置的 URL / API Key / Model ID 或开启「本地代理防跨域」。`,
        createdAt: new Date().toISOString(),
        error: true,
      };
      onMessagesChange([...nextHistory, errMsg]);
    } finally {
      stopThinkingClock();
      setLoading(false);
    }
  };

  return (
    <div className={`neural-card border-beam rounded-2xl overflow-hidden flex flex-col ${compact ? 'h-full' : ''}`}>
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
              用白话描述人数、业务、预算与内外网要求，先审批变更差异再一键写入方案
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onMessagesChange([]);
                setThinkingSteps([]);
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              title="清空对话"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className={`p-3.5 space-y-3 overflow-y-auto ${compact ? 'flex-1 min-h-0' : 'max-h-[340px] min-h-[160px]'}`}>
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
                <AiApprovalGate
                  recommendation={m.recommendation}
                  currentInput={currentInput}
                  catalog={catalog}
                  onApprove={onApplyRecommendation}
                  onUndoApply={onUndoApply}
                />
              )}
            </div>
          ))
        )}

        {(loading || thinkingSteps.length > 0) && (
          <AiHonestThinking
            active={loading}
            steps={thinkingSteps}
            totalMs={thinkingTotalMs}
            providerLabel={cloudReady ? activeProvider.name : '本地规则引擎'}
            onStop={handleStop}
          />
        )}
      </div>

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
