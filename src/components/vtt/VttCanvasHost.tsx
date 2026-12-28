"use client";

import dynamic from "next/dynamic";
import { ArrowDown, ArrowUp, Crosshair, DoorOpen, Pause, Radio, Shield, SkipForward, Swords, Trophy, Users, X } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { useMapStore } from "@/store/mapStore";
import { useEconomyStore } from "@/store/economyStore";
import { useHudStore } from "@/store/hudStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { getTokenRoleMeta } from "@/ui/hud/roleFrame";
import { getHealthStatusLabel } from "@/ui/vtt/pingFormat";
import { AoeCastTray } from "./AoeCastTray";
import { CombatEndRewardsModal } from "./CombatEndRewardsModal";
import { CombatRollTray } from "./CombatRollTray";
import { InitiativeRollTray } from "./InitiativeRollTray";
import { PlayerPromptTray } from "./PlayerPromptTray";
import { runTokenEffectTriggers } from "./triggerRuntime";
import type { VttSyncAction } from "./useCampaignVttSync";

const KonvaBattlemapStage = dynamic(() => import("./KonvaBattlemapStage"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#090d14] text-sm text-slate-400">
      Inicializando motor Canvas 2D...
    </div>
  ),
});

interface VttCanvasHostProps {
  width: number;
  height: number;
  isSpacePressed: boolean;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function VttCanvasHost({
  width,
  height,
  isSpacePressed,
  onSyncAction,
}: VttCanvasHostProps) {
  const prompt = useMapStore((s) => s.pendingPortalPrompt);
  const unlinkedStairs = useMapStore((s) => s.unlinkedStairsPrompt);
  const scenes = useMapStore((s) => s.scenes);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const setPendingPortalPrompt = useMapStore((s) => s.setPendingPortalPrompt);
  const setUnlinkedStairsPrompt = useMapStore((s) => s.setUnlinkedStairsPrompt);
  const setPortalDraftCoord = useMapStore((s) => s.setPortalDraftCoord);
  const setTool = useMapStore((s) => s.setTool);
  const setActiveScene = useMapStore((s) => s.setActiveScene);
  const updateTokenMeta = useMapStore((s) => s.updateTokenMeta);
  const setWidgetVisibility = useHudStore((s) => s.setWidgetVisibility);
  const movementPaused = useSessionHudStore((s) => s.movementPaused);
  const showEnemyAc = useSessionHudStore((s) => s.showEnemyAc);
  const armedAction = useSessionHudStore((s) => s.armedAction);
  const setArmedAction = useSessionHudStore((s) => s.setArmedAction);
  const spottedAlert = useSessionHudStore((s) => s.spottedAlert);
  const setSpottedAlert = useSessionHudStore((s) => s.setSpottedAlert);
  const user = useAuthStore((s) => s.user);
  const combatPhase = useSessionHudStore((s) => s.combatPhase);
  const inCombat = useSessionHudStore((s) => s.inCombat);
  const initiativeOrder = useSessionHudStore((s) => s.initiativeOrder);
  const activeTurnIndex = useSessionHudStore((s) => s.activeTurnIndex);
  const turnEconomy = useSessionHudStore((s) => s.turnEconomy);
  const nextTurn = useSessionHudStore((s) => s.nextTurn);
  const pendingRoll = useSessionHudStore((s) => s.pendingRoll);
  const setPendingRoll = useSessionHudStore((s) => s.setPendingRoll);
  const setRewardsModalOpen = useSessionHudStore((s) => s.setRewardsModalOpen);
  const beginInitiativePhase = useSessionHudStore((s) => s.beginInitiativePhase);
  const addMessage = useSessionHudStore((s) => s.addMessage);
  const tokens = useMapStore((s) => s.tokens);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const selectToken = useMapStore((s) => s.selectToken);
  const sheets = useEconomyStore((s) => s.sheets);
  const pings = useMapStore((s) => s.pings);
  const latestTokenPing = [...pings].reverse().find((p) => Boolean(p.targetTokenId)) ?? null;

  const activeTurnEntry = inCombat ? initiativeOrder[activeTurnIndex] : undefined;
  const activeTurnToken = activeTurnEntry
    ? tokens.find((t) => t.id === activeTurnEntry.tokenId)
    : undefined;
  const activeTurnSheet = activeTurnToken
    ? sheets.find((s) => s.id === activeTurnToken.id || `tok-${s.id}`.slice(0, 36) === activeTurnToken.id)
    : undefined;
  const canEndActiveTurn = Boolean(
    inCombat &&
      activeTurnEntry &&
      (isDmMode || (user && activeTurnSheet?.userId === user.id))
  );
  const remMove = turnEconomy
    ? Math.max(0, turnEconomy.movementMaxFeet - turnEconomy.movementUsedFeet)
    : 0;
  const enemyInitEntries = inCombat ? initiativeOrder.filter((e) => e.isHostile) : [];
  const allEnemiesDefeated =
    isDmMode &&
    inCombat &&
    enemyInitEntries.length > 0 &&
    enemyInitEntries.every((e) => {
      const tok = tokens.find((t) => t.id === e.tokenId);
      return !tok || tok.currentHp <= 0 || tok.mortalityState === "dead" || tok.mortalityState === "permadead";
    });

  const handleEndTurnBar = () => {
    const prevTokId = initiativeOrder[activeTurnIndex]?.tokenId;
    if (prevTokId) {
      runTokenEffectTriggers({ event: "on_turn_end", tokenId: prevTokId, onSyncAction });
    }
    const sceneTokens = tokens.filter((t) => t.sceneId === activeSceneId);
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
      void onSyncAction({ type: "end_turn" }).catch(() => undefined);
    }
  };

