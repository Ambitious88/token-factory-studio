import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { isProviderConfigured, testProviderConnection } from '../engine/aiAdvisor';
import type { AiApiProtocol, AiProviderConfig, AiSettingsState } from '../types';

interface AiSettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AiSettingsState;
  onSaveSettings: (next: AiSettingsState) => void;
}

export const AiSettingsModal: React.FC<AiSettingsModalProps> = ({
  open,
  onClose,
  settings,
  onSaveSettings,
}) => {
  const [selectedId, setSelectedId] = useState(settings.activeProviderId);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  if (!open) return null;

  const selected =
    settings.providers.find((p) => p.id === selectedId) ?? settings.providers[0];

  const updateProvider = (id: string, patch: Partial<AiProviderConfig>) => {
    setTestResult(null);
    onSaveSettings({
      ...settings,
      providers: settings.providers.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  };

  const handleSelectActive = (id: string) => {
    setSelectedId(id);
    setTestResult(null);
    onSaveSettings({ ...settings, activeProviderId: id });
  };

  const handleAddCustom = () => {
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const nextProvider: AiProviderConfig = {
      id,
      name: '自定义云端 / 私有供应商',
      isPreset: false,
      protocol: 'openai_compatible',
      baseUrl: 'https://api.example.com/v1',
      apiKey: '',
      model: 'gpt-4o-mini',
      note: '支持任意 OpenAI 兼容或 Anthropic 原生协议接口',
    };
    onSaveSettings({
      ...settings,
      activeProviderId: id,
      providers: [...settings.providers, nextProvider],
    });
    setSelectedId(id);
    setTestResult(null);
  };

  const handleDeleteCustom = (id: string) => {
    const remaining = settings.providers.filter((p) => p.id !== id);
    if (remaining.length === 0) return;
    const nextActive = settings.activeProviderId === id ? remaining[0].id : settings.activeProviderId;
    onSaveSettings({
      ...settings,
      activeProviderId: nextActive,
      providers: remaining,
    });
    setSelectedId(nextActive);
    setTestResult(null);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testProviderConnection(selected, settings.useLocalProxy);
    setTesting(false);
    setTestResult({ ok: res.ok, message: res.message });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                AI 智能体与云端模型供应商设置
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                支持 DeepSeek / 百炼 / 智谱 / Kimi / MiniMax / 火山方舟 / OpenAI / Claude / Gemini / OpenRouter / 本地 Ollama 及任意自定义接口
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left Provider List */}
          <div className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex flex-col bg-slate-50/70 dark:bg-slate-950/40">
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800">
              <button
                type="button"
                id="btn-ai-add-custom-provider"
                onClick={handleAddCustom}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl border border-dashed border-rose-400 dark:border-amber-400/60 bg-rose-50/60 dark:bg-amber-400/10 text-xs font-bold text-rose-600 dark:text-amber-300 hover:opacity-90 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                添加自定义供应商
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-48 md:max-h-none">
              {settings.providers.map((p) => {
                const isSelected = p.id === selected.id;
                const isActive = p.id === settings.activeProviderId;
                const configured = isProviderConfigured(p);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectActive(p.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-all flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-white dark:bg-slate-800 shadow-xs ring-1 ring-rose-500/50 dark:ring-amber-400/50 font-bold text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 truncate">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            configured ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                          }`}
                        />
                        <span className="truncate">{p.name}</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5 pl-3">
                        {p.model}
                      </div>
                    </div>
                    {isActive && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/15 dark:bg-amber-400/20 text-rose-600 dark:text-amber-300 text-[9px] font-bold shrink-0">
                        当前
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Provider Editor */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  {selected.name}
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-medium">
                    {selected.isPreset ? '内置预设' : '自定义'}
                  </span>
                </div>
                {selected.note && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{selected.note}</p>
                )}
              </div>
              {!selected.isPreset && (
                <button
                  type="button"
                  onClick={() => handleDeleteCustom(selected.id)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  删除
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-200">供应商显示名称</span>
                <input
                  type="text"
                  value={selected.name}
                  onChange={(e) => updateProvider(selected.id, { name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-200">接口协议类型</span>
                <select
                  value={selected.protocol}
                  onChange={(e) => updateProvider(selected.id, { protocol: e.target.value as AiApiProtocol })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="openai_compatible">OpenAI 兼容协议 (/chat/completions)</option>
                  <option value="anthropic">Anthropic 原生协议 (/messages)</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-200">Base URL（接口地址）</span>
              <input
                type="text"
                value={selected.baseUrl}
                onChange={(e) => updateProvider(selected.id, { baseUrl: e.target.value })}
                placeholder="例如：https://api.deepseek.com/v1"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-200">API Key</span>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={selected.apiKey}
                    onChange={(e) => updateProvider(selected.id, { apiKey: e.target.value })}
                    placeholder={selected.id === 'ollama' ? '本地免 Key 可留空' : 'sk-...'}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 pl-3 pr-9 py-2 font-mono text-xs text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Model ID（模型名称）</span>
                <input
                  type="text"
                  value={selected.model}
                  onChange={(e) => updateProvider(selected.id, { model: e.target.value })}
                  placeholder="例如：deepseek-chat / qwen-max"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            {/* CORS Proxy Toggle */}
            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-800 dark:text-slate-100">使用本地代理转发防跨域（推荐）</div>
                <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  自动走本地 <code>/api/llm-proxy</code>（未来 EXE 桌面端自动切换原生 IPC 转发），解决 Anthropic / 火山方舟 / 内网网关 CORS 报错
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.useLocalProxy}
                onChange={(e) => onSaveSettings({ ...settings, useLocalProxy: e.target.checked })}
                className="w-4 h-4 accent-rose-500 shrink-0"
              />
            </label>

            {/* Security Notice */}
            <div className="flex items-start gap-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/50 px-3.5 py-2.5 text-[11px] text-amber-800 dark:text-amber-200">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>密钥隐私保护</strong>：API Key 仅保存在本机 <code>localStorage</code>（未来桌面端可存系统凭据库），<strong>绝不会</strong>随方案 JSON 或导出台账泄露。未填写 Key 时，向导仍会自动启用「免 Key 本地规则分析体验模式」。
              </div>
            </div>

            {/* Test Button & Feedback */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={testing}
                onClick={handleTest}
                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white dark:bg-amber-400 dark:hover:bg-amber-300 dark:text-slate-950 text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {testing ? '正在测试连通性…' : '测试连通性'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                保存并关闭
              </button>
            </div>

            {testResult && (
              <div
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[11.5px] ${
                  testResult.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-200'
                    : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/30 dark:text-rose-200'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span className="break-all">{testResult.message}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
