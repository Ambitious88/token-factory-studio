import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface ElasticTabContainerProps {
  activeKey: string;
  className?: string;
  indicatorClassName?: string;
  as?: 'div' | 'nav';
  children: React.ReactNode;
}

interface IndicatorBox {
  left: number;
  width: number;
  top: number;
  height: number;
  ready: boolean;
}

export const ElasticTabContainer: React.FC<ElasticTabContainerProps> = ({
  activeKey,
  className = '',
  indicatorClassName = '',
  as = 'div',
  children,
}) => {
  const containerRef = useRef<HTMLElement | null>(null);
  const [box, setBox] = useState<IndicatorBox>({ left: 0, width: 0, top: 0, height: 0, ready: false });
  const [stretching, setStretching] = useState<'left' | 'right' | null>(null);
  const prevLeftRef = useRef<number | null>(null);

  const measure = () => {
    const root = containerRef.current;
    if (!root) return;
    const escaped = activeKey.replace(/"/g, '\\"');
    const target = root.querySelector<HTMLElement>(`[data-elastic-key="${escaped}"]`);
    if (!target) {
      setBox((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    const nextLeft = target.offsetLeft;
    const nextWidth = target.offsetWidth;
    const nextTop = target.offsetTop;
    const nextHeight = target.offsetHeight;

    if (prevLeftRef.current !== null && Math.abs(prevLeftRef.current - nextLeft) > 4) {
      setStretching(nextLeft > prevLeftRef.current ? 'right' : 'left');
    }
    prevLeftRef.current = nextLeft;

    setBox({
      left: nextLeft,
      width: nextWidth,
      top: nextTop,
      height: nextHeight,
      ready: nextWidth > 0 && nextHeight > 0,
    });
  };

  useLayoutEffect(() => {
    measure();
  }, [activeKey]);

  useEffect(() => {
    if (!stretching) return;
    const timer = window.setTimeout(() => setStretching(null), 220);
    return () => window.clearTimeout(timer);
  }, [stretching]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(root);
    return () => ro.disconnect();
  }, [activeKey]);

  const indicatorStyle: React.CSSProperties = {
    transform: `translate3d(${box.left}px, ${box.top}px, 0) scaleX(${stretching ? 1.07 : 1})`,
    transformOrigin: stretching === 'right' ? 'left center' : stretching === 'left' ? 'right center' : 'center',
    width: `${box.width}px`,
    height: `${box.height}px`,
    opacity: box.ready ? 1 : 0,
    transition:
      'transform 340ms cubic-bezier(0.34, 1.4, 0.64, 1), width 320ms cubic-bezier(0.34, 1.35, 0.64, 1), opacity 160ms ease',
  };

  const inner = (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 top-0 rounded-full neu-pill-active z-0 motion-reduce:transition-none ${indicatorClassName}`}
        style={indicatorStyle}
      />
      {children}
    </>
  );

  if (as === 'nav') {
    return (
      <nav
        ref={(el) => {
          containerRef.current = el;
        }}
        className={`relative ${className}`}
      >
        {inner}
      </nav>
    );
  }

  return (
    <div
      ref={(el) => {
        containerRef.current = el;
      }}
      className={`relative ${className}`}
    >
      {inner}
    </div>
  );
};
