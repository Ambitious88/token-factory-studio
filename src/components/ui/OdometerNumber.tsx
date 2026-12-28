import React, { useMemo } from 'react';
import { tokenizeOdometerText } from '../../utils/uiMicroMath';

interface OdometerNumberProps {
  value: string | number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  useGrouping?: boolean;
  className?: string;
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export const OdometerNumber: React.FC<OdometerNumberProps> = React.memo(({
  value,
  decimals,
  prefix = '',
  suffix = '',
  useGrouping = true,
  className = '',
}) => {
  const formatted = useMemo(() => {
    if (typeof value === 'string') return `${prefix}${value}${suffix}`;
    if (!Number.isFinite(value)) return `${prefix}-${suffix}`;
    const numText =
      decimals !== undefined
        ? value.toLocaleString('zh-CN', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
            useGrouping,
          })
        : useGrouping
        ? value.toLocaleString('zh-CN')
        : String(value);
    return `${prefix}${numText}${suffix}`;
  }, [value, decimals, prefix, suffix, useGrouping]);

  const tokens = useMemo(() => tokenizeOdometerText(formatted), [formatted]);

  return (
    <span
      className={`inline-flex items-baseline tabular-nums leading-none ${className}`}
      aria-label={formatted}
    >
      {tokens.map((tok) => {
        if (tok.kind === 'static') {
          return (
            <span key={tok.key} aria-hidden="true" className="inline-block whitespace-pre">
              {tok.char}
            </span>
          );
        }
        const d = tok.digit ?? 0;
        return (
          <span
            key={tok.key}
            aria-hidden="true"
            className="odometer-reel relative inline-block overflow-hidden align-baseline"
            style={{ height: '1.15em', lineHeight: '1.15em' }}
          >
            <span
              className="odometer-strip flex flex-col will-change-transform motion-reduce:transition-none"
              style={{
                transform: `translate3d(0, -${d * 10}%, 0)`,
                transition: 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {DIGITS.map((n) => (
                <span key={n} className="block text-center" style={{ height: '1.15em', lineHeight: '1.15em' }}>
                  {n}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
});
