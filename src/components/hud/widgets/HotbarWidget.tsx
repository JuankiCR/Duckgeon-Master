"use client";

import { useCallback, useEffect, useMemo } from "react";
import {
  buildCharacterHotbarSlots,
  buildDefaultUtilityHotbar,
  buildMonsterHotbarSlots,
  deriveEffectiveCharacterStats,
  rollD20,
  type DynamicHotbarSlot,
} from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { SHARED_ITEM_REGISTRY, useEconomyStore } from "@/store/economyStore";
import { SHARED_BACKGROUND_REGISTRY } from "@/store/workshopStore";
import { useMapStore } from "@/store/mapStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { VTT_ENGINE_REGISTRIES } from "@/components/vtt/useBattlemapDerivedState";
import type { VttSyncAction } from "@/components/vtt/useCampaignVttSync";

interface HotbarWidgetProps {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function HotbarWidget({ onSyncAction }: HotbarWidgetProps) {
  const inCombat = useSessionHudStore((s) => s.inCombat);
  const initiativeOrder = useSessionHudStore((s) => s.initiativeOrder);
  const activeTurnIndex = useSessionHudStore((s) => s.activeTurnIndex);
  const turnEconomy = useSessionHudStore((s) => s.turnEconomy);
  const armedAction = useSessionHudStore((s) => s.armedAction);
  const setArmedAction = useSessionHudStore((s) => s.setArmedAction);
  const addMessage = useSessionHudStore((s) => s.addMessage);

  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const scenes = useMapStore((s) => s.scenes);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const tokens = useMapStore((s) => s.tokens);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const addCombatFx = useMapStore((s) => s.addCombatFx);
  const setTool = useMapStore((s) => s.setTool);

  const sheets = useEconomyStore((s) => s.sheets);
  const activateCharacterItem = useEconomyStore((s) => s.activateCharacterItem);

  const scene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0] ?? null;
  const selectedToken = useMemo(
    () => tokens.find((t) => t.id === selectedTokenId) ?? null,
    [tokens, selectedTokenId]
  );
  const activeSheet = useMemo(
    () =>
      sheets.find(
        (s) => s.id === selectedTokenId || `tok-${s.id}`.slice(0, 36) === selectedTokenId
      ) ?? null,
    [sheets, selectedTokenId]
  );

  const slots = useMemo<DynamicHotbarSlot[]>(() => {
    if (activeSheet && scene) {
      const derived = deriveEffectiveCharacterStats(
        activeSheet,
        SHARED_ITEM_REGISTRY,
        VTT_ENGINE_REGISTRIES,
        { lighting: scene.lighting, weather: VTT_ENGINE_REGISTRIES.weathers.get(scene.weatherId) },
        SHARED_BACKGROUND_REGISTRY
      );
      return buildCharacterHotbarSlots(activeSheet, SHARED_ITEM_REGISTRY, derived);
    }
    if (isDmMode && selectedToken && selectedToken.entityType !== "character") {
      return buildMonsterHotbarSlots(selectedToken);
    }
    return buildDefaultUtilityHotbar();
  }, [activeSheet, isDmMode, scene, selectedToken]);

  const emitLog = useCallback(
    (sender: string, channel: "general" | "combat", rawText: string) => {
      if (activeCampaignId) {
        void authFetch("/api/vtt/actions", {
          method: "POST",
          body: JSON.stringify({
            campaignId: activeCampaignId,
            action: { type: "send_message", rawText, channel, senderName: sender },
          }),
        }).catch(() => addMessage({ sender, channel, rawText }));
      } else {
        addMessage({ sender, channel, rawText });
      }
    },
    [activeCampaignId, addMessage]
  );

