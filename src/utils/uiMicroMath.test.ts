import { describe, expect, it } from 'vitest';
import { BUILTIN_MODELS, BUILTIN_SERVERS, BUILTIN_STORAGES, BUILTIN_SWITCHES } from '../data/catalog';
import { BUILTIN_TEMPLATES, createInputFromTemplate } from '../data/templates';
import { analyzeBusinessScenarioLocally } from '../engine/aiAdvisor';
import {
  buildDonutArcs,
  buildRecommendationDiffs,
  clampStepNumber,
  computeCrosshairSide,
  evaluateMathExpression,
  findSimilarModelSuggestions,
  isArithmeticFormula,
  tokenizeOdometerText,
} from './uiMicroMath';

describe('UI Micro-Interaction Utilities (Odometer, Math Scrub, AI Approval Diff)', () => {
  it('evaluates arithmetic expressions safely including Unicode ops and percentages', () => {
    expect(evaluateMathExpression('3*12')).toBe(36);
    expect(evaluateMathExpression('8 × 64')).toBe(512);
    expect(evaluateMathExpression('400 - 15%')).toBe(340);
    expect(evaluateMathExpression('100 + 20%')).toBe(120);
    expect(evaluateMathExpression('(120 + 80) ÷ 4')).toBe(50);
    expect(evaluateMathExpression('50%')).toBe(0.5);
    expect(evaluateMathExpression('1,200 + 300')).toBe(1500);
    expect(evaluateMathExpression('10 / 0')).toBeNull();
    expect(evaluateMathExpression('abc')).toBeNull();
    expect(evaluateMathExpression('')).toBeNull();

    expect(isArithmeticFormula('400-15%')).toBe(true);
    expect(isArithmeticFormula('128')).toBe(false);
    expect(isArithmeticFormula('-12.5')).toBe(false);
  });

  it('clamps and snaps scrubbed numbers to clean step decimals', () => {
    expect(clampStepNumber(1.384999, 1.05, 2.5, 0.05)).toBe(1.38);
    expect(clampStepNumber(3.2, 1.05, 2.5, 0.05)).toBe(2.5);
    expect(clampStepNumber(-10, 0, 100, 1)).toBe(0);
  });

  it('tokenizes formatted numbers into right-aligned digit reels and static symbols', () => {
    const tokens = tokenizeOdometerText('¥1,234.5 万');
    const digits = tokens.filter((t) => t.kind === 'digit');
    expect(digits.map((d) => d.digit)).toEqual([1, 2, 3, 4, 5]);
    expect(digits[digits.length - 1].key).toBe('d-0');
    expect(digits[0].key).toBe('d-4');
    expect(tokens[0]).toMatchObject({ kind: 'static', char: '¥' });
  });

  it('builds structured before -> after diff rows for AI Approval Gate', () => {
    const catalog = {
      models: BUILTIN_MODELS,
      servers: BUILTIN_SERVERS,
      switches: BUILTIN_SWITCHES,
      storages: BUILTIN_STORAGES,
    };
    const baseInput = createInputFromTemplate(BUILTIN_TEMPLATES[0]);
    const localRes = analyzeBusinessScenarioLocally(
      '政务信创中心，要求国产昇腾芯片和等保三级物理隔离，100并发',
      catalog,
      baseInput
    );
    const diffs = buildRecommendationDiffs(baseInput, localRes.recommendation, catalog);
    expect(diffs).toHaveLength(5);
    expect(diffs.some((d) => d.changed)).toBe(true);
    expect(diffs.find((d) => d.field === '安全边界')?.after).toContain('气隙');
  });

  it('builds valid DonutDrillDown SVG arcs and crosshair flip sides', () => {
    const arcs = buildDonutArcs([
      { id: 'compute', label: '算力', value: 70, color: '#2563eb' },
      { id: 'network', label: '网络', value: 20, color: '#0284c7' },
      { id: 'storage', label: '存储', value: 10, color: '#4f46e5' },
      { id: 'empty', label: '空项', value: 0, color: '#94a3b8' },
    ]);
    expect(arcs).toHaveLength(3);
    expect(arcs[0].pct).toBe(70);
    expect(arcs[0].pathD).toContain('M ');
    expect(arcs[0].pathD).toContain('Z');
    expect(buildDonutArcs([])).toHaveLength(0);

    expect(computeCrosshairSide(0.2)).toBe('right');
    expect(computeCrosshairSide(0.8)).toBe('left');
  });

  it('finds fuzzy fallback model suggestions for no-dead-end search', () => {
    const pool = [
      { id: 'deepseek-v4', name: 'DeepSeek-V4.1', vendor: 'DeepSeek', searchBlob: 'deepseek-v4.1 deepseek 推理 编程' },
      { id: 'qwen4', name: 'Qwen4-72B', vendor: 'Alibaba', searchBlob: 'qwen4-72b alibaba 阿里 通义千问' },
      { id: 'flux2', name: 'FLUX.2 Pro', vendor: 'Black Forest', searchBlob: 'flux.2 pro 图像 生图 海报' },
    ];
    const hits = findSimilarModelSuggestions('deepsek', pool, 2);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].id).toBe('deepseek-v4');
  });
});
