import React, { useEffect, useMemo, useRef, useState } from 'react';
import { clampStepNumber, evaluateMathExpression, isArithmeticFormula } from '../../utils/uiMicroMath';

interface NumberScrubInputProps {
  value: number | null;
  onChange: (next: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  nullable?: boolean;
  placeholder?: string;
  id?: string;
  align?: 'left' | 'right';
  className?: string;
}

export const NumberScrubInput: React.FC<NumberScrubInputProps> = ({
  value,
  onChange,
  min,
  max,
  step = 1,
  decimals,
  nullable = false,
  placeholder,
  id,
  align = 'left',
  className = '',
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [scrubbing, setScrubbing] = useState(false);
  const [rulerOffset, setRulerOffset] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [formulaNote, setFormulaNote] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    originVal: 0,
  });

  useEffect(() => {
    if (!editing) {
      setDraft(value === null ? '' : String(value));
    }
  }, [value, editing]);

  const liveFormulaResult = useMemo(() => {
    if (!editing || !isArithmeticFormula(draft)) return null;
    const evaled = evaluateMathExpression(draft);
    if (evaled === null) return null;
    return clampStepNumber(evaled, min, max, step, decimals);
  }, [editing, draft, min, max, step, decimals]);

  const triggerShake = () => {
    setShaking(true);
    window.setTimeout(() => setShaking(false), 320);
  };

  const commitDraft = () => {
    const raw = draft.trim();
    if (!raw) {
      if (nullable) {
        onChange(null);
        setFormulaNote(null);
      } else {
        setDraft(value === null ? '' : String(value));
      }
      setEditing(false);
      return;
    }

    const evaluated = evaluateMathExpression(raw);
    if (evaluated === null) {
      triggerShake();
      setDraft(value === null ? '' : String(value));
      setEditing(false);
      return;
    }

    const snapped = clampStepNumber(evaluated, min, max, step, decimals);
    if (nullable && snapped === 0) {
      onChange(null);
    } else {
      onChange(snapped);
    }
    setFormulaNote(isArithmeticFormula(raw) ? raw : null);
    setEditing(false);
  };

  const startScrub = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const originVal = value ?? (min !== undefined ? min : 0);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      originVal,
    };
    setScrubbing(true);
    setFormulaNote(null);

    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current.active) return;
      const dx = ev.clientX - dragRef.current.startX;
      if (Math.abs(dx) > 3) dragRef.current.moved = true;
      const mult = ev.shiftKey ? 5 : ev.altKey ? 0.2 : 1;
      const stepsDelta = Math.round(dx / 5) * step * mult;
      const next = clampStepNumber(dragRef.current.originVal + stepsDelta, min, max, step, decimals);
      setRulerOffset(dx);
      onChange(nullable && next === 0 ? null : next);
    };

    const onUp = () => {
      const moved = dragRef.current.moved;
      dragRef.current.active = false;
      setScrubbing(false);
      setRulerOffset(0);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (!moved) {
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      className={`relative flex items-center rounded-lg border transition-colors ${
        scrubbing
          ? 'border-blue-500 dark:border-amber-400 ring-2 ring-blue-500/20 dark:ring-amber-400/25'
          : 'border-slate-300 dark:border-white/15 focus-within:border-blue-500 dark:focus-within:border-amber-400'
      } bg-white dark:bg-slate-950 ${shaking ? 'dawn-shake border-rose-500' : ''} ${className}`}
    >
      {scrubbing && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-lg opacity-35 overflow-hidden"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to right, rgba(59,130,246,0.55) 0 1px, transparent 1px 7px)',
            backgroundPosition: `${rulerOffset}px 0`,
          }}
        />
      )}

      <span
        onPointerDown={startScrub}
        title="按住左右拖动快速微调（Shift 5倍速）；右侧点击可直接输入数字或算式（如 8*64、400-15%）"
        className="shrink-0 pl-1.5 pr-1 py-1 text-[10px] font-mono text-slate-400 hover:text-blue-600 dark:hover:text-amber-300 cursor-ew-resize select-none"
      >
        ⋮
      </span>

      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="decimal"
        value={editing ? draft : value === null ? '' : String(value)}
        placeholder={placeholder}
        onFocus={() => {
          setEditing(true);
          setDraft(value === null ? '' : String(value));
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitDraft();
            inputRef.current?.blur();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setDraft(value === null ? '' : String(value));
            setEditing(false);
            inputRef.current?.blur();
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const dir = e.key === 'ArrowUp' ? 1 : -1;
            const mult = e.shiftKey ? 5 : 1;
            const base = value ?? 0;
            const next = clampStepNumber(base + dir * step * mult, min, max, step, decimals);
            onChange(nullable && next === 0 ? null : next);
            setDraft(String(next));
          }
        }}
        className={`relative z-10 w-full min-w-0 bg-transparent pr-2 py-1 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none ${
          align === 'right' ? 'text-right' : 'text-left'
        }`}
      />

      {liveFormulaResult !== null && (
        <span className="pointer-events-none shrink-0 mr-1.5 px-1.5 py-0.5 rounded bg-blue-500/15 dark:bg-amber-400/20 text-[9.5px] font-mono font-bold text-blue-700 dark:text-amber-300">
          ={liveFormulaResult}
        </span>
      )}

      {!editing && formulaNote && (
        <span
          title={`由算式 ${formulaNote} 计算得出`}
          className="pointer-events-none shrink-0 mr-1.5 text-[9px] font-mono text-slate-400 dark:text-slate-500 hidden sm:inline"
        >
          fx
        </span>
      )}
    </div>
  );
};
