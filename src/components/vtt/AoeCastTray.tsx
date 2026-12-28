"use client";

import { useEffect, useMemo, useState } from "react";
import { Flame, X } from "lucide-react";
import {
  cellKey,
  deriveEffectiveCharacterStats,
  getAbilityModifier,
  getSaveBonusForCheck,
  resolveAoeEffect,
  rollDiceFormula,
  type AbilityKey,
  type CharacterSheet,
  type Chest,
  type MemorialEntry,
} from "@engine";
import { SHARED_ITEM_REGISTRY, useEconomyStore } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";
import { usePromptsStore } from "@/store/promptsStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { SHARED_BACKGROUND_REGISTRY } from "@/store/workshopStore";
import { runTokenConcentrationPrompt } from "./triggerRuntime";
import { VTT_ENGINE_REGISTRIES } from "./useBattlemapDerivedState";
import type { VttSyncAction } from "./useCampaignVttSync";

const DAMAGE_TYPES = [
  "fuego",
  "trueno",
  "frío",
  "relámpago",
  "ácido",
  "necrótico",
  "psíquico",
  "radiante",
] as const;

const SAVE_ABILITIES: ReadonlyArray<{ id: AbilityKey; label: string }> = [
  { id: "dex", label: "DES" },
  { id: "con", label: "CON" },
  { id: "wis", label: "SAB" },
  { id: "str", label: "FUE" },
  { id: "int", label: "INT" },
  { id: "cha", label: "CAR" },
];

interface AoeCastTrayProps {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function AoeCastTray({ onSyncAction }: AoeCastTrayProps) {
  const pendingAoe = useSessionHudStore((s) => s.pendingAoe);
  const setPendingAoe = useSessionHudStore((s) => s.setPendingAoe);
  const turnEconomy = useSessionHudStore((s) => s.turnEconomy);
  const spendTurnResource = useSessionHudStore((s) => s.spendTurnResource);
  const addMessage = useSessionHudStore((s) => s.addMessage);

  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);
  const tokens = useMapStore((s) => s.tokens);
  const mortalityPolicy = useMapStore((s) => s.mortalityPolicy);
  const applyTokenMortalityResult = useMapStore((s) => s.applyTokenMortalityResult);
  const setTokenConcentration = useMapStore((s) => s.setTokenConcentration);
  const addCombatFx = useMapStore((s) => s.addCombatFx);

