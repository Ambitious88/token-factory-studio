import { describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES, createInputFromTemplate } from '../data/templates';
import { calculateSolution } from '../engine/calculator';
import {
  computeArcGaugeTicks,
  computeRankChanges,
  rebalancePrismShares,
  resolveDiagramRegionContext,
} from './stage23Effects';

describe('Stage 2 & Stage 3 Effects Utilities (Prism Split, Region Ask, Rank Change, Arc Gauge)', () => {
  it('rebalances 2, 3, and 4 prism beams so total ALWAYS equals 100% with minShare enforced', () => {
    const two = rebalancePrismShares([60, 40], 0, 77);
    expect(two).toEqual([77, 23]);
    expect(two.reduce((a, b) => a + b, 0)).toBe(100);

    const three = rebalancePrismShares([50, 30, 20], 1, 55);
    expect(three[1]).toBe(55);
    expect(three.reduce((a, b) => a + b, 0)).toBe(100);
    expect(three.every((v) => v >= 5)).toBe(true);

    const four = rebalancePrismShares([40, 25, 20, 15], 0, 95, 5);
    expect(four[0]).toBe(85);
    expect(four.reduce((a, b) => a + b, 0)).toBe(100);
    expect(four.every((v) => v >= 5)).toBe(true);

    const six = rebalancePrismShares([25, 15, 15, 15, 15, 15], 2, 40, 5);
    expect(six).toHaveLength(6);
    expect(six[2]).toBe(40);
    expect(six.reduce((a, b) => a + b, 0)).toBe(100);
    expect(six.every((v) => v >= 5)).toBe(true);

    const ten = rebalancePrismShares([10, 10, 10, 10, 10, 10, 10, 10, 10, 10], 0, 35, 5);
    expect(ten).toHaveLength(10);
    expect(ten[0]).toBe(35);
    expect(ten.reduce((a, b) => a + b, 0)).toBe(100);
    expect(ten.every((v) => v >= 5)).toBe(true);
  });

  it('resolves diagram marquee boxes to accurate subsystem names and local answers', () => {
    const sol = calculateSolution(createInputFromTemplate(BUILTIN_TEMPLATES[0]));
    const ctxL3 = resolveDiagramRegionContext('View 1 · 总体分层逻辑架构图', { x: 0.2, y: 0.45, w: 0.4, h: 0.15 }, sol);
    expect(ctxL3.zoneName).toContain('L03');
    expect(ctxL3.quickPrompts.length).toBeGreaterThanOrEqual(2);
    expect(ctxL3.localAnswer('怎么降本省钱？')).toContain('降本');

    const ctxGov = resolveDiagramRegionContext('View 1 · 总体分层逻辑架构图', { x: 0.8, y: 0.3, w: 0.15, h: 0.4 }, sol);
    expect(ctxGov.zoneName).toContain('运维');

    const ctxSto = resolveDiagramRegionContext('View 4 · 分级存储架构图', { x: 0.3, y: 0.6, w: 0.3, h: 0.15 }, sol);
    expect(ctxSto.zoneName).toContain('L3');
  });

  it('computes exact rank movement deltas when sorting dimension changes', () => {
    const rows = [
      { id: 'a', score: 120 },
      { id: 'b', score: 300 },
      { id: 'c', score: 210 },
    ];
    const ranked = computeRankChanges(rows, 'desc', ['a', 'c', 'b']);
    expect(ranked.map((r) => r.id)).toEqual(['b', 'c', 'a']);
    expect(ranked[0]).toEqual({ id: 'b', rank: 1, delta: 2 });
    expect(ranked[1]).toEqual({ id: 'c', rank: 2, delta: 0 });
    expect(ranked[2]).toEqual({ id: 'a', rank: 3, delta: -2 });
  });

  it('generates 28 radial arc gauge ticks with accurate warning and danger thresholds', () => {
    const ok = computeArcGaugeTicks(0.5);
    expect(ok.ticks).toHaveLength(28);
    expect(ok.status).toBe('ok');
    expect(ok.ticks.filter((t) => t.active)).toHaveLength(14);

    const warn = computeArcGaugeTicks(0.8);
    expect(warn.status).toBe('warn');

    const danger = computeArcGaugeTicks(0.96);
    expect(danger.status).toBe('danger');
  });
});
