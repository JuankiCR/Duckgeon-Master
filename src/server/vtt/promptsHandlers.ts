import { NextResponse } from "next/server";
import { ID, Permission, Query, Role } from "node-appwrite";
import { z } from "zod";
import {
  computePromptRollBonus,
  createLootableCorpseChest,
  createMemorialEntry,
  deriveEffectiveCharacterStats,
  EMPTY_WALLET,
  evaluatePromptResolution,
  PlayerPromptKindSchema,
  PlayerPromptPayloadSchema,
  projectPromptForViewer,
  type CharacterSheet,
  type PlayerPromptKind,
  type PlayerPromptPayload,
  type PlayerPromptRecord,
} from "@engine";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import type { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import {
  decodeTokenEffectsWithConcentration,
  deserializeCharacter,
  encodeTokenEffectsWithConcentration,
  safeJsonParse,
  type CampaignSummary,
  type CharacterRow,
  type TokenPublicRow,
} from "@/server/campaigns/serializers";
import { loadCampaignHomebrewRegistries } from "@/server/workshop/loadCampaignHomebrew";
import { postCampaignChatMessage } from "./rewardsHandlers";
import { upsertSessionPackEntryCore } from "./sessionPackHandlers";

type AdminDb = ReturnType<typeof getAdminAppwrite>["tablesDB"];

export interface PlayerPromptRow {
  $id: string;
  campaignId: string;
  targetUserId: string;
  promptType: string;
  status: string;
  payloadJson: string;
  $createdAt?: string;
}

const AUTO_TRIGGER_KINDS = new Set<PlayerPromptKind>([
  "trap_save",
  "death_save",
  "concentration_save",
  "effect_trigger_save",
  "aoe_save",
]);

function secretDcNoteId(promptId: string): string {
  return `pdc-${promptId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32)}`;
}

export function deserializePromptRow(row: PlayerPromptRow): PlayerPromptRecord | null {
  const kindRes = PlayerPromptKindSchema.safeParse(row.promptType);
  if (!kindRes.success) return null;
  const rawPayload = safeJsonParse<unknown>(row.payloadJson, {});
  const payloadRes = PlayerPromptPayloadSchema.safeParse(rawPayload);
  if (!payloadRes.success) return null;
  const status =
    row.status === "resolved" || row.status === "cancelled" ? row.status : "pending";
  return {
    id: row.$id,
    campaignId: row.campaignId,
    targetUserId: row.targetUserId,
    promptType: kindRes.data,
    status,
    payload: payloadRes.data,
    createdAt: row.$createdAt,
  };
}

export const CreatePromptItemSchema = z.object({
  targetUserId: z.string().min(1),
  promptType: PlayerPromptKindSchema,
  payload: PlayerPromptPayloadSchema,
});

export async function createSinglePlayerPromptCore(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  targetUserId: string;
  promptType: PlayerPromptKind;
  payload: PlayerPromptPayload;
}): Promise<PlayerPromptRecord> {
  const { tablesDB, databaseId, campaign, targetUserId, promptType, payload } = params;

  // Deduplicación rápida de prompts pendientes idénticos
  const pendingRes = await tablesDB.listRows({
    databaseId,
    tableId: TABLE_IDS.playerPrompts,
    queries: [
      Query.equal("campaignId", [campaign.id]),
      Query.equal("targetUserId", [targetUserId]),
      Query.equal("promptType", [promptType]),
      Query.equal("status", ["pending"]),
      Query.limit(20),
    ],
  });
  for (const r of pendingRes.rows as unknown as PlayerPromptRow[]) {
    const existing = deserializePromptRow(r);
    if (
      existing &&
      existing.payload.targetTokenId === payload.targetTokenId &&
      existing.payload.title === payload.title
    ) {
      return existing;
    }
  }

  const promptId = ID.unique();
  const hideDc = Boolean(payload.hideDc && payload.dc !== undefined);
  const publicPayload: PlayerPromptPayload = hideDc
    ? { ...payload, dc: undefined, hideDc: true }
    : payload;

  if (hideDc && payload.dc !== undefined) {
    await tablesDB.upsertRow({
      databaseId,
      tableId: TABLE_IDS.dmNotes,
      rowId: secretDcNoteId(promptId),
      data: {
        campaignId: campaign.id,
        title: `CD oculta · ${payload.title}`.slice(0, 160),
        content: JSON.stringify({ dc: payload.dc }),
      },
      permissions: [
        Permission.read(Role.user(campaign.dmUserId)),
        Permission.update(Role.user(campaign.dmUserId)),
        Permission.delete(Role.user(campaign.dmUserId)),
      ],
    });
  }

  const readerIds = Array.from(new Set([targetUserId, campaign.dmUserId]));
  await tablesDB.createRow({
    databaseId,
    tableId: TABLE_IDS.playerPrompts,
    rowId: promptId,
    data: {
      campaignId: campaign.id,
      targetUserId,
      promptType,
      status: "pending",
      payloadJson: JSON.stringify(publicPayload),
    },
    permissions: readerIds.map((uid) => Permission.read(Role.user(uid))),
  });

  return {
    id: promptId,
    campaignId: campaign.id,
    targetUserId,
    promptType,
    status: "pending",
    payload: publicPayload,
    createdAt: new Date().toISOString(),
  };
}

