"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type {
  AbilityShort,
  EffectTrigger,
  EffectTriggerEvent,
  SelectableConditionGroups,
} from "@engine";

export type ItemExtraModifierDraft =
  | {
      kind: "save_bonus";
      value: number;
      ability?: AbilityShort;
      againstCondition?: string;
    }
  | {
      kind: "damage_trait";
      mode: "resistance" | "immunity";
      damageType: string;
    };

const ABILITIES: ReadonlyArray<{ id: AbilityShort; label: string }> = [
  { id: "str", label: "FUE" },
  { id: "dex", label: "DES" },
  { id: "con", label: "CON" },
  { id: "int", label: "INT" },
  { id: "wis", label: "SAB" },
  { id: "cha", label: "CAR" },
];

const EVENT_LABELS: Record<EffectTriggerEvent, string> = {
  on_turn_start: "Inicio de turno",
  on_turn_end: "Fin de turno",
  on_concentration_start: "Al iniciar Concentración",
  on_cast_spell: "Al lanzar un conjuro",
};

const SMALL_INPUT =
  "rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-white outline-none focus:border-amber-500";

function ConditionGroupedSelect(props: {
  value: string;
  onChange: (val: string) => void;
  conditionGroups?: SelectableConditionGroups;
  emptyLabel: string;
  className?: string;
}) {
  const baseList = props.conditionGroups?.baseConditions ?? [];
  const packList = props.conditionGroups?.packConditions ?? [];
  const baseName = props.conditionGroups?.basePackName ?? "Pack Base (SRD 5.1)";
  return (
    <select
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
      className={props.className ?? SMALL_INPUT}
    >
      <option value="">{props.emptyLabel}</option>
      {baseList.length > 0 && (
        <optgroup label={baseName}>
          {baseList.map((c) => (
            <option key={`base-${c.id}`} value={c.id} title={c.description}>
              {c.name}
            </option>
          ))}
        </optgroup>
      )}
      {packList.length > 0 && (
        <optgroup label="Estados de este pack">
          {packList.map((c) => (
            <option key={`pack-${c.id}`} value={c.id} title={c.description}>
              {c.name}
            </option>
          ))}
        </optgroup>
      )}
      <option value="__custom__">Otro (escribir ID)...</option>
    </select>
  );
}

