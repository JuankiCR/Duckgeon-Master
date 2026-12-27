import { NextResponse } from "next/server";
import {
  CharacterSheetSchema,
  createDefaultBackgroundRegistry,
  createDefaultEngineRegistries,
  createDefaultItemRegistry,
  deriveEffectiveCharacterStats,
  type CharacterSheet,
} from "@engine";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";
import {
  decodeTokenEffectsWithConcentration,
  deserializeCampaign,
  encodeTokenEffectsWithConcentration,
  safeJsonParse,
  type CampaignRow,
  type CharacterRow,
  type TokenPublicRow,
} from "@/server/campaigns/serializers";
import { loadCampaignHomebrewRegistries } from "@/server/workshop/loadCampaignHomebrew";

const itemReg = createDefaultItemRegistry();
const engineReg = createDefaultEngineRegistries();
const bgReg = createDefaultBackgroundRegistry();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ characterId: string }> }
) {
  try {
    const user = await requireAuthUser(request);
    const { characterId } = await context.params;
    const raw = await request.json();
    const parsed = CharacterSheetSchema.safeParse(raw?.sheet ?? raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Ficha inválida." },
        { status: 400 }
      );
    }

    const { tablesDB, databaseId } = getAdminAppwrite();
    const existing = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.characters,
      rowId: characterId,
    })) as unknown as CharacterRow;

    let isCampaignDm = false;
    if (existing.userId !== user.id && existing.campaignId) {
      try {
        const camp = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.campaigns,
          rowId: existing.campaignId,
        })) as unknown as { dmUserId?: string };
        isCampaignDm = camp.dmUserId === user.id;
      } catch {
        isCampaignDm = false;
      }
    }

    if (existing.userId !== user.id && !isCampaignDm) {
      return NextResponse.json(
        { error: "Solo puedes editar tus propios personajes." },
        { status: 403 }
      );
    }

    const updated: CharacterSheet = {
      ...parsed.data,
      id: characterId,
      userId: existing.userId,
      campaignId: parsed.data.campaignId ?? existing.campaignId ?? undefined,
    };

    await tablesDB.updateRow({
      databaseId,
      tableId: TABLE_IDS.characters,
      rowId: characterId,
      data: {
        campaignId: updated.campaignId ?? null,
        name: updated.name.slice(0, 120),
        race: updated.race.slice(0, 80),
        characterClass: updated.characterClass.slice(0, 80),
        level: updated.level,
        mortalityState: updated.mortalityState,
        sheetLocked: updated.sheetLocked,
        sheetJson: JSON.stringify(updated),
      },
    });

    // Sincronizar token vinculado si existe en la mesa VTT (preservando concentración y luz)
    const tokenId = `tok-${characterId}`.slice(0, 36);
    let regs = { items: itemReg, engine: engineReg, backgrounds: bgReg };
    if (updated.campaignId) {
      try {
        const campRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.campaigns,
          rowId: updated.campaignId,
        })) as unknown as CampaignRow;
        const camp = deserializeCampaign(campRow, user.id);
        regs = await loadCampaignHomebrewRegistries({
          tablesDB,
          databaseId,
          enabledPackIds: camp.enabledPackIds,
        });
      } catch {
        // Fallback a registros base
      }
    }
    const derived = deriveEffectiveCharacterStats(
      updated,
      regs.items,
      regs.engine,
      { lighting: "bright" },
      regs.backgrounds
    );
    try {
      const existingTok = (await tablesDB.getRow({
        databaseId,
        tableId: TABLE_IDS.tokensPublic,
        rowId: tokenId,
      })) as unknown as TokenPublicRow;
      const decoded = decodeTokenEffectsWithConcentration(
        safeJsonParse<string[]>(existingTok.activeEffectIdsJson, [])
      );
      const nextEffectsJson = JSON.stringify(
        encodeTokenEffectsWithConcentration(
          updated.activeEffectIds,
          decoded.concentratingOn,
          derived.evaluatedModifiers.lightRadiusFeet || decoded.lightRadiusFeet
        )
      );
      await tablesDB.updateRow({
        databaseId,
        tableId: TABLE_IDS.tokensPublic,
        rowId: tokenId,
        data: {
          displayName: updated.name.slice(0, 120),
          avatarUrl: updated.avatarUrl ?? null,
          currentHp: updated.currentHp,
          maxHp: updated.maxHp,
          armorClass: derived.effectiveAc,
          activeEffectIdsJson: nextEffectsJson,
          mortalityState: updated.mortalityState,
        },
      });
    } catch {
      // Token aún no creado en ninguna escena
    }

    return NextResponse.json({ sheet: updated });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "No se pudo actualizar la ficha." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ characterId: string }> }
) {
  try {
    const user = await requireAuthUser(request);
    const { characterId } = await context.params;
    const { tablesDB, databaseId } = getAdminAppwrite();
    const existing = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.characters,
      rowId: characterId,
    })) as unknown as CharacterRow;

    if (existing.userId !== user.id) {
      return NextResponse.json(
        { error: "Solo puedes eliminar tus propios personajes." },
        { status: 403 }
      );
    }

    await tablesDB.deleteRow({
      databaseId,
      tableId: TABLE_IDS.characters,
      rowId: characterId,
    });

    const tokenId = `tok-${characterId}`.slice(0, 36);
    try {
      await tablesDB.deleteRow({
        databaseId,
        tableId: TABLE_IDS.tokensPublic,
        rowId: tokenId,
      });
    } catch {
      // Sin token asociado
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "No se pudo eliminar la ficha." },
      { status: 500 }
    );
  }
}
