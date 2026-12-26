"use client";

interface PolyDieFaceProps {
  value: number;
  sides?: number;
  rolling?: boolean;
  landed?: boolean;
  critical?: boolean;
  fumble?: boolean;
  size?: "sm" | "md";
}

export function PolyDieFace({
  value,
  sides = 20,
  rolling = false,
  landed = false,
  critical = false,
  fumble = false,
  size = "md",
}: PolyDieFaceProps) {
  const toneClass = rolling
    ? "dm-die-rolling border-amber-400 bg-amber-500/20 text-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.4)]"
    : critical
      ? "dm-die-landed border-amber-300 bg-amber-500/25 text-amber-100 shadow-[0_0_18px_rgba(251,191,36,0.5)]"
      : fumble
        ? "dm-die-landed border-rose-500 bg-rose-500/25 text-rose-100 shadow-[0_0_14px_rgba(244,63,94,0.4)]"
        : landed
          ? "dm-die-landed border-sky-400/80 bg-sky-500/20 text-sky-100"
          : "border-slate-600 bg-slate-900 text-slate-200";

  const dim = size === "sm" ? "h-10 w-10 text-sm" : "h-14 w-14 text-lg";

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-xl border-2 font-mono font-bold transition-[border-color,background-color] duration-150 ${dim} ${toneClass}`}
      aria-label={`Dado d${sides}: ${value}`}
    >
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
        aria-hidden="true"
      >
        {sides === 20 ? (
          <polygon
            points="50,6 92,28 92,72 50,94 8,72 8,28"
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
          />
        ) : (
          <polygon
            points="50,8 92,50 50,92 8,50"
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
          />
        )}
      </svg>
      <span className="relative z-10">{value}</span>
      <span className="absolute right-1 bottom-0.5 font-sans text-[8px] font-semibold opacity-70">
        d{sides}
      </span>
    </div>
  );
}
