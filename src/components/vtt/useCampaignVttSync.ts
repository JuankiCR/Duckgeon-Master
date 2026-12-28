"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Channel } from "appwrite";
import type { CharacterSheet } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { getBrowserAppwrite } from "@/infrastructure/appwrite/client";
import { CampaignRealtimeManager } from "@/infrastructure/appwrite/realtime";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import { useMapStore, type MapTokenState, type SceneState } from "@/store/mapStore";
import { useEconomyStore } from "@/store/economyStore";
import {
  useSessionHudStore,
  type HudMessage,
  type InitiativeEntry,
} from "@/store/sessionHudStore";
import { useNarrativeStore } from "@/store/narrativeStore";
import { usePromptsStore } from "@/store/promptsStore";
import { useWorkshopStore } from "@/store/workshopStore";
import { playPingSound } from "@/ui/vtt/pingSound";
import { parseIncomingPingMessage } from "@/ui/vtt/pingFormat";
import {
  CRAFT_PROPOSAL_ROW_TYPE,
  CraftProposalPayloadSchema,
  PlayerPromptKindSchema,
  PlayerPromptPayloadSchema,
  type ActorIdentityRecord,
  type CampaignQuest,
  type Chest,
  type CombatPhase,
  type CraftProposalRecord,
  type DialogueTree,
  type HomebrewEntry,
  type HomebrewPack,
  type InitiativeParticipant,
  type MemorialEntry,
  type MortalityPolicy,
  type PlayerPromptKind,
  type PlayerPromptPayload,
  type PlayerPromptRecord,
  type Shop,
  type StoryTimelineEntry,
} from "@engine";
import {
  deserializeCharacter,
  deserializeMemorialRow,
  deserializePlayerMessage,
  deserializeScene,
  deserializeToken,
  safeJsonParse,
  type CampaignSummary,
  type CharacterRow,
  type MemorialHallRow,
  type PlayerMessageRow,
  type ScenePublicRow,
  type TokenPublicRow,
} from "@/server/campaigns/serializers";

export type RealtimeStatus = "connecting" | "live" | "error";

