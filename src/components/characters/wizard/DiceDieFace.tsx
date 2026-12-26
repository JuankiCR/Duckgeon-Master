"use client";

const PIP_COORDS: Readonly<Record<number, ReadonlyArray<[number, number]>>> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]],
};

interface DiceDieFaceProps {
  value: number;
  rolling?: boolean;
  dropped?: boolean;
  landed?: boolean;
}

export function DiceDieFace({
  value,
  rolling = false,
  dropped = false,
  landed = false,
}: DiceDieFaceProps) {
  const safeVal = Math.max(1, Math.min(6, Math.round(value)));
  const pips = PIP_COORDS[safeVal] ?? PIP_COORDS[1]!;

  const stateClass = rolling
    ? "dm-die-rolling border-amber-400 bg-amber-500/20 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.35)]"
    : dropped
      ? "border-slate-800 bg-slate-900/70 text-slate-600 opacity-50"
      : landed
        ? "dm-die-landed border-purple-400/80 bg-purple-500/20 text-purple-100"
        : "border-purple-500/40 bg-purple-500/15 text-purple-100";

  return (
    <span
      title={dropped ? `Dado descartado (${safeVal})` : `Dado: ${safeVal}`}
      className={`relative inline-flex h-7 w-7 items-center justify-center rounded-md border transition-[border-color,background-color,opacity] duration-150 ${stateClass}`}
    >
      <svg viewBox="0 0 100 100" className="h-5 w-5" aria-hidden="true">
        {pips.map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r={10} fill="currentColor" />
        ))}
        {dropped && !rolling && (
          <line
            x1="14"
            y1="86"
            x2="86"
            y2="14"
            stroke="#ef4444"
            strokeWidth="10"
            strokeLinecap="round"
          />
        )}
      </svg>
    </span>
  );
}
