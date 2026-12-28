import type { CatalogData } from '../engine/calculator';
import type { AiRecommendation, SolutionInput } from '../types';

export interface OdometerToken {
  kind: 'digit' | 'static';
  char: string;
  digit?: number;
  key: string;
}

/**
 * Splits a formatted numeric string (e.g. "¥1,234.5 万" or "24.5%") into stable tokens
 * so each digit renders its own vertical mechanical reel while symbols/units stay crisp.
 */
export function tokenizeOdometerText(text: string): OdometerToken[] {
  const chars = Array.from(text);
  const totalDigits = chars.filter((c) => c >= '0' && c <= '9').length;
  let seenDigits = 0;

  return chars.map((ch, idx) => {
    if (ch >= '0' && ch <= '9') {
      seenDigits += 1;
      const digitPosFromRight = totalDigits - seenDigits;
      return {
        kind: 'digit' as const,
        char: ch,
        digit: Number(ch),
        key: `d-${digitPosFromRight}`,
      };
    }
    return {
      kind: 'static' as const,
      char: ch,
      key: `s-${idx}-${ch}`,
    };
  });
}

/**
 * Safe recursive-descent arithmetic expression evaluator (zero eval/Function).
 * Supports +, -, *, /, ×, ÷, −, parentheses, decimals, and percentages:
 * - "3*12" -> 36
 * - "400 - 15%" -> 340
 * - "100 + 20%" -> 120
 * - "(120 + 80) ÷ 4" -> 50
 */
export function evaluateMathExpression(raw: string): number | null {
  const normalized = raw
    .trim()
    .replace(/,/g, '')
    .replace(/[×xX]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/\s+/g, '');

  if (!normalized) return null;
  if (!/^[0-9+\-*/().%]+$/.test(normalized)) return null;

  let pos = 0;
  const peek = () => normalized[pos] ?? '';
  const consume = () => normalized[pos++] ?? '';

  const parseNumberOrFactor = (): number | null => {
    if (peek() === '+') {
      consume();
      return parseNumberOrFactor();
    }
    if (peek() === '-') {
      consume();
      const v = parseNumberOrFactor();
      return v === null ? null : -v;
    }
    if (peek() === '(') {
      consume();
      const inner = parseExpression();
      if (inner === null || peek() !== ')') return null;
      consume();
      let val = inner;
      while (peek() === '%') {
        consume();
        val /= 100;
      }
      return val;
    }
    const start = pos;
    let dotCount = 0;
    while (pos < normalized.length) {
      const c = peek();
      if (c >= '0' && c <= '9') {
        consume();
      } else if (c === '.' && dotCount === 0) {
        dotCount += 1;
        consume();
      } else {
        break;
      }
    }
    if (pos === start || (pos === start + 1 && normalized[start] === '.')) return null;
    const num = Number(normalized.slice(start, pos));
    if (!Number.isFinite(num)) return null;
    return num;
  };

  const parseTerm = (): number | null => {
    let left = parseNumberOrFactor();
    if (left === null) return null;
    while (peek() === '%') {
      consume();
      left /= 100;
    }
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      let right = parseNumberOrFactor();
      if (right === null) return null;
      while (peek() === '%') {
        consume();
        right /= 100;
      }
      if (op === '*') {
        left *= right;
      } else {
        if (Math.abs(right) < 1e-12) return null;
        left /= right;
      }
    }
    return left;
  };

  const parseExpression = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const rightStart = pos;
      let right = parseNumberOrFactor();
      if (right === null) return null;
      if (peek() === '%' && normalized[rightStart] !== '(') {
        consume();
        right = left * (right / 100);
      }
      while (peek() === '*' || peek() === '/') {
        const mulOp = consume();
        let nextVal = parseNumberOrFactor();
        if (nextVal === null) return null;
        while (peek() === '%') {
          consume();
          nextVal /= 100;
        }
        if (mulOp === '*') right *= nextVal;
        else {
          if (Math.abs(nextVal) < 1e-12) return null;
          right /= nextVal;
        }
      }
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const result = parseExpression();
  if (result === null || pos !== normalized.length || !Number.isFinite(result)) {
    return null;
  }
  return Math.round(result * 1e6) / 1e6;
}

