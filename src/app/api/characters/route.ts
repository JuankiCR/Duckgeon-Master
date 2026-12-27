import { NextResponse } from "next/server";
import { ID, Query } from "node-appwrite";
import { z } from "zod";
import {
  CharacterSheetSchema,
  createDefaultBackgroundRegistry,
  createDefaultEngineRegistries,
  createDefaultItemRegistry,
  deriveEffectiveCharacterStats,
  offsetToAxial,
  type CharacterSheet,
} from "@engine";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";
import {
  deserializeCampaign,
  deserializeCharacter,
  deserializeToken,
  serializeTokenData,
  type CampaignRow,
  type CharacterRow,
  type TokenPublicRow,
} from "@/server/campaigns/serializers";
import {
  checkCharacterCampaignHomebrewCompatibility,
  loadCampaignHomebrewRegistries,
  type CampaignHomebrewRegistries,
} from "@/server/workshop/loadCampaignHomebrew";
import type { MapTokenState } from "@/store/mapStore";

const CreateCharacterBodySchema = z.object({
  campaignId: z.string().trim().min(1).optional(),
  sheet: CharacterSheetSchema,
});

const AssignCharacterBodySchema = z.object({
  characterId: z.string().trim().min(1),
  campaignId: z.string().trim().min(1),
});

