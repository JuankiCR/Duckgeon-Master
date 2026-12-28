import { NextResponse } from "next/server";
import { ID, Permission, Role } from "node-appwrite";
import {
  CRAFT_PROPOSAL_ROW_TYPE,
  CraftProposalPayloadSchema,
  ItemDefinitionSchema,
  type CraftProposalPayload,
  type CraftProposalRecord,
  type ItemDefinition,
} from "@engine";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import type { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import { safeJsonParse, type CampaignSummary } from "@/server/campaigns/serializers";
import { createSinglePlayerPromptCore, type PlayerPromptRow } from "./promptsHandlers";
import { postCampaignChatMessage } from "./rewardsHandlers";
import { upsertSessionPackEntryCore } from "./sessionPackHandlers";

type AdminDb = ReturnType<typeof getAdminAppwrite>["tablesDB"];

export function deserializeCraftProposalRow(row: PlayerPromptRow): CraftProposalRecord | null {
  if (row.promptType !== CRAFT_PROPOSAL_ROW_TYPE) return null;
  const parsed = CraftProposalPayloadSchema.safeParse(safeJsonParse(row.payloadJson, {}));
  if (!parsed.success) return null;
  const status =
    row.status === "resolved" || row.status === "cancelled" ? row.status : "pending";
  return {
    id: row.$id,
    campaignId: row.campaignId,
    status,
    payload: parsed.data,
    createdAt: row.$createdAt,
  };
}

export async function handleSubmitCraftProposal(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  userId: string;
  characterId: string;
  characterName: string;
  itemName: string;
  category: CraftProposalPayload["category"];
  description: string;
  proposedMechanicsNote: string;
}) {
  const { tablesDB, databaseId, campaign, userId } = params;
  const rowId = ID.unique();
  const payload: CraftProposalPayload = CraftProposalPayloadSchema.parse({
    proposerUserId: userId,
    proposerCharacterId: params.characterId,
    proposerName: params.characterName,
    itemName: params.itemName,
    category: params.category,
    description: params.description,
    proposedMechanicsNote: params.proposedMechanicsNote,
  });

  const readers = Array.from(new Set([campaign.dmUserId, userId]));
  await tablesDB.createRow({
    databaseId,
    tableId: TABLE_IDS.playerPrompts,
    rowId,
    data: {
      campaignId: campaign.id,
      targetUserId: campaign.dmUserId,
      promptType: CRAFT_PROPOSAL_ROW_TYPE,
      status: "pending",
      payloadJson: JSON.stringify(payload),
    },
    permissions: readers.map((uid) => Permission.read(Role.user(uid))),
  });

  await postCampaignChatMessage({
    tablesDB,
    databaseId,
    campaign,
    channel: "general",
    senderName: params.characterName,
    rawText: `propone crear el objeto "${params.itemName}" (pendiente de revisión del DM).`,
  });

  const record: CraftProposalRecord = {
    id: rowId,
    campaignId: campaign.id,
    status: "pending",
    payload,
    createdAt: new Date().toISOString(),
  };
  return NextResponse.json({ ok: true, proposal: record });
}

