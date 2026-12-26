"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Dices, Info, Sparkles } from "lucide-react";
import {
  ABILITY_KEYS_ORDER,
  applySingleAttributeRoll,
  calculatePointBuyTotal,
  canRollAllAbilities,
  canRollOrRerollAttribute,
  consumeFullRollBlock,
  getRecommendedStandardArray,
  MAX_FULL_ABILITY_ROLLS,
  MAX_INDIVIDUAL_REROLLS,
  POINT_BUY_BUDGET,
  roll4d6DropLowest,
  STANDARD_ARRAY,
  type AbilityRollSessionState,
  type AbilityScores,
} from "@engine";
import { AbilityStatCard, type AbilityMeta } from "./AbilityStatCard";

export type StatMethod = "standard" | "pointbuy" | "roll";

const ABILITY_META: readonly AbilityMeta[] = [
  { key: "str", label: "Fuerza", short: "FUE", hint: "Ataque cuerpo a cuerpo y capacidad de carga" },
  { key: "dex", label: "Destreza", short: "DES", hint: "Armadura (CA), iniciativa, sigilo y distancia" },
  { key: "con", label: "Constitución", short: "CON", hint: "Puntos de golpe (PG) y concentración" },
  { key: "int", label: "Inteligencia", short: "INT", hint: "Magia arcana, investigación e historia" },
  { key: "wis", label: "Sabiduría", short: "SAB", hint: "Percepción, intuición y magia divina" },
  { key: "cha", label: "Carisma", short: "CAR", hint: "Persuasión, engaño y magia innata" },
];

