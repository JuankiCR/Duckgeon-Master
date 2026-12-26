"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Coins, Gift, Plus, Trash2, Trophy, X } from "lucide-react";
import { formatCopperDisplay, type CharacterSheet } from "@engine";
import { SHARED_ITEM_REGISTRY, useEconomyStore } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import type { VttSyncAction } from "./useCampaignVttSync";

interface ItemRow {
  uid: string;
  definitionId: string;
  quantity: number;
  characterId: string;
}

interface CombatEndRewardsModalProps {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function CombatEndRewardsModal({ onSyncAction }: CombatEndRewardsModalProps) {
  const open = useSessionHudStore((s) => s.rewardsModalOpen);
  const setRewardsModalOpen = useSessionHudStore((s) => s.setRewardsModalOpen);
  const initiativeOrder = useSessionHudStore((s) => s.initiativeOrder);
  const endCombat = useSessionHudStore((s) => s.endCombat);
  const addMessage = useSessionHudStore((s) => s.addMessage);

  const scenes = useMapStore((s) => s.scenes);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const tokens = useMapStore((s) => s.tokens);
  const removeTokens = useMapStore((s) => s.removeTokens);

  const sheets = useEconomyStore((s) => s.sheets);
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);
  const hydrateEconomy = useEconomyStore((s) => s.hydrateEconomy);