async function ensureTokenForCharacter(params: {
  campaignRow: CampaignRow;
  sheet: CharacterSheet;
  registries?: Pick<CampaignHomebrewRegistries, "items" | "engine" | "backgrounds">;
}): Promise<MapTokenState | null> {
  const { tablesDB, databaseId } = getAdminAppwrite();
  const activeSceneId = params.campaignRow.activeSceneId;
  if (!activeSceneId) return null;

  const tokenId = `tok-${params.sheet.id}`.slice(0, 36);
  try {
    const existing = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.tokensPublic,
      rowId: tokenId,
    })) as unknown as TokenPublicRow;
    return deserializeToken(existing);
  } catch {
    // No existe todavía; lo creamos en una posición central libre
  }

  const sceneTokens = await tablesDB.listRows({
    databaseId,
    tableId: TABLE_IDS.tokensPublic,
    queries: [Query.equal("sceneId", [activeSceneId]), Query.limit(50)],
  });
  const offset = sceneTokens.total % 6;
  const col = 6 + offset;
  const row = 6;
  const coord =
    params.campaignRow.defaultGridType === "square"
      ? { q: col, r: row }
      : offsetToAxial(col, row, "pointy");

  const derived = deriveEffectiveCharacterStats(
    params.sheet,
    params.registries?.items ?? createDefaultItemRegistry(),
    params.registries?.engine ?? createDefaultEngineRegistries(),
    { lighting: "bright" },
    params.registries?.backgrounds ?? createDefaultBackgroundRegistry()
  );

  const token: MapTokenState = {
    id: tokenId,
    sceneId: activeSceneId,
    name: params.sheet.name,
    entityType: "character",
    coord,
    sizeCells: 1,
    color: "#38bdf8",
    avatarUrl: params.sheet.avatarUrl,
    currentHp: params.sheet.currentHp,
    maxHp: params.sheet.maxHp,
    baseAc: derived.effectiveAc,
    speedFeet: derived.effectiveSpeedFeet,
    senses: params.sheet.senses,
    knownLanguages: params.sheet.knownLanguages,
    activeEffectIds: params.sheet.activeEffectIds,
    mortalityState: params.sheet.mortalityState,
    deathSaves: params.sheet.deathSaves,
    concentratingOn: null,
    ...(derived.evaluatedModifiers.lightRadiusFeet > 0
      ? { lightRadiusFeet: derived.evaluatedModifiers.lightRadiusFeet }
      : {}),
    isHostile: false,
    reachFeet: 5,
  };

  await tablesDB.createRow({
    databaseId,
    tableId: TABLE_IDS.tokensPublic,
    rowId: tokenId,
    data: serializeTokenData(params.campaignRow.$id, token),
  });
  return token;
}

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const { searchParams } = new URL(request.url);
    const campaignId = searchParams.get("campaignId")?.trim();
    const { tablesDB, databaseId } = getAdminAppwrite();

    const queries = [Query.equal("userId", [user.id]), Query.limit(100)];
    if (campaignId) queries.push(Query.equal("campaignId", [campaignId]));

    const res = await tablesDB.listRows({
      databaseId,
      tableId: TABLE_IDS.characters,
      queries,
    });
    const sheets = (res.rows as unknown as CharacterRow[]).map(
      deserializeCharacter
    );
    return NextResponse.json({ sheets });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error cargando personajes." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const raw = await request.json();
    const parsed = CreateCharacterBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Ficha inválida." },
        { status: 400 }
      );
    }

    const { tablesDB, databaseId } = getAdminAppwrite();
    let campaignRow: CampaignRow | null = null;

    if (parsed.data.campaignId) {
      try {
        campaignRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.campaigns,
          rowId: parsed.data.campaignId,
        })) as unknown as CampaignRow;
      } catch {
        return NextResponse.json(
          { error: "La campaña indicada no existe." },
          { status: 404 }
        );
      }
      const camp = deserializeCampaign(campaignRow, user.id);
      if (camp.dmUserId !== user.id && !camp.memberUserIds.includes(user.id)) {
        return NextResponse.json(
          { error: "No perteneces a esa campaña." },
          { status: 403 }
        );
      }
    }

    const charId = ID.unique();
    const sheet: CharacterSheet = {
      ...parsed.data.sheet,
      id: charId,
      userId: user.id,
      campaignId: campaignRow?.$id ?? undefined,
    };

    await tablesDB.createRow({
      databaseId,
      tableId: TABLE_IDS.characters,
      rowId: charId,
      data: {
        userId: user.id,
        campaignId: campaignRow?.$id ?? null,
        name: sheet.name.slice(0, 120),
        race: sheet.race.slice(0, 80),
        characterClass: sheet.characterClass.slice(0, 80),
        level: sheet.level,
        mortalityState: sheet.mortalityState,
        sheetLocked: sheet.sheetLocked,
        sheetJson: JSON.stringify(sheet),
      },
    });

    let campaignRegistries: CampaignHomebrewRegistries | null = null;
    if (campaignRow) {
      const camp = deserializeCampaign(campaignRow, user.id);
      campaignRegistries = await loadCampaignHomebrewRegistries({
        tablesDB,
        databaseId,
        enabledPackIds: camp.enabledPackIds,
      });
    }

    const token = campaignRow
      ? await ensureTokenForCharacter({
          campaignRow,
          sheet,
          registries: campaignRegistries ?? undefined,
        })
      : null;

    const homebrewWarnings = campaignRegistries
      ? checkCharacterCampaignHomebrewCompatibility(sheet, campaignRegistries)
      : [];

    return NextResponse.json({ sheet, token, homebrewWarnings }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "No se pudo crear el personaje." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const raw = await request.json();
    const parsed = AssignCharacterBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }

    const { tablesDB, databaseId } = getAdminAppwrite();
    const charRow = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.characters,
      rowId: parsed.data.characterId,
    })) as unknown as CharacterRow;

    if (charRow.userId !== user.id) {
      return NextResponse.json(
        { error: "Solo puedes asignar tus propios personajes." },
        { status: 403 }
      );
    }

    const campaignRow = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.campaigns,
      rowId: parsed.data.campaignId,
    })) as unknown as CampaignRow;
    const camp = deserializeCampaign(campaignRow, user.id);
    if (camp.dmUserId !== user.id && !camp.memberUserIds.includes(user.id)) {
      return NextResponse.json(
        { error: "No perteneces a esa campaña." },
        { status: 403 }
      );
    }

    const updatedSheet: CharacterSheet = {
      ...deserializeCharacter(charRow),
      campaignId: campaignRow.$id,
    };

    await tablesDB.updateRow({
      databaseId,
      tableId: TABLE_IDS.characters,
      rowId: charRow.$id,
      data: {
        campaignId: campaignRow.$id,
        sheetJson: JSON.stringify(updatedSheet),
      },
    });

    const registries = await loadCampaignHomebrewRegistries({
      tablesDB,
      databaseId,
      enabledPackIds: camp.enabledPackIds,
    });

    const token = await ensureTokenForCharacter({
      campaignRow,
      sheet: updatedSheet,
      registries,
    });

    const homebrewWarnings = checkCharacterCampaignHomebrewCompatibility(
      updatedSheet,
      registries
    );

    return NextResponse.json({ sheet: updatedSheet, token, homebrewWarnings });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "No se pudo asignar el personaje." },
      { status: 500 }
    );
  }
}
