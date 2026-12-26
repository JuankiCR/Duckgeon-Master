"use client";

import { Dices, RotateCcw, Star } from "lucide-react";
import {
  getAbilityModifier,
  POINT_BUY_COSTS,
  STANDARD_ARRAY,
  type AbilityScores,
  type SingleAbilityRoll,
} from "@engine";
import { DiceDieFace } from "./DiceDieFace";

export interface AbilityMeta {
  key: keyof AbilityScores;
  label: string;
  short: string;
  hint: string;
}

interface Props {
  meta: AbilityMeta;
  isPrimary: boolean;
  method: "standard" | "pointbuy" | "roll";
  base: number;
  racial: number;
  assignedByStandard: Partial<Record<number, string>>;
  roll?: SingleAbilityRoll;
  rollingDice?: readonly number[] | null;
  isAnimatingAny: boolean;
  canRollInitial: boolean;
  canReroll: boolean;
  individualRerollsLeft: number;
  onSwapStandard: (val: number) => void;
  onPointBuyDelta: (delta: number) => void;
  onRollOne: () => void;
}

export function AbilityStatCard(p: Props) {
  const { meta, base, racial, roll, rollingDice } = p;
  const isThisRolling = Boolean(rollingDice);
  const hasValue = p.method !== "roll" || Boolean(roll) || isThisRolling;
  const total = base + racial;
  const mod = hasValue && base > 0 ? getAbilityModifier(total) : 0;
  const nextPlusCost = base < 15 ? (POINT_BUY_COSTS[base + 1] ?? 1) - (POINT_BUY_COSTS[base] ?? 0) : 0;

  return (
    <div
      className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 transition-[border-color,background-color] duration-150 ${
        isThisRolling
          ? "border-amber-400/80 bg-amber-500/8"
          : p.isPrimary
            ? "border-amber-500/35 bg-slate-950/80"
            : "border-slate-800 bg-slate-950/65"
      }`}
    >
      <div className="space-y-0.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-xs font-bold text-white">
            {meta.label} <span className="font-normal text-slate-500">({meta.short})</span>
          </span>
          {p.isPrimary && (
            <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
              <Star className="h-2.5 w-2.5" /> Clave
            </span>
          )}
        </div>
        <p className="text-[10px] leading-snug text-slate-400">{meta.hint}</p>
      </div>

      <div className="flex items-center justify-between rounded-lg bg-slate-900/90 px-2.5 py-1.5 tabular-nums">
        {hasValue && base > 0 ? (
          <>
            <div>
              <span className="block text-[9px] tracking-wide text-slate-500 uppercase">Modificador</span>
              <span className="text-lg font-bold text-amber-300">
                {mod >= 0 ? `+${mod}` : mod}
              </span>
            </div>
            <div className="text-right">
              <span className="block text-[9px] tracking-wide text-slate-500 uppercase">Total</span>
              <span className="text-sm font-semibold text-white">
                {total}
              </span>
              <span className="block text-[10px] text-slate-400">
                Base {base}{racial > 0 ? ` + Raza ${racial}` : ""}
              </span>
            </div>
          </>
        ) : (
          <span className="py-1 text-xs text-slate-500">
            {isThisRolling ? "Tirando dados..." : "Sin tirar todavía"}
          </span>
        )}
      </div>

      {p.method === "standard" && (
        <select
          value={base}
          onChange={(e) => p.onSwapStandard(Number(e.target.value))}
          className="w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs tabular-nums text-white outline-none focus:border-amber-500"
        >
          {STANDARD_ARRAY.map((val) => {
            const owner = p.assignedByStandard[val];
            const suffix = owner && owner !== meta.short ? ` (en ${owner} ↔)` : "";
            return (
              <option key={val} value={val}>
                {val}{suffix}
              </option>
            );
          })}
        </select>
      )}

      {p.method === "pointbuy" && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={base <= 8}
            onClick={() => p.onPointBuyDelta(-1)}
            className="dm-btn-press h-7 w-9 rounded-md border border-slate-700 bg-slate-900 font-bold text-white disabled:opacity-35"
          >
            -1
          </button>
          <span className="tabular-nums text-[11px] font-semibold text-slate-300">
            Base {base}
          </span>
          <button
            type="button"
            disabled={base >= 15}
            onClick={() => p.onPointBuyDelta(1)}
            title={base < 15 ? `Coste: ${nextPlusCost} pt(s)` : "Máximo 15"}
            className="dm-btn-press h-7 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 text-[11px] font-semibold text-emerald-200 disabled:opacity-35"
          >
            +1{base < 15 ? ` · ${nextPlusCost}pt` : ""}
          </button>
        </div>
      )}

      {p.method === "roll" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              {isThisRolling && rollingDice
                ? rollingDice.map((d, idx) => (
                    <DiceDieFace key={idx} value={d} rolling />
                  ))
                : roll
                  ? roll.dice.map((d, idx) => (
                      <DiceDieFace
                        key={idx}
                        value={d}
                        dropped={idx === roll.droppedIndex}
                        landed
                      />
                    ))
                  : [1, 2, 3, 4].map((idx) => (
                      <span
                        key={idx}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-dashed border-slate-700 bg-slate-900/50 text-[10px] text-slate-600"
                      >
                        ?
                      </span>
                    ))}
            </div>

            {!roll ? (
              <button
                type="button"
                disabled={p.isAnimatingAny || !p.canRollInitial}
                onClick={p.onRollOne}
                className="dm-btn-press inline-flex items-center gap-1 rounded-md border border-purple-500/40 bg-purple-500/20 px-2 py-1 text-[10px] font-semibold text-purple-100 disabled:opacity-35"
              >
                <Dices className="h-3 w-3" /> Tirar
              </button>
            ) : (
              <button
                type="button"
                disabled={p.isAnimatingAny || !p.canReroll}
                onClick={p.onRollOne}
                title={
                  p.canReroll
                    ? `Relanzar ${meta.label} (${p.individualRerollsLeft} reintento(s) restante(s))`
                    : "Sin reintentos individuales en este bloque"
                }
                className="dm-btn-press inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[10px] font-semibold text-amber-200 disabled:opacity-35"
              >
                <RotateCcw className="h-3 w-3" /> -1
              </button>
            )}
          </div>
          {roll && !isThisRolling && (
            <p className="text-[10px] tabular-nums text-slate-400">
              Suma 3 mayores:{" "}
              {roll.dice.filter((_, idx) => idx !== roll.droppedIndex).join(" + ")} ={" "}
              <strong className="text-purple-200">{roll.total}</strong>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
