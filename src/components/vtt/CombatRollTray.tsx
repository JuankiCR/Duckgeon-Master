"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dices, Shield, Swords, X } from "lucide-react";
import {
  formatAttackSummary,
  resolveAttack,
  rollDiceFormula,
  type CharacterSheet,
  type Chest,
  type MemorialEntry,
  type ResolveAttackResult,
} from "@engine";
import { useEconomyStore } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";
import { usePromptsStore } from "@/store/promptsStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { PolyDieFace } from "./PolyDieFace";
import { runTokenConcentrationPrompt, runTokenEffectTriggers } from "./triggerRuntime";
import { VTT_ENGINE_REGISTRIES } from "./useBattlemapDerivedState";
import type { VttSyncAction } from "./useCampaignVttSync";

interface CombatRollTrayProps {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function CombatRollTray({ onSyncAction }: CombatRollTrayProps) {
  const pendingRoll = useSessionHudStore((s) => s.pendingRoll);
  const rollMode = useSessionHudStore((s) => s.rollMode);
  const setRollMode = useSessionHudStore((s) => s.setRollMode);
  const setPendingRoll = useSessionHudStore((s) => s.setPendingRoll);
  const turnEconomy = useSessionHudStore((s) => s.turnEconomy);
  const spendTurnResource = useSessionHudStore((s) => s.spendTurnResource);
  const showEnemyAc = useSessionHudStore((s) => s.showEnemyAc);
  const addMessage = useSessionHudStore((s) => s.addMessage);

  const tokens = useMapStore((s) => s.tokens);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const mortalityPolicy = useMapStore((s) => s.mortalityPolicy);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const applyTokenMortalityResult = useMapStore((s) => s.applyTokenMortalityResult);
  const setTokenConcentration = useMapStore((s) => s.setTokenConcentration);
  const addCombatFx = useMapStore((s) => s.addCombatFx);
  const sheets = useEconomyStore((s) => s.sheets);
  const recordCharacterFall = useEconomyStore((s) => s.recordCharacterFall);
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);
  const upsertRemoteChest = useEconomyStore((s) => s.upsertRemoteChest);
  const upsertRemoteMemorial = useEconomyStore((s) => s.upsertRemoteMemorial);

