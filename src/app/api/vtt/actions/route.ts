import { NextResponse } from "next/server";
import { ID, Permission, Query, Role } from "node-appwrite";
import { z } from "zod";
import {
  canSpeakerUseLanguage,
  createLootableCorpseChest,
  createMemorialEntry,
  createTurnEconomy,
  EMPTY_WALLET,
  hideIdentity,
  projectActorIdentityForViewer,
  projectMessageForRecipient,
  revealIdentityToAll,
  revealIdentityToPlayer,
  ScenePortalSchema,
  type ActorIdentityRecord,
} from "@engine";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";
import {
  buildBlankStarterScene,
  decodeTokenEffectsWithConcentration,
  deserializeCampaign,
  deserializeCharacter,
  deserializeScene,
  deserializeToken,
  encodeTokenEffectsWithConcentration,
  safeJsonParse,
  serializeSceneData,
  serializeTokenData,
  type CampaignRow,
  type CharacterRow,
  type ScenePublicRow,
  type TokenPublicRow,
} from "@/server/campaigns/serializers";
import { loadCampaignHomebrewRegistries } from "@/server/workshop/loadCampaignHomebrew";
import {
  handleFinishCombatRewards,
  handleGrantMilestoneLevel,
  handleTransferResources,
  removeDeadMonstersInScene,
  updateSceneTokenReward,
} from "@/server/vtt/rewardsHandlers";
import {
  handlePromoteSessionEntry,
  handleUpsertSessionPackEntry,
} from "@/server/vtt/sessionPackHandlers";
import {
  CreatePromptItemSchema,
  handleCancelPlayerPrompt,
  handleCreatePlayerPrompts,
  handleResolvePlayerPrompt,
} from "@/server/vtt/promptsHandlers";
import {
  handleReviewCraftProposal,
  handleSubmitCraftProposal,
} from "@/server/vtt/craftProposalHandlers";
import type { MapTokenState } from "@/store/mapStore";

