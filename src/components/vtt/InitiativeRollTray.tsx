"use client";

import { useEffect, useRef, useState } from "react";
import { Dices, Play, Swords, X } from "lucide-react";
import { rollInitiativeForParticipant } from "@engine";
import { useAuthStore } from "@/store/authStore";
import { useMapStore } from "@/store/mapStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { getTokenRoleMeta } from "@/ui/hud/roleFrame";
import { playPingSound } from "@/ui/vtt/pingSound";
import { PolyDieFace } from "./PolyDieFace";
import type { VttSyncAction } from "./useCampaignVttSync";

interface InitiativeRollTrayProps {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function InitiativeRollTray({ onSyncAction }: InitiativeRollTrayProps) {
  const user = useAuthStore((s) => s.user);
  const tokens = useMapStore((s) => s.tokens);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const selectToken = useMapStore((s) => s.selectToken);

  const combatPhase = useSessionHudStore((s) => s.combatPhase);
  const participants = useSessionHudStore((s) => s.initiativeParticipants);
  const groupMonsters = useSessionHudStore((s) => s.groupMonstersInitiative);
  const rollMode = useSessionHudStore((s) => s.rollMode);
  const setRollMode = useSessionHudStore((s) => s.setRollMode);
  const toggleParticipant = useSessionHudStore((s) => s.toggleInitiativeParticipant);
  const setGroupMonsters = useSessionHudStore((s) => s.setGroupMonstersInitiative);
  const submitInitiative = useSessionHudStore((s) => s.submitParticipantInitiative);
  const rollAllMonsters = useSessionHudStore((s) => s.rollAllMonsterInitiatives);
  const commitAndStart = useSessionHudStore((s) => s.commitInitiativeAndStartCombat);
  const cancelPhase = useSessionHudStore((s) => s.cancelInitiativePhase);
  const addMessage = useSessionHudStore((s) => s.addMessage);

  const [rollingId, setRollingId] = useState<string | null>(null);
  const [rollingMonsters, setRollingMonsters] = useState(false);
  const [dieFace, setDieFace] = useState(12);
  const autoRolledRef = useRef<Set<string>>(new Set());

