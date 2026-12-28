import { NextResponse } from "next/server";
import { Query } from "node-appwrite";
import { z } from "zod";
import {
  createStarterCrimsonCryptPack,
  decodePackEntriesJson,
  encodePackEntriesJson,
  getSessionPackId,
  HomebrewPackSchema,
  SRD_BASE_PACK_ID,
  type HomebrewPack,
} from "@engine";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";
import { deserializeCampaign, type CampaignRow } from "@/server/campaigns/serializers";

export interface WorkshopPackApiRecord extends HomebrewPack {
  ownerUserId?: string;
  isPublic: boolean;
  isOwner: boolean;
  isStarter: boolean;
}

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

const SavePackBodySchema = HomebrewPackSchema.extend({
  isPublic: z.boolean().optional(),
});

function toRowId(packId: string): string {
  const clean = packId
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean.slice(0, 36).replace(/[-._]+$/, "") || `pack-${Date.now().toString(36)}`;
}

function deserializePack(row: PackRow, viewerUserId: string): WorkshopPackApiRecord | null {
  const decoded = decodePackEntriesJson(row.entriesJson);
  const parsed = HomebrewPackSchema.safeParse({
    id: row.$id,
    name: row.name,
    version: row.version || "1.0.0",
    author: row.author || "DM",
    description: row.description ?? "",
    packType: decoded.packType,
    basePackId: decoded.basePackId,
    campaignId: decoded.campaignId,
    entries: decoded.entries,
  });
  if (!parsed.success) return null;
  return {
    ...parsed.data,
    ownerUserId: row.ownerUserId,
    isPublic: parsed.data.packType === "session" ? false : Boolean(row.isPublic),
    isOwner: row.ownerUserId === viewerUserId,
    isStarter: false,
  };
}

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const { searchParams } = new URL(request.url);
    const requestedCampaignId = searchParams.get("campaignId")?.trim() || null;

    const { tablesDB, databaseId } = getAdminAppwrite();
    const [packsRes, campsRes] = await Promise.all([
      tablesDB.listRows({
        databaseId,
        tableId: TABLE_IDS.homebrewPacks,
        queries: [Query.limit(100)],
      }),
      tablesDB.listRows({
        databaseId,
        tableId: TABLE_IDS.campaigns,
        queries: [Query.limit(100)],
      }),
    ]);

    const memberCampaignIds = new Set<string>();
    const memberCampaignPackIds = new Set<string>();
    for (const rawCamp of campsRes.rows as unknown as CampaignRow[]) {
      const camp = deserializeCampaign(rawCamp, user.id);
      if (camp.dmUserId === user.id || camp.memberUserIds.includes(user.id)) {
        memberCampaignIds.add(camp.id);
        memberCampaignPackIds.add(getSessionPackId(camp.id));
        for (const pid of camp.enabledPackIds) {
          memberCampaignPackIds.add(toRowId(pid));
          memberCampaignPackIds.add(pid);
        }
      }
    }

    const dbPacks = (packsRes.rows as unknown as PackRow[])
      .map((r) => deserializePack(r, user.id))
      .filter((p): p is WorkshopPackApiRecord => {
        if (!p) return false;
        if (p.packType === "session") {
          if (requestedCampaignId) {
            return (
              (p.campaignId === requestedCampaignId ||
                p.id === getSessionPackId(requestedCampaignId)) &&
              memberCampaignIds.has(requestedCampaignId)
            );
          }
          return (
            p.ownerUserId === user.id ||
            (Boolean(p.campaignId) && memberCampaignIds.has(p.campaignId!)) ||
            memberCampaignPackIds.has(p.id)
          );
        }
        return (
          p.isPublic ||
          p.ownerUserId === user.id ||
          memberCampaignPackIds.has(p.id)
        );
      });

    const starter = createStarterCrimsonCryptPack();
    const starterRecord: WorkshopPackApiRecord = {
      ...starter,
      ownerUserId: "system",
      isPublic: true,
      isOwner: false,
      isStarter: true,
    };
    const hasStarter = dbPacks.some(
      (p) => p.id === toRowId(starter.id) || p.id === starter.id
    );
    const packs = hasStarter ? dbPacks : [starterRecord, ...dbPacks];

    return NextResponse.json({ packs });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error cargando packs." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const raw = await request.json();
    const parsed = SavePackBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Pack inválido." },
        { status: 400 }
      );
    }

    const { tablesDB, databaseId } = getAdminAppwrite();
    const packType = parsed.data.packType ?? "expansion";
    let rowId = toRowId(parsed.data.id);
    const starterId = toRowId(createStarterCrimsonCryptPack().id);

    if (rowId === starterId || rowId === SRD_BASE_PACK_ID) {
      return NextResponse.json(
        {
          error:
            "El pack oficial es de solo lectura. Duplícalo para crear tu propia versión.",
        },
        { status: 403 }
      );
    }

    let basePackId: string | null =
      packType === "base" ? null : (parsed.data.basePackId ?? SRD_BASE_PACK_ID);
    let campaignId: string | null = null;
    let isPublic = parsed.data.isPublic ?? true;

    if (packType === "session") {
      campaignId = parsed.data.campaignId?.trim() || null;
      if (!campaignId) {
        return NextResponse.json(
          { error: "Un Pack de Sesión requiere campaignId." },
          { status: 400 }
        );
      }
      const campRow = (await tablesDB.getRow({
        databaseId,
        tableId: TABLE_IDS.campaigns,
        rowId: campaignId,
      })) as unknown as CampaignRow;
      if (campRow.dmUserId !== user.id) {
        return NextResponse.json(
          { error: "Solo el DM de la campaña puede editar su Pack de Sesión." },
          { status: 403 }
        );
      }
      rowId = getSessionPackId(campaignId);
      isPublic = false;
      basePackId = parsed.data.basePackId ?? SRD_BASE_PACK_ID;
    }

    let existing: PackRow | null = null;
    try {
      existing = (await tablesDB.getRow({
        databaseId,
        tableId: TABLE_IDS.homebrewPacks,
        rowId,
      })) as unknown as PackRow;
    } catch {
      existing = null;
    }

    if (existing && existing.ownerUserId !== user.id) {
      return NextResponse.json(
        {
          error:
            "Este pack pertenece a otro creador. Duplícalo para editar tu propia copia.",
        },
        { status: 403 }
      );
    }

    if (packType !== "session") {
      isPublic = parsed.data.isPublic ?? existing?.isPublic ?? true;
    }
    const author = (parsed.data.author || user.name || "DM").slice(0, 120);
    const encodedEntriesJson = encodePackEntriesJson({
      packType,
      basePackId,
      campaignId,
      entries: parsed.data.entries,
    });

    await tablesDB.upsertRow({
      databaseId,
      tableId: TABLE_IDS.homebrewPacks,
      rowId,
      data: {
        ownerUserId: user.id,
        name: parsed.data.name.slice(0, 140),
        version: parsed.data.version.slice(0, 32),
        author,
        description: parsed.data.description,
        entriesJson: encodedEntriesJson,
        isPublic,
      },
    });

    const record: WorkshopPackApiRecord = {
      id: rowId,
      name: parsed.data.name.slice(0, 140),
      version: parsed.data.version.slice(0, 32),
      author,
      description: parsed.data.description,
      packType,
      basePackId,
      campaignId,
      entries: parsed.data.entries,
      ownerUserId: user.id,
      isPublic,
      isOwner: true,
      isStarter: false,
    };

    return NextResponse.json({ pack: record });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error guardando pack." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const { searchParams } = new URL(request.url);
    const packId = searchParams.get("packId")?.trim();
    if (!packId) {
      return NextResponse.json({ error: "Falta packId." }, { status: 400 });
    }
    const { tablesDB, databaseId } = getAdminAppwrite();
    const rowId = toRowId(packId);
    const existing = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.homebrewPacks,
      rowId,
    })) as unknown as PackRow;

    if (existing.ownerUserId !== user.id) {
      return NextResponse.json(
        { error: "Solo el creador del pack puede eliminarlo." },
        { status: 403 }
      );
    }

    await tablesDB.deleteRow({
      databaseId,
      tableId: TABLE_IDS.homebrewPacks,
      rowId,
    });
    return NextResponse.json({ ok: true, deletedPackId: rowId });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error eliminando pack." },
      { status: 500 }
    );
  }
}