  const sheets = useEconomyStore((s) => s.sheets);
  const recordCharacterFall = useEconomyStore((s) => s.recordCharacterFall);
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);
  const upsertRemoteChest = useEconomyStore((s) => s.upsertRemoteChest);
  const upsertRemoteMemorial = useEconomyStore((s) => s.upsertRemoteMemorial);

  const [spellName, setSpellName] = useState("Onda de área");
  const [damageFormula, setDamageFormula] = useState("3d6");
  const [damageType, setDamageType] = useState<string>("fuego");
  const [saveAbility, setSaveAbility] = useState<AbilityKey>("dex");
  const [saveDc, setSaveDc] = useState(13);
  const [halfOnSave, setHalfOnSave] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const tokensInArea = useMemo(() => {
    if (!pendingAoe) return [];
    const cellSet = new Set(pendingAoe.cells.map(cellKey));
    return tokens.filter(
      (t) =>
        t.sceneId === activeSceneId &&
        t.currentHp > 0 &&
        t.mortalityState !== "dead" &&
        t.mortalityState !== "permadead" &&
        cellSet.has(cellKey(t.coord))
    );
  }, [pendingAoe, tokens, activeSceneId]);

  useEffect(() => {
    setSelectedIds(tokensInArea.map((t) => t.id));
  }, [tokensInArea]);

  if (!pendingAoe) return null;

  const caster = tokens.find((t) => t.id === selectedTokenId);

  const toggleTarget = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleResolve = () => {
    const targets = tokensInArea.filter((t) => selectedIds.includes(t.id));
    if (targets.length === 0) {
      setPendingAoe(null);
      return;
    }

    const dc = Math.max(1, Math.min(30, Math.round(saveDc) || 13));
    const formula = damageFormula.trim() || "3d6";
    const name = spellName.trim() || "Onda de área";
    const autoResolve = usePromptsStore.getState().autoResolvePlayerSaves;
    const canPromptPlayers = Boolean(activeCampaignId && onSyncAction && !autoResolve);

    const playerPromptTargets = canPromptPlayers
      ? targets.filter((t) => {
          if (t.entityType !== "character") return false;
          const sheet = sheets.find((s) => s.id === t.id || `tok-${s.id}`.slice(0, 36) === t.id);
          return Boolean(sheet?.userId);
        })
      : [];
    const promptTargetIds = new Set(playerPromptTargets.map((t) => t.id));
    const instantTargets = targets.filter((t) => !promptTargetIds.has(t.id));

    const parts: string[] = [];
    const baseRoll = rollDiceFormula(formula);

    if (playerPromptTargets.length > 0 && onSyncAction) {
      void onSyncAction({
        type: "create_player_prompts",
        prompts: playerPromptTargets.map((t) => {
          const sheet = sheets.find((s) => s.id === t.id || `tok-${s.id}`.slice(0, 36) === t.id)!;
          return {
            targetUserId: sheet.userId,
            promptType: "aoe_save" as const,
            payload: {
              title: `AoE: ${name}`,
              reason: `Tirada de salvación en área (${formula} ${damageType}, daño base ${baseRoll.total}${halfOnSave ? ", mitad si salva" : ""}).`,
              targetCharacterId: sheet.id,
              targetTokenId: t.id,
              targetName: t.name,
              ability: saveAbility,
              dc,
              hideDc: false,
              rollMode: "normal" as const,
              preRolledBaseDamage: baseRoll.total,
              onFailDamageType: damageType,
              halfDamageOnSave: halfOnSave,
              negateDamageOnSave: !halfOnSave,
              sourceSpellName: name,
            },
          };
        }),
      }).catch(() => undefined);
      parts.push(`${playerPromptTargets.length} PJ(s) con salvación pendiente`);
    }

    const res = instantTargets.length > 0
      ? resolveAoeEffect({
          name,
          damageFormula: formula,
          damageType,
          saveDc: dc,
          halfOnSave,
          policy: mortalityPolicy,
          targets: instantTargets.map((t) => {
            const sheet = sheets.find(
              (s) => s.id === t.id || `tok-${s.id}`.slice(0, 36) === t.id
            );
            const scene = useMapStore.getState().scenes.find((s) => s.id === activeSceneId);
            const derived =
              sheet && scene
                ? deriveEffectiveCharacterStats(
                    sheet,
                    SHARED_ITEM_REGISTRY,
                    VTT_ENGINE_REGISTRIES,
                    { lighting: scene.lighting, weather: VTT_ENGINE_REGISTRIES.weathers.get(scene.weatherId) },
                    SHARED_BACKGROUND_REGISTRY
                  )
                : undefined;
            const extraSave = derived
              ? getSaveBonusForCheck(derived.evaluatedModifiers, { ability: saveAbility })
              : 0;
            return {
              id: t.id,
              name: t.name,
              saveBonus: (sheet ? getAbilityModifier(sheet.abilities[saveAbility]) : 0) + extraSave,
              currentHp: t.currentHp,
              maxHp: t.maxHp,
              mortalityState: t.mortalityState,
              deathSaves: t.deathSaves,
              concentratingOn: canPromptPlayers && t.entityType === "character" ? null : t.concentratingOn,
              instantDeathAtZeroHp: t.entityType === "monster",
            };
          }),
        })
      : { name, baseBreakdown: baseRoll.breakdown, baseDamage: baseRoll.total, results: [] };

    if (caster && turnEconomy?.tokenId === caster.id) {
      spendTurnResource("action");
    }

    for (const r of res.results) {
      const target = targets.find((t) => t.id === r.targetId);
      if (!target) continue;
      applyTokenMortalityResult(target.id, r.damage.transition);
      addCombatFx({ kind: "spell", toCoord: target.coord, color: "#f97316" });
      addCombatFx({
        kind: "floating_text",
        toCoord: target.coord,
        color: r.saved ? "#fde047" : "#fb7185",
        text: `${r.saved ? "Salva " : ""}-${r.damage.hpDamage}`,
      });
      parts.push(
        `${target.name}: ${r.saved ? "salva" : "falla"} (${r.saveTotal} vs CD ${dc}) -${r.damage.hpDamage} PG`
      );
      if (r.damage.concentrationCheck && !r.damage.concentrationCheck.maintained) {
        setTokenConcentration(target.id, null);
        if (onSyncAction) {
          void onSyncAction({ type: "set_concentration", tokenId: target.id, spellName: null }).catch(() => undefined);
        }
      } else if (
        !r.damage.concentrationCheck &&
        target.concentratingOn &&
        r.damage.hpDamage > 0 &&
        r.damage.transition.state === "alive"
      ) {
        runTokenConcentrationPrompt({
          token: target,
          damageAmount: r.damage.hpDamage,
          sourceLabel: name,
          onSyncAction,
        });
      }
      if (onSyncAction) {
        void onSyncAction({
          type: "apply_combat_damage",
          targetTokenId: target.id,
          currentHp: r.damage.transition.currentHp,
          mortalityState: r.damage.transition.state,
        }).catch(() => undefined);
      }
      if (r.damage.transition.state === "dead" || r.damage.transition.state === "permadead") {
        const sheet = sheets.find(
          (s) => s.id === target.id || `tok-${s.id}`.slice(0, 36) === target.id
        );
        const causeOfDeath = `Abatido por ${spellName.trim() || "AoE"}`;
        if (activeCampaignId && onSyncAction && sheet) {
          void onSyncAction({
            type: "record_character_fall",
            characterId: sheet.id,
            sceneId: activeSceneId,
            causeOfDeath,
            sessionNumber: 1,
            policy: mortalityPolicy,
          })
            .then((raw) => {
              const p = raw as { sheet?: CharacterSheet; memorialEntry?: MemorialEntry | null; corpseChest?: Chest | null } | null;
              if (p?.sheet) upsertCharacterSheet(p.sheet);
              if (p?.memorialEntry) upsertRemoteMemorial(p.memorialEntry);
              if (p?.corpseChest) upsertRemoteChest(p.corpseChest);
            })
            .catch(() => {
              recordCharacterFall({ sheetId: sheet.id, sceneId: activeSceneId, causeOfDeath, sessionNumber: 1, policy: mortalityPolicy });
            });
        } else {
          recordCharacterFall({ sheetId: sheet?.id ?? target.id, sceneId: activeSceneId, causeOfDeath, sessionNumber: 1, policy: mortalityPolicy });
        }
      }
    }

    const summary = `AoE ${spellName.trim() || "Conjuro"} (${damageFormula} ${damageType}, base ${res.baseDamage}): ${parts.join(" · ")}`;
    if (activeCampaignId && onSyncAction) {
      void onSyncAction({
        type: "send_message",
        rawText: summary,
        channel: "combat",
        senderName: caster?.name ?? "Sistema",
      }).catch(() => addMessage({ sender: caster?.name ?? "Sistema", channel: "combat", rawText: summary }));
    } else {
      addMessage({ sender: caster?.name ?? "Sistema", channel: "combat", rawText: summary });
    }
    setPendingAoe(null);
  };

  return (
    <div className="pointer-events-auto absolute bottom-24 left-1/2 z-[725] w-[350px] max-w-[94vw] -translate-x-1/2 space-y-2 rounded-xl border border-orange-500/60 bg-[#120d10]/96 p-3 text-xs shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
        <span className="inline-flex items-center gap-1.5 font-semibold text-orange-200">
          <Flame className="h-3.5 w-3.5 text-orange-400" />
          Resolver AoE ({pendingAoe.shape} {pendingAoe.sizeFeet} ft)
        </span>
        <button type="button" onClick={() => setPendingAoe(null)} className="text-slate-400 hover:text-white">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        <label className="text-slate-400">
          Conjuro
          <input value={spellName} onChange={(e) => setSpellName(e.target.value)} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100" />
        </label>
        <label className="text-slate-400">
          Daño
          <input value={damageFormula} onChange={(e) => setDamageFormula(e.target.value)} placeholder="3d6" className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100" />
        </label>
        <label className="text-slate-400">
          Tipo
          <select value={damageType} onChange={(e) => setDamageType(e.target.value)} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100">
            {DAMAGE_TYPES.map((dt) => <option key={dt} value={dt}>{dt}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-1">
          <label className="text-slate-400">
            Salv.
            <select value={saveAbility} onChange={(e) => setSaveAbility(e.target.value as AbilityKey)} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1 py-1 text-slate-100">
              {SAVE_ABILITIES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
            </select>
          </label>
          <label className="text-slate-400">
            CD
            <input type="number" min={1} max={30} value={saveDc} onChange={(e) => setSaveDc(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-slate-100" />
          </label>
        </div>
      </div>

      <label className="flex items-center gap-1.5 text-[10px] text-slate-300">
        <input type="checkbox" checked={halfOnSave} onChange={(e) => setHalfOnSave(e.target.checked)} />
        Mitad de daño si supera la salvación
      </label>

      <div className="max-h-28 space-y-1 overflow-y-auto rounded border border-slate-800 bg-slate-950/70 p-2 text-[10px]">
        {tokensInArea.length === 0 ? (
          <p className="text-slate-400">No hay objetivos vivos dentro del área seleccionada.</p>
        ) : (
          tokensInArea.map((t) => (
            <label key={t.id} className="flex cursor-pointer items-center justify-between gap-2 text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={selectedIds.includes(t.id)} onChange={() => toggleTarget(t.id)} />
                {t.name}
              </span>
              <span className="text-slate-400">{t.currentHp}/{t.maxHp} PG</span>
            </label>
          ))
        )}
      </div>

      <div className="flex justify-end gap-1.5">
        <button type="button" onClick={() => setPendingAoe(null)} className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300">
          Cancelar
        </button>
        <button type="button" disabled={selectedIds.length === 0} onClick={handleResolve} className="dm-btn-press rounded bg-orange-500 px-3 py-1 text-[11px] font-semibold text-slate-950 hover:bg-orange-400 disabled:opacity-40">
          Resolver AoE ({selectedIds.length})
        </button>
      </div>
    </div>
  );
}
