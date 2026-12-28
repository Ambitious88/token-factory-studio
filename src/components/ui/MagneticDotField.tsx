import React, { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../utils/parallax';

interface MagneticDotFieldProps {
  dark: boolean;
  className?: string;
}

interface RippleWave {
  x: number;
  y: number;
  bornAt: number;
}

export const MagneticDotField: React.FC<MagneticDotFieldProps> = ({ dark, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const darkRef = useRef(dark);
  darkRef.current = dark;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || prefersReducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const parent = canvas.parentElement;
    if (!parent) return;

    let rafId = 0;
    let disposed = false;
    let cssW = 800;
    let cssH = 560;
    const pointer = { x: -9999, y: -9999, active: false };
    const ripples: RippleWave[] = [];

    const resize = () => {
      const rect = parent.getBoundingClientRect();
      cssW = Math.max(200, rect.width);
      cssH = Math.max(200, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(parent);

    const onMove = (e: PointerEvent) => {
      const rect = parent.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    };
    const onLeave = () => {
      pointer.active = false;
    };
    const onDown = (e: PointerEvent) => {
      const rect = parent.getBoundingClientRect();
      ripples.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        bornAt: performance.now(),
      });
      if (ripples.length > 4) ripples.shift();
    };

    parent.addEventListener('pointermove', onMove, { passive: true });
    parent.addEventListener('pointerleave', onLeave);
    parent.addEventListener('pointerdown', onDown, { passive: true });

    const spacing = 34;
    const influenceR = 135;

    const draw = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(draw);
      if (document.hidden) return;

      while (ripples.length > 0 && now - ripples[0].bornAt > 1100) {
        ripples.shift();
      }

      ctx.clearRect(0, 0, cssW, cssH);
      const isDark = darkRef.current;

      for (let gx = spacing * 0.5; gx < cssW; gx += spacing) {
        for (let gy = spacing * 0.5; gy < cssH; gy += spacing) {
          let dx = 0;
          let dy = 0;
          let boost = 0;

          if (pointer.active) {
            const vx = pointer.x - gx;
            const vy = pointer.y - gy;
            const dist = Math.hypot(vx, vy);
            if (dist < influenceR && dist > 0.1) {
              const k = 1 - dist / influenceR;
              const smooth = k * k;
              dx += (vx / dist) * smooth * 9;
              dy += (vy / dist) * smooth * 9;
              boost += smooth;
            }
          }

          for (const rp of ripples) {
            const age = (now - rp.bornAt) / 1000;
            const waveR = age * 360;
            const dist = Math.hypot(gx - rp.x, gy - rp.y);
            const band = Math.abs(dist - waveR);
            if (band < 36) {
              const w = (1 - band / 36) * Math.max(0, 1 - age);
              boost += w * 1.15;
            }
          }

          const radius = 1.15 + Math.min(2.4, boost * 2.2);
          const alpha = (isDark ? 0.14 : 0.16) + Math.min(0.62, boost * 0.52);

          ctx.beginPath();
          ctx.arc(gx + dx, gy + dy, radius, 0, Math.PI * 2);
          if (boost > 0.25) {
            ctx.fillStyle = isDark
              ? `rgba(255, 209, 102, ${alpha.toFixed(3)})`
              : `rgba(37, 99, 235, ${alpha.toFixed(3)})`;
          } else {
            ctx.fillStyle = isDark
              ? `rgba(148, 163, 184, ${alpha.toFixed(3)})`
              : `rgba(100, 116, 139, ${alpha.toFixed(3)})`;
          }
          ctx.fill();
        }
      }
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      parent.removeEventListener('pointermove', onMove);
      parent.removeEventListener('pointerleave', onLeave);
      parent.removeEventListener('pointerdown', onDown);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full z-0 ${className}`}
    />
  );
};
