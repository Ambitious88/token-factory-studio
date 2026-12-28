export interface ParallaxRuntimeState {
  scrollY: number;
  targetScrollY: number;
  progress: number;
  targetProgress: number;
  pointerX: number; // normalized [-1, 1]
  pointerY: number; // normalized [-1, 1]
  enabled: boolean;
}

/**
 * Shared mutable runtime state read by GPU-composited backdrop layers and
 * NeuralBackground canvas inside their existing rAF loops (zero React re-renders).
 */
export const parallaxRuntimeState: ParallaxRuntimeState = {
  scrollY: 0,
  targetScrollY: 0,
  progress: 0,
  targetProgress: 0,
  pointerX: 0,
  pointerY: 0,
  enabled: true,
};

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(current: number, target: number, factor: number): number {
  return current + (target - current) * factor;
}

export function computeScrollProgress(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number
): number {
  const maxScroll = scrollHeight - clientHeight;
  if (!Number.isFinite(maxScroll) || maxScroll <= 0) return 0;
  return clamp(scrollTop / maxScroll, 0, 1);
}

/**
 * Computes a clamped parallax pixel offset so extremely long pages never
 * displace background elements completely outside the viewport.
 */
export function computeParallaxOffset(
  scrollY: number,
  speed: number,
  maxPx = 220
): number {
  if (!Number.isFinite(scrollY) || !Number.isFinite(speed)) return 0;
  const raw = -scrollY * speed;
  return clamp(raw, -maxPx, maxPx);
}

export interface ScrollableElementLike {
  scrollHeight: number;
  clientHeight: number;
  hasAttribute?: (name: string) => boolean;
}

/**
 * Distinguishes primary workspace scroll containers from small menus/select dropdowns.
 */
export function isEligibleParallaxScroller(el: ScrollableElementLike | null | undefined): boolean {
  if (!el) return false;
  if (typeof el.hasAttribute === 'function' && el.hasAttribute('data-parallax-scroller')) {
    return true;
  }
  return el.clientHeight >= 260 && el.scrollHeight > el.clientHeight + 24;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