  const pushCombatSync = () => {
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
      autoCombatOnSight: st.autoCombatOnSight,
      turnEconomy: st.turnEconomy as unknown as Record<string, unknown>,
      movementPaused: st.movementPaused,
      showEnemyAc: st.showEnemyAc,
    }).catch(() => undefined);
  };

  useEffect(() => {
    if (combatPhase !== "rolling_initiative") {
      autoRolledRef.current.clear();
      setRollingId(null);
      setRollingMonsters(false);
    }
  }, [combatPhase]);

  const rollForToken = (tokenId: string) => {
    const p = participants.find((x) => x.tokenId === tokenId);
    if (!p || p.total !== undefined || rollingId) return;
    setRollingId(tokenId);
    const spin = window.setInterval(() => setDieFace(1 + Math.floor(Math.random() * 20)), 55);
    const res = rollInitiativeForParticipant(p);
    window.setTimeout(() => {
      window.clearInterval(spin);
      setDieFace(res.rollNatural);
      setRollingId(null);
      submitInitiative(tokenId, res.rollNatural, res.total);
      playPingSound("ally");
      if (onSyncAction) {
        void onSyncAction({
          type: "submit_initiative",
          tokenId,
          rollNatural: res.rollNatural,
          total: res.total,
        }).catch(() => undefined);
      }
    }, 650);
  };

  const handleRollMonsters = () => {
    if (rollingMonsters) return;
    setRollingMonsters(true);
    const spin = window.setInterval(() => setDieFace(1 + Math.floor(Math.random() * 20)), 55);
    window.setTimeout(() => {
      window.clearInterval(spin);
      setRollingMonsters(false);
      rollAllMonsters();
      playPingSound("enemy");
      pushCombatSync();
    }, 520);
  };

  // Tirada automática del propio personaje si el jugador está en modo Auto
  useEffect(() => {
    if (combatPhase !== "rolling_initiative" || isDmMode || rollMode !== "auto" || !user) return;
    const mine = participants.find(
      (p) => p.included && p.ownerUserId === user.id && p.total === undefined
    );
    if (mine && !autoRolledRef.current.has(mine.tokenId)) {
      autoRolledRef.current.add(mine.tokenId);
      rollForToken(mine.tokenId);
    }
  });

  if (combatPhase !== "rolling_initiative") return null;

  const included = participants.filter((p) => p.included);
  const rolledCount = included.filter((p) => p.total !== undefined).length;
  const myParticipant = !isDmMode && user
    ? participants.find((p) => p.included && p.ownerUserId === user.id)
    : undefined;

  const handleStartNow = () => {
    commitAndStart(tokens);
    const st = useSessionHudStore.getState();
    const first = st.initiativeOrder[0];
    if (first) {
      selectToken(first.tokenId);
      const msg = `⚔ ¡Comienza Ronda 1! Primer turno: ${first.name} (Iniciativa ${first.initiative}).`;
      if (onSyncAction) {
        void onSyncAction({ type: "send_message", rawText: msg, channel: "combat", senderName: "Sistema" }).catch(() =>
          addMessage({ sender: "Sistema", channel: "combat", rawText: msg })
        );
      } else {
        addMessage({ sender: "Sistema", channel: "combat", rawText: msg });
      }
    }
    playPingSound("enemy");
    pushCombatSync();
  };

  return (
    <div className="pointer-events-auto absolute top-14 left-1/2 z-[740] w-[390px] max-w-[95vw] -translate-x-1/2 rounded-xl border border-rose-500/60 bg-[#0b1322]/96 p-3 text-xs shadow-2xl">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="flex items-center gap-1.5">
          <Swords className="h-4 w-4 text-rose-400" />
          <h3 className="font-bold text-white">¡Tiren Iniciativa!</h3>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
            {rolledCount}/{included.length}
          </span>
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
          {isDmMode && (
            <button
              type="button"
              onClick={() => { cancelPhase(); pushCombatSync(); }}
              className="text-slate-400 hover:text-white"
              title="Cancelar inicio de combate"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {myParticipant && (() => {
        const isRollingMine = rollingId === myParticipant.tokenId;
        const hasRolledMine = myParticipant.total !== undefined;
        const displayVal = isRollingMine
          ? dieFace
          : hasRolledMine
            ? (myParticipant.rollNatural ?? dieFace)
            : dieFace;
        const dexText = myParticipant.dexMod >= 0 ? `+${myParticipant.dexMod}` : `${myParticipant.dexMod}`;

        return (
          <div className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-sky-500/40 bg-sky-950/25 p-2.5">
            <div className="flex items-center gap-2.5">
              <PolyDieFace
                value={displayVal}
                sides={20}
                size="md"
                rolling={isRollingMine}
                landed={hasRolledMine && !isRollingMine}
                critical={hasRolledMine && myParticipant.rollNatural === 20}
                fumble={hasRolledMine && myParticipant.rollNatural === 1}
              />
              <div>
                <p className="font-semibold text-sky-100">{myParticipant.name}</p>
                {hasRolledMine && !isRollingMine ? (
                  <>
                    <p className="font-mono text-[11px] font-bold text-amber-300">
                      d20 ({myParticipant.rollNatural}) {dexText} = {myParticipant.total}
                    </p>
                    <p className="text-[10px] text-emerald-300">
                      ¡Iniciativa registrada! Esperando al resto / DM...
                    </p>
                  </>
                ) : (
                  <p className="text-[10px] text-sky-300">
                    {isRollingMine ? "Tirando dado de iniciativa..." : `Bono Destreza: ${dexText}`}
                  </p>
                )}
              </div>
            </div>
            {!hasRolledMine && (
              <button
                type="button"
                disabled={isRollingMine}
                onClick={() => rollForToken(myParticipant.tokenId)}
                className="dm-btn-press inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                <Dices className="h-3.5 w-3.5" /> Tirar d20
              </button>
            )}
          </div>
        );
      })()}

      <div className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-0.5">
        {participants.map((p) => {
          const meta = getTokenRoleMeta(p.entityType);
          const isRolling = rollingId === p.tokenId;
          return (
            <div
              key={p.tokenId}
              className={`flex items-center justify-between gap-2 rounded border px-2 py-1 text-[10px] ${
                p.included ? "border-slate-800 bg-slate-900/80" : "border-slate-900 bg-slate-950/40 opacity-50"
              }`}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                {isDmMode && (
                  <input
                    type="checkbox"
                    checked={p.included}
                    onChange={() => { toggleParticipant(p.tokenId); pushCombatSync(); }}
                  />
                )}
                <span className={`rounded border px-1 text-[8px] font-bold ${meta.badgeClass}`}>
                  {meta.shortLabel}
                </span>
                <span className="truncate font-medium text-slate-100">{p.name}</span>
                <span className="text-[9px] text-slate-500">
                  DES {p.dexMod >= 0 ? `+${p.dexMod}` : p.dexMod}
                </span>
              </div>
              <div className="shrink-0 font-mono text-[11px]">
                {p.total !== undefined ? (
                  <span className="font-bold text-amber-300" title={`Natural: ${p.rollNatural}`}>
                    {p.total} <span className="text-[9px] font-normal text-slate-400">({p.rollNatural})</span>
                  </span>
                ) : isRolling || (rollingMonsters && p.entityType === "monster" && p.included) ? (
                  <span className="text-sky-300">
                    Tirando{rollingMonsters && p.entityType === "monster" ? ` (${dieFace})` : "..."}
                  </span>
                ) : (
                  <span className="text-slate-500">Pendiente</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {isDmMode && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-800 pt-2">
          <label className="flex items-center gap-1 text-[10px] text-slate-300">
            <input
              type="checkbox"
              checked={groupMonsters}
              onChange={(e) => { setGroupMonsters(e.target.checked); pushCombatSync(); }}
            />
            Agrupar monstruos
          </label>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={rollingMonsters}
              onClick={handleRollMonsters}
              className="rounded border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[10px] font-medium text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
            >
              {rollingMonsters ? "Tirando..." : "Tirar monstruos"}
            </button>
            <button
              type="button"
              onClick={handleStartNow}
              className="dm-btn-press inline-flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 text-[10px] font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Play className="h-3 w-3" /> Empezar Ronda 1
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