export async function handleCreatePlayerPrompts(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  userId: string;
  isDm: boolean;
  prompts: Array<z.infer<typeof CreatePromptItemSchema>>;
}) {
  const { tablesDB, databaseId, campaign, isDm, prompts } = params;

  if (!isDm && prompts.some((p) => !AUTO_TRIGGER_KINDS.has(p.promptType))) {
    return NextResponse.json(
      { error: "Solo el DM puede enviar solicitudes de tirada manuales." },
      { status: 403 }
    );
  }

  const created: PlayerPromptRecord[] = [];
  for (const item of prompts) {
    const rec = await createSinglePlayerPromptCore({
      tablesDB,
      databaseId,
      campaign,
      targetUserId: item.targetUserId,
      promptType: item.promptType,
      payload: item.payload,
    });
    created.push(projectPromptForViewer(rec, isDm ? "dm" : "player"));
  }

  return NextResponse.json({ ok: true, prompts: created });
}

export async function handleResolvePlayerPrompt(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  userId: string;
  userName: string;
  isDm: boolean;
  promptId: string;
}) {
  const { tablesDB, databaseId, campaign, userId, userName, isDm, promptId } = params;

  let row: PlayerPromptRow;
  try {
    row = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.playerPrompts,
      rowId: promptId,
    })) as unknown as PlayerPromptRow;
  } catch {
    return NextResponse.json({ error: "Solicitud no encontrada." }, { status: 404 });
  }

  if (row.campaignId !== campaign.id) {
    return NextResponse.json({ error: "Solicitud fuera de campaña." }, { status: 403 });
  }
  if (!isDm && row.targetUserId !== userId) {
    return NextResponse.json(
      { error: "Solo el jugador destinatario o el DM puede resolver esta tirada." },
      { status: 403 }
    );
  }
  if (row.status !== "pending") {
    return NextResponse.json({ error: "Esta tirada ya fue resuelta." }, { status: 409 });
  }

  const prompt = deserializePromptRow(row);
  if (!prompt) {
    return NextResponse.json({ error: "Payload de tirada inválido." }, { status: 400 });
  }

  // Leer CD oculta si vive en dm_notes
  let effectiveDc = prompt.payload.dc;
  const noteId = secretDcNoteId(prompt.id);
  if (prompt.payload.hideDc && effectiveDc === undefined) {
    try {
      const note = (await tablesDB.getRow({
        databaseId,
        tableId: TABLE_IDS.dmNotes,
        rowId: noteId,
      })) as unknown as { content?: string };
      const parsedNote = safeJsonParse<{ dc?: number }>(note.content, {});
      if (typeof parsedNote.dc === "number") effectiveDc = parsedNote.dc;
    } catch {
      effectiveDc = undefined;
    }
  }

  const registries = await loadCampaignHomebrewRegistries({
    tablesDB,
    databaseId,
    enabledPackIds: campaign.enabledPackIds,
    campaignId: campaign.id,
  });

  // Cargar ficha y token si están disponibles
  let sheet: CharacterSheet | null = null;
  if (prompt.payload.targetCharacterId) {
    try {
      const chRow = (await tablesDB.getRow({
        databaseId,
        tableId: TABLE_IDS.characters,
        rowId: prompt.payload.targetCharacterId,
      })) as unknown as CharacterRow;
      sheet = deserializeCharacter(chRow);
    } catch {
      sheet = null;
    }
  }

  let tokenRow: TokenPublicRow | null = null;
  if (prompt.payload.targetTokenId) {
    try {
      tokenRow = (await tablesDB.getRow({
        databaseId,
        tableId: TABLE_IDS.tokensPublic,
        rowId: prompt.payload.targetTokenId,
      })) as unknown as TokenPublicRow;
    } catch {
      tokenRow = null;
    }
  }

  const derived = sheet
    ? deriveEffectiveCharacterStats(
        sheet,
        registries.items,
        registries.engine,
        { lighting: "bright" },
        registries.backgrounds
      )
    : undefined;

  const bonusInfo = computePromptRollBonus({
    kind: prompt.promptType,
    abilities: sheet?.abilities,
    level: sheet?.level,
    skillProficiencies: sheet?.skillProficiencies,
    evaluatedModifiers: derived?.evaluatedModifiers,
    ability: prompt.payload.ability,
    skillId: prompt.payload.skillId,
    againstCondition: prompt.payload.againstCondition,
  });

  const decodedTok = tokenRow
    ? decodeTokenEffectsWithConcentration(
        safeJsonParse<string[]>(tokenRow.activeEffectIdsJson, [])
      )
    : { activeEffectIds: [] as string[], concentratingOn: null as string | null, lightRadiusFeet: 0 };

  const defenderEffects = decodedTok.activeEffectIds
    .map((id) => registries.engine.statusEffects.get(id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));

  const outcome = evaluatePromptResolution({
    prompt,
    effectiveDc,
    bonus: bonusInfo.bonus,
    currentHp: tokenRow?.currentHp ?? sheet?.currentHp ?? 10,
    maxHp: tokenRow?.maxHp ?? sheet?.maxHp ?? 10,
    tempHp: sheet?.tempHp ?? 0,
    mortalityState: (tokenRow?.mortalityState ?? sheet?.mortalityState ?? "alive") as CharacterSheet["mortalityState"],
    deathSaves: sheet?.deathSaves ?? { successes: 0, failures: 0 },
    policy: campaign.mortalityPolicy,
    defenderEffects,
    resolvedByDm: isDm && row.targetUserId !== userId,
  });

  // Aplicar consecuencias sobre token y ficha
  let nextEffectIds = [...decodedTok.activeEffectIds];
  let nextConc = decodedTok.concentratingOn;
  let updatedSheet: CharacterSheet | null = null;
  let chainedPrompt: PlayerPromptRecord | null = null;

  if (outcome.shouldRemoveConcentration) nextConc = null;
  if (outcome.shouldApplyConditionId && !nextEffectIds.includes(outcome.shouldApplyConditionId)) {
    nextEffectIds.push(outcome.shouldApplyConditionId);
  }
  if (outcome.shouldRemoveEffectId) {
    nextEffectIds = nextEffectIds.filter((id) => id !== outcome.shouldRemoveEffectId);
  }

  if (tokenRow) {
    const nextHp = outcome.mortalityTransition?.currentHp ?? tokenRow.currentHp;
    const nextState = outcome.mortalityTransition?.state ?? tokenRow.mortalityState;
    await tablesDB.updateRow({
      databaseId,
      tableId: TABLE_IDS.tokensPublic,
      rowId: tokenRow.$id,
      data: {
        currentHp: nextHp,
        mortalityState: nextState,
        activeEffectIdsJson: encodeTokenEffectsWithConcentration(
          nextEffectIds,
          nextConc,
          decodedTok.lightRadiusFeet
        ),
      },
    });
  }

  if (sheet && outcome.mortalityTransition) {
    const tr = outcome.mortalityTransition;
    const nextSheet: CharacterSheet = {
      ...sheet,
      currentHp: tr.currentHp,
      mortalityState: tr.state,
      deathSaves: tr.deathSaves,
      sheetLocked: tr.sheetLocked,
    };
    await tablesDB.updateRow({
      databaseId,
      tableId: TABLE_IDS.characters,
      rowId: sheet.id,
      data: { level: nextSheet.level, sheetJson: JSON.stringify(nextSheet) },
    });
    updatedSheet = nextSheet;

    if (tr.state === "dead" || tr.state === "permadead") {
      const memorial = createMemorialEntry({
        sheet: nextSheet,
        campaignId: campaign.id,
        causeOfDeath: prompt.payload.title,
        sessionNumber: 1,
        policy: campaign.mortalityPolicy,
      });
      await tablesDB
        .createRow({
          databaseId,
          tableId: TABLE_IDS.memorialHall,
          rowId: ID.unique(),
          data: {
            campaignId: campaign.id,
            characterId: nextSheet.id,
            payloadJson: JSON.stringify(memorial),
          },
        })
        .catch(() => undefined);

      if (tr.spawnLootableCorpse) {
        const chest = createLootableCorpseChest({
          sheet: nextSheet,
          campaignId: campaign.id,
          sceneId: tokenRow?.sceneId ?? campaign.activeSceneId ?? "scene-1",
        });
        await tablesDB
          .createRow({
            databaseId,
            tableId: TABLE_IDS.chestsPublic,
            rowId: chest.id.slice(0, 36),
            data: {
              campaignId: campaign.id,
              sceneId: chest.sceneId,
              title: chest.title.slice(0, 120),
              isLocked: false,
              isOpened: false,
              lootJson: JSON.stringify({
                copper: chest.copper ?? 0,
                items: chest.items,
              }),
            },
          })
          .catch(() => undefined);
      }
      void EMPTY_WALLET;
    }
  }

  // Encadenar salvación de concentración si sufrió daño y sigue vivo
  if (
    prompt.promptType !== "concentration_save" &&
    prompt.promptType !== "death_save" &&
    (outcome.resolution.appliedDamage ?? 0) > 0 &&
    decodedTok.concentratingOn &&
    (outcome.mortalityTransition?.state ?? "alive") === "alive"
  ) {
    const concDc = Math.max(10, Math.floor((outcome.resolution.appliedDamage ?? 0) / 2));
    chainedPrompt = await createSinglePlayerPromptCore({
      tablesDB,
      databaseId,
      campaign,
      targetUserId: row.targetUserId,
      promptType: "concentration_save",
      payload: {
        title: `Concentración: ${decodedTok.concentratingOn}`,
        reason: `Recibió ${outcome.resolution.appliedDamage} de daño (${prompt.payload.title}).`,
        targetCharacterId: prompt.payload.targetCharacterId,
        targetTokenId: prompt.payload.targetTokenId,
        targetName: prompt.payload.targetName,
        ability: "con",
        dc: concDc,
        hideDc: false,
        rollMode: "normal",
        sourceSpellName: decodedTok.concentratingOn,
      },
    });
  }

  // Si es tirada de crafteo exitosa, crear ítem en Pack de Sesión y entregarlo
  let sessionPackResult = null;
  if (outcome.shouldGrantCraftItem && prompt.payload.craftItemDraft) {
    const craftRes = await upsertSessionPackEntryCore({
      tablesDB,
      databaseId,
      campaign,
      dmUserId: campaign.dmUserId,
      dmName: campaign.dmName,
      entry: { kind: "item", data: prompt.payload.craftItemDraft },
      deliverToCharacterId: prompt.payload.targetCharacterId,
      announceInChat: true,
    });
    sessionPackResult = craftRes.sessionPack;
    if (craftRes.updatedSheet) updatedSheet = craftRes.updatedSheet;

    if (prompt.payload.craftProposalId) {
      try {
        const propRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.playerPrompts,
          rowId: prompt.payload.craftProposalId,
        })) as unknown as PlayerPromptRow;
        const propPayload = safeJsonParse<Record<string, unknown>>(propRow.payloadJson, {});
        await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.playerPrompts,
          rowId: prompt.payload.craftProposalId,
          data: {
            status: "resolved",
            payloadJson: JSON.stringify({
              ...propPayload,
              createdItemId: prompt.payload.craftItemDraft.id,
            }),
          },
        });
      } catch {
        // Propuesta ya eliminada
      }
    }
  } else if (prompt.promptType === "craft_proposal" && prompt.payload.craftProposalId && !outcome.resolution.succeeded) {
    try {
      const propRow = (await tablesDB.getRow({
        databaseId,
        tableId: TABLE_IDS.playerPrompts,
        rowId: prompt.payload.craftProposalId,
      })) as unknown as PlayerPromptRow;
      const propPayload = safeJsonParse<Record<string, unknown>>(propRow.payloadJson, {});
      await tablesDB.updateRow({
        databaseId,
        tableId: TABLE_IDS.playerPrompts,
        rowId: prompt.payload.craftProposalId,
        data: {
          status: "cancelled",
          payloadJson: JSON.stringify({
            ...propPayload,
            dmNote: "La tirada de creación no tuvo éxito.",
          }),
        },
      });
    } catch {
      // Ignorar
    }
  }

  const finalPayload: PlayerPromptPayload = {
    ...prompt.payload,
    dc: prompt.payload.hideDc ? undefined : prompt.payload.dc,
    resolution: outcome.resolution,
  };

  await tablesDB.updateRow({
    databaseId,
    tableId: TABLE_IDS.playerPrompts,
    rowId: prompt.id,
    data: {
      status: "resolved",
      payloadJson: JSON.stringify(finalPayload),
    },
  });

  if (prompt.payload.hideDc) {
    await tablesDB
      .deleteRow({ databaseId, tableId: TABLE_IDS.dmNotes, rowId: noteId })
      .catch(() => undefined);
  }

  await postCampaignChatMessage({
    tablesDB,
    databaseId,
    campaign,
    channel: "combat",
    senderName: isDm && row.targetUserId !== userId ? `${userName} (DM)` : prompt.payload.targetName,
    rawText: outcome.resolution.summary,
  });

  const resolvedRecord: PlayerPromptRecord = {
    ...prompt,
    status: "resolved",
    payload: finalPayload,
  };

  return NextResponse.json({
    ok: true,
    prompt: resolvedRecord,
    resolution: outcome.resolution,
    updatedSheet,
    sessionPack: sessionPackResult,
    chainedPrompt,
  });
}

export async function handleCancelPlayerPrompt(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  isDm: boolean;
  promptId: string;
}) {
  if (!params.isDm) {
    return NextResponse.json(
      { error: "Solo el DM puede cancelar solicitudes de tirada." },
      { status: 403 }
    );
  }
  await params.tablesDB.updateRow({
    databaseId: params.databaseId,
    tableId: TABLE_IDS.playerPrompts,
    rowId: params.promptId,
    data: { status: "cancelled" },
  });
  await params.tablesDB
    .deleteRow({
      databaseId: params.databaseId,
      tableId: TABLE_IDS.dmNotes,
      rowId: secretDcNoteId(params.promptId),
    })
    .catch(() => undefined);

  return NextResponse.json({ ok: true, cancelledPromptId: params.promptId });
}
