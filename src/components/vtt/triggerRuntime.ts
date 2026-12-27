"use client";

import {
  applyDamageToMortality,
  deriveEffectiveCharacterStats,
  evaluateEffectTriggers,
  rollD20,
  type CharacterSheet,
  type Chest,
  type EffectTriggerEvent,
  type MemorialEntry,
} from "@engine";
import { SHARED_ITEM_REGISTRY, useEconomyStore } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { SHARED_BACKGROUND_REGISTRY } from "@/store/workshopStore";
import { VTT_ENGINE_REGISTRIES } from "./useBattlemapDerivedState";
import type { VttSyncAction } from "./useCampaignVttSync";

export function runTokenEffectTriggers(params: {
  event: EffectTriggerEvent;
  tokenId: string;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}): void {
  const { event, tokenId, onSyncAction } = params;
  const mapState = useMapStore.getState();
  const token = mapState.tokens.find((t) => t.id === tokenId);
  if (
    !token ||
    token.currentHp <= 0 ||
    token.mortalityState === "dead" ||
    token.mortalityState === "permadead" ||
    token.activeEffectIds.length === 0
  ) {
    return;
  }

  const activeEffects = token.activeEffectIds
    .map((id) => VTT_ENGINE_REGISTRIES.statusEffects.get(id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));

  const hasMatchingTrigger = activeEffects.some((eff) =>
    (eff.triggers ?? []).some((t) => t.event === event)
  );
  if (!hasMatchingTrigger) return;

  const scene = mapState.scenes.find((s) => s.id === mapState.activeSceneId);
  const econState = useEconomyStore.getState();
  const sheet = econState.sheets.find(
    (s) => s.id === token.id || `tok-${s.id}`.slice(0, 36) === token.id
  );
  const derived =
    sheet && scene
      ? deriveEffectiveCharacterStats(
          sheet,
          SHARED_ITEM_REGISTRY,
          VTT_ENGINE_REGISTRIES,
          {
            lighting: scene.lighting,
            weather: VTT_ENGINE_REGISTRIES.weathers.get(scene.weatherId),
          },
          SHARED_BACKGROUND_REGISTRY
        )
      : undefined;

  const res = evaluateEffectTriggers({
    event,
    actorName: token.name,
    activeEffects,
    abilities: sheet?.abilities,
    evaluatedModifiers: derived?.evaluatedModifiers,
  });

  const hudState = useSessionHudStore.getState();

  if (res.totalDamage > 0) {
    const transition = applyDamageToMortality({
      currentHp: token.currentHp,
      maxHp: token.maxHp,
      damage: res.totalDamage,
      currentState: token.mortalityState,
      deathSaves: token.deathSaves,
      policy: mapState.mortalityPolicy,
      instantDeathAtZeroHp: token.entityType === "monster",
    });
    mapState.applyTokenMortalityResult(token.id, transition);
    mapState.addCombatFx({
      kind: "floating_text",
      toCoord: token.coord,
      color: "#c084fc",
      text: `-${res.totalDamage}`,
    });
    if (onSyncAction) {
      void onSyncAction({
        type: "apply_combat_damage",
        targetTokenId: token.id,
        currentHp: transition.currentHp,
        mortalityState: transition.state,
      }).catch(() => undefined);
    }

    if (token.concentratingOn) {
      const dc = Math.max(10, Math.floor(res.totalDamage / 2));
      const conBonus = sheet ? Math.floor((sheet.abilities.con - 10) / 2) : 0;
      const concRoll = rollD20({ modifier: conBonus });
      if (concRoll.total < dc) {
        mapState.setTokenConcentration(token.id, null);
        res.logs.push(
          `${token.name} pierde concentración en ${token.concentratingOn} (${concRoll.total} vs CD ${dc}).`
        );
        if (onSyncAction) {
          void onSyncAction({
            type: "set_concentration",
            tokenId: token.id,
            spellName: null,
          }).catch(() => undefined);
        }
      }
    }

    if (transition.state === "dead" || transition.state === "permadead") {
      const cause = res.damageEntries.map((d) => d.effectName).join(", ") || "Efecto de estado";
      if (mapState.activeCampaignId && onSyncAction && sheet) {
        void onSyncAction({
          type: "record_character_fall",
          characterId: sheet.id,
          sceneId: mapState.activeSceneId,
          causeOfDeath: cause,
          sessionNumber: 1,
          policy: mapState.mortalityPolicy,
        })
          .then((raw) => {
            const p = raw as {
              sheet?: CharacterSheet;
              memorialEntry?: MemorialEntry | null;
              corpseChest?: Chest | null;
            } | null;
            if (p?.sheet) econState.upsertCharacterSheet(p.sheet);
            if (p?.memorialEntry) econState.upsertRemoteMemorial(p.memorialEntry);
            if (p?.corpseChest) econState.upsertRemoteChest(p.corpseChest);
          })
          .catch(() => undefined);
      }
    }
  }

  if (res.endedEffectIds.length > 0) {
    const endSet = new Set(res.endedEffectIds);
    const nextIds = token.activeEffectIds.filter((id) => !endSet.has(id));
    useMapStore.setState((state) => ({
      tokens: state.tokens.map((t) =>
        t.id === token.id ? { ...t, activeEffectIds: nextIds } : t
      ),
    }));
    if (onSyncAction) {
      void onSyncAction({
        type: "update_token",
        tokenId: token.id,
        activeEffectIds: nextIds,
      }).catch(() => undefined);
    }
  }

  if (res.attackDisadvantageThisTurn && hudState.turnEconomy?.tokenId === token.id) {
    useSessionHudStore.setState({
      turnEconomy: {
        ...hudState.turnEconomy,
        attackDisadvantageThisTurn: true,
      },
    });
  }

  for (const rawText of res.logs) {
    if (mapState.activeCampaignId && onSyncAction) {
      void onSyncAction({
        type: "send_message",
        rawText,
        channel: "combat",
        senderName: "Sistema",
      }).catch(() =>
        hudState.addMessage({ sender: "Sistema", channel: "combat", rawText })
      );
    } else {
      hudState.addMessage({ sender: "Sistema", channel: "combat", rawText });
    }
  }
}
