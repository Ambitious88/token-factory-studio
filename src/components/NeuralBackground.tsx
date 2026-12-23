import React, { useEffect, useRef } from 'react';
import type { ThemeMode } from '../types';

interface NeuralBackgroundProps {
  enabled: boolean;
  theme: ThemeMode;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  colorIdx: number;
  phase: number;
}

interface Ripple {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

export const NeuralBackground: React.FC<NeuralBackgroundProps> = React.memo(({ enabled, theme }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let disposed = false;
    const dpr = 1;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const isDark = theme === 'dark';
    // Vivid, unmistakable palettes for BOTH Dark (amber-gold / cyan / lavender) & Paper Light (coral / royal-blue / amber)
    const colors = isDark
      ? ['rgba(255, 209, 102, ', 'rgba(125, 211, 252, ', 'rgba(196, 181, 253, ']
      : ['rgba(239, 68, 68, ', 'rgba(37, 99, 235, ', 'rgba(217, 119, 6, '];

    const count = Math.min(28, Math.max(18, Math.floor((width * height) / 55000)));
    const particles: Particle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.48,
      vy: (Math.random() - 0.5) * 0.48,
      r: 1.4 + Math.random() * 2.1,
      colorIdx: i % 3,
      phase: Math.random() * Math.PI * 2,
    }));

    const ripples: Ripple[] = [];
    const pointer = { x: -9999, y: -9999 };
    const handleMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    const handleClick = (e: MouseEvent) => {
      ripples.push({ x: e.clientX, y: e.clientY, r: 8, alpha: isDark ? 0.55 : 0.35 });
    };
    const handleLeave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    window.addEventListener('mousedown', handleClick, { passive: true });
    window.addEventListener('mouseleave', handleLeave);
    window.addEventListener('resize', resize);

    const maxDist = 135;
    const frameInterval = 1000 / 16;
    let lastFrameTime = 0;
    let tick = 0;

    const render = (now: number = 0) => {
      if (disposed) return;
      animId = requestAnimationFrame(render);
      if (document.hidden || now - lastFrameTime < frameInterval) {
        return;
      }
      lastFrameTime = now;
      tick += 0.04;
      ctx.clearRect(0, 0, width, height);

      // Update particle motion
      for (const p of particles) {
        const dxp = pointer.x - p.x;
        const dyp = pointer.y - p.y;
        const dp = Math.hypot(dxp, dyp);
        if (dp < 170 && dp > 1) {
          p.x -= (dxp / dp) * 0.22;
          p.y -= (dyp / dp) * 0.22;
        }
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
        if (p.y < -10) p.y = height + 10;
        if (p.y > height + 10) p.y = -10;
      }

      // Draw synaptic filament web
      ctx.lineWidth = 0.9;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < maxDist) {
            const alpha = (1 - d / maxDist) * (isDark ? 0.34 : 0.24);
            ctx.strokeStyle = `${colors[a.colorIdx]}${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        const dm = Math.hypot(a.x - pointer.x, a.y - pointer.y);
        if (dm < 165) {
          const alpha = (1 - dm / 165) * (isDark ? 0.56 : 0.42);
          ctx.strokeStyle = `${colors[0]}${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.stroke();
        }
      }

      // Draw glowing particle nodes with soft bokeh halos
      for (const p of particles) {
        const pulse = 0.72 + 0.28 * Math.sin(tick * 2.2 + p.phase);
        const alpha = (isDark ? 0.88 : 0.62) * pulse;
        ctx.fillStyle = `${colors[p.colorIdx]}${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();

        if (p.r > 2.0) {
          ctx.fillStyle = `${colors[p.colorIdx]}${(alpha * (isDark ? 0.24 : 0.14)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw subtle click ripple rings
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 3.6;
        rp.alpha -= 0.014;
        if (rp.alpha <= 0) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = isDark
          ? `rgba(255, 209, 102, ${rp.alpha.toFixed(3)})`
          : `rgba(239, 68, 68, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      }

    };

    animId = requestAnimationFrame(render);
    return () => {
      disposed = true;
      cancelAnimationFrame(animId);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mousedown', handleClick);
      window.removeEventListener('mouseleave', handleLeave);
      window.removeEventListener('resize', resize);
    };
  }, [enabled, theme]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      id="neural-particle-canvas"
      aria-hidden="true"
      className="no-print fixed inset-0 w-full h-full pointer-events-none z-[1]"
      style={{ willChange: 'transform', contain: 'strict' }}
    />
  );
});