export type VttSyncAction =
  | { type: "move_token"; tokenId: string; coord: { q: number; r: number } }
  | {
      type: "update_scene";
      sceneId: string;
      patch: Partial<
        Pick<
          SceneState,
          | "name"
          | "gridType"
          | "hexOrientation"
          | "squareDiagonalRule"
          | "cols"
          | "rows"
          | "hasFog"
          | "lighting"
          | "weatherId"
          | "tiles"
          | "revealedKeys"
          | "portals"
        >
      >;
    }
  | { type: "create_scene"; name: string; gridType: "hex" | "square" }
  | { type: "switch_scene"; sceneId: string }
  | {
      type: "spawn_token";
      tokenId?: string;
      sceneId: string;
      name: string;
      entityType: "character" | "npc" | "monster";
      coord: { q: number; r: number };
      maxHp: number;
      armorClass: number;
      speedFeet?: number;
      avatarUrl?: string;
      xpReward?: number;
      lootCopper?: number;
      lootItemIds?: string[];
    }
  | {
      type: "update_token";
      tokenId: string;
      displayName?: string;
      avatarUrl?: string | null;
      currentHp?: number;
      maxHp?: number;
      armorClass?: number;
      sceneId?: string;
      coord?: { q: number; r: number };
      activeEffectIds?: string[];
      mortalityState?: MapTokenState["mortalityState"];
      reward?: { xpReward: number; lootCopper: number; lootItemIds: string[] };
    }
  | { type: "delete_token"; tokenId: string }
  | {
      type: "trigger_portal";
      sourceSceneId: string;
      portalId: string;
      tokenId?: string;
      moveAllParty?: boolean;
      switchScene?: boolean;
    }
  | {
      type: "sync_combat";
      inCombat: boolean;
      round: number;
      activeTurnIndex: number;
      initiativeOrder: InitiativeEntry[];
      turnEconomy: Record<string, unknown> | null;
      movementPaused?: boolean;
      showEnemyAc?: boolean;
      allowAutoLevelUp?: boolean;
      combatPhase?: CombatPhase;
      initiativeParticipants?: InitiativeParticipant[];
      groupMonstersInitiative?: boolean;
      autoCombatOnSight?: boolean;
    }
  | {
      type: "submit_initiative";
      tokenId: string;
      rollNatural: number;
      total: number;
    }
  | { type: "end_turn" }
  | { type: "cleanup_corpses"; sceneId: string }
  | {
      type: "finish_combat_rewards";
      sceneId: string;
      cleanupCorpses: boolean;
      distributionMode: "direct" | "chest";
      chestTitle?: string;
      participantCharacterIds: string[];
      totalXp: number;
      totalCopper: number;
      itemAssignments: Array<{ definitionId: string; quantity: number; characterId?: string }>;
      bonusNote?: string;
    }
  | {
      type: "transfer_resources";
      fromCharacterId: string;
      toCharacterId: string;
      copper?: number;
      itemInstanceId?: string;
      quantity?: number;
    }
  | {
      type: "grant_milestone_level";
      characterId: string;
      bonusXp?: number;
      reason?: string;
    }
  | {
      type: "apply_combat_damage";
      targetTokenId: string;
      currentHp: number;
      mortalityState: MapTokenState["mortalityState"];
    }
  | {
      type: "send_message";
      rawText: string;
      channel: "general" | "combat" | "language" | "whisper";
      language?: string;
      senderName: string;
    }
  | {
      type: "set_concentration";
      tokenId: string;
      spellName: string | null;
    }
  | {
      type: "set_token_light";
      tokenId: string;
      lightRadiusFeet: number;
    }
  | {
      type: "set_identity_visibility";
      entityId: string;
      mode: "player" | "all" | "hide";
      targetUserId?: string;
    }
  | {
      type: "record_character_fall";
      characterId: string;
      sceneId: string;
      causeOfDeath: string;
      sessionNumber?: number;
      policy: MortalityPolicy;
    }
  | {
      type: "upsert_session_pack_entry";
      entry: HomebrewEntry;
      deliverToCharacterId?: string;
    }
  | {
      type: "promote_session_entry";
      entryKind: HomebrewEntry["kind"];
      entryId: string;
      targetPackId: string;
    }
  | {
      type: "create_player_prompts";
      prompts: Array<{
        targetUserId: string;
        promptType: PlayerPromptKind;
        payload: PlayerPromptPayload;
      }>;
    }
  | { type: "resolve_player_prompt"; promptId: string }
  | { type: "cancel_player_prompt"; promptId: string }
  | {
      type: "submit_craft_proposal";
      characterId: string;
      characterName: string;
      itemName: string;
      category: "weapon" | "armor" | "consumable" | "magic_item" | "gear" | "quest";
      description: string;
      proposedMechanicsNote: string;
    }
  | {
      type: "review_craft_proposal";
      proposalId: string;
      decision: "approve_direct" | "require_roll" | "reject";
      dmNote?: string;
      itemDraft?: unknown;
      rollConfig?: {
        ability: "str" | "dex" | "con" | "int" | "wis" | "cha";
        skillId?: string;
        dc: number;
        hideDc?: boolean;
        rollMode?: "normal" | "advantage" | "disadvantage";
      };
    };

