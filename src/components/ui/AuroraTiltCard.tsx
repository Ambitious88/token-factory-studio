import React, { useRef } from 'react';
import { prefersReducedMotion } from '../../utils/parallax';
import { computeAuroraTilt } from '../../utils/stage1Effects';

export type AuroraAccent = 'amber' | 'blue' | 'emerald' | 'indigo' | 'rose';

interface AuroraTiltCardProps {
  as?: 'div' | 'button';
  type?: 'button' | 'submit' | 'reset';
  accent?: AuroraAccent;
  maxTiltDeg?: number;
  id?: string;
  title?: string;
  onClick?: (e: React.MouseEvent<HTMLElement>) => void;
  className?: string;
  children: React.ReactNode;
}

const ACCENT_VARS: Record<AuroraAccent, { darkGlow: string; lightGlow: string; rim: string }> = {
  amber: {
    darkGlow: 'rgba(255, 184, 77, 0.22)',
    lightGlow: 'rgba(245, 158, 11, 0.16)',
    rim: 'rgba(251, 191, 36, 0.45)',
  },
  blue: {
    darkGlow: 'rgba(56, 189, 248, 0.22)',
    lightGlow: 'rgba(37, 99, 235, 0.14)',
    rim: 'rgba(56, 189, 248, 0.45)',
  },
  emerald: {
    darkGlow: 'rgba(52, 211, 153, 0.22)',
    lightGlow: 'rgba(16, 185, 129, 0.15)',
    rim: 'rgba(52, 211, 153, 0.45)',
  },
  indigo: {
    darkGlow: 'rgba(129, 140, 248, 0.24)',
    lightGlow: 'rgba(99, 102, 241, 0.14)',
    rim: 'rgba(129, 140, 248, 0.45)',
  },
  rose: {
    darkGlow: 'rgba(251, 113, 133, 0.22)',
    lightGlow: 'rgba(244, 63, 94, 0.14)',
    rim: 'rgba(251, 113, 133, 0.45)',
  },
};

export const AuroraTiltCard: React.FC<AuroraTiltCardProps> = ({
  as = 'div',
  type = 'button',
  accent = 'amber',
  maxTiltDeg = 4.2,
  id,
  title,
  onClick,
  className = '',
  children,
}) => {
  const elRef = useRef<HTMLElement | null>(null);
  const accentSpec = ACCENT_VARS[accent];

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const el = elRef.current;
    if (!el || prefersReducedMotion()) return;
    const rect = el.getBoundingClientRect();
    const tilt = computeAuroraTilt(
      e.clientX - rect.left,
      e.clientY - rect.top,
      rect.width,
      rect.height,
      maxTiltDeg
    );
    el.style.setProperty('--tilt-rx', `${tilt.rotateX}deg`);
    el.style.setProperty('--tilt-ry', `${tilt.rotateY}deg`);
    el.style.setProperty('--glow-x', `${tilt.glowXPct}%`);
    el.style.setProperty('--glow-y', `${tilt.glowYPct}%`);
    el.style.setProperty('--glow-op', '1');
  };

  const handlePointerLeave = () => {
    const el = elRef.current;
    if (!el) return;
    el.style.setProperty('--tilt-rx', '0deg');
    el.style.setProperty('--tilt-ry', '0deg');
    el.style.setProperty('--glow-op', '0');
    el.style.setProperty('--tilt-press', '1');
  };

  const handlePointerDown = () => {
    const el = elRef.current;
    if (!el || prefersReducedMotion()) return;
    el.style.setProperty('--tilt-press', '0.986');
  };

  const handlePointerUp = () => {
    const el = elRef.current;
    if (!el) return;
    el.style.setProperty('--tilt-press', '1');
  };

  const baseStyle = {
    '--aurora-dark': accentSpec.darkGlow,
    '--aurora-light': accentSpec.lightGlow,
    '--aurora-rim': accentSpec.rim,
  } as React.CSSProperties;

  const overlay = (
    <span aria-hidden="true" className="aurora-tilt-sheen pointer-events-none absolute inset-0 rounded-[inherit] z-0" />
  );

  if (as === 'button') {
    return (
      <button
        ref={(node) => {
          elRef.current = node;
        }}
        type={type}
        id={id}
        title={title}
        onClick={onClick}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        style={baseStyle}
        className={`aurora-tilt-card relative overflow-hidden ${className}`}
      >
        {overlay}
        <span className="relative z-10 block w-full">{children}</span>
      </button>
    );
  }

  return (
    <div
      ref={(node) => {
        elRef.current = node;
      }}
      id={id}
      title={title}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      style={baseStyle}
      className={`aurora-tilt-card relative overflow-hidden ${className}`}
    >
      {overlay}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};
