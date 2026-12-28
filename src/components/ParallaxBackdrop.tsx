import React, { useEffect, useRef } from 'react';
import type { ThemeMode } from '../types';
import {
  clamp,
  computeParallaxOffset,
  computeScrollProgress,
  isEligibleParallaxScroller,
  lerp,
  parallaxRuntimeState,
  prefersReducedMotion,
} from '../utils/parallax';

interface ParallaxBackdropProps {
  enabled: boolean;
  theme: ThemeMode;
  resetKey: string;
}

/**
 * Multi-layer GPU-composited parallax scrolling engine & atmospheric depth backdrop.
 * - Captures scroll from ANY inner workspace overflow-y-auto container (zero React re-renders).
 * - Uses idle-sleeping rAF interpolation (0% CPU when not scrolling).
 * - Syncs scroll state to NeuralBackground 3D depth particles, top scroll progress bar,
 *   3 multi-speed decorative depth layers, and [data-parallax-hero] page headers.
 */
export const ParallaxBackdrop: React.FC<ParallaxBackdropProps> = React.memo(({
  enabled,
  theme,
  resetKey,
}) => {
  const farLayerRef = useRef<HTMLDivElement | null>(null);
  const midGridRef = useRef<HTMLDivElement | null>(null);
  const nearOrbitRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const active = enabled && !prefersReducedMotion();
    parallaxRuntimeState.enabled = active;

    const resetHeroTransforms = () => {
      document.querySelectorAll<HTMLElement>('[data-parallax-hero]').forEach((el) => {
        el.style.transform = '';
        el.style.opacity = '';
      });
    };

    if (!active) {
      parallaxRuntimeState.scrollY = 0;
      parallaxRuntimeState.targetScrollY = 0;
      parallaxRuntimeState.progress = 0;
      parallaxRuntimeState.targetProgress = 0;
      parallaxRuntimeState.pointerX = 0;
      parallaxRuntimeState.pointerY = 0;
      document.documentElement.style.setProperty('--parallax-y', '0px');
      document.documentElement.style.setProperty('--parallax-progress', '0');
      resetHeroTransforms();
      return;
    }

    let rafId = 0;
    let disposed = false;
    let activeScroller: HTMLElement | null = null;
    let currentY = parallaxRuntimeState.scrollY;
    let currentProgress = parallaxRuntimeState.progress;
    let currentPx = 0;
    let currentPy = 0;
    let targetPx = 0;
    let targetPy = 0;

    const applyFrame = () => {
      rafId = 0;
      if (disposed) return;

      const targetY = parallaxRuntimeState.targetScrollY;
      const targetProg = parallaxRuntimeState.targetProgress;

      currentY = lerp(currentY, targetY, 0.16);
      currentProgress = lerp(currentProgress, targetProg, 0.16);
      currentPx = lerp(currentPx, targetPx, 0.08);
      currentPy = lerp(currentPy, targetPy, 0.08);

      if (Math.abs(currentY - targetY) < 0.2) currentY = targetY;
      if (Math.abs(currentProgress - targetProg) < 0.0005) currentProgress = targetProg;
      if (Math.abs(currentPx - targetPx) < 0.002) currentPx = targetPx;
      if (Math.abs(currentPy - targetPy) < 0.002) currentPy = targetPy;

      parallaxRuntimeState.scrollY = currentY;
      parallaxRuntimeState.progress = currentProgress;
      parallaxRuntimeState.pointerX = currentPx;
      parallaxRuntimeState.pointerY = currentPy;

      const farY = computeParallaxOffset(currentY, 0.11, 160);
      const midY = computeParallaxOffset(currentY, 0.24, 240);
      const nearY = computeParallaxOffset(currentY, 0.38, 300);
      const orbitDeg = currentProgress * 42;

      if (farLayerRef.current) {
        farLayerRef.current.style.transform = `translate3d(${(currentPx * -14).toFixed(1)}px, ${(farY + currentPy * -10).toFixed(1)}px, 0)`;
      }
      if (midGridRef.current) {
        midGridRef.current.style.transform = `translate3d(${(currentPx * -22).toFixed(1)}px, ${(midY + currentPy * -14).toFixed(1)}px, 0)`;
      }
      if (nearOrbitRef.current) {
        nearOrbitRef.current.style.transform = `translate3d(${(currentPx * -32).toFixed(1)}px, ${(nearY + currentPy * -20).toFixed(1)}px, 0) rotate(${orbitDeg.toFixed(2)}deg)`;
      }
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${currentProgress.toFixed(4)})`;
        progressBarRef.current.style.opacity = currentProgress > 0.008 ? '1' : '0';
      }

      // Subtle depth glide on the active page's hero strip
      if (activeScroller) {
        const hero = activeScroller.querySelector<HTMLElement>('[data-parallax-hero]');
        if (hero) {
          const heroShift = clamp(currentY * 0.16, 0, 56);
          const heroOpacity = clamp(1 - currentY / 520, 0.52, 1);
          hero.style.transform = `translate3d(0, ${heroShift.toFixed(1)}px, 0)`;
          hero.style.opacity = heroOpacity.toFixed(3);
        }
      }

      const stillMoving =
        Math.abs(currentY - targetY) > 0.2 ||
        Math.abs(currentProgress - targetProg) > 0.0005 ||
        Math.abs(currentPx - targetPx) > 0.002 ||
        Math.abs(currentPy - targetPy) > 0.002;

      if (stillMoving) {
        rafId = window.requestAnimationFrame(applyFrame);
      }
    };

    const scheduleFrame = () => {
      if (!rafId && !disposed) {
        rafId = window.requestAnimationFrame(applyFrame);
      }
    };

    const syncFromScroller = (el: HTMLElement | null) => {
      if (!el) {
        parallaxRuntimeState.targetScrollY = 0;
        parallaxRuntimeState.targetProgress = 0;
        scheduleFrame();
        return;
      }
      activeScroller = el;
      parallaxRuntimeState.targetScrollY = el.scrollTop;
      parallaxRuntimeState.targetProgress = computeScrollProgress(
        el.scrollTop,
        el.scrollHeight,
        el.clientHeight
      );
      scheduleFrame();
    };

    const findVisiblePrimaryScroller = (): HTMLElement | null => {
      const candidates = Array.from(document.querySelectorAll<HTMLElement>('[data-parallax-scroller]'));
      for (const el of candidates) {
        if (el.offsetParent !== null && el.clientHeight >= 120) {
          return el;
        }
      }
      return null;
    };

    const handleScroll = (e: Event) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (!isEligibleParallaxScroller(target)) return;
      syncFromScroller(target);
    };

    const handleMouseMove = (e: MouseEvent) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      targetPx = clamp((e.clientX / w - 0.5) * 2, -1, 1);
      targetPy = clamp((e.clientY / h - 0.5) * 2, -1, 1);
      scheduleFrame();
    };

    const handleMouseLeave = () => {
      targetPx = 0;
      targetPy = 0;
      scheduleFrame();
    };

    document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);

    // Sync immediately to the currently active mode's scroll position after paint
    const initTimer = window.setTimeout(() => {
      resetHeroTransforms();
      syncFromScroller(findVisiblePrimaryScroller());
    }, 40);

    return () => {
      disposed = true;
      window.clearTimeout(initTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      resetHeroTransforms();
    };
  }, [enabled, resetKey]);

  if (!enabled) return null;

  const isDark = theme === 'dark';

  return (
    <>
      {/* Top Scroll Progress Micro-Beam */}
      <div
        aria-hidden="true"
        className="no-print fixed top-0 left-0 right-0 h-[2.5px] pointer-events-none z-50 overflow-hidden"
      >
        <div
          ref={progressBarRef}
          id="parallax-scroll-progress"
          className={`h-full w-full origin-left transition-opacity duration-300 ${
            isDark
              ? 'bg-gradient-to-r from-amber-400 via-sky-400 to-violet-400 shadow-[0_0_10px_rgba(255,209,102,0.75)]'
              : 'bg-gradient-to-r from-rose-500 via-indigo-500 to-sky-500'
          }`}
          style={{ transform: 'scaleX(0)', opacity: 0, willChange: 'transform' }}
        />
      </div>

      {/* Multi-Depth Parallax Backdrop Stage */}
      <div
        id="parallax-backdrop"
        aria-hidden="true"
        className="no-print fixed inset-0 pointer-events-none overflow-hidden z-0"
        style={{ contain: 'strict' }}
      >
        {/* Layer 1: Far Atmospheric Nebula Glows (0.11x speed, pure radial-gradient — zero blur filter lag) */}
        <div
          ref={farLayerRef}
          className="absolute -inset-x-16 -top-24 -bottom-48"
          style={{
            willChange: 'transform',
            backgroundImage: isDark
              ? [
                  'radial-gradient(620px circle at 16% 18%, rgba(255, 158, 44, 0.13), transparent 64%)',
                  'radial-gradient(680px circle at 84% 24%, rgba(56, 189, 248, 0.11), transparent 62%)',
                  'radial-gradient(720px circle at 52% 88%, rgba(167, 139, 250, 0.10), transparent 66%)',
                ].join(', ')
              : [
                  'radial-gradient(640px circle at 14% 16%, rgba(99, 102, 241, 0.09), transparent 64%)',
                  'radial-gradient(620px circle at 86% 22%, rgba(244, 63, 94, 0.075), transparent 62%)',
                  'radial-gradient(700px circle at 50% 86%, rgba(14, 165, 233, 0.08), transparent 66%)',
                ].join(', '),
          }}
        />

        {/* Layer 2: Mid Engineering Blueprint Coordinate Matrix (0.24x speed) */}
        <div
          ref={midGridRef}
          className="absolute -inset-x-12 -top-20 -bottom-64"
          style={{
            willChange: 'transform',
            opacity: isDark ? 0.52 : 0.42,
            backgroundImage: isDark
              ? [
                  'radial-gradient(rgba(255, 209, 102, 0.16) 1px, transparent 1px)',
                  'linear-gradient(to right, rgba(125, 211, 252, 0.045) 1px, transparent 1px)',
                  'linear-gradient(to bottom, rgba(125, 211, 252, 0.045) 1px, transparent 1px)',
                ].join(', ')
              : [
                  'radial-gradient(rgba(99, 102, 241, 0.15) 1px, transparent 1px)',
                  'linear-gradient(to right, rgba(148, 163, 184, 0.09) 1px, transparent 1px)',
                  'linear-gradient(to bottom, rgba(148, 163, 184, 0.09) 1px, transparent 1px)',
                ].join(', '),
            backgroundSize: '48px 48px, 96px 96px, 96px 96px',
            maskImage: 'radial-gradient(ellipse 85% 75% at 50% 42%, rgba(0,0,0,0.9) 25%, transparent 95%)',
            WebkitMaskImage: 'radial-gradient(ellipse 85% 75% at 50% 42%, rgba(0,0,0,0.9) 25%, transparent 95%)',
          }}
        />

        {/* Layer 3: Near Orbital Rings & Technical Crosshairs (0.38x speed + scroll-coupled rotation) */}
        <div
          ref={nearOrbitRef}
          className="absolute -right-28 top-12 w-[560px] h-[560px] opacity-70"
          style={{ willChange: 'transform' }}
        >
          <svg viewBox="0 0 560 560" className="w-full h-full" fill="none">
            <circle
              cx="280"
              cy="280"
              r="248"
              stroke={isDark ? 'rgba(255, 209, 102, 0.13)' : 'rgba(99, 102, 241, 0.13)'}
              strokeWidth="1"
              strokeDasharray="6 10"
            />
            <circle
              cx="280"
              cy="280"
              r="186"
              stroke={isDark ? 'rgba(125, 211, 252, 0.14)' : 'rgba(14, 165, 233, 0.13)'}
              strokeWidth="1.2"
              strokeDasharray="24 14"
            />
            <circle
              cx="280"
              cy="280"
              r="118"
              stroke={isDark ? 'rgba(196, 181, 253, 0.14)' : 'rgba(244, 63, 94, 0.11)'}
              strokeWidth="1"
            />
            <circle
              cx="280"
              cy="32"
              r="4"
              fill={isDark ? 'rgba(255, 209, 102, 0.6)' : 'rgba(99, 102, 241, 0.45)'}
            />
            <circle
              cx="466"
              cy="280"
              r="3.5"
              fill={isDark ? 'rgba(125, 211, 252, 0.65)' : 'rgba(14, 165, 233, 0.5)'}
            />
            <circle
              cx="162"
              cy="280"
              r="3"
              fill={isDark ? 'rgba(196, 181, 253, 0.55)' : 'rgba(244, 63, 94, 0.4)'}
            />
            <path
              d="M280 20 V68 M280 492 V540 M20 280 H68 M492 280 H540"
              stroke={isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.15)'}
              strokeWidth="1"
            />
          </svg>
        </div>
      </div>
    </>
  );
});
