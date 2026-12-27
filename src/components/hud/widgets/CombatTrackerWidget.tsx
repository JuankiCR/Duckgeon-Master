"use client";

import Link from "next/link";
import { Eye, EyeOff, Play, Shield, SkipForward, Skull, Sparkles, Square, Trash2, Wind, Zap } from "lucide-react";
import type { CharacterSheet, Chest, MemorialEntry, MortalityPolicy } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useAuthStore } from "@/store/authStore";
import { useEconomyStore } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { runTokenEffectTriggers } from "@/components/vtt/triggerRuntime";
import type { VttSyncAction } from "@/components/vtt/useCampaignVttSync";

interface CombatTrackerWidgetProps {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function CombatTrackerWidget({ onSyncAction }: CombatTrackerWidgetProps) {
  const user = useAuthStore((s) => s.user);
  const sheets = useEconomyStore((s) => s.sheets);
  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const tokens = useMapStore((s) => s.tokens);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const mortalityPolicy = useMapStore((s) => s.mortalityPolicy);
  const setMortalityPolicy = useMapStore((s) => s.setMortalityPolicy);
  const selectToken = useMapStore((s) => s.selectToken);
  const setTargetToken = useMapStore((s) => s.setTargetToken);
  const removeTokens = useMapStore((s) => s.removeTokens);
  const rollTokenDeathSave = useMapStore((s) => s.rollTokenDeathSave);
  const stabilizeToken = useMapStore((s) => s.stabilizeToken);

  const recordCharacterFall = useEconomyStore((s) => s.recordCharacterFall);
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);
  const upsertRemoteChest = useEconomyStore((s) => s.upsertRemoteChest);
  const upsertRemoteMemorial = useEconomyStore((s) => s.upsertRemoteMemorial);

  const inCombat = useSessionHudStore((s) => s.inCombat);
  const combatPhase = useSessionHudStore((s) => s.combatPhase);
  const round = useSessionHudStore((s) => s.round);
  const activeTurnIndex = useSessionHudStore((s) => s.activeTurnIndex);
  const initiativeOrder = useSessionHudStore((s) => s.initiativeOrder);
  const turnEconomy = useSessionHudStore((s) => s.turnEconomy);
  const showEnemyAc = useSessionHudStore((s) => s.showEnemyAc);
  const allowAutoLevelUp = useSessionHudStore((s) => s.allowAutoLevelUp);
  const autoCombatOnSight = useSessionHudStore((s) => s.autoCombatOnSight);
  const setShowEnemyAc = useSessionHudStore((s) => s.setShowEnemyAc);
  const setAllowAutoLevelUp = useSessionHudStore((s) => s.setAllowAutoLevelUp);
  const setAutoCombatOnSight = useSessionHudStore((s) => s.setAutoCombatOnSight);
  const setRewardsModalOpen = useSessionHudStore((s) => s.setRewardsModalOpen);
  const beginInitiativePhase = useSessionHudStore((s) => s.beginInitiativePhase);
  const nextTurn = useSessionHudStore((s) => s.nextTurn);
  const setArmedAction = useSessionHudStore((s) => s.setArmedAction);
  const setPendingRoll = useSessionHudStore((s) => s.setPendingRoll);
  const triggerDash = useSessionHudStore((s) => s.triggerDash);
  const triggerDodge = useSessionHudStore((s) => s.triggerDodge);
  const triggerDisengage = useSessionHudStore((s) => s.triggerDisengage);
  const addMessage = useSessionHudStore((s) => s.addMessage);

  const sceneTokens = tokens.filter((t) => t.sceneId === activeSceneId);
  const deadMonsters = sceneTokens.filter(
    (t) =>
      t.entityType === "monster" &&
      (t.currentHp <= 0 || t.mortalityState === "dead" || t.mortalityState === "permadead")
  );
  const activeEntry = initiativeOrder[activeTurnIndex];
  const activeToken = activeEntry ? tokens.find((t) => t.id === activeEntry.tokenId) : undefined;
  const activeSheet = activeToken
    ? sheets.find((s) => s.id === activeToken.id || `tok-${s.id}`.slice(0, 36) === activeToken.id)
    : undefined;
  const isMyActiveTurn = Boolean(inCombat && user && activeSheet?.userId === user.id);

