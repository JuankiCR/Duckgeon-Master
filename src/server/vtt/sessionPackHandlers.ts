import { NextResponse } from "next/server";
import {
  decodePackEntriesJson,
  encodePackEntriesJson,
  getSessionPackId,
  HomebrewEntrySchema,
  HomebrewPackSchema,
  SRD_BASE_PACK_ID,
  type CharacterSheet,
  type HomebrewEntry,
  type HomebrewPack,
} from "@engine";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import type { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import {
  deserializeCharacter,
  type CampaignSummary,
  type CharacterRow,
} from "@/server/campaigns/serializers";
import { postCampaignChatMessage } from "./rewardsHandlers";

type AdminDb = ReturnType<typeof getAdminAppwrite>["tablesDB"];

interface PackRow {
  $id: string;
  ownerUserId: string;
  name: string;
  version: string;
  author: string;
  description?: string | null;
  entriesJson: string;
  isPublic: boolean;
}

function toRowId(packId: string): string {
  const clean = packId
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean.slice(0, 36).replace(/[-._]+$/, "");
}

export async function grantItemEntryToCharacter(params: {
  tablesDB: AdminDb;
  databaseId: string;
  characterId: string;
  itemDef: Extract<HomebrewEntry, { kind: "item" }>["data"];
  quantity?: number;
}): Promise<CharacterSheet | null> {
  const { tablesDB, databaseId, characterId, itemDef, quantity = 1 } = params;
  try {
    const row = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.characters,
      rowId: characterId,
    })) as unknown as CharacterRow;
    const sheet = deserializeCharacter(row);
    const existing = itemDef.stackable
      ? sheet.inventory.find(
          (i) => i.definitionId === itemDef.id && !i.equippedSlot
        )
      : undefined;

    const nextSheet: CharacterSheet = existing
      ? {
          ...sheet,
          inventory: sheet.inventory.map((i) =>
            i.instanceId === existing.instanceId
              ? { ...i, quantity: i.quantity + Math.max(1, quantity) }
              : i
          ),
        }
      : {
          ...sheet,
          inventory: [
            ...sheet.inventory,
            {
              instanceId: `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              definitionId: itemDef.id,
              quantity: Math.max(1, quantity),
              attuned: false,
              chargesRemaining: itemDef.maxCharges,
            },
          ],
        };

    await tablesDB.updateRow({
      databaseId,
      tableId: TABLE_IDS.characters,
      rowId: characterId,
      data: {
        level: nextSheet.level,
        sheetJson: JSON.stringify(nextSheet),
      },
    });
    return nextSheet;
  } catch {
    return null;
  }
}

export async function upsertSessionPackEntryCore(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  dmUserId: string;
  dmName: string;
  entry: HomebrewEntry;
  deliverToCharacterId?: string;
  announceInChat?: boolean;
}): Promise<{
  sessionPack: HomebrewPack;
  updatedSheet: CharacterSheet | null;
  enabledPackIds: string[];
}> {
  const {
    tablesDB,
    databaseId,
    campaign,
    dmUserId,
    dmName,
    entry,
    deliverToCharacterId,
    announceInChat = true,
  } = params;

  const validatedEntry = HomebrewEntrySchema.parse(entry);
  const sessionPackId = getSessionPackId(campaign.id);

  let existing: PackRow | null = null;
  try {
    existing = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.homebrewPacks,
      rowId: sessionPackId,
    })) as unknown as PackRow;
  } catch {
    existing = null;
  }

  const decoded = existing
    ? decodePackEntriesJson(existing.entriesJson)
    : {
        packType: "session" as const,
        basePackId: SRD_BASE_PACK_ID,
        campaignId: campaign.id,
        entries: [] as unknown[],
      };

  const prevEntries = decoded.entries
    .map((e) => HomebrewEntrySchema.safeParse(e))
    .filter((r): r is { success: true; data: HomebrewEntry } => r.success)
    .map((r) => r.data);

  const nextEntries = prevEntries.filter(
    (e) => !(e.kind === validatedEntry.kind && e.data.id === validatedEntry.data.id)
  );
  nextEntries.unshift(validatedEntry);

  const packName = existing?.name || `Sesión: ${campaign.name}`.slice(0, 140);
  const packVersion = existing?.version || "1.0.0";
  const packAuthor = (existing?.author || dmName || "DM").slice(0, 120);
  const packDesc =
    existing?.description ||
    "Pack privado efímero para objetos y estados creados durante la partida.";

  const basePackId = decoded.basePackId ?? SRD_BASE_PACK_ID;

  await tablesDB.upsertRow({
    databaseId,
    tableId: TABLE_IDS.homebrewPacks,
    rowId: sessionPackId,
    data: {
      ownerUserId: existing?.ownerUserId || dmUserId,
      name: packName,
      version: packVersion,
      author: packAuthor,
      description: packDesc,
      entriesJson: encodePackEntriesJson({
        packType: "session",
        basePackId,
        campaignId: campaign.id,
        entries: nextEntries,
      }),
      isPublic: false,
    },
  });

  const enabledPackIds = Array.from(
    new Set([...campaign.enabledPackIds, sessionPackId])
  );
  if (!campaign.enabledPackIds.includes(sessionPackId)) {
    await tablesDB.updateRow({
      databaseId,
      tableId: TABLE_IDS.campaigns,
      rowId: campaign.id,
      data: {
        enabledPackIdsJson: JSON.stringify(enabledPackIds),
      },
    });
  }

  let updatedSheet: CharacterSheet | null = null;
  if (deliverToCharacterId && validatedEntry.kind === "item") {
    updatedSheet = await grantItemEntryToCharacter({
      tablesDB,
      databaseId,
      characterId: deliverToCharacterId,
      itemDef: validatedEntry.data,
    });
  }

  const sessionPack: HomebrewPack = HomebrewPackSchema.parse({
    id: sessionPackId,
    name: packName,
    version: packVersion,
    author: packAuthor,
    description: packDesc,
    packType: "session",
    basePackId,
    campaignId: campaign.id,
    entries: nextEntries,
  });

  if (announceInChat) {
    const kindLabel =
      validatedEntry.kind === "item"
        ? "objeto"
        : validatedEntry.kind === "status_effect"
          ? "estado"
          : "entrada";
    const deliveredNote = updatedSheet
      ? ` y entregado a ${updatedSheet.name}`
      : "";
    await postCampaignChatMessage({
      tablesDB,
      databaseId,
      campaign,
      channel: "general",
      senderName: "Pack de Sesión",
      rawText: `Se añadió el ${kindLabel} "${validatedEntry.data.name}" al Pack de Sesión${deliveredNote}.`,
    });
  }

  return { sessionPack, updatedSheet, enabledPackIds };
}

export async function handleUpsertSessionPackEntry(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  userId: string;
  userName: string;
  entry: unknown;
  deliverToCharacterId?: string;
}) {
  if (params.campaign.dmUserId !== params.userId) {
    return NextResponse.json(
      { error: "Solo el DM puede añadir entradas al Pack de Sesión." },
      { status: 403 }
    );
  }
  const parsed = HomebrewEntrySchema.safeParse(params.entry);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Entrada homebrew inválida." },
      { status: 400 }
    );
  }

  const res = await upsertSessionPackEntryCore({
    tablesDB: params.tablesDB,
    databaseId: params.databaseId,
    campaign: params.campaign,
    dmUserId: params.userId,
    dmName: params.userName,
    entry: parsed.data,
    deliverToCharacterId: params.deliverToCharacterId,
  });

  return NextResponse.json({ ok: true, ...res });
}

export async function handlePromoteSessionEntry(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  userId: string;
  entryKind: HomebrewEntry["kind"];
  entryId: string;
  targetPackId: string;
}) {
  if (params.campaign.dmUserId !== params.userId) {
    return NextResponse.json(
      { error: "Solo el DM puede promover entradas de sesión." },
      { status: 403 }
    );
  }

  const sessionPackId = getSessionPackId(params.campaign.id);
  const targetRowId = toRowId(params.targetPackId);
  if (!targetRowId || targetRowId === sessionPackId || targetRowId === SRD_BASE_PACK_ID) {
    return NextResponse.json(
      { error: "Selecciona una expansión destino válida en tu Taller." },
      { status: 400 }
    );
  }

  let sessionRow: PackRow;
  let targetRow: PackRow;
  try {
    sessionRow = (await params.tablesDB.getRow({
      databaseId: params.databaseId,
      tableId: TABLE_IDS.homebrewPacks,
      rowId: sessionPackId,
    })) as unknown as PackRow;
    targetRow = (await params.tablesDB.getRow({
      databaseId: params.databaseId,
      tableId: TABLE_IDS.homebrewPacks,
      rowId: targetRowId,
    })) as unknown as PackRow;
  } catch {
    return NextResponse.json(
      { error: "No se encontró el pack de sesión o la expansión destino." },
      { status: 404 }
    );
  }

  if (targetRow.ownerUserId !== params.userId) {
    return NextResponse.json(
      { error: "Solo puedes promover entradas a una expansión de tu propiedad." },
      { status: 403 }
    );
  }

  const sessionDecoded = decodePackEntriesJson(sessionRow.entriesJson);
  const entry = sessionDecoded.entries
    .map((e) => HomebrewEntrySchema.safeParse(e))
    .filter((r): r is { success: true; data: HomebrewEntry } => r.success)
    .map((r) => r.data)
    .find((e) => e.kind === params.entryKind && e.data.id === params.entryId);

  if (!entry) {
    return NextResponse.json(
      { error: "Entrada no encontrada en el Pack de Sesión." },
      { status: 404 }
    );
  }

  const targetDecoded = decodePackEntriesJson(targetRow.entriesJson);
  const targetEntries = targetDecoded.entries
    .map((e) => HomebrewEntrySchema.safeParse(e))
    .filter((r): r is { success: true; data: HomebrewEntry } => r.success)
    .map((r) => r.data)
    .filter((e) => !(e.kind === entry.kind && e.data.id === entry.data.id));
  targetEntries.unshift(entry);

  await params.tablesDB.updateRow({
    databaseId: params.databaseId,
    tableId: TABLE_IDS.homebrewPacks,
    rowId: targetRowId,
    data: {
      entriesJson: encodePackEntriesJson({
        packType: targetDecoded.packType,
        basePackId: targetDecoded.basePackId,
        campaignId: targetDecoded.campaignId,
        entries: targetEntries,
      }),
    },
  });

  const updatedPack = HomebrewPackSchema.parse({
    id: targetRowId,
    name: targetRow.name,
    version: targetRow.version || "1.0.0",
    author: targetRow.author || "DM",
    description: targetRow.description ?? "",
    packType: targetDecoded.packType,
    basePackId: targetDecoded.basePackId,
    campaignId: targetDecoded.campaignId,
    entries: targetEntries,
  });

  return NextResponse.json({ ok: true, targetPack: updatedPack, promotedEntry: entry });
}
