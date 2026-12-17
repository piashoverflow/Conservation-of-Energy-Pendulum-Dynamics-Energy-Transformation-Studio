interface EnergyBarProps {
  percent: number;
  fillClass: string;
  trackClass: string;
  label?: string;
}

export function EnergyBar({ percent, fillClass, trackClass, label }: EnergyBarProps) {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));

  return (
    <div
      className="w-full h-2.5 rounded-full overflow-hidden"
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg
        viewBox="0 0 100 10"
        preserveAspectRatio="none"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <rect x="0" y="0" width="100" height="10" rx="5" className={trackClass} />
        {clamped > 0.2 && (
          <rect x="0" y="0" width={clamped} height="10" rx="5" className={fillClass} />
        )}
      </svg>
    </div>
  );
}