export function isArithmeticFormula(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  return /[+*\/×÷%()]/.test(s) || /.+[-−]/.test(s);
}

export function clampStepNumber(
  value: number,
  min?: number,
  max?: number,
  step = 1,
  decimals?: number
): number {
  let next = value;
  if (min !== undefined) next = Math.max(min, next);
  if (max !== undefined) next = Math.min(max, next);
  const inferredDecimals =
    decimals ??
    (() => {
      const str = String(step);
      const dot = str.indexOf('.');
      return dot === -1 ? 0 : str.length - dot - 1;
    })();
  const factor = Math.pow(10, Math.min(6, Math.max(0, inferredDecimals)));
  return Math.round(next * factor) / factor;
}

export interface RecommendationDiffRow {
  field: string;
  before: string;
  after: string;
  changed: boolean;
}

function formatBoundaryLabel(mode: SolutionInput['networkBoundaryMode']): string {
  if (mode === 'air_gapped') return '等保三级物理气隙';
  if (mode === 'dmz_hybrid') return 'DMZ 内外网混合';
  return '纯内网隔离';
}

export function buildRecommendationDiffs(
  current: SolutionInput,
  rec: AiRecommendation,
  catalog: CatalogData
): RecommendationDiffRow[] {
  const findModelShort = (id: string) =>
    catalog.models.find((m) => m.id === id)?.name.split('(')[0].trim() ?? id;
  const findServerShort = (id: string) =>
    catalog.servers.find((s) => s.id === id)?.gpuModel ?? id;

  const curExtra = (current.additionalModels ?? []).length;
  const nextExtra = (rec.additionalModels ?? []).length;
  const curModelStr = `${findModelShort(current.modelId)}${curExtra > 0 ? ` +${curExtra}混部` : ''}`;
  const nextModelStr = `${findModelShort(rec.modelId)}${nextExtra > 0 ? ` +${nextExtra}混部` : ''}`;

  const curSrvCount = current.manualServerCount ?? '自动';
  const nextSrvCount = rec.manualServerCount ?? 4;
  const curHardwareStr = `${curSrvCount}台 · ${findServerShort(current.serverId)}`;
  const nextHardwareStr = `${nextSrvCount}台 · ${findServerShort(rec.serverId)}`;

  const curCoolStr = current.coolingType === 'liquid' ? '高密液冷' : '普通风冷';
  const nextCoolStr = rec.coolingType === 'liquid' ? '高密液冷' : '普通风冷';

  const curSecStr = formatBoundaryLabel(current.networkBoundaryMode);
  const nextSecStr = formatBoundaryLabel(rec.networkBoundaryMode);

  const curConcStr = `${current.targetConcurrency} 并发`;
  const nextConcStr = `${rec.targetConcurrency} 并发`;

  return [
    { field: '核心模型', before: curModelStr, after: nextModelStr, changed: curModelStr !== nextModelStr },
    { field: '算力节点', before: curHardwareStr, after: nextHardwareStr, changed: curHardwareStr !== nextHardwareStr },
    { field: '并发目标', before: curConcStr, after: nextConcStr, changed: curConcStr !== nextConcStr },
    { field: '散热架构', before: curCoolStr, after: nextCoolStr, changed: curCoolStr !== nextCoolStr },
    { field: '安全边界', before: curSecStr, after: nextSecStr, changed: curSecStr !== nextSecStr },
  ];
}

export interface DonutSliceInput {
  id: string;
  label: string;
  value: number;
  color: string;
  sublabel?: string;
}