const VttActionBodySchema = z.object({
  campaignId: z.string().min(1),
  action: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("move_token"),
      tokenId: z.string().min(1),
      coord: z.object({ q: z.number().int(), r: z.number().int() }),
    }),
    z.object({
      type: z.literal("update_scene"),
      sceneId: z.string().min(1),
      patch: z.object({
        name: z.string().min(1).max(140).optional(),
        gridType: z.enum(["hex", "square"]).optional(),
        hexOrientation: z.enum(["pointy", "flat"]).optional(),
        squareDiagonalRule: z.enum(["5e_standard", "5_10_5"]).optional(),
        cols: z.number().int().min(6).max(40).optional(),
        rows: z.number().int().min(6).max(32).optional(),
        hasFog: z.boolean().optional(),
        lighting: z.enum(["bright", "dim", "darkness", "magical_darkness"]).optional(),
        weatherId: z.string().optional(),
        tiles: z.record(z.string(), z.string()).optional(),
        revealedKeys: z.array(z.string()).optional(),
        portals: z.array(ScenePortalSchema).optional(),
      }),
    }),
    z.object({
      type: z.literal("create_scene"),
      name: z.string().trim().min(1).max(140),
      gridType: z.enum(["hex", "square"]).default("hex"),
    }),
    z.object({
      type: z.literal("switch_scene"),
      sceneId: z.string().min(1),
    }),
    z.object({
      type: z.literal("spawn_token"),
      tokenId: z.string().min(1).max(36).optional(),
      sceneId: z.string().min(1),
      name: z.string().trim().min(1).max(120),
      entityType: z.enum(["character", "npc", "monster"]).default("monster"),
      coord: z.object({ q: z.number().int(), r: z.number().int() }),
      maxHp: z.number().int().min(1).default(12),
      armorClass: z.number().int().min(1).default(12),
      speedFeet: z.number().int().min(5).max(120).optional(),
      avatarUrl: z.string().max(512).optional(),
      xpReward: z.number().int().min(0).optional(),
      lootCopper: z.number().int().min(0).optional(),
      lootItemIds: z.array(z.string()).optional(),
    }),
    z.object({
      type: z.literal("update_token"),
      tokenId: z.string().min(1),
      displayName: z.string().trim().min(1).max(120).optional(),
      avatarUrl: z.string().max(512).nullable().optional(),
      currentHp: z.number().int().min(0).optional(),
      maxHp: z.number().int().min(1).optional(),
      armorClass: z.number().int().min(1).optional(),
      sceneId: z.string().min(1).optional(),
      coord: z.object({ q: z.number().int(), r: z.number().int() }).optional(),
      activeEffectIds: z.array(z.string()).optional(),
      mortalityState: z.enum(["alive", "dying", "stable", "dead", "permadead"]).optional(),
      reward: z
        .object({
          xpReward: z.number().int().min(0),
          lootCopper: z.number().int().min(0),
          lootItemIds: z.array(z.string()),
        })
        .optional(),
    }),
    z.object({
      type: z.literal("delete_token"),
      tokenId: z.string().min(1),
    }),
    z.object({
      type: z.literal("trigger_portal"),
      sourceSceneId: z.string().min(1),
      portalId: z.string().min(1),
      tokenId: z.string().min(1).optional(),
      moveAllParty: z.boolean().optional(),
      switchScene: z.boolean().optional(),
    }),
    z.object({
      type: z.literal("sync_combat"),
      inCombat: z.boolean(),
      round: z.number().int().min(1),
      activeTurnIndex: z.number().int().min(0),
      initiativeOrder: z.array(
        z.object({
          tokenId: z.string(),
          name: z.string(),
          initiative: z.number(),
          isHostile: z.boolean(),
        })
      ),
      turnEconomy: z.record(z.string(), z.unknown()).nullable(),
      movementPaused: z.boolean().optional(),
      showEnemyAc: z.boolean().optional(),
      allowAutoLevelUp: z.boolean().optional(),
      combatPhase: z.enum(["idle", "rolling_initiative", "active"]).optional(),
      initiativeParticipants: z.array(z.record(z.string(), z.unknown())).optional(),
      groupMonstersInitiative: z.boolean().optional(),
      autoCombatOnSight: z.boolean().optional(),
    }),
    z.object({
      type: z.literal("submit_initiative"),
      tokenId: z.string().min(1),
      rollNatural: z.number().int().min(1).max(20),
      total: z.number().int().min(-10).max(40),
    }),
    z.object({
      type: z.literal("end_turn"),
    }),
    z.object({
      type: z.literal("apply_combat_damage"),
      targetTokenId: z.string().min(1),
      currentHp: z.number().int().min(0),
      mortalityState: z.enum(["alive", "dying", "stable", "dead", "permadead"]),
    }),
    z.object({
      type: z.literal("cleanup_corpses"),
      sceneId: z.string().min(1),
    }),
    z.object({
      type: z.literal("finish_combat_rewards"),
      sceneId: z.string().min(1),
      cleanupCorpses: z.boolean(),
      distributionMode: z.enum(["direct", "chest"]),
      chestTitle: z.string().max(120).optional(),
      participantCharacterIds: z.array(z.string().min(1)),
      totalXp: z.number().int().min(0),
      totalCopper: z.number().int().min(0),
      itemAssignments: z.array(
        z.object({
          definitionId: z.string().min(1),
          quantity: z.number().int().min(1),
          characterId: z.string().optional(),
        })
      ),
      bonusNote: z.string().max(300).optional(),
    }),
    z.object({
      type: z.literal("transfer_resources"),
      fromCharacterId: z.string().min(1),
      toCharacterId: z.string().min(1),
      copper: z.number().int().min(0).optional(),
      itemInstanceId: z.string().optional(),
      quantity: z.number().int().min(1).optional(),
    }),
    z.object({
      type: z.literal("grant_milestone_level"),
      characterId: z.string().min(1),
      bonusXp: z.number().int().min(0).optional(),
      reason: z.string().max(160).optional(),
    }),
    z.object({
      type: z.literal("send_message"),
      rawText: z.string().trim().min(1).max(2000),
      channel: z.enum(["general", "combat", "language", "whisper"]).default("general"),
      language: z.string().optional(),
      senderName: z.string().trim().min(1).max(120),
    }),
    z.object({
      type: z.literal("set_concentration"),
      tokenId: z.string().min(1),
      spellName: z.string().trim().max(80).nullable(),
    }),
    z.object({
      type: z.literal("set_token_light"),
      tokenId: z.string().min(1),
      lightRadiusFeet: z.number().int().min(0).max(120),
    }),
    z.object({
      type: z.literal("set_identity_visibility"),
      entityId: z.string().min(1),
      mode: z.enum(["player", "all", "hide"]),
      targetUserId: z.string().min(1).optional(),
    }),
    z.object({
      type: z.literal("record_character_fall"),
      characterId: z.string().min(1),
      sceneId: z.string().min(1),
      causeOfDeath: z.string().trim().min(1).max(300),
      sessionNumber: z.number().int().min(1).optional(),
      policy: z.enum(["standard", "gritty", "permadeath"]),
    }),
    z.object({
      type: z.literal("upsert_session_pack_entry"),
      entry: z.unknown(),
      deliverToCharacterId: z.string().optional(),
    }),
    z.object({
      type: z.literal("promote_session_entry"),
      entryKind: z.enum(["item", "status_effect", "weather", "language", "background"]),
      entryId: z.string().min(1),
      targetPackId: z.string().min(1),
    }),
    z.object({
      type: z.literal("create_player_prompts"),
      prompts: z.array(CreatePromptItemSchema).min(1).max(20),
    }),
    z.object({
      type: z.literal("resolve_player_prompt"),
      promptId: z.string().min(1),
    }),
    z.object({
      type: z.literal("cancel_player_prompt"),
      promptId: z.string().min(1),
    }),
    z.object({
      type: z.literal("submit_craft_proposal"),
      characterId: z.string().min(1),
      characterName: z.string().min(1).max(120),
      itemName: z.string().trim().min(1).max(120),
      category: z.enum(["weapon", "armor", "consumable", "magic_item", "gear", "quest"]),
      description: z.string().max(600).default(""),
      proposedMechanicsNote: z.string().max(400).default(""),
    }),
    z.object({
      type: z.literal("review_craft_proposal"),
      proposalId: z.string().min(1),
      decision: z.enum(["approve_direct", "require_roll", "reject"]),
      dmNote: z.string().max(400).optional(),
      itemDraft: z.unknown().optional(),
      rollConfig: z
        .object({
          ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
          skillId: z.string().optional(),
          dc: z.number().int().min(1).max(30),
          hideDc: z.boolean().optional(),
          rollMode: z.enum(["normal", "advantage", "disadvantage"]).optional(),
        })
        .optional(),
    }),
  ]),
});

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const raw = await request.json();
    const parsed = VttActionBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Acción VTT inválida." },
        { status: 400 }
      );
    }

    const { campaignId, action } = parsed.data;
    const { tablesDB, databaseId } = getAdminAppwrite();
    const campRow = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.campaigns,
      rowId: campaignId,
    })) as unknown as CampaignRow;
    const campaign = deserializeCampaign(campRow, user.id);
    const isDm = campaign.dmUserId === user.id;
    const isMember = isDm || campaign.memberUserIds.includes(user.id);

    if (!isMember) {
      return NextResponse.json({ error: "No perteneces a esta campaña." }, { status: 403 });
    }

    switch (action.type) {
      case "move_token": {
        const tokRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.tokensPublic,
          rowId: action.tokenId,
        })) as unknown as TokenPublicRow;
        if (tokRow.campaignId !== campaignId) {
          return NextResponse.json({ error: "Token ajeno a la campaña." }, { status: 403 });
        }
        if (!isDm && tokRow.entityType === "character") {
          const charId = tokRow.$id.replace(/^tok-/, "");
          try {
            const ch = (await tablesDB.getRow({
              databaseId,
              tableId: TABLE_IDS.characters,
              rowId: charId,
            })) as unknown as CharacterRow;
            if (ch.userId !== user.id) {
              return NextResponse.json({ error: "Solo puedes mover tu propio personaje." }, { status: 403 });
            }
          } catch {
            return NextResponse.json({ error: "No autorizado para mover este token." }, { status: 403 });
          }
        } else if (!isDm) {
          return NextResponse.json({ error: "Solo el DM mueve PNJs y monstruos." }, { status: 403 });
        }

        const updated = (await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.tokensPublic,
          rowId: action.tokenId,
          data: { coordX: action.coord.q, coordY: action.coord.r },
        })) as unknown as TokenPublicRow;
        return NextResponse.json({ ok: true, token: deserializeToken(updated) });
      }

      case "update_scene": {
        if (!isDm) {
          return NextResponse.json({ error: "Solo el DM puede editar la escena." }, { status: 403 });
        }
        const existingRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.scenesPublic,
          rowId: action.sceneId,
        })) as unknown as ScenePublicRow;
        const current = deserializeScene(existingRow);
        const merged = { ...current, ...action.patch };
        await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.scenesPublic,
          rowId: action.sceneId,
          data: serializeSceneData(campaignId, merged),
        });
        return NextResponse.json({ ok: true, scene: merged });
      }

      case "create_scene": {
        if (!isDm) {
          return NextResponse.json({ error: "Solo el DM puede crear escenas." }, { status: 403 });
        }
        const sceneId = ID.unique();
        const scene = buildBlankStarterScene({
          id: sceneId,
          name: action.name,
          gridType: action.gridType,
        });
        await tablesDB.createRow({
          databaseId,
          tableId: TABLE_IDS.scenesPublic,
          rowId: sceneId,
          data: serializeSceneData(campaignId, scene),
        });
        await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.campaigns,
          rowId: campaignId,
          data: { activeSceneId: sceneId },
        });
        return NextResponse.json({ ok: true, scene }, { status: 201 });
      }

      case "switch_scene": {
        if (!isDm) {
          return NextResponse.json({ error: "Solo el DM cambia de escena." }, { status: 403 });
        }
        await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.campaigns,
          rowId: campaignId,
          data: { activeSceneId: action.sceneId },
        });
        return NextResponse.json({ ok: true, activeSceneId: action.sceneId });
      }

      case "spawn_token": {
        if (!isDm) {
          return NextResponse.json({ error: "Solo el DM crea tokens." }, { status: 403 });
        }
        const tokenId = (action.tokenId ?? ID.unique()).slice(0, 36);
        const color =
          action.entityType === "monster"
            ? "#ef4444"
            : action.entityType === "npc"
              ? "#10b981"
              : "#38bdf8";
        const token: MapTokenState = {
          id: tokenId,
          sceneId: action.sceneId,
          name: action.name,
          entityType: action.entityType,
          coord: action.coord,
          sizeCells: 1,
          color,
          avatarUrl: action.avatarUrl,
          currentHp: action.maxHp,
          maxHp: action.maxHp,
          baseAc: action.armorClass,
          speedFeet: action.speedFeet ?? 30,
          senses: [{ type: "normal", rangeFeet: 120 }],
          knownLanguages: ["Común"],
          activeEffectIds: [],
          mortalityState: "alive",
          deathSaves: { successes: 0, failures: 0 },
          concentratingOn: null,
          isHostile: action.entityType === "monster",
          reachFeet: 5,
        };
        const rowData = serializeTokenData(campaignId, token);
        if (action.tokenId) {
          try {
            await tablesDB.updateRow({
              databaseId,
              tableId: TABLE_IDS.tokensPublic,
              rowId: tokenId,
              data: rowData,
            });
            return NextResponse.json({ ok: true, token });
          } catch {
            // No existía; crear nuevo
          }
        }
        await tablesDB.createRow({
          databaseId,
          tableId: TABLE_IDS.tokensPublic,
          rowId: tokenId,
          data: rowData,
        });
        if (
          action.xpReward ||
          action.lootCopper ||
          (action.lootItemIds && action.lootItemIds.length > 0)
        ) {
          await updateSceneTokenReward({
            tablesDB,
            databaseId,
            campaignId,
            sceneId: action.sceneId,
            tokenId,
            reward: {
              xpReward: action.xpReward ?? 0,
              lootCopper: action.lootCopper ?? 0,
              lootItemIds: action.lootItemIds ?? [],
            },
          }).catch(() => undefined);
        }
        return NextResponse.json({ ok: true, token }, { status: 201 });
      }

      case "update_token": {
        if (!isDm) {
          return NextResponse.json({ error: "Solo el DM edita estado de tokens." }, { status: 403 });
        }
        const patch: Record<string, unknown> = {};
        if (action.displayName !== undefined) patch.displayName = action.displayName.slice(0, 120);
        if (action.avatarUrl !== undefined) patch.avatarUrl = action.avatarUrl;
        if (action.currentHp !== undefined) patch.currentHp = action.currentHp;
        if (action.maxHp !== undefined) patch.maxHp = action.maxHp;
        if (action.armorClass !== undefined) patch.armorClass = action.armorClass;
        if (action.sceneId !== undefined) patch.sceneId = action.sceneId;
        if (action.coord !== undefined) {
          patch.coordX = Math.round(action.coord.q);
          patch.coordY = Math.round(action.coord.r);
        }
        if (action.activeEffectIds !== undefined) {
          const currentRow = (await tablesDB.getRow({
            databaseId,
            tableId: TABLE_IDS.tokensPublic,
            rowId: action.tokenId,
          })) as unknown as TokenPublicRow;
          const decoded = decodeTokenEffectsWithConcentration(
            safeJsonParse<string[]>(currentRow.activeEffectIdsJson, [])
          );
          patch.activeEffectIdsJson = JSON.stringify(
            encodeTokenEffectsWithConcentration(
              action.activeEffectIds,
              decoded.concentratingOn,
              decoded.lightRadiusFeet
            )
          );
        }
        if (action.mortalityState !== undefined) patch.mortalityState = action.mortalityState;
        const hasTokenFields = Object.keys(patch).length > 0;
        const updated = hasTokenFields
          ? ((await tablesDB.updateRow({
              databaseId,
              tableId: TABLE_IDS.tokensPublic,
              rowId: action.tokenId,
              data: patch,
            })) as unknown as TokenPublicRow)
          : ((await tablesDB.getRow({
              databaseId,
              tableId: TABLE_IDS.tokensPublic,
              rowId: action.tokenId,
            })) as unknown as TokenPublicRow);
        if (action.reward) {
          await updateSceneTokenReward({
            tablesDB,
            databaseId,
            campaignId,
            sceneId: updated.sceneId,
            tokenId: updated.$id,
            reward: action.reward,
          }).catch(() => undefined);
        }
        return NextResponse.json({ ok: true, token: deserializeToken(updated) });
      }

      case "delete_token": {
        if (!isDm) {
          return NextResponse.json({ error: "Solo el DM puede quitar tokens del mapa." }, { status: 403 });
        }
        const tokRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.tokensPublic,
          rowId: action.tokenId,
        })) as unknown as TokenPublicRow;
        if (tokRow.campaignId !== campaignId) {
          return NextResponse.json({ error: "Token ajeno a la campaña." }, { status: 403 });
        }
        await tablesDB.deleteRow({
          databaseId,
          tableId: TABLE_IDS.tokensPublic,
          rowId: action.tokenId,
        });
        return NextResponse.json({ ok: true, deletedTokenId: action.tokenId });
      }

      case "trigger_portal": {
        const srcRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.scenesPublic,
          rowId: action.sourceSceneId,
        })) as unknown as ScenePublicRow;
        const srcScene = deserializeScene(srcRow);
        const portal = (srcScene.portals ?? []).find((p) => p.id === action.portalId);
        if (!portal) {
          return NextResponse.json({ error: "Portal no encontrado en la escena origen." }, { status: 404 });
        }

        const movedTokens: MapTokenState[] = [];
        if (action.moveAllParty) {
          if (!isDm) {
            return NextResponse.json({ error: "Solo el DM puede mover a todo el grupo." }, { status: 403 });
          }
          const tokRes = await tablesDB.listRows({
            databaseId,
            tableId: TABLE_IDS.tokensPublic,
            queries: [
              Query.equal("campaignId", [campaignId]),
              Query.equal("sceneId", [action.sourceSceneId]),
              Query.equal("entityType", ["character"]),
              Query.limit(50),
            ],
          });
          const offsets = [
            { dq: 0, dr: 0 },
            { dq: 1, dr: 0 },
            { dq: -1, dr: 0 },
            { dq: 0, dr: 1 },
            { dq: 0, dr: -1 },
            { dq: 1, dr: -1 },
          ];
          const partyRows = tokRes.rows as unknown as TokenPublicRow[];
          for (let i = 0; i < partyRows.length; i++) {
            const row = partyRows[i]!;
            const off = offsets[i % offsets.length] ?? { dq: 0, dr: 0 };
            const updated = (await tablesDB.updateRow({
              databaseId,
              tableId: TABLE_IDS.tokensPublic,
              rowId: row.$id,
              data: {
                sceneId: portal.targetSceneId,
                coordX: portal.targetCoord.q + off.dq,
                coordY: portal.targetCoord.r + off.dr,
              },
            })) as unknown as TokenPublicRow;
            movedTokens.push(deserializeToken(updated));
          }
          await tablesDB.updateRow({
            databaseId,
            tableId: TABLE_IDS.campaigns,
            rowId: campaignId,
            data: { activeSceneId: portal.targetSceneId },
          });
        } else if (action.tokenId) {
          const tokRow = (await tablesDB.getRow({
            databaseId,
            tableId: TABLE_IDS.tokensPublic,
            rowId: action.tokenId,
          })) as unknown as TokenPublicRow;
          if (tokRow.campaignId !== campaignId) {
            return NextResponse.json({ error: "Token ajeno a la campaña." }, { status: 403 });
          }
          if (!isDm) {
            const charId = tokRow.$id.replace(/^tok-/, "");
            try {
              const ch = (await tablesDB.getRow({
                databaseId,
                tableId: TABLE_IDS.characters,
                rowId: charId,
              })) as unknown as CharacterRow;
              if (ch.userId !== user.id) {
                return NextResponse.json({ error: "No puedes mover este token." }, { status: 403 });
              }
            } catch {
              return NextResponse.json({ error: "No autorizado para usar este portal." }, { status: 403 });
            }
          }
          const updated = (await tablesDB.updateRow({
            databaseId,
            tableId: TABLE_IDS.tokensPublic,
            rowId: action.tokenId,
            data: {
              sceneId: portal.targetSceneId,
              coordX: portal.targetCoord.q,
              coordY: portal.targetCoord.r,
            },
          })) as unknown as TokenPublicRow;
          movedTokens.push(deserializeToken(updated));
          if (isDm && action.switchScene) {
            await tablesDB.updateRow({
              databaseId,
              tableId: TABLE_IDS.campaigns,
              rowId: campaignId,
              data: { activeSceneId: portal.targetSceneId },
            });
          }
        }

        return NextResponse.json({
          ok: true,
          targetSceneId: portal.targetSceneId,
          targetCoord: portal.targetCoord,
          movedTokens,
        });
      }

      case "sync_combat": {
        const existingRes = await tablesDB.listRows({
          databaseId,
          tableId: TABLE_IDS.combatStates,
          queries: [Query.equal("campaignId", [campaignId]), Query.limit(1)],
        });
        const existingRow = existingRes.rows[0] as unknown as {
          $id: string;
          inCombat?: boolean;
          round?: number;
          activeTurnIndex?: number;
          turnOrderJson?: string;
          turnEconomyJson?: string;
        } | undefined;

        const prevEnvelope = (() => {
          try {
            const parsed = existingRow?.turnEconomyJson
              ? (JSON.parse(existingRow.turnEconomyJson) as Record<string, unknown>)
              : null;
            if (parsed && ("economy" in parsed || "movementPaused" in parsed || "showEnemyAc" in parsed)) {
              return parsed;
            }
            return { economy: parsed, movementPaused: false, showEnemyAc: false };
          } catch {
            return { economy: null, movementPaused: false, showEnemyAc: false };
          }
        })();

        // Jugador solo puede actualizar turnEconomy de su turno activo
        if (!isDm) {
          if (!existingRow?.inCombat) {
            return NextResponse.json({ error: "Solo el DM puede iniciar o pausar el combate." }, { status: 403 });
          }
          const envelope = JSON.stringify({
            ...prevEnvelope,
            economy: action.turnEconomy,
            movementPaused: Boolean(prevEnvelope.movementPaused),
            showEnemyAc: Boolean(prevEnvelope.showEnemyAc),
            allowAutoLevelUp:
              typeof prevEnvelope.allowAutoLevelUp === "boolean"
                ? prevEnvelope.allowAutoLevelUp
                : true,
          });
          await tablesDB.updateRow({
            databaseId,
            tableId: TABLE_IDS.combatStates,
            rowId: existingRow.$id,
            data: { turnEconomyJson: envelope },
          });
          return NextResponse.json({ ok: true });
        }

        const data = {
          campaignId,
          inCombat: action.inCombat,
          round: action.round,
          activeTurnIndex: action.activeTurnIndex,
          turnOrderJson: JSON.stringify(action.initiativeOrder),
          turnEconomyJson: JSON.stringify({
            economy: action.turnEconomy,
            movementPaused: action.movementPaused ?? Boolean(prevEnvelope.movementPaused),
            showEnemyAc: action.showEnemyAc ?? Boolean(prevEnvelope.showEnemyAc),
            allowAutoLevelUp:
              action.allowAutoLevelUp ??
              (typeof prevEnvelope.allowAutoLevelUp === "boolean"
                ? prevEnvelope.allowAutoLevelUp
                : true),
            combatPhase: action.combatPhase ?? (prevEnvelope.combatPhase as string | undefined) ?? (action.inCombat ? "active" : "idle"),
            initiativeParticipants: action.initiativeParticipants ?? (prevEnvelope.initiativeParticipants as unknown[] | undefined) ?? [],
            groupMonstersInitiative: action.groupMonstersInitiative ?? (prevEnvelope.groupMonstersInitiative as boolean | undefined) ?? true,
            autoCombatOnSight: action.autoCombatOnSight ?? Boolean(prevEnvelope.autoCombatOnSight),
          }),
        };

        if (existingRow) {
          await tablesDB.updateRow({
            databaseId,
            tableId: TABLE_IDS.combatStates,
            rowId: existingRow.$id,
            data,
          });
        } else {
          await tablesDB.createRow({
            databaseId,
            tableId: TABLE_IDS.combatStates,
            rowId: ID.unique(),
            data,
          });
        }
        return NextResponse.json({ ok: true });
      }

      case "submit_initiative": {
        const existingRes = await tablesDB.listRows({
          databaseId,
          tableId: TABLE_IDS.combatStates,
          queries: [Query.equal("campaignId", [campaignId]), Query.limit(1)],
        });
        const existingRow = existingRes.rows[0] as unknown as {
          $id: string;
          turnEconomyJson?: string;
        } | undefined;
        if (!existingRow) {
          return NextResponse.json({ error: "No hay fase de iniciativa activa." }, { status: 400 });
        }
        const env = (() => {
          try {
            return (existingRow.turnEconomyJson ? JSON.parse(existingRow.turnEconomyJson) : {}) as Record<string, unknown>;
          } catch {
            return {} as Record<string, unknown>;
          }
        })();
        if (env.combatPhase !== "rolling_initiative") {
          return NextResponse.json({ error: "La iniciativa ya finalizó." }, { status: 400 });
        }
        const list = Array.isArray(env.initiativeParticipants)
          ? (env.initiativeParticipants as Array<Record<string, unknown>>)
          : [];
        const targetIdx = list.findIndex((p) => p.tokenId === action.tokenId);
        if (targetIdx < 0) {
          return NextResponse.json({ error: "Participante no encontrado." }, { status: 404 });
        }
        const participant = list[targetIdx]!;
        if (!isDm && participant.ownerUserId !== user.id) {
          return NextResponse.json({ error: "Solo puedes tirar iniciativa por tu personaje." }, { status: 403 });
        }
        const nextList = list.map((p, idx) =>
          idx === targetIdx
            ? { ...p, rollNatural: action.rollNatural, total: action.total }
            : p
        );
        await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.combatStates,
          rowId: existingRow.$id,
          data: {
            turnEconomyJson: JSON.stringify({
              ...env,
              initiativeParticipants: nextList,
            }),
          },
        });
        return NextResponse.json({ ok: true, initiativeParticipants: nextList });
      }

      case "end_turn": {
        const existingRes = await tablesDB.listRows({
          databaseId,
          tableId: TABLE_IDS.combatStates,
          queries: [Query.equal("campaignId", [campaignId]), Query.limit(1)],
        });
        const existingRow = existingRes.rows[0] as unknown as {
          $id: string;
          inCombat?: boolean;
          round?: number;
          activeTurnIndex?: number;
          turnOrderJson?: string;
          turnEconomyJson?: string;
        } | undefined;
        if (!existingRow?.inCombat) {
          return NextResponse.json({ error: "No hay combate activo." }, { status: 400 });
        }
        const order = (() => {
          try {
            return existingRow.turnOrderJson
              ? (JSON.parse(existingRow.turnOrderJson) as Array<{ tokenId: string; name: string; initiative: number; isHostile: boolean }>)
              : [];
          } catch {
            return [];
          }
        })();
        if (order.length === 0) {
          return NextResponse.json({ error: "Orden de iniciativa vacío." }, { status: 400 });
        }
        const currentIdx = existingRow.activeTurnIndex ?? 0;
        const currentEntry = order[currentIdx];
        if (!isDm) {
          if (!currentEntry) {
            return NextResponse.json({ error: "No es tu turno." }, { status: 403 });
          }
          const charId = currentEntry.tokenId.replace(/^tok-/, "");
          try {
            const ch = (await tablesDB.getRow({
              databaseId,
              tableId: TABLE_IDS.characters,
              rowId: charId,
            })) as unknown as CharacterRow;
            if (ch.userId !== user.id) {
              return NextResponse.json({ error: "Solo puedes terminar tu propio turno." }, { status: 403 });
            }
          } catch {
            return NextResponse.json({ error: "Solo puedes terminar tu propio turno." }, { status: 403 });
          }
        }

        const tokRes = await tablesDB.listRows({
          databaseId,
          tableId: TABLE_IDS.tokensPublic,
          queries: [Query.equal("campaignId", [campaignId]), Query.limit(100)],
        });
        const tokenMap = new Map(
          (tokRes.rows as unknown as TokenPublicRow[]).map((t) => [t.$id, t])
        );
        let nextIdx = currentIdx;
        let nextRound = existingRow.round ?? 1;
        for (let i = 0; i < order.length; i++) {
          nextIdx += 1;
          if (nextIdx >= order.length) {
            nextIdx = 0;
            nextRound += 1;
          }
          const cand = order[nextIdx]!;
          const tok = tokenMap.get(cand.tokenId);
          const isDead =
            tok?.mortalityState === "dead" ||
            tok?.mortalityState === "permadead" ||
            (tok?.entityType === "monster" && tok.currentHp <= 0);
          if (!isDead) break;
        }
        const nextEntry = order[nextIdx]!;

        const prevEnv = (() => {
          try {
            return existingRow.turnEconomyJson
              ? (JSON.parse(existingRow.turnEconomyJson) as Record<string, unknown>)
              : {};
          } catch {
            return {} as Record<string, unknown>;
          }
        })();

        await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.combatStates,
          rowId: existingRow.$id,
          data: {
            round: nextRound,
            activeTurnIndex: nextIdx,
            turnEconomyJson: JSON.stringify({
              ...prevEnv,
              combatPhase: "active",
              economy: createTurnEconomy(nextEntry.tokenId, nextRound, 30),
            }),
          },
        });
        return NextResponse.json({
          ok: true,
          round: nextRound,
          activeTurnIndex: nextIdx,
          nextTokenId: nextEntry.tokenId,
        });
      }

      case "apply_combat_damage": {
        const tokRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.tokensPublic,
          rowId: action.targetTokenId,
        })) as unknown as TokenPublicRow;
        if (tokRow.campaignId !== campaignId) {
          return NextResponse.json({ error: "Token ajeno a la campaña." }, { status: 403 });
        }
        const updated = (await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.tokensPublic,
          rowId: action.targetTokenId,
          data: {
            currentHp: Math.max(0, Math.round(action.currentHp)),
            mortalityState: action.mortalityState,
          },
        })) as unknown as TokenPublicRow;
        return NextResponse.json({ ok: true, token: deserializeToken(updated) });
      }

      case "cleanup_corpses": {
        if (!isDm) {
          return NextResponse.json({ error: "Solo el DM puede limpiar cadáveres." }, { status: 403 });
        }
        const removedTokenIds = await removeDeadMonstersInScene({
          tablesDB,
          databaseId,
          campaignId,
          sceneId: action.sceneId,
        });
        return NextResponse.json({ ok: true, removedTokenIds });
      }

      case "finish_combat_rewards": {
        return handleFinishCombatRewards({
          tablesDB,
          databaseId,
          campaign,
          isDm,
          action,
        });
      }

      case "transfer_resources": {
        return handleTransferResources({
          tablesDB,
          databaseId,
          campaign,
          userId: user.id,
          isDm,
          action,
        });
      }

      case "grant_milestone_level": {
        return handleGrantMilestoneLevel({
          tablesDB,
          databaseId,
          campaign,
          isDm,
          action,
        });
      }

      case "set_concentration": {
        const tokRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.tokensPublic,
          rowId: action.tokenId,
        })) as unknown as TokenPublicRow;
        if (tokRow.campaignId !== campaignId) {
          return NextResponse.json({ error: "Token ajeno a la campaña." }, { status: 403 });
        }
        if (!isDm) {
          if (tokRow.entityType !== "character") {
            return NextResponse.json({ error: "Solo el DM edita concentración de PNJs/monstruos." }, { status: 403 });
          }
          const charId = tokRow.$id.replace(/^tok-/, "");
          try {
            const ch = (await tablesDB.getRow({
              databaseId,
              tableId: TABLE_IDS.characters,
              rowId: charId,
            })) as unknown as CharacterRow;
            if (ch.userId !== user.id) {
              return NextResponse.json({ error: "Solo puedes editar tu propio personaje." }, { status: 403 });
            }
          } catch {
            return NextResponse.json({ error: "No autorizado." }, { status: 403 });
          }
        }
        const decoded = decodeTokenEffectsWithConcentration(
          safeJsonParse<string[]>(tokRow.activeEffectIdsJson, [])
        );
        const updated = (await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.tokensPublic,
          rowId: action.tokenId,
          data: {
            activeEffectIdsJson: JSON.stringify(
              encodeTokenEffectsWithConcentration(
                decoded.activeEffectIds,
                action.spellName,
                decoded.lightRadiusFeet
              )
            ),
          },
        })) as unknown as TokenPublicRow;
        return NextResponse.json({ ok: true, token: deserializeToken(updated) });
      }

      case "set_token_light": {
        const tokRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.tokensPublic,
          rowId: action.tokenId,
        })) as unknown as TokenPublicRow;
        if (tokRow.campaignId !== campaignId) {
          return NextResponse.json({ error: "Token ajeno a la campaña." }, { status: 403 });
        }
        if (!isDm) {
          if (tokRow.entityType !== "character") {
            return NextResponse.json({ error: "Solo el DM edita luces de PNJs/monstruos." }, { status: 403 });
          }
          const charId = tokRow.$id.replace(/^tok-/, "");
          try {
            const ch = (await tablesDB.getRow({
              databaseId,
              tableId: TABLE_IDS.characters,
              rowId: charId,
            })) as unknown as CharacterRow;
            if (ch.userId !== user.id) {
              return NextResponse.json({ error: "Solo puedes editar la luz de tu propio personaje." }, { status: 403 });
            }
          } catch {
            return NextResponse.json({ error: "No autorizado." }, { status: 403 });
          }
        }
        const decoded = decodeTokenEffectsWithConcentration(
          safeJsonParse<string[]>(tokRow.activeEffectIdsJson, [])
        );
        const updated = (await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.tokensPublic,
          rowId: action.tokenId,
          data: {
            activeEffectIdsJson: JSON.stringify(
              encodeTokenEffectsWithConcentration(
                decoded.activeEffectIds,
                decoded.concentratingOn,
                action.lightRadiusFeet
              )
            ),
          },
        })) as unknown as TokenPublicRow;
        return NextResponse.json({ ok: true, token: deserializeToken(updated) });
      }

      case "set_identity_visibility": {
        if (!isDm) {
          return NextResponse.json({ error: "Solo el DM puede revelar identidades." }, { status: 403 });
        }
        const idRes = await tablesDB.listRows({
          databaseId,
          tableId: TABLE_IDS.entityIdentities,
          queries: [
            Query.equal("campaignId", [campaignId]),
            Query.equal("entityId", [action.entityId]),
            Query.limit(1),
          ],
        });
        const idRow = idRes.rows[0] as unknown as {
          $id: string;
          entityId: string;
          publicProfileJson: string;
          trueProfileJson: string;
          revealedToUserIdsJson: string;
        } | undefined;
        if (!idRow) {
          return NextResponse.json({ error: "Identidad no encontrada." }, { status: 404 });
        }
        const rev = safeJsonParse<{ revealedToAll?: boolean; revealedToUserIds?: string[] }>(
          idRow.revealedToUserIdsJson,
          {}
        );
        const currentRecord: ActorIdentityRecord = {
          entityId: idRow.entityId,
          campaignId,
          publicProfile: safeJsonParse(idRow.publicProfileJson, {
            displayName: "Desconocido",
            title: "Desconocido",
            disposition: "mysterious",
          }),
          trueProfile: safeJsonParse(idRow.trueProfileJson, {
            trueName: "Desconocido",
            role: "PNJ",
            disposition: "neutral",
            secretNotes: "",
          }),
          revealedToAll: Boolean(rev.revealedToAll),
          revealedToUserIds: rev.revealedToUserIds ?? [],
        };

        let nextRecord: ActorIdentityRecord = currentRecord;
        if (action.mode === "all") {
          nextRecord = revealIdentityToAll(currentRecord);
        } else if (action.mode === "hide") {
          nextRecord = hideIdentity(currentRecord);
        } else if (action.targetUserId) {
          nextRecord = revealIdentityToPlayer(currentRecord, action.targetUserId);
        }

        await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.entityIdentities,
          rowId: idRow.$id,
          data: {
            revealedToUserIdsJson: JSON.stringify({
              revealedToAll: nextRecord.revealedToAll,
              revealedToUserIds: nextRecord.revealedToUserIds,
            }),
          },
        });

        const recipients = Array.from(new Set([campaign.dmUserId, ...campaign.memberUserIds]));
        await Promise.all(
          recipients.map((targetUserId) => {
            const isTargetDm = targetUserId === campaign.dmUserId;
            const proj = projectActorIdentityForViewer({
              record: nextRecord,
              viewerRole: isTargetDm ? "dm" : "player",
              viewerUserId: targetUserId,
            });
            const projectedRecord: ActorIdentityRecord = isTargetDm
              ? nextRecord
              : {
                  entityId: nextRecord.entityId,
                  campaignId,
                  publicProfile: nextRecord.publicProfile,
                  trueProfile: proj.isIdentityRevealed
                    ? {
                        trueName: proj.displayName,
                        role: proj.roleLabel,
                        faction: proj.faction,
                        disposition: proj.disposition,
                        secretNotes: "",
                      }
                    : { trueName: "", role: "", disposition: "neutral", secretNotes: "" },
                  revealedToAll: nextRecord.revealedToAll,
                  revealedToUserIds: proj.isIdentityRevealed ? [targetUserId] : [],
                };
            const pkRowId =
              `pk-${nextRecord.entityId}-${targetUserId}`
                .replace(/[^a-zA-Z0-9._-]+/g, "-")
                .slice(0, 36)
                .replace(/^-+|-+$/g, "") || ID.unique();
            return tablesDB.upsertRow({
              databaseId,
              tableId: TABLE_IDS.playerKnowledge,
              rowId: pkRowId,
              data: {
                campaignId,
                targetUserId,
                subjectType: "identity",
                subjectId: nextRecord.entityId,
                revealedJson: JSON.stringify(projectedRecord),
              },
              permissions: [Permission.read(Role.user(targetUserId))],
            });
          })
        );
        return NextResponse.json({ ok: true, identity: nextRecord });
      }

      case "record_character_fall": {
        const charRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.characters,
          rowId: action.characterId,
        })) as unknown as CharacterRow;
        if (!isDm && charRow.userId !== user.id) {
          return NextResponse.json({ error: "No autorizado para registrar la caída de este personaje." }, { status: 403 });
        }
        const sheet = deserializeCharacter(charRow);
        const spawnCorpse = action.policy === "permadeath" || action.policy === "gritty";
        const nextMortality = action.policy === "permadeath" ? "permadead" : "dead";
        const sheetLocked = action.policy === "permadeath";

        const memorialEntry =
          action.policy !== "standard"
            ? createMemorialEntry({
                sheet,
                campaignId,
                causeOfDeath: action.causeOfDeath,
                sessionNumber: action.sessionNumber ?? 1,
                policy: action.policy,
              })
            : null;
        const corpseChest = spawnCorpse
          ? createLootableCorpseChest({
              sheet,
              campaignId,
              sceneId: action.sceneId,
            })
          : null;
        const hasLoot = Boolean(
          corpseChest && (corpseChest.copper > 0 || corpseChest.items.length > 0)
        );

        const updatedSheet = {
          ...sheet,
          currentHp: 0,
          mortalityState: nextMortality as typeof sheet.mortalityState,
          sheetLocked,
          wallet: hasLoot ? { ...EMPTY_WALLET } : sheet.wallet,
          inventory: hasLoot ? [] : sheet.inventory,
        };

        await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.characters,
          rowId: action.characterId,
          data: {
            mortalityState: nextMortality,
            sheetLocked,
            sheetJson: JSON.stringify(updatedSheet),
          },
        });

        const tokId = `tok-${action.characterId}`.slice(0, 36);
        await tablesDB
          .updateRow({
            databaseId,
            tableId: TABLE_IDS.tokensPublic,
            rowId: tokId,
            data: { currentHp: 0, mortalityState: nextMortality },
          })
          .catch(() => undefined);

        if (memorialEntry) {
          await tablesDB.createRow({
            databaseId,
            tableId: TABLE_IDS.memorialHall,
            rowId: ID.unique(),
            data: {
              campaignId,
              characterId: sheet.id,
              characterName: sheet.name.slice(0, 120),
              causeOfDeath: memorialEntry.causeOfDeath,
              sessionNumber: memorialEntry.sessionNumber,
              statsJson: JSON.stringify({
                race: sheet.race,
                characterClass: sheet.characterClass,
                level: sheet.level,
                policy: action.policy,
                diedAt: memorialEntry.diedAt,
              }),
            },
          });
        }

        if (corpseChest && hasLoot) {
          const chestRowId =
            corpseChest.id.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 36).replace(/^-+|-+$/g, "") ||
            ID.unique();
          await tablesDB.createRow({
            databaseId,
            tableId: TABLE_IDS.chestsPublic,
            rowId: chestRowId,
            data: {
              campaignId,
              sceneId: corpseChest.sceneId,
              title: corpseChest.title.slice(0, 120),
              isLocked: false,
              isOpened: true,
              lootJson: JSON.stringify({
                copper: corpseChest.copper,
                items: corpseChest.items,
              }),
            },
          });
          corpseChest.id = chestRowId;
        }

        return NextResponse.json({
          ok: true,
          sheet: updatedSheet,
          memorialEntry,
          corpseChest: hasLoot ? corpseChest : null,
        });
      }

      case "send_message": {
        const [{ languages }, charsRes] = await Promise.all([
          loadCampaignHomebrewRegistries({
            tablesDB,
            databaseId,
            enabledPackIds: campaign.enabledPackIds,
          }),
          tablesDB.listRows({
            databaseId,
            tableId: TABLE_IDS.characters,
            queries: [Query.equal("campaignId", [campaignId]), Query.limit(100)],
          }),
        ]);
        const chars = (charsRes.rows as unknown as CharacterRow[]).map(
          deserializeCharacter
        );
        const langMap = new Map<string, string[]>();
        for (const ch of chars) {
          const prev = langMap.get(ch.userId) ?? [];
          langMap.set(ch.userId, Array.from(new Set([...prev, ...ch.knownLanguages])));
        }

        // Validación server-side estricta: el jugador solo habla idiomas que su personaje domina
        if (!isDm && action.language) {
          const senderLangs = langMap.get(user.id) ?? ["Común"];
          if (!canSpeakerUseLanguage({ language: action.language, knownLanguages: senderLangs, isDm: false })) {
            return NextResponse.json(
              { error: `Tu personaje no domina el idioma ${action.language}.` },
              { status: 403 }
            );
          }
        }

        const recipients = Array.from(
          new Set([campaign.dmUserId, ...campaign.memberUserIds])
        );
        await Promise.all(
          recipients.map((targetUserId) => {
            const recipientRole = targetUserId === campaign.dmUserId ? "dm" : "player";
            const projected = projectMessageForRecipient({
              rawText: action.rawText,
              language: action.language,
              recipientRole,
              recipientKnownLanguages: langMap.get(targetUserId) ?? ["Común"],
              registry: languages,
            });
            return tablesDB.createRow({
              databaseId,
              tableId: TABLE_IDS.playerMessages,
              rowId: ID.unique(),
              data: {
                campaignId,
                targetUserId,
                channel: action.channel,
                senderDisplayName: action.senderName.slice(0, 120),
                language: action.language ?? null,
                renderedText: projected.renderedText,
                understands: projected.understands,
                knowsScript: projected.knowsScript,
              },
              permissions: [Permission.read(Role.user(targetUserId))],
            });
          })
        );
        return NextResponse.json({ ok: true });
      }

      case "upsert_session_pack_entry":
        return handleUpsertSessionPackEntry({
          tablesDB,
          databaseId,
          campaign,
          userId: user.id,
          userName: user.name,
          entry: action.entry,
          deliverToCharacterId: action.deliverToCharacterId,
        });

      case "promote_session_entry":
        return handlePromoteSessionEntry({
          tablesDB,
          databaseId,
          campaign,
          userId: user.id,
          entryKind: action.entryKind,
          entryId: action.entryId,
          targetPackId: action.targetPackId,
        });

      case "create_player_prompts":
        return handleCreatePlayerPrompts({
          tablesDB,
          databaseId,
          campaign,
          userId: user.id,
          isDm,
          prompts: action.prompts,
        });

      case "resolve_player_prompt":
        return handleResolvePlayerPrompt({
          tablesDB,
          databaseId,
          campaign,
          userId: user.id,
          userName: user.name,
          isDm,
          promptId: action.promptId,
        });

      case "cancel_player_prompt":
        return handleCancelPlayerPrompt({
          tablesDB,
          databaseId,
          campaign,
          isDm,
          promptId: action.promptId,
        });

      case "submit_craft_proposal":
        return handleSubmitCraftProposal({
          tablesDB,
          databaseId,
          campaign,
          userId: user.id,
          characterId: action.characterId,
          characterName: action.characterName,
          itemName: action.itemName,
          category: action.category,
          description: action.description,
          proposedMechanicsNote: action.proposedMechanicsNote,
        });

      case "review_craft_proposal":
        return handleReviewCraftProposal({
          tablesDB,
          databaseId,
          campaign,
          dmUserId: user.id,
          dmName: user.name,
          isDm,
          proposalId: action.proposalId,
          decision: action.decision,
          dmNote: action.dmNote,
          itemDraft: action.itemDraft,
          rollConfig: action.rollConfig,
        });
    }
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error ejecutando acción VTT." },
      { status: 500 }
    );
  }
}