  const destScene = prompt
    ? scenes.find((s) => s.id === prompt.portal.targetSceneId) ?? null
    : null;

  const confirmPortal = async (moveAllParty: boolean) => {
    if (!prompt || !destScene) return;
    if (onSyncAction) {
      await onSyncAction({
        type: "trigger_portal",
        sourceSceneId: prompt.sourceSceneId,
        portalId: prompt.portal.id,
        tokenId: moveAllParty ? undefined : prompt.tokenId,
        moveAllParty,
        switchScene: true,
      }).catch(() => undefined);
    } else if (!moveAllParty) {
      updateTokenMeta(prompt.tokenId, {
        sceneId: destScene.id,
        coord: prompt.portal.targetCoord,
      });
    }
    setActiveScene(destScene.id);
    setPendingPortalPrompt(null);
  };

  const actionLabel =
    prompt?.tileKind === "stairs_up"
      ? "Subir escaleras"
      : prompt?.tileKind === "stairs_down"
        ? "Bajar escaleras"
        : "Entrar";

  const PromptIcon =
    prompt?.tileKind === "stairs_up"
      ? ArrowUp
      : prompt?.tileKind === "stairs_down"
        ? ArrowDown
        : DoorOpen;

  return (
    <div className="relative h-full w-full">
      <KonvaBattlemapStage
        width={width}
        height={height}
        isSpacePressed={isSpacePressed}
        onSyncAction={onSyncAction}
      />

      {prompt && destScene && (
        <div className="pointer-events-auto absolute top-3 left-1/2 z-[700] flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-sky-400/60 bg-[#0b1322]/95 px-3 py-2 text-xs shadow-2xl">
          <PromptIcon className="h-4 w-4 text-sky-300" />
          <span className="text-slate-100">
            <strong>{prompt.tokenName}</strong> en{" "}
            <strong className="text-sky-200">{prompt.portal.label}</strong> →{" "}
            <span className="text-amber-200">{destScene.name}</span>
          </span>
          <button
            type="button"
            onClick={() => void confirmPortal(false)}
            className="dm-btn-press rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-sky-400"
          >
            {actionLabel}
          </button>
          {isDmMode && (
            <button
              type="button"
              onClick={() => void confirmPortal(true)}
              className="dm-btn-press inline-flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
            >
              <Users className="h-3 w-3" /> Mover grupo
            </button>
          )}
          <button
            type="button"
            onClick={() => setPendingPortalPrompt(null)}
            className="text-slate-400 hover:text-white"
            title="Cerrar"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!prompt && unlinkedStairs && isDmMode && (
        <div className="pointer-events-auto absolute top-3 left-1/2 z-[700] flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-amber-400/60 bg-[#1a160b]/95 px-3 py-2 text-xs shadow-2xl">
          {unlinkedStairs.tileId === "floor_stairs_up" ? (
            <ArrowUp className="h-4 w-4 text-amber-300" />
          ) : (
            <ArrowDown className="h-4 w-4 text-amber-300" />
          )}
          <span className="text-amber-100">
            Escalera sin destino en ({unlinkedStairs.coord.q},{unlinkedStairs.coord.r})
          </span>
          <button
            type="button"
            onClick={() => {
              setPortalDraftCoord(unlinkedStairs.coord);
              setTool("portal");
              setWidgetVisibility("dm_editor", true);
              setUnlinkedStairsPrompt(null);
            }}
            className="dm-btn-press rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
          >
            Vincular a otro piso/escena
          </button>
          <button
            type="button"
            onClick={() => setUnlinkedStairsPrompt(null)}
            className="text-amber-200/70 hover:text-white"
            title="Cerrar"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {armedAction && (
        <div className="pointer-events-auto absolute top-3 left-1/2 z-[710] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-amber-400/70 bg-[#1a1308]/95 px-3 py-1.5 text-xs shadow-xl">
          <Crosshair className="h-3.5 w-3.5 text-amber-300" />
          <span className="text-amber-100">
            Apuntando: <strong>{armedAction.slot.label}</strong> · Haz clic en un objetivo (o Esc)
          </span>
          <button type="button" onClick={() => setArmedAction(null)} className="rounded border border-amber-500/40 px-1.5 py-0.5 text-[10px] text-amber-200 hover:bg-amber-500/20">
            Cancelar
          </button>
        </div>
      )}

      {!armedAction && movementPaused && !isDmMode && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-[690] flex -translate-x-1/2 items-center gap-1.5 rounded-xl border border-amber-500/50 bg-[#1b1508]/92 px-3 py-1.5 text-xs text-amber-200 shadow-lg">
          <Pause className="h-3.5 w-3.5" /> Movimiento pausado por el DM
        </div>
      )}

      {latestTokenPing && (() => {
        const meta = getTokenRoleMeta(latestTokenPing.targetEntityType ?? "monster");
        const hp = getHealthStatusLabel(latestTokenPing.targetHp ?? 0, latestTokenPing.targetMaxHp ?? 1);
        const canSeeAc = isDmMode || showEnemyAc || latestTokenPing.targetEntityType !== "monster";
        return (
          <div className={`pointer-events-none absolute top-14 left-1/2 z-[680] flex -translate-x-1/2 items-center gap-2.5 rounded-xl border bg-[#0b1322]/95 px-3 py-2 text-xs shadow-2xl ${meta.borderClass}`}>
            {latestTokenPing.targetAvatarUrl ? (
              <img src={latestTokenPing.targetAvatarUrl} alt={latestTokenPing.targetName ?? ""} className={`h-9 w-9 shrink-0 rounded-full object-cover ${meta.ringClass}`} />
            ) : (
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-bold text-white ${meta.ringClass}`}>
                {(latestTokenPing.targetName ?? "?").slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="flex items-center gap-1 text-[10px] text-slate-300">
                <Radio className="h-3 w-3 text-amber-300" />
                <strong>{latestTokenPing.senderName}</strong> está marcando a{" "}
                <strong className="text-white">{latestTokenPing.targetName}</strong>
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px]">
                <span className={`rounded border px-1 font-bold ${meta.badgeClass}`}>{meta.shortLabel}</span>
                <span className={`font-semibold ${hp.colorClass}`}>{hp.label} ({latestTokenPing.targetHp}/{latestTokenPing.targetMaxHp} PG)</span>
                <span className="inline-flex items-center gap-0.5 text-slate-300">
                  <Shield className="h-2.5 w-2.5 text-sky-400" />
                  {canSeeAc ? `CA ${latestTokenPing.targetAc}` : "CA ?"}
                </span>
                {latestTokenPing.targetEffects && latestTokenPing.targetEffects.length > 0 && (
                  <span className="text-purple-300">{latestTokenPing.targetEffects.join(", ")}</span>
                )}
              </p>
            </div>
          </div>
        );
      })()}

      {combatPhase === "idle" && spottedAlert && (
        <div className="pointer-events-auto absolute top-3 left-1/2 z-[705] flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-rose-500/60 bg-[#1f0d12]/95 px-3 py-1.5 text-xs shadow-2xl">
          <Swords className="h-3.5 w-3.5 text-rose-400" />
          <span className="text-rose-100">
            <strong>{spottedAlert.spotterName}</strong> avistó a{" "}
            <strong className="text-amber-200">{spottedAlert.enemyName}</strong>
          </span>
          {isDmMode ? (
            <button
              type="button"
              onClick={() => {
                const sceneTokens = tokens.filter((t) => t.sceneId === activeSceneId);
                beginInitiativePhase(sceneTokens, sheets);
                if (onSyncAction) {
                  const st = useSessionHudStore.getState();
                  void onSyncAction({
                    type: "sync_combat",
                    inCombat: false,
                    combatPhase: "rolling_initiative",
                    round: 1,
                    activeTurnIndex: 0,
                    initiativeOrder: [],
                    initiativeParticipants: st.initiativeParticipants,
                    groupMonstersInitiative: st.groupMonstersInitiative,
                    autoCombatOnSight: st.autoCombatOnSight,
                    turnEconomy: null,
                    movementPaused: st.movementPaused,
                    showEnemyAc: st.showEnemyAc,
                  }).catch(() => undefined);
                }
              }}
              className="dm-btn-press rounded-lg bg-rose-500 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-rose-400"
            >
              Iniciar combate
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                const msg = `⚔ ${spottedAlert.spotterName} solicita iniciar combate contra ${spottedAlert.enemyName}.`;
                if (onSyncAction) {
                  void onSyncAction({ type: "send_message", rawText: msg, channel: "combat", senderName: spottedAlert.spotterName }).catch(() =>
                    addMessage({ sender: spottedAlert.spotterName, channel: "combat", rawText: msg })
                  );
                } else {
                  addMessage({ sender: spottedAlert.spotterName, channel: "combat", rawText: msg });
                }
                setSpottedAlert(null);
              }}
              className="dm-btn-press rounded-lg border border-rose-400/60 bg-rose-500/20 px-2 py-1 text-[10px] font-semibold text-rose-100 hover:bg-rose-500/30"
            >
              ¡Pedir combate!
            </button>
          )}
          <button type="button" onClick={() => setSpottedAlert(null)} className="text-rose-200/70 hover:text-white" title="Ignorar">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {canEndActiveTurn && activeTurnEntry && !pendingRoll && (
        <div className="pointer-events-auto absolute bottom-24 left-1/2 z-[695] flex -translate-x-1/2 items-center gap-2.5 rounded-xl border border-amber-400/60 bg-[#0b1322]/95 px-3 py-1.5 text-xs shadow-2xl">
          <Swords className={`h-3.5 w-3.5 ${activeTurnEntry.isHostile ? "text-rose-400" : "text-emerald-400"}`} />
          <span className="text-slate-100">
            {isDmMode ? (
              <>
                Turno: <strong>{activeTurnEntry.name}</strong>{" "}
                <span className={`text-[10px] ${activeTurnEntry.isHostile ? "text-rose-300" : "text-sky-300"}`}>
                  ({activeTurnEntry.isHostile ? "Enemigo" : "PJ"})
                </span>
              </>
            ) : (
              <>
                <strong className="text-emerald-300">¡Tu turno!</strong> · {activeTurnEntry.name}
              </>
            )}
          </span>
          <span className="hidden font-mono text-[10px] text-amber-300 sm:inline">
            {turnEconomy?.actionUsed ? "Sin acción" : "Acción"} · {remMove} ft
          </span>
          <button
            type="button"
            onClick={handleEndTurnBar}
            className="dm-btn-press inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
          >
            Terminar turno <SkipForward className="h-3 w-3" />
          </button>
        </div>
      )}

      {allEnemiesDefeated && !pendingRoll && (
        <div className="pointer-events-auto absolute top-24 left-1/2 z-[705] flex -translate-x-1/2 items-center gap-2.5 rounded-xl border border-amber-400/70 bg-amber-950/92 px-3.5 py-2 text-xs shadow-2xl">
          <Trophy className="h-4 w-4 text-amber-300" />
          <span className="font-semibold text-amber-100">¡Todos los enemigos derrotados!</span>
          <button
            type="button"
            onClick={() => setRewardsModalOpen(true)}
            className="dm-btn-press rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
          >
            Repartir recompensas
          </button>
        </div>
      )}

      <InitiativeRollTray onSyncAction={onSyncAction} />
      <PlayerPromptTray onSyncAction={onSyncAction} />
      <CombatRollTray onSyncAction={onSyncAction} />
      <AoeCastTray onSyncAction={onSyncAction} />
      <CombatEndRewardsModal onSyncAction={onSyncAction} />
    </div>
  );
}