  const pushCombatSync = (override?: {
    showEnemyAc?: boolean;
    autoCombatOnSight?: boolean;
    allowAutoLevelUp?: boolean;
  }) => {
    if (!onSyncAction) return;
    const st = useSessionHudStore.getState();
    void onSyncAction({
      type: "sync_combat",
      inCombat: st.inCombat,
      combatPhase: st.combatPhase,
      round: st.round,
      activeTurnIndex: st.activeTurnIndex,
      initiativeOrder: st.initiativeOrder,
      initiativeParticipants: st.initiativeParticipants,
      groupMonstersInitiative: st.groupMonstersInitiative,
      autoCombatOnSight: override?.autoCombatOnSight ?? st.autoCombatOnSight,
      turnEconomy: st.turnEconomy as unknown as Record<string, unknown>,
      movementPaused: st.movementPaused,
      showEnemyAc: override?.showEnemyAc ?? st.showEnemyAc,
      allowAutoLevelUp: override?.allowAutoLevelUp ?? st.allowAutoLevelUp,
    }).catch(() => undefined);
  };

  const handleCleanupCorpses = () => {
    if (deadMonsters.length === 0) return;
    removeTokens(deadMonsters.map((m) => m.id));
    if (onSyncAction) {
      void onSyncAction({ type: "cleanup_corpses", sceneId: activeSceneId }).catch(() => undefined);
    }
  };

  const handleEndTurn = () => {
    const prevTokId = initiativeOrder[activeTurnIndex]?.tokenId;
    if (prevTokId) {
      runTokenEffectTriggers({ event: "on_turn_end", tokenId: prevTokId, onSyncAction });
    }
    setArmedAction(null);
    setPendingRoll(null);
    nextTurn(sceneTokens);
    const nextSt = useSessionHudStore.getState();
    const nextTokId = nextSt.initiativeOrder[nextSt.activeTurnIndex]?.tokenId;
    if (nextTokId) {
      runTokenEffectTriggers({ event: "on_turn_start", tokenId: nextTokId, onSyncAction });
    }
    if (isDmMode && nextTokId) selectToken(nextTokId);
    if (onSyncAction) {
      void onSyncAction({ type: "end_turn" }).catch(() => pushCombatSync());
    }
  };

  const handleDeathSave = (tokenId: string, tokenName: string) => {
    const res = rollTokenDeathSave(tokenId);
    if (!res) return;
    addMessage({
      sender: tokenName,
      channel: "combat",
      rawText: `Salvación contra la muerte: d20=${res.naturalRoll} · ${res.transition.reason}`,
    });
    if (res.transition.state === "dead" || res.transition.state === "permadead") {
      const sheetMatch = sheets.find(
        (s) => s.id === tokenId || `tok-${s.id}`.slice(0, 36) === tokenId
      );
      const causeOfDeath = "3 fallos en salvación contra la muerte";
      if (activeCampaignId && onSyncAction && sheetMatch) {
        void onSyncAction({
          type: "record_character_fall",
          characterId: sheetMatch.id,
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
            addMessage({
              sender: "Sistema",
              channel: "combat",
              rawText: `${tokenName} cayó (${mortalityPolicy}) y fue registrado en el Salón de los Caídos.`,
            });
          })
          .catch(() => {
            const fall = recordCharacterFall({
              sheetId: sheetMatch.id,
              sceneId: activeSceneId,
              causeOfDeath,
              sessionNumber: 1,
              policy: mortalityPolicy,
            });
            if (fall.ok) addMessage({ sender: "Sistema", channel: "combat", rawText: fall.message });
          });
      } else {
        const fall = recordCharacterFall({
          sheetId: sheetMatch?.id ?? tokenId,
          sceneId: activeSceneId,
          causeOfDeath,
          sessionNumber: 1,
          policy: mortalityPolicy,
        });
        if (fall.ok) addMessage({ sender: "Sistema", channel: "combat", rawText: fall.message });
      }
    }
  };