  const executeSlot = useCallback(
    (slot: DynamicHotbarSlot) => {
      if (!scene) return;
      const actor = selectedToken;
      const sender = actor?.name ?? activeSheet?.name ?? "Aventurero";

      if (slot.kind === "attack" || slot.kind === "spell") {
        if (!inCombat && (slot.kind === "attack" || !slot.spellIsHealing)) {
          addMessage({
            sender: "Sistema",
            channel: "combat",
            rawText: "Solo puedes atacar cuando el combate está activo.",
          });
          return;
        }
        if (!actor) {
          emitLog(sender, "combat", "Selecciona tu ficha en el mapa primero.");
          return;
        }
        const activeTurnTokenId = inCombat ? initiativeOrder[activeTurnIndex]?.tokenId : undefined;
        if (!isDmMode && inCombat && activeTurnTokenId && activeTurnTokenId !== actor.id) {
          addMessage({ sender: "Sistema", channel: "combat", rawText: "Espera tu turno para atacar o lanzar conjuros." });
          return;
        }
        if (inCombat && turnEconomy?.tokenId === actor.id && turnEconomy.actionUsed) {
          addMessage({ sender: "Sistema", channel: "combat", rawText: "Ya gastaste tu acción en este turno." });
          return;
        }
        if (armedAction?.actorTokenId === actor.id && armedAction.slot.slot === slot.slot) {
          setArmedAction(null);
          return;
        }
        setTool("select");
        setArmedAction({ actorTokenId: actor.id, slot });
        return;
      }

      if (slot.kind === "item" && activeSheet && slot.itemInstanceId) {
        const prevHp = actor?.currentHp ?? activeSheet.currentHp;
        const res = activateCharacterItem(activeSheet.id, slot.itemInstanceId);
        emitLog(sender, "combat", res.message);
        if (res.ok && res.sheet && actor) {
          const healed = res.sheet.currentHp - prevHp;
          useMapStore.setState((state) => ({
            tokens: state.tokens.map((t) =>
              t.id === actor.id ? { ...t, currentHp: res.sheet!.currentHp } : t
            ),
          }));
          if (healed > 0) {
            addCombatFx({ kind: "heal", toCoord: actor.coord, color: "#34d399" });
            addCombatFx({ kind: "floating_text", toCoord: actor.coord, color: "#6ee7b7", text: `+${healed} PG` });
          }
          if (onSyncAction) {
            void onSyncAction({
              type: "apply_combat_damage",
              targetTokenId: actor.id,
              currentHp: res.sheet.currentHp,
              mortalityState: res.sheet.mortalityState,
            }).catch(() => undefined);
          }
        }
      } else if (slot.kind === "roll") {
        const roll = rollD20();
        emitLog(
          sender,
          "general",
          `Tirada d20: ${roll.total}${roll.isCriticalHit ? " (Crítico)" : roll.isCriticalFail ? " (Pifia)" : ""}.`
        );
      } else if (slot.kind === "tool" && slot.tool) {
        setArmedAction(null);
        setTool(slot.tool);
      }
    },
    [
      scene, selectedToken, activeSheet, inCombat, initiativeOrder, activeTurnIndex,
      isDmMode, turnEconomy, armedAction, setArmedAction, setTool, emitLog,
      addMessage, activateCharacterItem, addCombatFx, onSyncAction,
    ]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const num = Number(e.key);
      if (num >= 1 && num <= 9) {
        const slot = slots.find((s) => s.slot === num);
        if (slot) executeSlot(slot);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [executeSlot, slots]);

  return (
    <div className="flex h-full items-center justify-center gap-1.5 overflow-x-auto px-2">
      {slots.map((slot) => {
        const isArmed = armedAction?.slot.slot === slot.slot && armedAction.slot.label === slot.label;
        const requiresCombat = slot.kind === "attack" || (slot.kind === "spell" && !slot.spellIsHealing);
        const lockedOutsideCombat = requiresCombat && !inCombat;
        return (
          <button
            key={`${slot.slot}-${slot.label}`}
            type="button"
            onClick={() => executeSlot(slot)}
            title={lockedOutsideCombat ? `${slot.label} (Disponible solo en combate)` : `${slot.slot}: ${slot.label}`}
            className={`dm-btn-press relative flex h-11 min-w-[46px] flex-col items-center justify-center rounded-lg border px-1 text-[10px] font-bold text-slate-100 transition-colors ${
              isArmed
                ? "border-amber-300 bg-amber-500/25 shadow-[0_0_12px_rgba(251,191,36,0.45)]"
                : lockedOutsideCombat
                  ? "cursor-not-allowed border-slate-800 bg-slate-900/50 opacity-45"
                  : "border-slate-700 bg-slate-900/90 hover:-translate-y-0.5 hover:border-amber-400"
            }`}
          >
            <span className="absolute top-0.5 left-1 font-mono text-[9px] text-slate-400">
              {slot.slot}
            </span>
            <span style={{ color: slot.color }}>{slot.shortTag}</span>
          </button>
        );
      })}
    </div>
  );
}