  const activeScene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0] ?? null;
  const catalogItems = useMemo(() => SHARED_ITEM_REGISTRY.list(), []);

  const defeatedMonsters = useMemo(() => {
    if (!activeScene) return [];
    const inInit = new Set(initiativeOrder.map((e) => e.tokenId));
    return tokens.filter(
      (t) =>
        t.sceneId === activeScene.id &&
        t.entityType === "monster" &&
        (t.currentHp <= 0 || t.mortalityState === "dead" || t.mortalityState === "permadead") &&
        (inInit.size === 0 || inInit.has(t.id))
    );
  }, [activeScene, initiativeOrder, tokens]);

  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [totalXp, setTotalXp] = useState(0);
  const [bonusXp, setBonusXp] = useState(0);
  const [po, setPo] = useState(0);
  const [pp, setPp] = useState(0);
  const [pc, setPc] = useState(0);
  const [distributionMode, setDistributionMode] = useState<"direct" | "chest">("direct");
  const [chestTitle, setChestTitle] = useState("Botín del combate");
  const [cleanupCorpses, setCleanupCorpses] = useState(true);
  const [items, setItems] = useState<ItemRow[]>([]);
  const [pickItemId, setPickItemId] = useState("pocion_curacion");
  const [bonusNote, setBonusNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !activeScene) return;
    const rewardMap = activeScene.tokenRewards ?? {};
    let xpSum = 0;
    let copperSum = 0;
    const grouped = new Map<string, number>();

    for (const m of defeatedMonsters) {
      const cfg = rewardMap[m.id];
      if (!cfg) continue;
      xpSum += cfg.xpReward ?? 0;
      copperSum += cfg.lootCopper ?? 0;
      for (const id of cfg.lootItemIds ?? []) {
        grouped.set(id, (grouped.get(id) ?? 0) + 1);
      }
    }

    const defaultParty = sheets.map((s) => s.id);
    setParticipantIds(defaultParty);
    setTotalXp(xpSum);
    setBonusXp(0);
    setPo(Math.floor(copperSum / 100));
    setPp(Math.floor((copperSum % 100) / 10));
    setPc(copperSum % 10);
    setDistributionMode("direct");
    setCleanupCorpses(true);
    setBonusNote("");
    setError(null);
    setItems(
      Array.from(grouped.entries()).map(([definitionId, quantity], idx) => ({
        uid: `${definitionId}-${idx}`,
        definitionId,
        quantity,
        characterId: defaultParty[idx % Math.max(1, defaultParty.length)] ?? "",
      }))
    );
  }, [open, activeScene, defeatedMonsters, sheets]);

  if (!open || !activeScene) return null;

  const combinedXp = Math.max(0, totalXp + bonusXp);
  const totalCopper = Math.max(0, po * 100 + pp * 10 + pc);
  const xpEach = participantIds.length > 0 ? Math.floor(combinedXp / participantIds.length) : 0;
  const copperEach = participantIds.length > 0 ? Math.floor(totalCopper / participantIds.length) : 0;

  const toggleParticipant = (id: string) => {
    setParticipantIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const addItemRow = () => {
    if (!pickItemId) return;
    setItems((prev) => [
      ...prev,
      {
        uid: `${pickItemId}-${Date.now().toString(36)}`,
        definitionId: pickItemId,
        quantity: 1,
        characterId: participantIds[0] ?? sheets[0]?.id ?? "",
      },
    ]);
  };

  const handleFinishWithoutRewards = async () => {
    setBusy(true);
    try {
      if (cleanupCorpses && defeatedMonsters.length > 0) {
        removeTokens(defeatedMonsters.map((m) => m.id));
        if (onSyncAction) {
          await onSyncAction({ type: "cleanup_corpses", sceneId: activeScene.id }).catch(() => undefined);
        }
      }
      endCombat();
      if (onSyncAction) {
        const st = useSessionHudStore.getState();
        await onSyncAction({
          type: "sync_combat",
          inCombat: false,
          combatPhase: "idle",
          round: 1,
          activeTurnIndex: 0,
          initiativeOrder: [],
          initiativeParticipants: [],
          turnEconomy: null,
          movementPaused: st.movementPaused,
          showEnemyAc: st.showEnemyAc,
          allowAutoLevelUp: st.allowAutoLevelUp,
        }).catch(() => undefined);
      }
      setRewardsModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRewards = async () => {
    setBusy(true);
    setError(null);
    try {
      if (onSyncAction) {
        const res = (await onSyncAction({
          type: "finish_combat_rewards",
          sceneId: activeScene.id,
          cleanupCorpses,
          distributionMode,
          chestTitle: distributionMode === "chest" ? chestTitle.trim() || "Botín del combate" : undefined,
          participantCharacterIds: participantIds,
          totalXp: combinedXp,
          totalCopper,
          itemAssignments: items.map((i) => ({
            definitionId: i.definitionId,
            quantity: Math.max(1, i.quantity),
            characterId: distributionMode === "direct" ? i.characterId : undefined,
          })),
          bonusNote: bonusNote.trim() || undefined,
        })) as {
          updatedCharacters?: CharacterSheet[];
          removedTokenIds?: string[];
          createdChest?: Parameters<typeof hydrateEconomy>[0]["chests"] extends Array<infer T> ? T : never;
        };

        for (const ch of res?.updatedCharacters ?? []) {
          upsertCharacterSheet(ch);
        }
        if (res?.removedTokenIds?.length) removeTokens(res.removedTokenIds);
        if (res?.createdChest) {
          const eco = useEconomyStore.getState();
          hydrateEconomy({ sheets: eco.sheets, shops: eco.shops, chests: [...eco.chests, res.createdChest] });
        }
      } else {
        if (cleanupCorpses && defeatedMonsters.length > 0) {
          removeTokens(defeatedMonsters.map((m) => m.id));
        }
        addMessage({
          sender: "Sistema",
          channel: "combat",
          rawText: `Combate finalizado. +${xpEach} XP por PJ · ${formatCopperDisplay(totalCopper)}.`,
        });
      }
      endCombat();
      setRewardsModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron repartir las recompensas.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-[900] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="dm-page-enter flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-amber-500/50 bg-[#0d1524] p-4 text-xs shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-white">Fin de combate y recompensas</h3>
              <p className="text-[10px] text-slate-400">
                {defeatedMonsters.length} enemigo(s) derrotado(s) en {activeScene.name}
              </p>
            </div>
          </div>
          <button type="button" onClick={() => setRewardsModalOpen(false)} className="text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex-1 space-y-3 overflow-y-auto pr-1">
          {error && <p className="rounded border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200">{error}</p>}

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-[10px] text-slate-300">
              <span>XP de enemigos</span>
              <input type="number" min={0} value={totalXp} onChange={(e) => setTotalXp(Math.max(0, Number(e.target.value) || 0))} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-amber-200" />
            </label>
            <label className="space-y-1 text-[10px] text-slate-300">
              <span>XP extra (interpretación)</span>
              <input type="number" min={0} value={bonusXp} onChange={(e) => setBonusXp(Math.max(0, Number(e.target.value) || 0))} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-emerald-200" />
            </label>
          </div>

          <div className="space-y-1">
            <p className="flex items-center gap-1 text-[10px] font-semibold text-amber-300 uppercase">
              <Coins className="h-3 w-3" /> Monedas del encuentro
            </p>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[10px] text-slate-400">po (oro)<input type="number" min={0} value={po} onChange={(e) => setPo(Math.max(0, Number(e.target.value) || 0))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100" /></label>
              <label className="text-[10px] text-slate-400">pp (plata)<input type="number" min={0} value={pp} onChange={(e) => setPp(Math.max(0, Number(e.target.value) || 0))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100" /></label>
              <label className="text-[10px] text-slate-400">pc (cobre)<input type="number" min={0} value={pc} onChange={(e) => setPc(Math.max(0, Number(e.target.value) || 0))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100" /></label>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[10px] font-semibold text-slate-300 uppercase">PJs participantes ({participantIds.length})</p>
            <div className="flex flex-wrap gap-1.5">
              {sheets.map((s) => {
                const active = participantIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleParticipant(s.id)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] ${
                      active ? "border-sky-400 bg-sky-500/20 text-sky-100" : "border-slate-700 bg-slate-900 text-slate-400"
                    }`}
                  >
                    {active && <Check className="h-2.5 w-2.5" />} {s.name}
                  </button>
                );
              })}
            </div>
            {participantIds.length > 0 && (
              <p className="text-[10px] text-emerald-300">
                Reparto equitativo: <strong>+{xpEach} XP</strong> y{" "}
                <strong>{formatCopperDisplay(copperEach)}</strong> por personaje.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(["direct", "chest"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDistributionMode(m)}
                className={`rounded-lg border py-1.5 text-[10px] font-semibold ${
                  distributionMode === m
                    ? "border-amber-400 bg-amber-500/20 text-amber-100"
                    : "border-slate-800 bg-slate-900 text-slate-400"
                }`}
              >
                {m === "direct" ? "Repartir directo" : "Dejar en cofre"}
              </button>
            ))}
          </div>

          {distributionMode === "chest" && (
            <input value={chestTitle} onChange={(e) => setChestTitle(e.target.value)} placeholder="Nombre del cofre de botín" className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100" />
          )}

          <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-900/60 p-2">
            <div className="flex items-center gap-1">
              <Gift className="h-3.5 w-3.5 text-amber-300" />
              <select value={pickItemId} onChange={(e) => setPickItemId(e.target.value)} className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-100">
                {catalogItems.map((it) => (
                  <option key={it.id} value={it.id}>{it.name}</option>
                ))}
              </select>
              <button type="button" onClick={addItemRow} className="inline-flex items-center gap-0.5 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-200">
                <Plus className="h-3 w-3" /> Añadir
              </button>
            </div>
            {items.map((row) => (
              <div key={row.uid} className="flex items-center gap-1.5 text-[10px]">
                <span className="min-w-0 flex-1 truncate text-slate-200">{SHARED_ITEM_REGISTRY.get(row.definitionId)?.name ?? row.definitionId}</span>
                <input type="number" min={1} value={row.quantity} onChange={(e) => setItems((prev) => prev.map((x) => (x.uid === row.uid ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x)))} className="w-12 rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-center text-slate-100" />
                {distributionMode === "direct" && (
                  <select value={row.characterId} onChange={(e) => setItems((prev) => prev.map((x) => (x.uid === row.uid ? { ...x, characterId: e.target.value } : x)))} className="w-28 rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-slate-200">
                    {sheets.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                )}
                <button type="button" onClick={() => setItems((prev) => prev.filter((x) => x.uid !== row.uid))} className="text-slate-500 hover:text-rose-400">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>

          <input value={bonusNote} onChange={(e) => setBonusNote(e.target.value)} placeholder="Nota narrativa de cierre (opcional)" className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200" />

          <label className="flex cursor-pointer items-center gap-2 rounded border border-slate-800 bg-slate-900/50 px-2.5 py-1.5 text-[11px] text-slate-200">
            <input type="checkbox" checked={cleanupCorpses} onChange={(e) => setCleanupCorpses(e.target.checked)} />
            Limpiar cadáveres del mapa automáticamente ({defeatedMonsters.length})
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-2.5">
          <button type="button" disabled={busy} onClick={() => void handleFinishWithoutRewards()} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] text-slate-300 hover:border-slate-500 disabled:opacity-50">
            Terminar sin repartir
          </button>
          <button type="button" disabled={busy} onClick={() => void handleSubmitRewards()} className="dm-btn-press rounded-lg bg-amber-500 px-3.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50">
            {busy ? "Guardando..." : "Entregar recompensas y terminar"}
          </button>
        </div>
      </div>
    </div>
  );
}