  return (
    <div className="flex h-full flex-col gap-2 p-2 text-xs">
      <div className="flex items-center justify-between gap-1">
        <span className="font-semibold text-amber-300">
          {combatPhase === "rolling_initiative"
            ? "Tirando iniciativa..."
            : inCombat
              ? `Ronda ${round}`
              : "Fuera de combate"}
        </span>
        {isDmMode && (
          <div className="flex items-center gap-1">
            {!inCombat && combatPhase !== "rolling_initiative" ? (
              <button
                type="button"
                onClick={() => { beginInitiativePhase(sceneTokens, sheets); pushCombatSync(); }}
                className="flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-200 hover:bg-emerald-500/25"
              >
                <Play className="h-3 w-3" /> Iniciar
              </button>
            ) : combatPhase === "rolling_initiative" ? (
              <span className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-200">
                En curso
              </span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleEndTurn}
                  className="flex items-center gap-0.5 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25"
                >
                  <SkipForward className="h-3 w-3" /> Terminar turno
                </button>
                <button
                  type="button"
                  onClick={() => setRewardsModalOpen(true)}
                  className="rounded border border-rose-500/40 bg-rose-500/15 p-1 text-rose-200 hover:bg-rose-500/25"
                  title="Terminar combate y repartir recompensas"
                >
                  <Square className="h-2.5 w-2.5" />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {isMyActiveTurn && !isDmMode && (
        <div className="flex items-center justify-between gap-2 rounded border border-emerald-400/60 bg-emerald-500/15 px-2 py-1 text-[10px] font-bold text-emerald-200">
          <span>¡Es tu turno!</span>
          <button
            type="button"
            onClick={handleEndTurn}
            className="inline-flex items-center gap-0.5 rounded bg-amber-500 px-2 py-0.5 text-[10px] font-semibold text-slate-950 hover:bg-amber-400"
          >
            <SkipForward className="h-2.5 w-2.5" /> Terminar turno
          </button>
        </div>
      )}

      {isDmMode && (
        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400">
          <button
            type="button"
            onClick={() => {
              const next = !showEnemyAc;
              setShowEnemyAc(next);
              pushCombatSync({ showEnemyAc: next });
            }}
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${
              showEnemyAc
                ? "border-sky-400/60 bg-sky-500/20 text-sky-200"
                : "border-slate-700 bg-slate-900 text-slate-400"
            }`}
            title="Mostrar u ocultar la CA exacta de enemigos a los jugadores"
          >
            {showEnemyAc ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            CA {showEnemyAc ? "visible" : "oculta"}
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-slate-300" title="Abrir iniciativa automáticamente cuando un PJ vea a un enemigo">
            <input
              type="checkbox"
              checked={autoCombatOnSight}
              onChange={(e) => {
                setAutoCombatOnSight(e.target.checked);
                pushCombatSync({ autoCombatOnSight: e.target.checked });
              }}
            />
            Auto al avistar
          </label>
          <button
            type="button"
            onClick={() => {
              const next = !allowAutoLevelUp;
              setAllowAutoLevelUp(next);
              pushCombatSync({ allowAutoLevelUp: next });
            }}
            className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] ${
              allowAutoLevelUp
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                : "border-slate-700 bg-slate-900 text-slate-400"
            }`}
            title="Permitir que los PJs suban de nivel automáticamente al alcanzar XP"
          >
            <Sparkles className="h-2.5 w-2.5" /> Subida XP {allowAutoLevelUp ? "ON" : "OFF"}
          </button>
          {deadMonsters.length > 0 && (
            <button
              type="button"
              onClick={handleCleanupCorpses}
              className="inline-flex items-center gap-0.5 rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-200 hover:bg-rose-500/25"
              title="Quitar cadáveres de enemigos del mapa"
            >
              <Trash2 className="h-2.5 w-2.5" /> Cadáveres ({deadMonsters.length})
            </button>
          )}
          <div className="flex items-center gap-1">
            <select
              value={mortalityPolicy}
              onChange={(e) => {
                const next = e.target.value as MortalityPolicy;
                setMortalityPolicy(next);
                if (activeCampaignId) {
                  void authFetch(`/api/campaigns/${activeCampaignId}`, {
                    method: "PATCH",
                    body: JSON.stringify({ mortalityPolicy: next }),
                  }).catch(() => undefined);
                }
              }}
              className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-200"
            >
              <option value="standard">Estándar 5e</option>
              <option value="gritty">Gritty</option>
              <option value="permadeath">Permamuerte</option>
            </select>
            <Link
              href={activeCampaignId ? `/memorial?campaignId=${activeCampaignId}` : "/memorial"}
              className="rounded border border-slate-700 p-1 text-slate-300 hover:border-rose-400 hover:text-rose-200"
              title="Salón de los Caídos"
            >
              <Skull className="h-3 w-3" />
            </Link>
          </div>
        </div>
      )}

      {inCombat && turnEconomy && (
        <div className="space-y-1 rounded border border-slate-800 bg-slate-900/80 p-1.5 text-[10px]">
          <div className="flex flex-wrap gap-1">
            <span className={turnEconomy.actionUsed ? "text-slate-600 line-through" : "text-emerald-300"}>Acción</span>
            <span className={turnEconomy.bonusActionUsed ? "text-slate-600 line-through" : "text-sky-300"}>Bono</span>
            <span className={turnEconomy.reactionUsed ? "text-slate-600 line-through" : "text-purple-300"}>Reac.</span>
            <span className="ml-auto font-mono text-amber-300">
              {Math.max(0, turnEconomy.movementMaxFeet - turnEconomy.movementUsedFeet)} ft
            </span>
          </div>
          {(isDmMode || isMyActiveTurn) && (
            <div className="flex gap-1">
              <button type="button" disabled={turnEconomy.actionUsed} onClick={() => { triggerDash(activeToken?.speedFeet ?? 30); pushCombatSync(); }} className="flex flex-1 items-center justify-center gap-0.5 rounded border border-slate-700 py-0.5 text-slate-200 disabled:opacity-35"><Wind className="h-2.5 w-2.5" /> Correr</button>
              <button type="button" disabled={turnEconomy.actionUsed} onClick={() => { triggerDodge(); pushCombatSync(); }} className="flex flex-1 items-center justify-center gap-0.5 rounded border border-slate-700 py-0.5 text-slate-200 disabled:opacity-35"><Shield className="h-2.5 w-2.5" /> Esquivar</button>
              <button type="button" disabled={turnEconomy.actionUsed} onClick={() => { triggerDisengage(); pushCombatSync(); }} className="flex flex-1 items-center justify-center gap-0.5 rounded border border-slate-700 py-0.5 text-slate-200 disabled:opacity-35"><Zap className="h-2.5 w-2.5" /> Destr.</button>
            </div>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {!inCombat && <p className="text-[11px] text-slate-400">Inicia combate para tirar iniciativa automática.</p>}
        {initiativeOrder.map((entry, idx) => {
          const active = idx === activeTurnIndex;
          const tok = tokens.find((t) => t.id === entry.tokenId);
          const isDead =
            tok?.mortalityState === "dead" ||
            tok?.mortalityState === "permadead" ||
            (tok?.entityType === "monster" && tok.currentHp <= 0);
          return (
            <div
              key={entry.tokenId}
              onClick={() => {
                if (entry.isHostile && !isDmMode) setTargetToken(entry.tokenId);
                else selectToken(entry.tokenId);
              }}
              className={`cursor-pointer rounded border px-2 py-1 ${
                isDead
                  ? "border-slate-800 bg-slate-950/60 text-slate-500 line-through opacity-70"
                  : active
                    ? "border-amber-400 bg-amber-500/20 text-white"
                    : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate">
                  {isDead ? "☠ " : entry.isHostile ? "⚔ " : ""}
                  {entry.name}
                  {tok?.concentratingOn && !isDead && <span className="ml-1 rounded bg-sky-500/20 px-1 text-[9px] text-sky-200">C</span>}
                </span>
                <span className="font-mono text-[11px] text-amber-300">{entry.initiative}</span>
              </div>
              {tok?.mortalityState === "dying" && (isDmMode || isMyActiveTurn) && (
                <div className="mt-1 flex items-center justify-between gap-1 text-[10px]" onClick={(e) => e.stopPropagation()}>
                  <span className="text-rose-300">✓{tok.deathSaves.successes} / ✗{tok.deathSaves.failures}</span>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => handleDeathSave(tok.id, tok.name)} className="rounded border border-rose-500/40 bg-rose-500/20 px-1.5 py-0.5 text-rose-100">Salv.</button>
                    <button type="button" onClick={() => stabilizeToken(tok.id)} className="rounded border border-emerald-500/40 bg-emerald-500/20 px-1.5 py-0.5 text-emerald-100">Estab.</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
