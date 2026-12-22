import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { CatalogData } from '../engine/calculator';
import type { Ecosystem, KvType, ModelModality, ModelSpec, ServerFormFactor, ServerSpec } from '../types';

interface CatalogModalProps {
  open: boolean;
  onClose: () => void;
  catalog: CatalogData;
  onSaveModel: (model: ModelSpec) => void;
  onDeleteModel: (id: string) => void;
  onSaveServer: (server: ServerSpec) => void;
  onDeleteServer: (id: string) => void;
}

export const CatalogModal: React.FC<CatalogModalProps> = ({
  open,
  onClose,
  catalog,
  onSaveModel,
  onDeleteModel,
  onSaveServer,
  onDeleteServer,
}) => {
  const [tab, setTab] = useState<'models' | 'servers'>('models');
  const [newModel, setNewModel] = useState({
    name: '',
    vendor: 'Custom',
    modality: 'llm' as ModelModality,
    totalParamsB: 100,
    activeParamsB: 100,
    isMoE: false,
    kvType: 'GQA' as KvType,
    kvBytesKB: 256,
    description: '自定义大模型配置',
  });
  const [newServer, setNewServer] = useState({
    name: '',
    ecosystem: 'Domestic' as Ecosystem,
    formFactor: 'PCIe' as ServerFormFactor,
    supportsNativeFp4: false,
    hasNvlinkOrHccs: false,
    gpuModel: 'NPU-X',
    gpuCount: 8,
    vramPerGpuGB: 96,
    hbmBandwidthTBps: 2.0,
    fp8TflopsPerGpu: 600,
    unitHeightU: 4,
    typicalPowerKw: 5.5,
    maxPowerKw: 6.8,
    cooling: 'air' as 'air' | 'liquid',
    rdmaNicCount: 8,
    rdmaNicSpeedGbps: 200,
    unitPriceWan: 120,
    interconnect: 'PCIe 5.0 x16',
  });

  if (!open) return null;

  const handleAddModel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newModel.name.trim()) return;
    onSaveModel({
      id: `custom-m-${Date.now()}`,
      name: newModel.name.trim(),
      vendor: newModel.vendor || 'Custom',
      modality: newModel.modality,
      totalParamsB: Math.max(1, Number(newModel.totalParamsB)),
      activeParamsB: newModel.isMoE ? Math.max(1, Number(newModel.activeParamsB)) : Math.max(1, Number(newModel.totalParamsB)),
      isMoE: newModel.isMoE,
      kvType: newModel.modality === 'video' || newModel.modality === 'image' ? 'DiT' : newModel.kvType,
      kvBytesPerTokenFp16: Math.max(0, Number(newModel.kvBytesKB)) * 1024,
      maxContextK: 128,
      supportedPrecisions: ['FP8', 'BF16', 'INT4'],
      defaultPrecision: 'FP8',
      recommendedEngine: newModel.modality === 'video' || newModel.modality === 'image' ? 'xDiT / Diffusers' : 'vLLM / SGLang',
      description: newModel.description || '自定义模型',
      isCustom: true,
    });
    setNewModel((m) => ({ ...m, name: '' }));
  };

  const handleAddServer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newServer.name.trim()) return;
    onSaveServer({
      id: `custom-s-${Date.now()}`,
      name: newServer.name.trim(),
      referenceModel: '用户自定义硬件规格',
      ecosystem: newServer.ecosystem,
      formFactor: newServer.formFactor,
      hasNvlinkOrHccs: newServer.hasNvlinkOrHccs,
      supportsNativeFp4: newServer.supportsNativeFp4,
      pcieGen: 5,
      gpuModel: newServer.gpuModel || 'AI Card',
      gpuCount: Math.max(1, Number(newServer.gpuCount)),
      vramPerGpuGB: Math.max(8, Number(newServer.vramPerGpuGB)),
      hbmBandwidthTBps: Math.max(0.2, Number(newServer.hbmBandwidthTBps)),
      fp8TflopsPerGpu: Math.max(50, Number(newServer.fp8TflopsPerGpu)),
      hostRamGB: 1024,
      localNvmeTB: 15.4,
      rdmaNicCount: Math.max(1, Number(newServer.rdmaNicCount)),
      rdmaNicSpeedGbps: Number(newServer.rdmaNicSpeedGbps),
      storageNicCount: 2,
      storageNicSpeedGbps: 100,
      unitHeightU: Math.max(1, Number(newServer.unitHeightU)),
      maxPowerKw: Math.max(0.5, Number(newServer.maxPowerKw)),
      typicalPowerKw: Math.max(0.5, Number(newServer.typicalPowerKw)),
      weightKg: 80,
      cooling: newServer.cooling,
      unitPriceWan: Math.max(1, Number(newServer.unitPriceWan)),
      interconnect: newServer.interconnect,
      recommendedSoftware: newServer.ecosystem === 'Domestic' ? '国产适配推理栈' : 'CUDA + vLLM / SGLang',
      isCustom: true,
    });
    setNewServer((s) => ({ ...s, name: '' }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-4xl max-h-[86vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-700">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">模型与硬件规格库管理</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">支持浏览预置双生态机型与模型，并新增自定义 SKU（自动保存在本地）</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-2 px-5 pt-3 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold">
          <button
            onClick={() => setTab('models')}
            className={`pb-2.5 px-2 border-b-2 transition-colors ${
              tab === 'models' ? 'border-blue-600 text-blue-600 dark:text-blue-400' : 'border-transparent text-slate-500'
            }`}
          >
            大模型库 ({catalog.models.length})
          </button>
          <button
            onClick={() => setTab('servers')}
            className={`pb-2.5 px-2 border-b-2 transition-colors ${
              tab === 'servers' ? 'border-blue-600 text-blue-600 dark:text-blue-400' : 'border-transparent text-slate-500'
            }`}
          >
            算力服务器库 ({catalog.servers.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {tab === 'models' ? (
            <>
              <form onSubmit={handleAddModel} className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-3.5 space-y-2.5">
                <div className="font-semibold text-blue-800 dark:text-blue-300 flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> 新增自定义模型
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="col-span-2 text-[10px] text-slate-500">
                    模型名称
                    <input
                      required
                      placeholder="如 Qwen3-120B"
                      value={newModel.name}
                      onChange={(e) => setNewModel({ ...newModel, name: e.target.value })}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="text-[10px] text-slate-500">
                    总参数量 (B)
                    <input
                      type="number"
                      min={1}
                      value={newModel.totalParamsB}
                      onChange={(e) => setNewModel({ ...newModel, totalParamsB: Number(e.target.value) })}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="text-[10px] text-slate-500">
                    模型模态 / 注意力
                    <select
                      value={newModel.modality}
                      onChange={(e) => setNewModel({ ...newModel, modality: e.target.value as ModelModality })}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="llm">大语言模型 LLM</option>
                      <option value="video">视频生成 Video DiT</option>
                      <option value="image">图像生成 Image DiT</option>
                      <option value="omni">全模态/视觉 Omni</option>
                      <option value="audio">语音合成 TTS</option>
                    </select>
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newModel.isMoE}
                      onChange={(e) => setNewModel({ ...newModel, isMoE: e.target.checked })}
                      className="accent-blue-600"
                    />
                    MoE 稀疏架构
                  </label>
                  {newModel.isMoE && (
                    <input
                      type="number"
                      min={1}
                      placeholder="激活参数(B)"
                      value={newModel.activeParamsB}
                      onChange={(e) => setNewModel({ ...newModel, activeParamsB: Number(e.target.value) })}
                      className="w-28 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 font-mono"
                    />
                  )}
                  <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    KV/token (KB)
                    <input
                      type="number"
                      min={16}
                      value={newModel.kvBytesKB}
                      onChange={(e) => setNewModel({ ...newModel, kvBytesKB: Number(e.target.value) })}
                      className="w-20 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 font-mono"
                    />
                  </label>
                  <button
                    type="submit"
                    className="ml-auto px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium"
                  >
                    添加到模型库
                  </button>
                </div>
              </form>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                {catalog.models.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white dark:bg-slate-900">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        {m.name}
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9px] font-mono uppercase">
                          {m.modality ?? 'llm'}
                        </span>
                        {m.isCustom && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9.5px]">自定义</span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 font-mono">
                        {m.totalParamsB}B 总参 / {m.activeParamsB}B 激活 · {m.isMoE ? 'MoE' : 'Dense'} · {m.kvType} ({Math.round(m.kvBytesPerTokenFp16 / 1024)}KB/tok)
                      </div>
                    </div>
                    {m.isCustom && (
                      <button
                        onClick={() => onDeleteModel(m.id)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <form onSubmit={handleAddServer} className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5 space-y-2.5">
                <div className="font-semibold text-indigo-800 dark:text-indigo-300 flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> 新增自定义算力服务器
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input
                    required
                    placeholder="服务器名称（如 8×国产AI卡）"
                    value={newServer.name}
                    onChange={(e) => setNewServer({ ...newServer, name: e.target.value })}
                    className="col-span-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  />
                  <select
                    value={newServer.ecosystem}
                    onChange={(e) => setNewServer({ ...newServer, ecosystem: e.target.value as Ecosystem })}
                    className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    <option value="Domestic">国产信创生态</option>
                    <option value="NVIDIA">NVIDIA 生态</option>
                  </select>
                  <select
                    value={newServer.cooling}
                    onChange={(e) => setNewServer({ ...newServer, cooling: e.target.value as 'air' | 'liquid' })}
                    className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    <option value="air">风冷</option>
                    <option value="liquid">液冷</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  <label className="text-[10px] text-slate-500">
                    卡数
                    <input type="number" min={1} value={newServer.gpuCount} onChange={(e) => setNewServer({ ...newServer, gpuCount: Number(e.target.value) })} className="mt-0.5 w-full rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs text-slate-900 dark:text-white" />
                  </label>
                  <label className="text-[10px] text-slate-500">
                    单卡显存(GB)
                    <input type="number" min={8} value={newServer.vramPerGpuGB} onChange={(e) => setNewServer({ ...newServer, vramPerGpuGB: Number(e.target.value) })} className="mt-0.5 w-full rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs text-slate-900 dark:text-white" />
                  </label>
                  <label className="text-[10px] text-slate-500">
                    带宽(TB/s)
                    <input type="number" step="0.1" value={newServer.hbmBandwidthTBps} onChange={(e) => setNewServer({ ...newServer, hbmBandwidthTBps: Number(e.target.value) })} className="mt-0.5 w-full rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs text-slate-900 dark:text-white" />
                  </label>
                  <label className="text-[10px] text-slate-500">
                    高度(U)
                    <input type="number" min={1} value={newServer.unitHeightU} onChange={(e) => setNewServer({ ...newServer, unitHeightU: Number(e.target.value) })} className="mt-0.5 w-full rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs text-slate-900 dark:text-white" />
                  </label>
                  <label className="text-[10px] text-slate-500">
                    典型功耗(kW)
                    <input type="number" step="0.5" value={newServer.typicalPowerKw} onChange={(e) => setNewServer({ ...newServer, typicalPowerKw: Number(e.target.value) })} className="mt-0.5 w-full rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs text-slate-900 dark:text-white" />
                  </label>
                  <label className="text-[10px] text-slate-500">
                    参考单价(万)
                    <input type="number" min={1} value={newServer.unitPriceWan} onChange={(e) => setNewServer({ ...newServer, unitPriceWan: Number(e.target.value) })} className="mt-0.5 w-full rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs text-slate-900 dark:text-white" />
                  </label>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3 text-[11px]">
                    <select
                      value={newServer.formFactor}
                      onChange={(e) => setNewServer({ ...newServer, formFactor: e.target.value as ServerFormFactor })}
                      className="rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1"
                    >
                      <option value="PCIe">PCIe 插卡式</option>
                      <option value="SXM/OAM">SXM/OAM 模组式</option>
                    </select>
                    <label className="flex items-center gap-1">
                      <input type="checkbox" checked={newServer.hasNvlinkOrHccs} onChange={(e) => setNewServer({ ...newServer, hasNvlinkOrHccs: e.target.checked })} className="accent-indigo-600" />
                      含 NVLink/HCCS
                    </label>
                    <label className="flex items-center gap-1">
                      <input type="checkbox" checked={newServer.supportsNativeFp4} onChange={(e) => setNewServer({ ...newServer, supportsNativeFp4: e.target.checked })} className="accent-emerald-600" />
                      支持原生 FP4
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
                  >
                    添加到机型库
                  </button>
                </div>
              </form>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                {catalog.servers.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white dark:bg-slate-900">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        {s.name}
                        <span className={`px-1.5 py-0.5 rounded text-[9.5px] ${s.ecosystem === 'Domestic' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'}`}>
                          {s.ecosystem === 'Domestic' ? '国产' : 'NVIDIA'}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono ${s.formFactor === 'PCIe' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'}`}>
                          {s.formFactor}
                        </span>
                        {s.isCustom && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9.5px]">自定义</span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 font-mono">
                        {s.gpuCount}×{s.vramPerGpuGB}GB · {s.hbmBandwidthTBps}TB/s · {s.unitHeightU}U · {s.typicalPowerKw}kW · ¥{s.unitPriceWan}万
                      </div>
                    </div>
                    {s.isCustom && (
                      <button
                        onClick={() => onDeleteServer(s.id)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
