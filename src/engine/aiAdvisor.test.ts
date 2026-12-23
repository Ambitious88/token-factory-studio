import { describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES, createInputFromTemplate } from '../data/templates';
import {
  buildExportRecord,
  clearExportRecords,
  deleteExportRecord,
  listExportRecords,
  saveExportRecord,
} from '../services/storageRepository';
import {
  analyzeBusinessScenarioLocally,
  extractJsonBlock,
  recommendationToInputPatch,
  sanitizeAiRecommendation,
} from './aiAdvisor';
import { calculateSolution, getDefaultCatalog } from './calculator';

describe('AI Advisor Engine & Export History Database', () => {
  const catalog = getDefaultCatalog();
  const baseTemplate = BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-dsv41-rtxpro6000')!;

  it('produces valid zero-error solutions via local heuristic advisor for all 4 sample prompts', () => {
    const prompts = [
      '300人软件公司做私有代码助手，纯内网不出网，预算300万',
      '短剧工厂四模型混部（H3+V4.1+FLUX+配音），支持外网访问',
      '预算有限想用 RTX 5090 搭电商 4K 海报出图工厂',
      '政务信创中心，要求国产昇腾芯片和等保三级物理隔离',
    ];

    for (const p of prompts) {
      const baseInput = createInputFromTemplate(baseTemplate);
      const { recommendation } = analyzeBusinessScenarioLocally(p, catalog, baseInput);
      const patch = recommendationToInputPatch(recommendation, catalog);
      const sol = calculateSolution({ ...baseInput, ...patch }, catalog);
      const errors = sol.diagnostics.filter((d) => d.level === 'error');
      expect(errors, `prompt "${p}" produced errors: ${errors.map((e) => e.id).join(',')}`).toHaveLength(0);
    }
  });

  it('sanitizes hallucinated model/server IDs safely', () => {
    const baseInput = createInputFromTemplate(baseTemplate);
    const json = extractJsonBlock('分析完成。\n```json\n{"modelId":"fake-999b","serverId":"mars-gpu","precision":"FP99","networkBoundaryMode":"invalid","manualServerCount":999}\n```');
    expect(json).not.toBeNull();
    const rec = sanitizeAiRecommendation(json!, catalog, baseInput, 'cloud');
    expect(catalog.models.some((m) => m.id === rec.modelId)).toBe(true);
    expect(catalog.servers.some((s) => s.id === rec.serverId)).toBe(true);
    expect(['FP4', 'FP8', 'BF16', 'INT4']).toContain(rec.precision);
    expect(['intranet_only', 'dmz_hybrid', 'air_gapped']).toContain(rec.networkBoundaryMode);
    expect(rec.manualServerCount).toBeLessThanOrEqual(64);
  });

  it('rejects closed-source models in sanitizeAiRecommendation and falls back to deployable models', () => {
    const baseInput = createInputFromTemplate(baseTemplate);
    const catalogWithClosed = {
      ...catalog,
      models: [
        ...catalog.models,
        {
          ...catalog.models[0],
          id: 'closed-api-only-test',
          name: 'Closed API Test',
          isClosedSource: true,
        },
      ],
    };
    const rec = sanitizeAiRecommendation(
      { modelId: 'closed-api-only-test', serverId: baseInput.serverId },
      catalogWithClosed,
      baseInput,
      'cloud'
    );
    expect(rec.modelId).not.toBe('closed-api-only-test');
    expect(rec.modelId).toBe(baseInput.modelId);
  });

  it('persists, searches, filters, and deletes export records without leaking API keys', async () => {
    await clearExportRecords();
    const input = createInputFromTemplate(baseTemplate);
    input.customerName = '测试某银行科技部';
    const sol = calculateSolution(input, catalog);

    const r1 = buildExportRecord(sol, 'pptx', 'bank_demo.pptx');
    const r2 = buildExportRecord(sol, 'xlsx', 'bank_bom.xlsx');
    await saveExportRecord(r1);
    await saveExportRecord(r2);

    expect(JSON.stringify(r1.snapshotInput)).not.toContain('apiKey');

    const all = await listExportRecords();
    expect(all.length).toBe(2);

    const onlyPptx = await listExportRecords({ format: 'pptx' });
    expect(onlyPptx.length).toBe(1);
    expect(onlyPptx[0].fileName).toBe('bank_demo.pptx');

    const searched = await listExportRecords({ search: '银行科技部' });
    expect(searched.length).toBe(2);

    await deleteExportRecord(r1.id);
    const afterDelete = await listExportRecords();
    expect(afterDelete.length).toBe(1);

    await clearExportRecords();
  });
});