interface Props {
  className: string;
  abilities: AbilityScores;
  racialBonuses: AbilityScores;
  method: StatMethod;
  rollSession: AbilityRollSessionState;
  onMethodChange: (next: StatMethod) => void;
  onRollSessionChange: (next: AbilityRollSessionState) => void;
  onChangeAbilities: (next: AbilityScores) => void;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const randomDice4 = () =>
  Array.from({ length: 4 }, () => Math.floor(Math.random() * 6) + 1);

export function WizardStepAbilities({
  className,
  abilities,
  racialBonuses,
  method,
  rollSession,
  onMethodChange,
  onRollSessionChange,
  onChangeAbilities,
}: Props) {
  const [rollingFaces, setRollingFaces] = useState<Partial<Record<keyof AbilityScores, number[]>>>({});
  const [isAnimating, setIsAnimating] = useState(false);
  const [rollNotice, setRollNotice] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const abilitiesRef = useRef(abilities);
  abilitiesRef.current = abilities;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const primaryKey = useMemo(() => {
    const rec = getRecommendedStandardArray(className);
    return ABILITY_KEYS_ORDER.find((k) => rec[k] === 15) ?? "str";
  }, [className]);

  const assignedByStandard = useMemo(() => {
    const map: Partial<Record<number, string>> = {};
    for (const m of ABILITY_META) {
      map[abilities[m.key]] = m.short;
    }
    return map;
  }, [abilities]);

  const pointBuyUsed = calculatePointBuyTotal(abilities);
  const pointBuyRemaining = POINT_BUY_BUDGET - pointBuyUsed;
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const selectMethod = (next: StatMethod) => {
    if (isAnimating) return;
    setRollNotice(null);
    onMethodChange(next);
    if (next === "standard") {
      onChangeAbilities(getRecommendedStandardArray(className));
    } else if (next === "pointbuy") {
      onChangeAbilities({ str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 });
    } else {
      const restored: AbilityScores = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
      for (const k of ABILITY_KEYS_ORDER) {
        if (rollSession.rolls[k]) restored[k] = rollSession.rolls[k]!.total;
      }
      onChangeAbilities(restored);
    }
  };

  const handleSwapStandard = (targetKey: keyof AbilityScores, newValue: number) => {
    const prevVal = abilities[targetKey];
    const otherKey = ABILITY_META.find((m) => m.key !== targetKey && abilities[m.key] === newValue)?.key;
    if (otherKey) {
      onChangeAbilities({ ...abilities, [targetKey]: newValue, [otherKey]: prevVal });
    } else {
      onChangeAbilities({ ...abilities, [targetKey]: newValue });
    }
  };

  const handlePointBuyDelta = (key: keyof AbilityScores, delta: number) => {
    const target = abilities[key] + delta;
    if (target < 8 || target > 15) return;
    const candidate = { ...abilities, [key]: target };
    if (calculatePointBuyTotal(candidate) <= POINT_BUY_BUDGET) {
      onChangeAbilities(candidate);
    }
  };

  const animateKey = async (key: keyof AbilityScores, frames: number) => {
    if (reducedMotion) return;
    for (let i = 0; i < frames; i++) {
      if (!mountedRef.current) return;
      setRollingFaces((prev) => ({ ...prev, [key]: randomDice4() }));
      await wait(35 + i * 7);
    }
  };

  const handleRollAll = async () => {
    if (isAnimating) return;
    const block = consumeFullRollBlock(rollSession);
    if (!block.ok) {
      setRollNotice(block.error);
      return;
    }

    setIsAnimating(true);
    setRollNotice(null);
    let workingState: AbilityRollSessionState = {
      ...block.nextState,
      rolls: {},
    };
    const nextScores: AbilityScores = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };

    onRollSessionChange(workingState);
    onChangeAbilities(nextScores);

    for (const key of ABILITY_KEYS_ORDER) {
      await animateKey(key, 7);
      if (!mountedRef.current) return;
      const rolled = roll4d6DropLowest();
      workingState = {
        ...workingState,
        rolls: { ...workingState.rolls, [key]: rolled },
      };
      nextScores[key] = rolled.total;
      setRollingFaces((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
      onRollSessionChange(workingState);
      onChangeAbilities({ ...nextScores });
      if (!reducedMotion) await wait(60);
    }

    setIsAnimating(false);
    setRollNotice(
      workingState.fullRollsLeft > 0
        ? `Bloque completado. Te quedan ${workingState.fullRollsLeft} tirada(s) completa(s) y ${MAX_INDIVIDUAL_REROLLS} reintentos individuales.`
        : `Última tirada completa usada. Aún tienes ${MAX_INDIVIDUAL_REROLLS} reintentos individuales para ajustar atributos.`
    );
  };

  const handleRollOne = async (key: keyof AbilityScores) => {
    if (isAnimating) return;
    const check = canRollOrRerollAttribute(rollSession, key);
    if (!check.allowed) {
      setRollNotice("Ya usaste tus 3 reintentos individuales de este bloque.");
      return;
    }

    setIsAnimating(true);
    setRollNotice(null);
    await animateKey(key, 10);
    if (!mountedRef.current) return;

    const rolled = roll4d6DropLowest();
    const res = applySingleAttributeRoll(rollSession, key, rolled);
    setRollingFaces((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    if (res.ok) {
      onRollSessionChange(res.nextState);
      onChangeAbilities({ ...abilitiesRef.current, [key]: rolled.total });
    } else {
      setRollNotice(res.error);
    }
    setIsAnimating(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {([
          ["standard", "Conjunto Estándar"],
          ["pointbuy", "Compra de Puntos (27)"],
          ["roll", "Tirada de Dados (4d6)"],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            disabled={isAnimating}
            onClick={() => selectMethod(id)}
            className={`dm-btn-press rounded-lg px-3 py-1.5 text-xs font-semibold ${
              method === id
                ? "bg-amber-500 text-slate-950"
                : "border border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-500/40"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-300">
        {method === "standard" && (
          <div className="space-y-2.5">
            <p className="flex items-start gap-2">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                Asigna estos 6 valores fijos (uno por atributo). Si eliges un número que ya usa otro atributo, <strong>se intercambian automáticamente</strong>.
              </span>
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5 tabular-nums">
                {STANDARD_ARRAY.map((val) => (
                  <span key={val} className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                    {val} → {assignedByStandard[val] ?? "—"}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onChangeAbilities(getRecommendedStandardArray(className))}
                className="dm-btn-press inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-200"
              >
                <Sparkles className="h-3 w-3" /> Reparto recomendado ({className})
              </button>
            </div>
          </div>
        )}

        {method === "pointbuy" && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>Todos inician en <strong>8</strong>. Sube hasta <strong>15</strong> (subir a 14 o 15 cuesta 2 pts).</span>
              <span className={`tabular-nums font-bold ${pointBuyRemaining === 0 ? "text-emerald-300" : "text-amber-300"}`}>
                Gastados: {pointBuyUsed} / {POINT_BUY_BUDGET}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-[width] duration-200 ${pointBuyRemaining === 0 ? "bg-emerald-500" : "bg-amber-500"}`}
                style={{ width: `${Math.min(100, (pointBuyUsed / POINT_BUY_BUDGET) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {method === "roll" && (
          <div className="space-y-2.5">
            <p className="flex items-start gap-2">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-400" />
              <span>
                Lanza <strong>4d6</strong> y suma los <strong>3 más altos</strong>. Máximo <strong>{MAX_FULL_ABILITY_ROLLS} tiradas completas</strong>; cada bloque te otorga <strong>{MAX_INDIVIDUAL_REROLLS} reintentos individuales</strong> (puedes usarlos en el mismo atributo o en distintos).
              </span>
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2 tabular-nums">
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${rollSession.fullRollsLeft > 0 ? "border-purple-500/40 bg-purple-500/15 text-purple-200" : "border-slate-700 bg-slate-900 text-slate-500"}`}>
                  Tiradas completas: {rollSession.fullRollsLeft}/{MAX_FULL_ABILITY_ROLLS}
                </span>
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${rollSession.individualRerollsLeft > 0 ? "border-amber-500/40 bg-amber-500/15 text-amber-200" : "border-slate-700 bg-slate-900 text-slate-500"}`}>
                  Reintentos individuales: {rollSession.individualRerollsLeft}/{MAX_INDIVIDUAL_REROLLS}
                </span>
              </div>
              <button
                type="button"
                disabled={isAnimating || !canRollAllAbilities(rollSession)}
                onClick={() => void handleRollAll()}
                className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-purple-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-400 disabled:opacity-40"
              >
                <Dices className="h-3.5 w-3.5" />
                {isAnimating
                  ? "Lanzando..."
                  : canRollAllAbilities(rollSession)
                    ? "Tirar los 6 atributos"
                    : "Sin tiradas completas"}
              </button>
            </div>
            {rollNotice && <p className="text-[11px] text-amber-200">{rollNotice}</p>}
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ABILITY_META.map((meta) => {
          const check = canRollOrRerollAttribute(rollSession, meta.key);
          return (
            <AbilityStatCard
              key={meta.key}
              meta={meta}
              isPrimary={meta.key === primaryKey}
              method={method}
              base={abilities[meta.key]}
              racial={racialBonuses[meta.key]}
              assignedByStandard={assignedByStandard}
              roll={rollSession.rolls[meta.key]}
              rollingDice={rollingFaces[meta.key] ?? null}
              isAnimatingAny={isAnimating}
              canRollInitial={check.allowed && check.mode === "initial"}
              canReroll={check.allowed && check.mode === "reroll"}
              individualRerollsLeft={rollSession.individualRerollsLeft}
              onSwapStandard={(v) => handleSwapStandard(meta.key, v)}
              onPointBuyDelta={(d) => handlePointBuyDelta(meta.key, d)}
              onRollOne={() => void handleRollOne(meta.key)}
            />
          );
        })}
      </div>
    </div>
  );
}