export async function handleReviewCraftProposal(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  dmUserId: string;
  dmName: string;
  isDm: boolean;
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
}) {
  if (!params.isDm) {
    return NextResponse.json(
      { error: "Solo el DM puede aprobar o rechazar propuestas de crafteo." },
      { status: 403 }
    );
  }

  let row: PlayerPromptRow;
  try {
    row = (await params.tablesDB.getRow({
      databaseId: params.databaseId,
      tableId: TABLE_IDS.playerPrompts,
      rowId: params.proposalId,
    })) as unknown as PlayerPromptRow;
  } catch {
    return NextResponse.json({ error: "Propuesta no encontrada." }, { status: 404 });
  }

  const proposal = deserializeCraftProposalRow(row);
  if (!proposal) {
    return NextResponse.json({ error: "Propuesta inválida." }, { status: 400 });
  }

  if (params.decision === "reject") {
    const nextPayload: CraftProposalPayload = {
      ...proposal.payload,
      decision: "reject",
      dmNote: params.dmNote?.trim() || "Rechazada por el DM.",
    };
    await params.tablesDB.updateRow({
      databaseId: params.databaseId,
      tableId: TABLE_IDS.playerPrompts,
      rowId: proposal.id,
      data: {
        status: "cancelled",
        payloadJson: JSON.stringify(nextPayload),
      },
    });
    await postCampaignChatMessage({
      tablesDB: params.tablesDB,
      databaseId: params.databaseId,
      campaign: params.campaign,
      channel: "general",
      senderName: "DM",
      rawText: `La propuesta "${proposal.payload.itemName}" de ${proposal.payload.proposerName} fue rechazada${nextPayload.dmNote ? `: ${nextPayload.dmNote}` : "."}`,
    });
    return NextResponse.json({
      ok: true,
      proposal: { ...proposal, status: "cancelled", payload: nextPayload },
    });
  }

  const parsedItem = ItemDefinitionSchema.safeParse(params.itemDraft);
  if (!parsedItem.success) {
    return NextResponse.json(
      { error: parsedItem.error.issues[0]?.message ?? "Definición del objeto inválida." },
      { status: 400 }
    );
  }
  const itemDef: ItemDefinition = parsedItem.data;

  if (params.decision === "approve_direct") {
    const res = await upsertSessionPackEntryCore({
      tablesDB: params.tablesDB,
      databaseId: params.databaseId,
      campaign: params.campaign,
      dmUserId: params.dmUserId,
      dmName: params.dmName,
      entry: { kind: "item", data: itemDef },
      deliverToCharacterId: proposal.payload.proposerCharacterId,
      announceInChat: true,
    });
    const nextPayload: CraftProposalPayload = {
      ...proposal.payload,
      decision: "approve_direct",
      dmNote: params.dmNote?.trim(),
      createdItemId: itemDef.id,
    };
    await params.tablesDB.updateRow({
      databaseId: params.databaseId,
      tableId: TABLE_IDS.playerPrompts,
      rowId: proposal.id,
      data: {
        status: "resolved",
        payloadJson: JSON.stringify(nextPayload),
      },
    });
    return NextResponse.json({
      ok: true,
      proposal: { ...proposal, status: "resolved", payload: nextPayload },
      sessionPack: res.sessionPack,
      updatedSheet: res.updatedSheet,
    });
  }

  // decision === "require_roll"
  const rc = params.rollConfig;
  if (!rc) {
    return NextResponse.json(
      { error: "Configura atributo/habilidad y CD para la tirada." },
      { status: 400 }
    );
  }
  const prompt = await createSinglePlayerPromptCore({
    tablesDB: params.tablesDB,
    databaseId: params.databaseId,
    campaign: params.campaign,
    targetUserId: proposal.payload.proposerUserId,
    promptType: "craft_proposal",
    payload: {
      title: `Crear: ${itemDef.name}`,
      reason: params.dmNote?.trim() || `Prueba para fabricar "${itemDef.name}".`,
      targetCharacterId: proposal.payload.proposerCharacterId,
      targetName: proposal.payload.proposerName,
      ability: rc.ability,
      skillId: rc.skillId,
      dc: rc.dc,
      hideDc: Boolean(rc.hideDc),
      rollMode: rc.rollMode ?? "normal",
      craftProposalId: proposal.id,
      craftItemDraft: itemDef,
    },
  });

  const nextPayload: CraftProposalPayload = {
    ...proposal.payload,
    decision: "require_roll",
    dmNote: params.dmNote?.trim(),
    linkedRollPromptId: prompt.id,
  };
  await params.tablesDB.updateRow({
    databaseId: params.databaseId,
    tableId: TABLE_IDS.playerPrompts,
    rowId: proposal.id,
    data: {
      status: "pending",
      payloadJson: JSON.stringify(nextPayload),
    },
  });

  await postCampaignChatMessage({
    tablesDB: params.tablesDB,
    databaseId: params.databaseId,
    campaign: params.campaign,
    channel: "general",
    senderName: "DM",
    rawText: `${proposal.payload.proposerName} debe superar una tirada para crear "${itemDef.name}".`,
  });

  return NextResponse.json({
    ok: true,
    proposal: { ...proposal, payload: nextPayload },
    prompt,
  });
}
