import React, { useEffect, useRef, useState } from 'react';
import { computeOpticalLoupePlacement } from '../../utils/stage1Effects';
import { serializeSvgElement } from '../../utils/svgExport';

interface DiagramOpticalLoupeProps {
  active: boolean;
  magnification: number;
  svgRef: React.RefObject<SVGSVGElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  snapshotKey: string;
  isDark: boolean;
}

const LENS_DIAMETER = 216;

export const DiagramOpticalLoupe: React.FC<DiagramOpticalLoupeProps> = ({
  active,
  magnification,
  svgRef,
  containerRef,
  snapshotKey,
  isDark,
}) => {
  const [svgBlobUrl, setSvgBlobUrl] = useState<string | null>(null);
  const lensRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const coordRef = useRef<HTMLSpanElement | null>(null);
  const magRef = useRef(magnification);
  magRef.current = magnification;

  useEffect(() => {
    if (!active) {
      setSvgBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    let revoked = false;
    let currentUrl: string | null = null;

    const capture = () => {
      const svgEl = svgRef.current;
      if (!svgEl || revoked) return;
      try {
        const serialized = serializeSvgElement(svgEl);
        const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
        const nextUrl = URL.createObjectURL(blob);
        if (currentUrl) URL.revokeObjectURL(currentUrl);
        currentUrl = nextUrl;
        setSvgBlobUrl(nextUrl);
      } catch {
        // Ignore serialization edge cases
      }
    };

    capture();
    const timer = window.setTimeout(capture, 180);

    return () => {
      revoked = true;
      window.clearTimeout(timer);
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [active, svgRef, snapshotKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!active || !container) return;

    const hideLens = () => {
      if (lensRef.current) {
        lensRef.current.style.opacity = '0';
      }
    };

    const handleMove = (e: PointerEvent) => {
      const lens = lensRef.current;
      const img = imgRef.current;
      const svgEl = svgRef.current;
      if (!lens || !img || !svgEl) return;

      const svgRect = svgEl.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();

      const insideSvg =
        e.clientX >= svgRect.left &&
        e.clientX <= svgRect.right &&
        e.clientY >= svgRect.top &&
        e.clientY <= svgRect.bottom;

      if (!insideSvg || svgRect.width <= 0 || svgRect.height <= 0) {
        lens.style.opacity = '0';
        return;
      }

      const cx = e.clientX - containerRect.left;
      const cy = e.clientY - containerRect.top;
      const half = LENS_DIAMETER / 2;

      lens.style.opacity = '1';
      lens.style.transform = `translate3d(${(cx - half).toFixed(1)}px, ${(cy - half).toFixed(1)}px, 0)`;

      const sample = computeOpticalLoupePlacement(
        e.clientX - svgRect.left,
        e.clientY - svgRect.top,
        svgRect.width,
        svgRect.height,
        magRef.current,
        LENS_DIAMETER
      );

      img.style.width = `${sample.imgWidth}px`;
      img.style.height = `${sample.imgHeight}px`;
      img.style.transform = `translate3d(${sample.imgOffsetX}px, ${sample.imgOffsetY}px, 0)`;

      if (coordRef.current) {
        coordRef.current.textContent = `${magRef.current.toFixed(1)}× · ${Math.round(sample.normX * 100)}%,${Math.round(sample.normY * 100)}%`;
      }
    };

    container.addEventListener('pointermove', handleMove, { passive: true });
    container.addEventListener('pointerleave', hideLens);

    return () => {
      container.removeEventListener('pointermove', handleMove);
      container.removeEventListener('pointerleave', hideLens);
    };
  }, [active, containerRef, svgRef, svgBlobUrl]);

  if (!active || !svgBlobUrl) return null;

  return (
    <div
      ref={lensRef}
      id="diagram-optical-loupe"
      aria-hidden="true"
      className="no-print pointer-events-none absolute left-0 top-0 z-30 rounded-full overflow-hidden transition-opacity duration-120"
      style={{
        width: `${LENS_DIAMETER}px`,
        height: `${LENS_DIAMETER}px`,
        opacity: 0,
        willChange: 'transform, opacity',
        backgroundColor: isDark ? '#0b1020' : '#ffffff',
        boxShadow: isDark
          ? '0 22px 50px rgba(0, 0, 0, 0.72), 0 0 0 2px rgba(251, 191, 36, 0.65), 0 0 24px rgba(56, 189, 248, 0.25), inset 0 0 24px rgba(56, 189, 248, 0.14)'
          : '0 20px 44px rgba(15, 23, 42, 0.28), 0 0 0 2.5px rgba(37, 99, 235, 0.65), 0 0 20px rgba(56, 189, 248, 0.22), inset 0 0 20px rgba(15, 23, 42, 0.08)',
      }}
    >
      <img
        ref={imgRef}
        src={svgBlobUrl}
        alt=""
        draggable={false}
        className="block max-w-none select-none pointer-events-none"
        style={{ willChange: 'transform' }}
      />

      <div
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{
          background:
            'radial-gradient(circle at 28% 22%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.06) 28%, transparent 56%), radial-gradient(circle at 50% 50%, transparent 74%, rgba(56,189,248,0.16) 91%, rgba(245,158,11,0.22) 100%)',
        }}
      />

      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="w-4 h-[1px] bg-amber-400/75" />
        <div className="h-4 w-[1px] bg-amber-400/75 -mt-[8.5px] mx-auto" />
      </div>

      <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-slate-950/82 text-amber-300 border border-white/15 font-mono text-[9.5px] font-bold whitespace-nowrap shadow-md">
        <span ref={coordRef}>{magnification.toFixed(1)}× · 光学检视</span>
      </div>
    </div>
  );
};
