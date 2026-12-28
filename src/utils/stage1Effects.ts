import { flushSync } from 'react-dom';
import { clamp, prefersReducedMotion } from './parallax';

export function computeRippleRadius(x: number, y: number, viewportW: number, viewportH: number): number {
  const dx = Math.max(x, Math.max(0, viewportW - x));
  const dy = Math.max(y, Math.max(0, viewportH - y));
  return Math.ceil(Math.hypot(dx, dy));
}

interface ViewTransitionLike {
  ready: Promise<void>;
}

export function runRippleThemeTransition(
  toggleFn: () => void,
  originEl?: HTMLElement | null
): void {
  const doc = typeof document !== 'undefined' ? (document as Document & {
    startViewTransition?: (cb: () => void) => ViewTransitionLike;
  }) : null;

  if (!doc || typeof doc.startViewTransition !== 'function' || prefersReducedMotion()) {
    toggleFn();
    return;
  }

  let x = window.innerWidth / 2;
  let y = window.innerHeight / 2;
  if (originEl) {
    const rect = originEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }
  }
  const maxR = computeRippleRadius(x, y, window.innerWidth, window.innerHeight);

  try {
    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        toggleFn();
      });
    });

    void transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${maxR}px at ${x}px ${y}px)`],
          },
          {
            duration: 540,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => {
        // Fallback already applied inside callback
      });
  } catch {
    toggleFn();
  }
}

export interface TiltGlowState {
  rotateX: number;
  rotateY: number;
  glowXPct: number;
  glowYPct: number;
}

export function computeAuroraTilt(
  localX: number,
  localY: number,
  width: number,
  height: number,
  maxTiltDeg = 4.2
): TiltGlowState {
  if (width <= 0 || height <= 0) {
    return { rotateX: 0, rotateY: 0, glowXPct: 50, glowYPct: 50 };
  }
  const nx = clamp(localX / width, 0, 1);
  const ny = clamp(localY / height, 0, 1);
  const rotateY = (nx - 0.5) * 2 * maxTiltDeg;
  const rotateX = (0.5 - ny) * 2 * maxTiltDeg;
  return {
    rotateX: Math.round(rotateX * 100) / 100,
    rotateY: Math.round(rotateY * 100) / 100,
    glowXPct: Math.round(nx * 1000) / 10,
    glowYPct: Math.round(ny * 1000) / 10,
  };
}

export interface OpticalLoupeSample {
  imgOffsetX: number;
  imgOffsetY: number;
  imgWidth: number;
  imgHeight: number;
  normX: number;
  normY: number;
}

export function computeOpticalLoupePlacement(
  pointerInSvgX: number,
  pointerInSvgY: number,
  svgWidth: number,
  svgHeight: number,
  magnification: number,
  lensDiameter: number
): OpticalLoupeSample {
  const safeW = Math.max(1, svgWidth);
  const safeH = Math.max(1, svgHeight);
  const mag = clamp(magnification, 1.5, 5);
  const r = lensDiameter / 2;

  const px = clamp(pointerInSvgX, 0, safeW);
  const py = clamp(pointerInSvgY, 0, safeH);

  return {
    imgOffsetX: Math.round((r - px * mag) * 10) / 10,
    imgOffsetY: Math.round((r - py * mag) * 10) / 10,
    imgWidth: Math.round(safeW * mag * 10) / 10,
    imgHeight: Math.round(safeH * mag * 10) / 10,
    normX: Math.round((px / safeW) * 1000) / 1000,
    normY: Math.round((py / safeH) * 1000) / 1000,
  };
}

export interface CommandPaletteItem {
  id: string;
  category: 'workspace' | 'pro_view' | 'action' | 'template' | 'model';
  categoryLabel: string;
  title: string;
  subtitle?: string;
  keywords?: string;
  shortcut?: string;
  badge?: string;
  run: () => void;
}

export function filterCommandItems(items: CommandPaletteItem[], rawQuery: string): CommandPaletteItem[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    const nonModels = items.filter((it) => it.category !== 'model');
    const featuredModels = items.filter((it) => it.category === 'model').slice(0, 6);
    return [...nonModels, ...featuredModels];
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: { item: CommandPaletteItem; score: number }[] = [];

  for (const item of items) {
    const titleLow = item.title.toLowerCase();
    const subLow = (item.subtitle ?? '').toLowerCase();
    const kwLow = (item.keywords ?? '').toLowerCase();
    const catLow = item.categoryLabel.toLowerCase();
    const haystack = `${titleLow} ${subLow} ${kwLow} ${catLow}`;

    let matchedAll = true;
    let score = 0;

    for (const tok of tokens) {
      if (!haystack.includes(tok)) {
        matchedAll = false;
        break;
      }
      if (titleLow.startsWith(tok)) score += 60;
      else if (titleLow.includes(tok)) score += 35;
      else if (kwLow.includes(tok)) score += 20;
      else score += 10;
    }

    if (matchedAll) {
      if (item.category === 'workspace' || item.category === 'action') score += 8;
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 28).map((s) => s.item);
}