export function ItemExtraModifiersEditor(props: {
  modifiers: readonly ItemExtraModifierDraft[];
  conditionGroups?: SelectableConditionGroups;
  onChange: (next: ItemExtraModifierDraft[]) => void;
}) {
  const [kind, setKind] = useState<"save_bonus" | "damage_trait">("save_bonus");
  const [saveValue, setSaveValue] = useState(1);
  const [saveAbility, setSaveAbility] = useState<string>("");
  const [condSelection, setCondSelection] = useState("");
  const [customCondition, setCustomCondition] = useState("");
  const [traitMode, setTraitMode] = useState<"resistance" | "immunity">("resistance");
  const [damageType, setDamageType] = useState("fuego");

  const resolvedCondition =
    condSelection === "__custom__" ? customCondition.trim().toLowerCase() : condSelection.trim().toLowerCase();

  const findConditionLabel = (id: string) => {
    const all = [
      ...(props.conditionGroups?.baseConditions ?? []),
      ...(props.conditionGroups?.packConditions ?? []),
    ];
    return all.find((c) => c.id === id)?.name ?? id;
  };

  const add = () => {
    if (kind === "save_bonus") {
      if (!saveValue) return;
      props.onChange([
        ...props.modifiers,
        {
          kind: "save_bonus",
          value: Math.round(saveValue),
          ...(saveAbility ? { ability: saveAbility as AbilityShort } : {}),
          ...(resolvedCondition ? { againstCondition: resolvedCondition } : {}),
        },
      ]);
      setCondSelection("");
      setCustomCondition("");
    } else if (damageType.trim()) {
      props.onChange([
        ...props.modifiers,
        {
          kind: "damage_trait",
          mode: traitMode,
          damageType: damageType.trim().toLowerCase(),
        },
      ]);
    }
  };

  return (
    <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3 sm:col-span-2">
      <p className="text-[11px] font-semibold text-amber-200">
        Modificadores adicionales (salvaciones condicionales / resistencias)
      </p>

      {props.modifiers.length > 0 && (
        <ul className="space-y-1">
          {props.modifiers.map((m, idx) => (
            <li
              key={idx}
              className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-200"
            >
              <span>
                {m.kind === "save_bonus"
                  ? `${m.value >= 0 ? "+" : ""}${m.value} salvación${m.ability ? ` ${m.ability.toUpperCase()}` : " (todas)"}${m.againstCondition ? ` contra ${findConditionLabel(m.againstCondition)}` : ""}`
                  : `${m.mode === "immunity" ? "Inmunidad" : "Resistencia"} a ${m.damageType}`}
              </span>
              <button
                type="button"
                onClick={() => props.onChange(props.modifiers.filter((_, i) => i !== idx))}
                className="text-rose-400 hover:text-rose-300"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={SMALL_INPUT}>
          <option value="save_bonus">Bono a salvación</option>
          <option value="damage_trait">Resistencia / Inmunidad</option>
        </select>

        {kind === "save_bonus" ? (
          <>
            <input type="number" value={saveValue} onChange={(e) => setSaveValue(Number(e.target.value))} className={`${SMALL_INPUT} w-14`} title="Bono (+1, +2...)" />
            <select value={saveAbility} onChange={(e) => setSaveAbility(e.target.value)} className={SMALL_INPUT}>
              <option value="">Cualquier atrib.</option>
              {ABILITIES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
            </select>
            <ConditionGroupedSelect
              value={condSelection}
              onChange={setCondSelection}
              conditionGroups={props.conditionGroups}
              emptyLabel="Cualquier condición"
              className={`${SMALL_INPUT} min-w-[155px] flex-1`}
            />
            {condSelection === "__custom__" && (
              <input
                value={customCondition}
                onChange={(e) => setCustomCondition(e.target.value)}
                placeholder="ID de condición"
                className={`${SMALL_INPUT} w-32`}
              />
            )}
          </>
        ) : (
          <>
            <select value={traitMode} onChange={(e) => setTraitMode(e.target.value as typeof traitMode)} className={SMALL_INPUT}>
              <option value="resistance">Resistencia</option>
              <option value="immunity">Inmunidad</option>
            </select>
            <input value={damageType} onChange={(e) => setDamageType(e.target.value)} placeholder="Ej. fuego, necrótico" className={`${SMALL_INPUT} flex-1`} />
          </>
        )}

        <button type="button" onClick={add} className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25">
          <Plus className="h-3 w-3" /> Añadir
        </button>
      </div>
    </div>
  );
}

export function StatusTriggersEditor(props: {
  triggers: readonly EffectTrigger[];
  conditionGroups?: SelectableConditionGroups;
  onChange: (next: EffectTrigger[]) => void;
}) {
  const [event, setEvent] = useState<EffectTriggerEvent>("on_turn_start");
  const [saveAbility, setSaveAbility] = useState<string>("");
  const [saveDc, setSaveDc] = useState(12);
  const [damageFormula, setDamageFormula] = useState("");
  const [damageType, setDamageType] = useState("psíquico");
  const [atkDisadv, setAtkDisadv] = useState(false);
  const [condSelection, setCondSelection] = useState("");
  const [customCond, setCustomCond] = useState("");
  const [suppressOnSave, setSuppressOnSave] = useState(true);
  const [endOnSave, setEndOnSave] = useState(false);

  const applyConditionId =
    condSelection === "__custom__" ? customCond.trim().toLowerCase() : condSelection.trim();

  const findConditionLabel = (id: string) => {
    const all = [
      ...(props.conditionGroups?.baseConditions ?? []),
      ...(props.conditionGroups?.packConditions ?? []),
    ];
    return all.find((c) => c.id === id)?.name ?? id;
  };

  const add = () => {
    const trig: EffectTrigger = {
      id: `trg-${Date.now().toString(36)}-${props.triggers.length}`,
      event,
      ...(saveAbility ? { saveAbility: saveAbility as AbilityShort, saveDc: Math.max(1, Math.min(30, Math.round(saveDc) || 12)) } : {}),
      ...(damageFormula.trim() ? { damageFormula: damageFormula.trim(), damageType: damageType.trim() || "psíquico" } : {}),
      ...(atkDisadv ? { applyAttackDisadvantageThisTurn: true } : {}),
      ...(applyConditionId ? { applyConditionId } : {}),
      ...(saveAbility && suppressOnSave ? { suppressOnSaveSuccess: true } : {}),
      ...(saveAbility && endOnSave ? { endEffectOnSaveSuccess: true } : {}),
    };
    props.onChange([...props.triggers, trig]);
    setDamageFormula("");
    setAtkDisadv(false);
    setCondSelection("");
    setCustomCond("");
  };

  return (
    <div className="space-y-2 rounded-lg border border-purple-500/25 bg-slate-950/60 p-3 sm:col-span-2">
      <p className="text-[11px] font-semibold text-purple-200">
        Reglas automáticas / Triggers en combate
      </p>

      {props.triggers.length > 0 && (
        <ul className="space-y-1">
          {props.triggers.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-[11px] text-slate-200">
              <span>
                <strong className="text-amber-200">{EVENT_LABELS[t.event]}</strong>
                {t.saveAbility && t.saveDc ? ` · Salv. ${t.saveAbility.toUpperCase()} CD ${t.saveDc}` : ""}
                {t.damageFormula ? ` · ${t.damageFormula} ${t.damageType ?? ""}` : ""}
                {t.applyAttackDisadvantageThisTurn ? " · Desv. ataques (turno)" : ""}
                {t.applyConditionId ? ` · Aplica ${findConditionLabel(t.applyConditionId)}` : ""}
                {t.endEffectOnSaveSuccess ? " · Termina al salvar" : t.suppressOnSaveSuccess ? " · Suprime turno al salvar" : ""}
              </span>
              <button type="button" onClick={() => props.onChange(props.triggers.filter((x) => x.id !== t.id))} className="text-rose-400 hover:text-rose-300">
                <Trash2 className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-1.5 sm:grid-cols-4">
        <select value={event} onChange={(e) => setEvent(e.target.value as EffectTriggerEvent)} className={`${SMALL_INPUT} sm:col-span-2`}>
          {(Object.entries(EVENT_LABELS) as Array<[EffectTriggerEvent, string]>).map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
        <select value={saveAbility} onChange={(e) => setSaveAbility(e.target.value)} className={SMALL_INPUT}>
          <option value="">Sin salvación</option>
          {ABILITIES.map((a) => <option key={a.id} value={a.id}>Salv. {a.label}</option>)}
        </select>
        <input type="number" min={1} max={30} disabled={!saveAbility} value={saveDc} onChange={(e) => setSaveDc(Number(e.target.value))} className={`${SMALL_INPUT} disabled:opacity-40`} placeholder="CD" title="CD de salvación" />
        <input value={damageFormula} onChange={(e) => setDamageFormula(e.target.value)} placeholder="Daño (ej. 1d4)" className={SMALL_INPUT} />
        <input value={damageType} onChange={(e) => setDamageType(e.target.value)} placeholder="Tipo (psíquico)" className={SMALL_INPUT} />
        <ConditionGroupedSelect
          value={condSelection}
          onChange={setCondSelection}
          conditionGroups={props.conditionGroups}
          emptyLabel="Al fallar: sin condición"
          className={`${SMALL_INPUT} sm:col-span-2`}
        />
        {condSelection === "__custom__" && (
          <input
            value={customCond}
            onChange={(e) => setCustomCond(e.target.value)}
            placeholder="ID condición a aplicar"
            className={`${SMALL_INPUT} sm:col-span-2`}
          />
        )}
        <label className="flex items-center gap-1.5 text-[10px] text-slate-300 sm:col-span-2">
          <input type="checkbox" checked={atkDisadv} onChange={(e) => setAtkDisadv(e.target.checked)} className="accent-amber-500" />
          Desventaja en ataques este turno (si falla)
        </label>
        {saveAbility && (
          <>
            <label className="flex items-center gap-1.5 text-[10px] text-slate-300 sm:col-span-2">
              <input type="checkbox" checked={suppressOnSave} onChange={(e) => setSuppressOnSave(e.target.checked)} className="accent-emerald-500" />
              Si supera: suprimir este turno
            </label>
            <label className="flex items-center gap-1.5 text-[10px] text-slate-300 sm:col-span-2">
              <input type="checkbox" checked={endOnSave} onChange={(e) => setEndOnSave(e.target.checked)} className="accent-sky-500" />
              Si supera: terminar estado
            </label>
          </>
        )}
      </div>

      <button type="button" onClick={add} className="inline-flex items-center gap-1 rounded border border-purple-400/40 bg-purple-500/15 px-2.5 py-1 text-[11px] font-medium text-purple-100 hover:bg-purple-500/25">
        <Plus className="h-3 w-3" /> Añadir regla
      </button>
    </div>
  );
}
