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
  type PlayerPromptKind,
  type PlayerPromptPayload,
} from "@engine";
import { SHARED_ITEM_REGISTRY, useEconomyStore } from "@/store/economyStore";
import { useMapStore, type MapTokenState } from "@/store/mapStore";
import { usePromptsStore } from "@/store/promptsStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { SHARED_BACKGROUND_REGISTRY } from "@/store/workshopStore";
import { VTT_ENGINE_REGISTRIES } from "./useBattlemapDerivedState";
import type { VttSyncAction } from "./useCampaignVttSync";

function findCharacterSheetForToken(token: MapTokenState): CharacterSheet | undefined {
  const econState = useEconomyStore.getState();
  return econState.sheets.find(
    (s) => s.id === token.id || `tok-${s.id}`.slice(0, 36) === token.id
  );
}

export function runTokenConcentrationPrompt(params: {
  token: MapTokenState;
  damageAmount: number;
  sourceLabel: string;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}): boolean {
  const { token, damageAmount, sourceLabel, onSyncAction } = params;
  const mapState = useMapStore.getState();
  const autoResolve = usePromptsStore.getState().autoResolvePlayerSaves;
  if (
    !token.concentratingOn ||
    damageAmount <= 0 ||
    !mapState.activeCampaignId ||
    !onSyncAction ||
    autoResolve ||
    token.entityType !== "character"
  ) {
    return false;
  }
  const sheet = findCharacterSheetForToken(token);
  if (!sheet?.userId) return false;
  const dc = Math.max(10, Math.floor(damageAmount / 2));
  void onSyncAction({
    type: "create_player_prompts",
    prompts: [
      {
        targetUserId: sheet.userId,
        promptType: "concentration_save",
        payload: {
          title: `Concentración: ${token.concentratingOn}`,
          reason: `Recibió ${damageAmount} de daño (${sourceLabel}).`,
          targetCharacterId: sheet.id,
          targetTokenId: token.id,
          targetName: token.name,
          ability: "con",
          dc,
          hideDc: false,
          rollMode: "normal",
          sourceSpellName: token.concentratingOn,
        },
      },
    ],
  }).catch(() => undefined);
  return true;
}

export function runTokenEffectTriggers(params: {
  event: EffectTriggerEvent;
  tokenId: string;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}): void {
  const { event, tokenId, onSyncAction } = params;
  const mapState = useMapStore.getState();
  const token = mapState.tokens.find((t) => t.id === tokenId);
  if (!token) return;

  const autoResolve = usePromptsStore.getState().autoResolvePlayerSaves;
  const sheet = findCharacterSheetForToken(token);

  // Disparador automático: salvación contra la muerte al inicio de turno
  if (
    event === "on_turn_start" &&
    token.entityType === "character" &&
    token.mortalityState === "dying" &&
    mapState.activeCampaignId &&
    onSyncAction &&
    !autoResolve &&
    sheet?.userId
  ) {
    void onSyncAction({
      type: "create_player_prompts",
      prompts: [
        {
          targetUserId: sheet.userId,
          promptType: "death_save",
          payload: {
            title: "Salvación contra la muerte",
            reason: `Es el turno de ${token.name} a 0 PG. Tira 1d20 natural (CD 10).`,
            targetCharacterId: sheet.id,
            targetTokenId: token.id,
            targetName: token.name,
            dc: 10,
            hideDc: false,
            rollMode: "normal",
          },
        },
      ],
    }).catch(() => undefined);
    return;
  }

  if (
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

  // Separar triggers con salvación en PJs conectados → enviar como player_prompts
  const canPromptPlayer = Boolean(
    token.entityType === "character" &&
      mapState.activeCampaignId &&
      onSyncAction &&
      !autoResolve &&
      sheet?.userId
  );

  const promptsToSend: Array<{
    targetUserId: string;
    promptType: PlayerPromptKind;
    payload: PlayerPromptPayload;
  }> = [];
  const effectsForLocalEval = canPromptPlayer
    ? activeEffects.map((eff) => {
        const remaining = [];
        for (const trig of eff.triggers ?? []) {
          if (trig.event === event && trig.saveAbility && trig.saveDc && sheet?.userId) {
            promptsToSend.push({
              targetUserId: sheet.userId,
              promptType: "effect_trigger_save",
              payload: {
                title: `Salvación: ${eff.name}`,
                reason:
                  trig.note?.trim() ||
                  eff.description ||
                  `Supera la salvación de ${eff.name}.`,
                targetCharacterId: sheet.id,
                targetTokenId: token.id,
                targetName: token.name,
                ability: trig.saveAbility,
                againstCondition: eff.id,
                dc: trig.saveDc,
                hideDc: false,
                rollMode: "normal",
                onFailDamageFormula: trig.damageFormula,
                onFailDamageType: trig.damageType,
                onFailAttackDisadvantageThisTurn: trig.applyAttackDisadvantageThisTurn,
                onFailConditionId: trig.applyConditionId,
                onSuccessRemoveEffectId: trig.endEffectOnSaveSuccess ? eff.id : undefined,
                sourceEffectId: eff.id,
              },
            });
          } else {
            remaining.push(trig);
          }
        }
        return { ...eff, triggers: remaining };
      })
    : activeEffects;

  if (promptsToSend.length > 0 && onSyncAction) {
    void onSyncAction({ type: "create_player_prompts", prompts: promptsToSend }).catch(
      () => undefined
    );
  }

  const scene = mapState.scenes.find((s) => s.id === mapState.activeSceneId);
  const econState = useEconomyStore.getState();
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
    activeEffects: effectsForLocalEval,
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

    if (token.concentratingOn && transition.state === "alive") {
      const prompted = runTokenConcentrationPrompt({
        token,
        damageAmount: res.totalDamage,
        sourceLabel: res.damageEntries.map((d) => d.effectName).join(", ") || "Efecto",
        onSyncAction,
      });
      if (!prompted) {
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

  if (res.endedEffectIds.length > 0 || res.appliedConditionIds.length > 0) {
    const endSet = new Set(res.endedEffectIds);
    const nextIds = Array.from(
      new Set([
        ...token.activeEffectIds.filter((id) => !endSet.has(id)),
        ...res.appliedConditionIds,
      ])
    );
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
