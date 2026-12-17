import { useEffect, useId, useRef } from 'react';

interface GreenSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  decimals?: number;
  minLabel?: string;
  maxLabel?: string;
  onChange: (value: number) => void;
}

export function GreenSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  decimals = 0,
  minLabel,
  maxLabel,
  onChange,
}: GreenSliderProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const clamped = Math.min(max, Math.max(min, value));
  const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.setProperty('--slider-pct', `${pct.toFixed(2)}%`);
    }
  }, [pct]);

  const formattedVal = decimals > 0 ? clamped.toFixed(decimals) : Math.round(clamped).toString();

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-semibold text-slate-900 leading-snug">
          {label}
        </label>
        <span className="font-mono tabular-nums text-[13px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
          {formattedVal} {unit}
        </span>
      </div>
      <input
        ref={inputRef}
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={clamped}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="green-slider block w-full"
      />
      {(minLabel || maxLabel) && (
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 font-mono tabular-nums">
          <span>{minLabel ?? `${min} ${unit}`}</span>
          <span>{maxLabel ?? `${max} ${unit}`}</span>
        </div>
      )}
    </div>
  );
}
