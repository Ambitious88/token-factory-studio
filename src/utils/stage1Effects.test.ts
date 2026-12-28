import { describe, expect, it } from 'vitest';
import {
  computeAuroraTilt,
  computeOpticalLoupePlacement,
  computeRippleRadius,
  filterCommandItems,
  type CommandPaletteItem,
} from './stage1Effects';

describe('Stage-1 Flagship Effects Utilities (Ripple, Aurora Tilt, Optical Loupe, Command Palette)', () => {
  it('computes exact circular ripple radius covering the farthest viewport corner', () => {
    const r = computeRippleRadius(1920, 0, 1920, 1080);
    expect(r).toBe(Math.ceil(Math.hypot(1920, 1080)));
    const rCenter = computeRippleRadius(500, 400, 1000, 800);
    expect(rCenter).toBe(Math.ceil(Math.hypot(500, 400)));
  });

  it('computes symmetrical aurora perspective tilt and specular glow coordinates', () => {
    const center = computeAuroraTilt(100, 50, 200, 100, 4);
    expect(center).toEqual({ rotateX: 0, rotateY: 0, glowXPct: 50, glowYPct: 50 });

    const topRight = computeAuroraTilt(200, 0, 200, 100, 4);
    expect(topRight.rotateY).toBe(4);
    expect(topRight.rotateX).toBe(4);
    expect(topRight.glowXPct).toBe(100);
    expect(topRight.glowYPct).toBe(0);

    const botLeft = computeAuroraTilt(0, 100, 200, 100, 4);
    expect(botLeft.rotateY).toBe(-4);
    expect(botLeft.rotateX).toBe(-4);
  });

  it('centers magnified SVG point inside the circular optical loupe lens', () => {
    const sample = computeOpticalLoupePlacement(500, 250, 1000, 500, 2, 200);
    expect(sample.imgWidth).toBe(2000);
    expect(sample.imgHeight).toBe(1000);
    expect(sample.imgOffsetX).toBe(-900);
    expect(sample.imgOffsetY).toBe(-400);
    expect(sample.normX).toBe(0.5);
    expect(sample.normY).toBe(0.5);
  });

  it('filters and ranks Command Palette items cleanly across Chinese & English keywords', () => {
    const noop = () => {};
    const items: CommandPaletteItem[] = [
      { id: 'm1', category: 'workspace', categoryLabel: '工作台', title: '投入产出比 ROI', keywords: 'roi npv irr 财务', run: noop },
      { id: 'a1', category: 'action', categoryLabel: '操作', title: '导出方案交付物', keywords: 'word docx pptx pdf', run: noop },
      { id: 'mod1', category: 'model', categoryLabel: '模型百科', title: 'DeepSeek-V4.1-Flash', subtitle: 'DeepSeek · 推理', keywords: 'deepseek v4', run: noop },
      { id: 'mod2', category: 'model', categoryLabel: '模型百科', title: 'MiniMax H3', subtitle: 'MiniMax · 视频', keywords: 'h3 video', run: noop },
    ];

    expect(filterCommandItems(items, '').length).toBe(4);
    const roiHits = filterCommandItems(items, 'roi');
    expect(roiHits[0].id).toBe('m1');

    const dsHits = filterCommandItems(items, 'deepseek 推理');
    expect(dsHits).toHaveLength(1);
    expect(dsHits[0].id).toBe('mod1');

    expect(filterCommandItems(items, '不存在的关键词xyz')).toHaveLength(0);
  });
});