  const [phase, setPhase] = useState<"ready_attack" | "rolling_attack" | "ready_damage" | "rolling_damage" | "done">("ready_attack");
  const [d20Display, setD20Display] = useState(12);
  const [dmgDisplay, setDmgDisplay] = useState(6);
  const [result, setResult] = useState<ResolveAttackResult | null>(null);
  const autoStartedRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const spinRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (spinRef.current !== null) window.clearInterval(spinRef.current);
    timerRef.current = null;
    spinRef.current = null;
  };

  useEffect(() => clearTimers, []);

  const actor = useMemo(
    () => (pendingRoll ? tokens.find((t) => t.id === pendingRoll.actorTokenId) ?? null : null),
    [pendingRoll, tokens]
  );
  const target = useMemo(
    () => (pendingRoll ? tokens.find((t) => t.id === pendingRoll.targetTokenId) ?? null : null),
    [pendingRoll, tokens]
  );

  const revealAc = isDmMode || showEnemyAc || target?.entityType === "character";

  const commitOutcome = useCallback(
    (res: ResolveAttackResult) => {
      if (!pendingRoll || !actor || !target) return;
      const isSpell = pendingRoll.slot.kind === "spell";
      const isHeal = Boolean(pendingRoll.slot.spellIsHealing);
      const isRanged = Boolean(pendingRoll.slot.isRanged);

      // Descontar acción en combate si es su turno
      if (turnEconomy?.tokenId === actor.id) {
        spendTurnResource("action");
      }
      if (isSpell) {
        runTokenEffectTriggers({
          event: "on_cast_spell",
          tokenId: actor.id,
          onSyncAction,
        });
      }

      if (isHeal) {
        const healAmt = res.damage?.rawDamage || rollDiceFormula(pendingRoll.slot.spellDamageFormula ?? "1d8+3").total;
        const nextHp = Math.min(target.maxHp, target.currentHp + healAmt);
        useMapStore.getState().updateTokenMeta(target.id, { currentHp: nextHp, mortalityState: "alive" });
        addCombatFx({ kind: "heal", toCoord: target.coord, color: "#34d399" });
        addCombatFx({ kind: "floating_text", toCoord: target.coord, color: "#6ee7b7", text: `+${healAmt} PG` });
        if (onSyncAction) {
          void onSyncAction({ type: "apply_combat_damage", targetTokenId: target.id, currentHp: nextHp, mortalityState: "alive" }).catch(() => undefined);
        }
        const msg = `${actor.name} lanza ${pendingRoll.slot.label} sobre ${target.name} (+${healAmt} PG).`;
        if (activeCampaignId && onSyncAction) {
          void onSyncAction({ type: "send_message", rawText: msg, channel: "combat", senderName: actor.name }).catch(() => addMessage({ sender: actor.name, channel: "combat", rawText: msg }));
        } else {
          addMessage({ sender: actor.name, channel: "combat", rawText: msg });
        }
        return;
      }

      // FX visual en Canvas 2D
      addCombatFx({
        kind: isSpell ? "spell" : isRanged ? "projectile" : "slash",
        fromCoord: actor.coord,
        toCoord: target.coord,
        color: pendingRoll.slot.color || "#f59e0b",
      });

      if (res.hit && res.damage) {
        addCombatFx({
          kind: "floating_text",
          toCoord: target.coord,
          color: res.isCritical ? "#fde047" : "#fb7185",
          text: res.isCritical ? `¡CRÍTICO -${res.damage.hpDamage}!` : `-${res.damage.hpDamage}`,
        });
        applyTokenMortalityResult(target.id, res.damage.transition);
        if (res.damage.concentrationCheck && !res.damage.concentrationCheck.maintained) {
          setTokenConcentration(target.id, null);
          if (onSyncAction) {
            void onSyncAction({ type: "set_concentration", tokenId: target.id, spellName: null }).catch(() => undefined);
          }
        } else if (
          !res.damage.concentrationCheck &&
          target.concentratingOn &&
          res.damage.hpDamage > 0 &&
          res.damage.transition.state === "alive"
        ) {
          runTokenConcentrationPrompt({
            token: target,
            damageAmount: res.damage.hpDamage,
            sourceLabel: `${actor.name} (${pendingRoll.slot.label})`,
            onSyncAction,
          });
        }
        if (onSyncAction) {
          void onSyncAction({
            type: "apply_combat_damage",
            targetTokenId: target.id,
            currentHp: res.damage.transition.currentHp,
            mortalityState: res.damage.transition.state,
          }).catch(() => undefined);
        }
        if (res.damage.transition.state === "dead" || res.damage.transition.state === "permadead") {
          const causeOfDeath = `Derrotado por ${actor.name} (${pendingRoll.slot.label})`;
          const targetSheet =
            target.entityType === "character"
              ? sheets.find((s) => s.id === target.id || `tok-${s.id}`.slice(0, 36) === target.id)
              : undefined;
          if (activeCampaignId && onSyncAction && targetSheet) {
            void onSyncAction({
              type: "record_character_fall",
              characterId: targetSheet.id,
              sceneId: activeSceneId,
              causeOfDeath,
              sessionNumber: 1,
              policy: mortalityPolicy,
            })
              .then((raw) => {
                const payload = raw as {
                  sheet?: CharacterSheet;
                  memorialEntry?: MemorialEntry | null;
                  corpseChest?: Chest | null;
                } | null;
                if (payload?.sheet) upsertCharacterSheet(payload.sheet);
                if (payload?.memorialEntry) upsertRemoteMemorial(payload.memorialEntry);
                if (payload?.corpseChest) upsertRemoteChest(payload.corpseChest);
              })
              .catch(() => {
                recordCharacterFall({
                  sheetId: targetSheet.id,
                  sceneId: activeSceneId,
                  causeOfDeath,
                  sessionNumber: 1,
                  policy: mortalityPolicy,
                });
              });
          } else {
            recordCharacterFall({
              sheetId: targetSheet?.id ?? target.id,
              sceneId: activeSceneId,
              causeOfDeath,
              sessionNumber: 1,
              policy: mortalityPolicy,
            });
          }
        }
      } else {
        addCombatFx({ kind: "floating_text", toCoord: target.coord, color: "#94a3b8", text: "FALLO" });
      }

      // Mensaje público respetando CA oculta para jugadores
      const publicMsg = formatAttackSummary(res, { revealAc: showEnemyAc || target.entityType === "character" });
      if (activeCampaignId && onSyncAction) {
        void onSyncAction({ type: "send_message", rawText: publicMsg, channel: "combat", senderName: actor.name }).catch(() =>
          addMessage({ sender: actor.name, channel: "combat", rawText: publicMsg })
        );
      } else {
        addMessage({ sender: actor.name, channel: "combat", rawText: publicMsg });
      }
    },
    [
      pendingRoll, actor, target, turnEconomy, spendTurnResource, addCombatFx, onSyncAction,
      activeCampaignId, addMessage, applyTokenMortalityResult, setTokenConcentration,
      sheets, recordCharacterFall, upsertCharacterSheet, upsertRemoteChest, upsertRemoteMemorial,
      activeSceneId, mortalityPolicy, showEnemyAc,
    ]
  );

  const computeAttack = useCallback((): ResolveAttackResult | null => {
    if (!pendingRoll || !actor || !target) return null;
    const atkEffects = actor.activeEffectIds.map((id) => VTT_ENGINE_REGISTRIES.statusEffects.get(id)).filter((e): e is NonNullable<typeof e> => Boolean(e));
    const defEffects = target.activeEffectIds.map((id) => VTT_ENGINE_REGISTRIES.statusEffects.get(id)).filter((e): e is NonNullable<typeof e> => Boolean(e));
    if (pendingRoll.isLongRange) {
      atkEffects.push({
        id: "largo_alcance",
        name: "Largo alcance",
        category: "debuff",
        description: "Desventaja por largo alcance.",
        icon: "target",
        stackable: false,
        modifiers: [{ kind: "roll_modifier", scope: "attack", mode: "disadvantage" }],
      });
    }
    if (turnEconomy?.tokenId === actor.id && turnEconomy.attackDisadvantageThisTurn) {
      atkEffects.push({
        id: "desventaja_turno",
        name: "Desventaja de turno",
        category: "debuff",
        description: "Desventaja en ataques impuesta por un efecto de estado este turno.",
        icon: "alert-triangle",
        stackable: false,
        modifiers: [{ kind: "roll_modifier", scope: "attack", mode: "disadvantage" }],
      });
    }
    const formula =
      pendingRoll.slot.kind === "spell"
        ? pendingRoll.slot.spellDamageFormula ?? "1d10"
        : pendingRoll.slot.damageFormula ?? "1d4";
    const dmgType =
      pendingRoll.slot.kind === "spell"
        ? pendingRoll.slot.spellDamageType ?? "arcano"
        : pendingRoll.slot.damageType ?? "contundente";

    return resolveAttack({
      attackName: pendingRoll.slot.label,
      attackBonus: pendingRoll.slot.attackBonus ?? 0,
      damageFormula: formula,
      damageType: dmgType,
      distanceFeet: pendingRoll.distanceFeet,
      coverBonusAc: pendingRoll.coverBonusAc,
      attackerEffects: atkEffects,
      defenderEffects: defEffects,
      defenderIsDodging: turnEconomy?.tokenId === target.id && turnEconomy.isDodging,
      defenderBaseAc: target.baseAc,
      defenderHp: target.currentHp,
      defenderMaxHp: target.maxHp,
      defenderMortalityState: target.mortalityState,
      defenderDeathSaves: target.deathSaves,
      defenderConcentratingOn:
        target.entityType === "character" &&
        activeCampaignId &&
        onSyncAction &&
        !usePromptsStore.getState().autoResolvePlayerSaves
          ? null
          : target.concentratingOn,
      instantDeathAtZeroHp: target.entityType === "monster",
      policy: mortalityPolicy,
    });
  }, [pendingRoll, actor, target, turnEconomy, mortalityPolicy, activeCampaignId, onSyncAction]);

  const runDamagePhase = useCallback(
    (res: ResolveAttackResult) => {
      clearTimers();
      setPhase("rolling_damage");
      spinRef.current = window.setInterval(() => setDmgDisplay(1 + Math.floor(Math.random() * 8)), 65);
      timerRef.current = window.setTimeout(() => {
        clearTimers();
        setDmgDisplay(res.damage?.hpDamage ?? 0);
        setPhase("done");
        commitOutcome(res);
      }, 480);
    },
    [commitOutcome]
  );

  const runAttackRoll = useCallback(
    (autoChainDamage: boolean) => {
      const res = computeAttack();
      if (!res) return;
      clearTimers();
      setResult(res);
      setPhase("rolling_attack");
      spinRef.current = window.setInterval(() => setD20Display(1 + Math.floor(Math.random() * 20)), 60);
      timerRef.current = window.setTimeout(() => {
        clearTimers();
        setD20Display(res.attackNatural);
        if (!res.hit) {
          setPhase("done");
          commitOutcome(res);
        } else if (autoChainDamage) {
          runDamagePhase(res);
        } else {
          setPhase("ready_damage");
        }
      }, 560);
    },
    [computeAttack, commitOutcome, runDamagePhase]
  );

  useEffect(() => {
    if (!pendingRoll) {
      autoStartedRef.current = null;
      return;
    }
    setResult(null);
    if (rollMode === "auto" && autoStartedRef.current !== pendingRoll.id) {
      autoStartedRef.current = pendingRoll.id;
      runAttackRoll(true);
    } else if (rollMode === "manual") {
      setPhase("ready_attack");
    }
  }, [pendingRoll, rollMode, runAttackRoll]);

  if (!pendingRoll || !actor || !target) return null;

  const isHeal = Boolean(pendingRoll.slot.spellIsHealing);

  return (
    <div className="pointer-events-auto absolute bottom-24 left-1/2 z-[720] w-[330px] max-w-[94vw] -translate-x-1/2 rounded-xl border border-amber-500/50 bg-[#0b1322]/96 p-3 text-xs shadow-2xl">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Swords className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span className="truncate font-semibold text-white">{pendingRoll.slot.label}</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="flex rounded border border-slate-700 bg-slate-950 p-0.5 text-[9px]">
            {(["auto", "manual"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setRollMode(m)}
                className={`rounded px-1.5 py-0.5 font-semibold ${rollMode === m ? "bg-amber-500 text-slate-950" : "text-slate-400"}`}
              >
                {m === "auto" ? "Auto" : "Manual"}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setPendingRoll(null)} className="text-slate-400 hover:text-white" title="Cerrar">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <p className="mt-1.5 flex items-center justify-between text-[10px] text-slate-300">
        <span><strong>{actor.name}</strong> → <strong>{target.name}</strong> ({pendingRoll.distanceFeet} ft)</span>
        <span className="inline-flex items-center gap-1 text-slate-400">
          <Shield className="h-3 w-3 text-sky-400" />
          {revealAc ? `CA ${target.baseAc + pendingRoll.coverBonusAc}` : "CA ?"}
        </span>
      </p>

      <div className="mt-2.5 flex items-center justify-center gap-3">
        {!isHeal && (
          <PolyDieFace
            value={d20Display}
            sides={20}
            rolling={phase === "rolling_attack"}
            landed={phase === "ready_damage" || phase === "done"}
            critical={result?.isCritical}
            fumble={result?.attackNatural === 1}
          />
        )}
        {(phase === "ready_damage" || phase === "rolling_damage" || (phase === "done" && result?.hit)) && (
          <PolyDieFace
            value={dmgDisplay}
            sides={8}
            rolling={phase === "rolling_damage"}
            landed={phase === "done"}
          />
        )}
      </div>

      {result && (phase === "ready_damage" || phase === "done") && (
        <p className={`mt-2 text-center text-[11px] font-semibold ${result.hit ? (result.isCritical ? "text-amber-300" : "text-emerald-300") : "text-rose-300"}`}>
          {formatAttackSummary(result, { revealAc })}
        </p>
      )}

      <div className="mt-2.5 flex justify-center gap-2">
        {phase === "ready_attack" && !isHeal && (
          <button type="button" onClick={() => runAttackRoll(false)} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400">
            <Dices className="h-3.5 w-3.5" /> Tirar d20 (Ataque)
          </button>
        )}
        {phase === "ready_attack" && isHeal && (
          <button type="button" onClick={() => { const r = computeAttack(); if (r) runDamagePhase(r); }} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400">
            <Dices className="h-3.5 w-3.5" /> Lanzar curación
          </button>
        )}
        {phase === "ready_damage" && result && (
          <button type="button" onClick={() => runDamagePhase(result)} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-400">
            <Dices className="h-3.5 w-3.5" /> Tirar daño ({pendingRoll.slot.damageFormula ?? pendingRoll.slot.spellDamageFormula ?? "1d6"})
          </button>
        )}
        {phase === "done" && (
          <button type="button" onClick={() => setPendingRoll(null)} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-[11px] text-slate-200 hover:border-amber-400">
            Continuar
          </button>
        )}
      </div>
    </div>
  );
}
