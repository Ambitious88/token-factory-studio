import { describe, expect, it } from 'vitest';
import {
  computeParallaxOffset,
  computeScrollProgress,
  isEligibleParallaxScroller,
  lerp,
} from './parallax';

describe('Parallax scrolling math & scroller detection', () => {
  it('computes normalized scroll progress safely across edge cases', () => {
    expect(computeScrollProgress(0, 1000, 500)).toBe(0);
    expect(computeScrollProgress(250, 1000, 500)).toBe(0.5);
    expect(computeScrollProgress(500, 1000, 500)).toBe(1);
    expect(computeScrollProgress(800, 1000, 500)).toBe(1);
    expect(computeScrollProgress(-20, 1000, 500)).toBe(0);
    expect(computeScrollProgress(100, 500, 500)).toBe(0);
    expect(computeScrollProgress(100, 300, 600)).toBe(0);
  });

  it('clamps parallax offsets to prevent runaway displacement on tall pages', () => {
    expect(computeParallaxOffset(200, 0.25, 220)).toBe(-50);
    expect(computeParallaxOffset(2000, 0.25, 220)).toBe(-220);
    expect(computeParallaxOffset(200, -0.2, 100)).toBe(40);
    expect(computeParallaxOffset(1000, -0.2, 100)).toBe(100);
    expect(computeParallaxOffset(Number.NaN, 0.2)).toBe(0);
  });

  it('identifies primary workspace scrollers while ignoring compact dropdown lists', () => {
    expect(
      isEligibleParallaxScroller({
        clientHeight: 160,
        scrollHeight: 400,
        hasAttribute: () => false,
      })
    ).toBe(false);

    expect(
      isEligibleParallaxScroller({
        clientHeight: 720,
        scrollHeight: 1800,
        hasAttribute: () => false,
      })
    ).toBe(true);

    expect(
      isEligibleParallaxScroller({
        clientHeight: 120,
        scrollHeight: 120,
        hasAttribute: (attr) => attr === 'data-parallax-scroller',
      })
    ).toBe(true);
  });

  it('interpolates smoothly via lerp', () => {
    expect(lerp(0, 100, 0.2)).toBeCloseTo(20, 5);
    expect(lerp(50, 50, 0.2)).toBe(50);
  });
});
