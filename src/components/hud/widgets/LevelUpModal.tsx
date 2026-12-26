"use client";

import { useEffect, useRef, useState } from "react";
import { Dices, Sparkles, X } from "lucide-react";
import {
  applyCharacterLevelUp,
  getAbilityModifier,
  getHitDieFixedAverage,
  getProficiencyBonus,
  getSpellSlotsForClassLevel,
  isAsiLevel,
  type AbilityKey,
  type CharacterSheet,
} from "@engine";
import { PolyDieFace } from "@/components/vtt/PolyDieFace";

const ABILITY_META: ReadonlyArray<{ key: AbilityKey; label: string }> = [
  { key: "str", label: "FUE" },
  { key: "dex", label: "DES" },
  { key: "con", label: "CON" },
  { key: "int", label: "INT" },
  { key: "wis", label: "SAB" },
  { key: "cha", label: "CAR" },
];

interface LevelUpModalProps {
  open: boolean;
  sheet: CharacterSheet;
  onClose: () => void;
  onConfirm: (nextSheet: CharacterSheet, summary: string) => Promise<void>;
}

export function LevelUpModal({ open, sheet, onClose, onConfirm }: LevelUpModalProps) {
  const [hpMethod, setHpMethod] = useState<"average" | "roll">("average");
  const [rolledDie, setRolledDie] = useState<number | null>(null);
  const [rolling, setRolling] = useState(false);
  const [dieDisplay, setDieDisplay] = useState(1);
  const [asi, setAsi] = useState<Partial<Record<AbilityKey, number>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const timerRef = useRef<number | null>(null);
  const spinRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setHpMethod("average");
    setRolledDie(null);
    setRolling(false);
    setDieDisplay(getHitDieFixedAverage(sheet.hitDice.face));
    setAsi({});
    setError(null);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (spinRef.current !== null) window.clearInterval(spinRef.current);
    };
  }, [open, sheet.hitDice.face]);

  if (!open) return null;

  const newLevel = Math.min(20, sheet.level + 1);
  const asiRequired = isAsiLevel(newLevel);
  const fixedAvg = getHitDieFixedAverage(sheet.hitDice.face);
  const conMod = getAbilityModifier(sheet.abilities.con);
  const newProf = getProficiencyBonus(newLevel);
  const oldProf = getProficiencyBonus(sheet.level);
  const newSlots = getSpellSlotsForClassLevel(sheet.characterClass, newLevel);

  const asiUsed = Object.values(asi).reduce((acc, v) => acc + (v ?? 0), 0);

  const adjustAsi = (key: AbilityKey, delta: 1 | -1) => {
    setAsi((prev) => {
      const cur = prev[key] ?? 0;
      const nextVal = cur + delta;
      if (nextVal < 0 || nextVal > 2) return prev;
      if (delta === 1 && (asiUsed >= 2 || sheet.abilities[key] + nextVal > 20)) return prev;
      return { ...prev, [key]: nextVal };
    });
  };

  const handleRollHitDie = () => {
    if (rolledDie !== null || rolling) return;
    setRolling(true);
    const finalVal = 1 + Math.floor(Math.random() * sheet.hitDice.face);
    spinRef.current = window.setInterval(() => {
      setDieDisplay(1 + Math.floor(Math.random() * sheet.hitDice.face));
    }, 60);
    timerRef.current = window.setTimeout(() => {
      if (spinRef.current !== null) window.clearInterval(spinRef.current);
      setDieDisplay(finalVal);
      setRolledDie(finalVal);
      setRolling(false);
    }, 550);
  };

  const handleConfirm = async () => {
    setError(null);
    const res = applyCharacterLevelUp(sheet, {
      hpMethod,
      rolledHpDie: hpMethod === "roll" ? (rolledDie ?? undefined) : undefined,
      asiIncreases: asiRequired ? asi : undefined,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setBusy(true);
    try {
      await onConfirm(res.sheet, res.summary);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la subida de nivel.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-[920] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="dm-page-enter w-full max-w-md space-y-3 rounded-2xl border border-amber-400/60 bg-[#0d1524] p-4 text-xs shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-300" />
            <div>
              <h3 className="text-sm font-bold text-white">¡Subida de Nivel!</h3>
              <p className="text-[10px] text-amber-200">
                {sheet.name} · Nivel {sheet.level} → Nivel {newLevel}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 text-[10px]">
          <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-200">
            Dado de golpe: <strong>1d{sheet.hitDice.face}</strong>
          </span>
          <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-sky-200">
            Competencia: +{oldProf} → <strong>+{newProf}</strong>
          </span>
          {newSlots.length > 0 && (
            <span className="rounded border border-purple-500/40 bg-purple-500/15 px-2 py-0.5 text-purple-200">
              Espacios: {newSlots.map((s) => `N${s.level}:${s.total}`).join(" · ")}
            </span>
          )}
        </div>

        <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
          <p className="text-[10px] font-semibold text-slate-300 uppercase">Puntos de Golpe</p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={rolledDie !== null}
              onClick={() => setHpMethod("average")}
              className={`rounded-lg border px-2 py-1.5 text-[10px] font-semibold ${
                hpMethod === "average"
                  ? "border-emerald-400 bg-emerald-500/20 text-emerald-100"
                  : "border-slate-700 bg-slate-950 text-slate-400"
              } disabled:opacity-50`}
            >
              Promedio fijo (+{Math.max(1, fixedAvg + conMod)} PG)
            </button>
            <button
              type="button"
              onClick={() => setHpMethod("roll")}
              className={`rounded-lg border px-2 py-1.5 text-[10px] font-semibold ${
                hpMethod === "roll"
                  ? "border-amber-400 bg-amber-500/20 text-amber-100"
                  : "border-slate-700 bg-slate-950 text-slate-400"
              }`}
            >
              Tirar 1d{sheet.hitDice.face}
            </button>
          </div>
          {hpMethod === "roll" && (
            <div className="flex items-center justify-center gap-3 pt-1">
              <PolyDieFace
                value={dieDisplay}
                sides={sheet.hitDice.face}
                rolling={rolling}
                landed={rolledDie !== null}
              />
              {rolledDie === null ? (
                <button
                  type="button"
                  disabled={rolling}
                  onClick={handleRollHitDie}
                  className="dm-btn-press inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <Dices className="h-3.5 w-3.5" /> Tirar dado
                </button>
              ) : (
                <p className="text-[11px] text-emerald-300">
                  Resultado: <strong>{rolledDie}</strong> {conMod >= 0 ? `+ ${conMod}` : `- ${Math.abs(conMod)}`} ={" "}
                  <strong>+{Math.max(1, rolledDie + conMod)} PG</strong>
                </p>
              )}
            </div>
          )}
        </div>

        {asiRequired && (
          <div className="space-y-2 rounded-lg border border-sky-500/40 bg-sky-950/20 p-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold text-sky-200 uppercase">Mejora de característica (ASI)</p>
              <span className="text-[10px] text-amber-300">{asiUsed} / 2 puntos</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {ABILITY_META.map(({ key, label }) => {
                const inc = asi[key] ?? 0;
                const val = sheet.abilities[key] + inc;
                return (
                  <div key={key} className="flex items-center justify-between rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[10px]">
                    <span className="text-slate-300">
                      {label} <strong className={inc > 0 ? "text-emerald-300" : "text-white"}>{val}</strong>
                    </span>
                    <div className="flex gap-0.5">
                      <button type="button" disabled={inc <= 0} onClick={() => adjustAsi(key, -1)} className="h-4 w-4 rounded bg-slate-800 text-slate-200 disabled:opacity-30">-</button>
                      <button type="button" disabled={asiUsed >= 2 || val >= 20} onClick={() => adjustAsi(key, 1)} className="h-4 w-4 rounded bg-sky-600 text-white disabled:opacity-30">+</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <p className="rounded border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-800 pt-2">
          <button type="button" disabled={busy} onClick={onClose} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] text-slate-300">
            Más tarde
          </button>
          <button
            type="button"
            disabled={busy || rolling || (hpMethod === "roll" && rolledDie === null)}
            onClick={() => void handleConfirm()}
            className="dm-btn-press rounded-lg bg-amber-500 px-4 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-45"
          >
            {busy ? "Subiendo..." : `Confirmar Nivel ${newLevel}`}
          </button>
        </div>
      </div>
    </div>
  );
}