export interface DonutArcSegment extends DonutSliceInput {
  pct: number;
  startAngle: number;
  endAngle: number;
  midAngle: number;
  pathD: string;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

/**
 * Computes crisp SVG donut wedge paths with subtle inter-slice gap padding.
 */
export function buildDonutArcs(
  items: DonutSliceInput[],
  cx = 100,
  cy = 100,
  outerR = 84,
  innerR = 54
): DonutArcSegment[] {
  const positive = items.filter((it) => Number.isFinite(it.value) && it.value > 0);
  const total = positive.reduce((sum, it) => sum + it.value, 0);
  if (total <= 0) return [];

  const gapDeg = positive.length > 1 ? 1.8 : 0;
  let cursor = 0;

  return positive.map((it) => {
    const ratio = it.value / total;
    const rawSweep = ratio * 360;
    const startAngle = cursor + gapDeg / 2;
    const endAngle = cursor + Math.max(gapDeg + 0.8, rawSweep) - gapDeg / 2;
    const clampedEnd = Math.min(cursor + 359.6, endAngle);
    const midAngle = (startAngle + clampedEnd) / 2;
    cursor += rawSweep;

    const largeArc = clampedEnd - startAngle > 180 ? 1 : 0;
    const pOuterStart = polarToCartesian(cx, cy, outerR, startAngle);
    const pOuterEnd = polarToCartesian(cx, cy, outerR, clampedEnd);
    const pInnerEnd = polarToCartesian(cx, cy, innerR, clampedEnd);
    const pInnerStart = polarToCartesian(cx, cy, innerR, startAngle);

    const f = (n: number) => n.toFixed(2);
    const pathD = [
      `M ${f(pOuterStart.x)} ${f(pOuterStart.y)}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${f(pOuterEnd.x)} ${f(pOuterEnd.y)}`,
      `L ${f(pInnerEnd.x)} ${f(pInnerEnd.y)}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${f(pInnerStart.x)} ${f(pInnerStart.y)}`,
      'Z',
    ].join(' ');

    return {
      ...it,
      pct: Math.round(ratio * 1000) / 10,
      startAngle,
      endAngle: clampedEnd,
      midAngle,
      pathD,
    };
  });
}

/**
 * Determines whether a floating crosshair tooltip should render to the right or flip left
 * to stay comfortably inside the chart plot area.
 */
export function computeCrosshairSide(xRatio: number, flipThreshold = 0.62): 'right' | 'left' {
  return xRatio >= flipThreshold ? 'left' : 'right';
}

export interface SearchableModelItem {
  id: string;
  name: string;
  vendor: string;
  searchBlob: string;
}

/**
 * Lightweight bigram + character overlap scorer for "No-Dead-End Search" suggestions
 * when an exact keyword match returns 0 models.
 */
export function findSimilarModelSuggestions<T extends SearchableModelItem>(
  rawQuery: string,
  items: T[],
  limit = 4
): T[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const compactQ = q.replace(/[\s\-_./]+/g, '');
  if (!compactQ) return [];

  const qBigrams = new Set<string>();
  for (let i = 0; i < compactQ.length - 1; i += 1) {
    qBigrams.add(compactQ.slice(i, i + 2));
  }
  const qChars = new Set(Array.from(compactQ));

  const scored = items
    .map((item) => {
      const target = item.searchBlob.toLowerCase();
      const compactTarget = target.replace(/[\s\-_./]+/g, '');
      let score = 0;
      if (compactTarget.includes(compactQ)) score += 100;
      if (item.name.toLowerCase().includes(compactQ.slice(0, 3))) score += 30;
      if (item.vendor.toLowerCase().includes(compactQ.slice(0, 3))) score += 20;

      for (const bg of qBigrams) {
        if (compactTarget.includes(bg)) score += 8;
      }
      let charHits = 0;
      for (const ch of qChars) {
        if (compactTarget.includes(ch)) charHits += 1;
      }
      score += (charHits / Math.max(1, qChars.size)) * 12;

      return { item, score };
    })
    .filter((s) => s.score >= 8)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((s) => s.item);
}