interface CampaignSnapshotResponse {
  campaign: CampaignSummary;
  viewerRole: "dm" | "player";
  scenes: SceneState[];
  tokens: MapTokenState[];
  characters: CharacterSheet[];
  shops?: Shop[];
  chests?: Chest[];
  quests?: CampaignQuest[];
  timeline?: StoryTimelineEntry[];
  identities?: ActorIdentityRecord[];
  dialogues?: DialogueTree[];
  enabledPacks?: HomebrewPack[];
  sessionPack?: HomebrewPack | null;
  prompts?: PlayerPromptRecord[];
  craftProposals?: CraftProposalRecord[];
  combatState: {
    inCombat: boolean;
    round: number;
    activeTurnIndex: number;
    initiativeOrder: InitiativeEntry[];
    turnEconomy: Record<string, unknown> | null;
    movementPaused?: boolean;
    showEnemyAc?: boolean;
    allowAutoLevelUp?: boolean;
    combatPhase?: CombatPhase;
    initiativeParticipants?: InitiativeParticipant[];
    groupMonstersInitiative?: boolean;
    autoCombatOnSight?: boolean;
  };
  messages: HudMessage[];
  memorialEntries?: MemorialEntry[];
  error?: string;
}

export function useCampaignVttSync(campaignId: string | null, userId: string | null) {
  const [campaign, setCampaign] = useState<CampaignSummary | null>(null);
  const [viewerRole, setViewerRole] = useState<"dm" | "player">("player");
  const [loading, setLoading] = useState(Boolean(campaignId && userId));
  const [error, setError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>("connecting");

  const charLookupRef = useRef<Map<string, CharacterSheet>>(new Map());

  const hydrateCampaignMap = useMapStore((s) => s.hydrateCampaignMap);
  const upsertRemoteScene = useMapStore((s) => s.upsertRemoteScene);
  const upsertRemoteToken = useMapStore((s) => s.upsertRemoteToken);
  const removeRemoteToken = useMapStore((s) => s.removeRemoteToken);
  const setActiveScene = useMapStore((s) => s.setActiveScene);
  const hydrateEconomy = useEconomyStore((s) => s.hydrateEconomy);
  const hydrateNarrative = useNarrativeStore((s) => s.hydrateNarrative);
  const setMessages = useSessionHudStore((s) => s.setMessages);
  const upsertRemoteMessage = useSessionHudStore((s) => s.upsertRemoteMessage);
  const hydrateCombatState = useSessionHudStore((s) => s.hydrateCombatState);

  const loadSnapshot = useCallback(async () => {
    if (!campaignId || !userId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/campaigns/${campaignId}`);
      const data = (await res.json()) as CampaignSnapshotResponse;
      if (!res.ok) throw new Error(data.error || "No se pudo cargar la campaña.");

      charLookupRef.current = new Map(data.characters.map((c) => [c.id, c]));
      setCampaign(data.campaign);
      setViewerRole(data.viewerRole);
      hydrateCampaignMap({
        campaignId: data.campaign.id,
        isDm: data.viewerRole === "dm",
        scenes: data.scenes,
        activeSceneId: data.campaign.activeSceneId || data.scenes[0]?.id || "",
        tokens: data.tokens,
      });
      useMapStore.getState().setMortalityPolicy(data.campaign.mortalityPolicy);
      useWorkshopStore
        .getState()
        .syncCampaignPacks(data.campaign.enabledPackIds, data.enabledPacks);
      usePromptsStore.getState().hydratePrompts(data.prompts ?? []);
      usePromptsStore.getState().hydrateCraftProposals(data.craftProposals ?? []);
      hydrateEconomy({
        sheets: data.characters,
        shops: data.shops ?? [],
        chests: data.chests ?? [],
        memorialEntries: data.memorialEntries ?? [],
      });
      hydrateNarrative({
        identities: data.identities ?? [],
        dialogues: data.dialogues ?? [],
        quests: data.quests ?? [],
        timeline: data.timeline ?? [],
      });
      hydrateCombatState({
        inCombat: data.combatState.inCombat,
        round: data.combatState.round,
        activeTurnIndex: data.combatState.activeTurnIndex,
        initiativeOrder: data.combatState.initiativeOrder,
        turnEconomy: data.combatState.turnEconomy as unknown as Parameters<typeof hydrateCombatState>[0]["turnEconomy"],
        movementPaused: data.combatState.movementPaused,
        showEnemyAc: data.combatState.showEnemyAc,
        allowAutoLevelUp: data.combatState.allowAutoLevelUp,
        combatPhase: data.combatState.combatPhase,
        initiativeParticipants: data.combatState.initiativeParticipants,
        groupMonstersInitiative: data.combatState.groupMonstersInitiative,
        autoCombatOnSight: data.combatState.autoCombatOnSight,
      });
      if (data.viewerRole === "player") {
        const myChar = data.characters.find((c) => c.userId === userId);
        if (myChar) {
          const myTokenId = `tok-${myChar.id}`.slice(0, 36);
          const myTok = data.tokens.find((t) => t.id === myTokenId || t.id === myChar.id);
          if (myTok) useMapStore.getState().selectToken(myTok.id);
        }
      }
      setMessages(data.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cargando la mesa VTT.");
    } finally {
      setLoading(false);
    }
  }, [campaignId, userId, hydrateCampaignMap, hydrateEconomy, hydrateNarrative, hydrateCombatState, setMessages]);

  useEffect(() => {
    if (!campaignId || !userId) {
      setLoading(false);
      return;
    }
    void loadSnapshot();

    const { realtime, databaseId } = getBrowserAppwrite();
    const manager = new CampaignRealtimeManager(realtime);
    const cleanups: Array<() => Promise<void>> = [];
    let cancelled = false;

    const connect = async () => {
      try {
        setRealtimeStatus("connecting");
        cleanups.push(
          await manager.subscribeCampaignTable<ScenePublicRow>({
            databaseId,
            tableId: TABLE_IDS.scenesPublic,
            campaignId,
            onEvent: (ev) => {
              if (ev.payload?.$id) upsertRemoteScene(deserializeScene(ev.payload));
            },
          })
        );
        cleanups.push(
          await manager.subscribeCampaignTable<TokenPublicRow>({
            databaseId,
            tableId: TABLE_IDS.tokensPublic,
            campaignId,
            onEvent: (ev) => {
              const isDelete = ev.events.some((e) => e.endsWith(".delete"));
              if (isDelete && ev.payload?.$id) {
                removeRemoteToken(ev.payload.$id);
                return;
              }
              if (ev.payload?.$id) {
                upsertRemoteToken(deserializeToken(ev.payload, charLookupRef.current));
              }
            },
          })
        );
        const campaignSub = await realtime.subscribe<{
          activeSceneId?: string | null;
          sessionStatus?: string;
          name?: string;
          mortalityPolicy?: MortalityPolicy;
          enabledPackIdsJson?: string;
        }>(
          Channel.tablesdb(databaseId).table(TABLE_IDS.campaigns).row(campaignId),
          (ev) => {
            const p = ev.payload;
            if (!p) return;
            if (p.activeSceneId) setActiveScene(p.activeSceneId);
            if (p.mortalityPolicy) {
              useMapStore.getState().setMortalityPolicy(p.mortalityPolicy);
            }
            if (p.enabledPackIdsJson) {
              const ids = safeJsonParse<string[]>(p.enabledPackIdsJson, []);
              const ws = useWorkshopStore.getState();
              ws.syncCampaignPacks(ids);
              if (ids.some((id) => !ws.packs.some((pk) => pk.id === id))) {
                void ws.loadRemotePacks(campaignId);
              }
            }
            if (p.sessionStatus || p.name || p.mortalityPolicy || p.enabledPackIdsJson) {
              setCampaign((prev) =>
                prev
                  ? {
                      ...prev,
                      sessionStatus: p.sessionStatus ?? prev.sessionStatus,
                      name: p.name ?? prev.name,
                      activeSceneId: p.activeSceneId ?? prev.activeSceneId,
                      mortalityPolicy: p.mortalityPolicy ?? prev.mortalityPolicy,
                      enabledPackIds: p.enabledPackIdsJson
                        ? safeJsonParse<string[]>(p.enabledPackIdsJson, prev.enabledPackIds)
                        : prev.enabledPackIds,
                    }
                  : prev
              );
            }
          }
        );
        cleanups.push(() => campaignSub.unsubscribe());
        cleanups.push(
          await manager.subscribeCampaignTable<PlayerMessageRow>({
            databaseId,
            tableId: TABLE_IDS.playerMessages,
            campaignId,
            targetUserId: userId,
            onEvent: (ev) => {
              if (ev.payload?.$id) {
                const msg = deserializePlayerMessage(ev.payload);
                upsertRemoteMessage(msg);
                const parsed = parseIncomingPingMessage(msg.rawText);
                if (parsed) {
                  const st = useMapStore.getState();
                  const alreadyLocal = st.pings.some(
                    (p) =>
                      p.coord.q === parsed.coord.q &&
                      p.coord.r === parsed.coord.r &&
                      Date.now() - p.createdAt < 4500
                  );
                  if (!alreadyLocal) {
                    const tok = st.tokens.find(
                      (t) =>
                        t.sceneId === st.activeSceneId &&
                        t.coord.q === parsed.coord.q &&
                        t.coord.r === parsed.coord.r
                    );
                    st.addPing({
                      coord: parsed.coord,
                      label: tok?.name ?? `${parsed.coord.q},${parsed.coord.r}`,
                      senderName: msg.sender,
                      kind: parsed.kind,
                      targetTokenId: tok?.id,
                      targetName: tok?.name,
                      targetEntityType: tok?.entityType,
                      targetHp: tok?.currentHp,
                      targetMaxHp: tok?.maxHp,
                      targetAc: tok?.baseAc,
                      targetAvatarUrl: tok?.avatarUrl,
                      targetEffects: tok?.activeEffectIds,
                    });
                    playPingSound(parsed.kind);
                  }
                }
              }
            },
          })
        );
        cleanups.push(
          await manager.subscribeCampaignTable<{
            $id: string;
            inCombat?: boolean;
            round?: number;
            activeTurnIndex?: number;
            turnOrderJson?: string;
            turnEconomyJson?: string;
          }>({
            databaseId,
            tableId: TABLE_IDS.combatStates,
            campaignId,
            onEvent: (ev) => {
              const p = ev.payload;
              if (!p) return;
              let order: InitiativeEntry[] = [];
              let env: Record<string, unknown> | null = null;
              try {
                order = p.turnOrderJson ? (JSON.parse(p.turnOrderJson) as InitiativeEntry[]) : [];
              } catch {
                order = [];
              }
              try {
                env = p.turnEconomyJson ? (JSON.parse(p.turnEconomyJson) as Record<string, unknown>) : null;
              } catch {
                env = null;
              }
              const hasEnv = Boolean(env && ("economy" in env || "movementPaused" in env || "showEnemyAc" in env));
              const prevTurnIdx = useSessionHudStore.getState().activeTurnIndex;
              hydrateCombatState({
                inCombat: Boolean(p.inCombat),
                round: p.round ?? 1,
                activeTurnIndex: p.activeTurnIndex ?? 0,
                initiativeOrder: order,
                turnEconomy: (hasEnv ? env?.economy : env) as Parameters<typeof hydrateCombatState>[0]["turnEconomy"],
                movementPaused: hasEnv ? Boolean(env?.movementPaused) : false,
                showEnemyAc: hasEnv ? Boolean(env?.showEnemyAc) : false,
                allowAutoLevelUp:
                  hasEnv && typeof env?.allowAutoLevelUp === "boolean"
                    ? env.allowAutoLevelUp
                    : true,
                combatPhase:
                  hasEnv &&
                  (env?.combatPhase === "rolling_initiative" ||
                    env?.combatPhase === "active" ||
                    env?.combatPhase === "idle")
                    ? env.combatPhase
                    : p.inCombat
                      ? "active"
                      : "idle",
                initiativeParticipants:
                  hasEnv && Array.isArray(env?.initiativeParticipants)
                    ? (env.initiativeParticipants as InitiativeParticipant[])
                    : [],
                groupMonstersInitiative:
                  hasEnv && typeof env?.groupMonstersInitiative === "boolean"
                    ? env.groupMonstersInitiative
                    : true,
                autoCombatOnSight: hasEnv ? Boolean(env?.autoCombatOnSight) : false,
              });
              if (p.inCombat && (p.activeTurnIndex ?? 0) !== prevTurnIdx) {
                useSessionHudStore.getState().setArmedAction(null);
              }
            },
          })
        );
        cleanups.push(
          await manager.subscribeCampaignTable<CharacterRow>({
            databaseId,
            tableId: TABLE_IDS.characters,
            campaignId,
            onEvent: (ev) => {
              if (!ev.payload?.$id) return;
              const sheet = deserializeCharacter(ev.payload);
              charLookupRef.current.set(sheet.id, sheet);
              useEconomyStore.getState().upsertCharacterSheet(sheet);
            },
          })
        );
        cleanups.push(
          await manager.subscribeCampaignTable<{
            $id: string;
            campaignId: string;
            name: string;
            buyMultiplier?: number;
            sellMultiplier?: number;
            inventoryJson: string;
          }>({
            databaseId,
            tableId: TABLE_IDS.shops,
            campaignId,
            onEvent: (ev) => {
              const p = ev.payload;
              if (!p?.$id) return;
              useEconomyStore.getState().upsertRemoteShop({
                id: p.$id,
                campaignId: p.campaignId,
                name: p.name,
                buyMultiplier: p.buyMultiplier ?? 1,
                sellMultiplier: p.sellMultiplier ?? 0.5,
                stock: safeJsonParse<Shop["stock"]>(p.inventoryJson, []),
              });
            },
          })
        );
        cleanups.push(
          await manager.subscribeCampaignTable<{
            $id: string;
            campaignId: string;
            sceneId: string;
            title: string;
            isLocked: boolean;
            isOpened: boolean;
            lootJson: string;
          }>({
            databaseId,
            tableId: TABLE_IDS.chestsPublic,
            campaignId,
            onEvent: (ev) => {
              const p = ev.payload;
              if (!p?.$id) return;
              const loot = safeJsonParse<{
                copper?: number;
                items?: Chest["items"];
                lockDc?: number;
              }>(p.lootJson, {});
              useEconomyStore.getState().upsertRemoteChest({
                id: p.$id,
                campaignId: p.campaignId,
                sceneId: p.sceneId,
                title: p.title,
                isLocked: Boolean(p.isLocked),
                isOpened: Boolean(p.isOpened),
                copper: loot.copper ?? 0,
                items: loot.items ?? [],
                lockDc: loot.lockDc,
              });
            },
          })
        );
        cleanups.push(
          await manager.subscribeCampaignTable<MemorialHallRow>({
            databaseId,
            tableId: TABLE_IDS.memorialHall,
            campaignId,
            onEvent: (ev) => {
              if (!ev.payload?.$id) return;
              useEconomyStore
                .getState()
                .upsertRemoteMemorial(deserializeMemorialRow(ev.payload));
            },
          })
        );
        cleanups.push(
          await manager.subscribeCampaignTable<{
            $id: string;
            payloadJson: string;
          }>({
            databaseId,
            tableId: TABLE_IDS.questsPublic,
            campaignId,
            onEvent: (ev) => {
              const quest = safeJsonParse<CampaignQuest | null>(
                ev.payload?.payloadJson,
                null
              );
              if (quest?.id) {
                useNarrativeStore.getState().upsertQuest(quest);
              }
            },
          })
        );
        cleanups.push(
          await manager.subscribeCampaignTable<{
            $id: string;
            subjectType: string;
            subjectId: string;
            revealedJson: string;
          }>({
            databaseId,
            tableId: TABLE_IDS.playerKnowledge,
            campaignId,
            targetUserId: userId,
            onEvent: (ev) => {
              const p = ev.payload;
              if (!p || p.subjectType !== "identity") return;
              const record = safeJsonParse<ActorIdentityRecord | null>(
                p.revealedJson,
                null
              );
              if (record?.entityId) {
                useNarrativeStore.getState().upsertIdentity(record);
              }
            },
          })
        );
        cleanups.push(
          await manager.subscribeCampaignTable<{
            $id: string;
            campaignId: string;
            targetUserId: string;
            promptType: string;
            status: string;
            payloadJson: string;
            $createdAt?: string;
          }>({
            databaseId,
            tableId: TABLE_IDS.playerPrompts,
            campaignId,
            onEvent: (ev) => {
              const p = ev.payload;
              if (!p?.$id) return;
              const status =
                p.status === "resolved" || p.status === "cancelled"
                  ? p.status
                  : "pending";
              if (p.promptType === CRAFT_PROPOSAL_ROW_TYPE) {
                const parsed = CraftProposalPayloadSchema.safeParse(
                  safeJsonParse(p.payloadJson, {})
                );
                if (!parsed.success) return;
                const amDm = useMapStore.getState().isDmMode;
                if (!amDm && parsed.data.proposerUserId !== userId) return;
                usePromptsStore.getState().upsertCraftProposal({
                  id: p.$id,
                  campaignId: p.campaignId,
                  status,
                  payload: parsed.data,
                  createdAt: p.$createdAt,
                });
                return;
              }
              const kindRes = PlayerPromptKindSchema.safeParse(p.promptType);
              const payloadRes = PlayerPromptPayloadSchema.safeParse(
                safeJsonParse(p.payloadJson, {})
              );
              if (!kindRes.success || !payloadRes.success) return;
              const amDm = useMapStore.getState().isDmMode;
              if (!amDm && p.targetUserId !== userId) return;
              const rec: PlayerPromptRecord = {
                id: p.$id,
                campaignId: p.campaignId,
                targetUserId: p.targetUserId,
                promptType: kindRes.data,
                status,
                payload: payloadRes.data,
                createdAt: p.$createdAt,
              };
              usePromptsStore.getState().upsertPrompt(rec);
              if (
                status === "resolved" &&
                rec.payload.resolution?.attackDisadvantageThisTurn &&
                rec.payload.targetTokenId
              ) {
                const hud = useSessionHudStore.getState();
                if (hud.turnEconomy?.tokenId === rec.payload.targetTokenId) {
                  useSessionHudStore.setState({
                    turnEconomy: {
                      ...hud.turnEconomy,
                      attackDisadvantageThisTurn: true,
                    },
                  });
                }
              }
            },
          })
        );
        if (!cancelled) setRealtimeStatus("live");
      } catch {
        if (!cancelled) setRealtimeStatus("error");
      }
    };
    void connect();

    return () => {
      cancelled = true;
      for (const fn of cleanups) void fn();
    };
  }, [
    campaignId,
    userId,
    loadSnapshot,
    upsertRemoteScene,
    upsertRemoteToken,
    removeRemoteToken,
    setActiveScene,
    upsertRemoteMessage,
  ]);

  const syncAction = useCallback(
    async (action: VttSyncAction): Promise<unknown> => {
      if (!campaignId) return null;
      const res = await authFetch("/api/vtt/actions", {
        method: "POST",
        body: JSON.stringify({ campaignId, action }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Error sincronizando acción.");
      }
      return res.json();
    },
    [campaignId]
  );

  const updateSessionStatus = useCallback(
    async (sessionStatus: "lobby" | "activa" | "pausada") => {
      if (!campaignId) return;
      const res = await authFetch(`/api/campaigns/${campaignId}`, {
        method: "PATCH",
        body: JSON.stringify({ sessionStatus }),
      });
      if (res.ok) {
        const data = (await res.json()) as { campaign?: CampaignSummary };
        if (data.campaign) setCampaign(data.campaign);
      }
    },
    [campaignId]
  );

  return {
    campaign,
    viewerRole,
    loading,
    error,
    realtimeStatus,
    syncAction,
    updateSessionStatus,
    reload: loadSnapshot,
  };
}
