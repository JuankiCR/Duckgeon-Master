import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CharacterSheetSchema,
  ChestItemEntrySchema,
  ChestSchema,
  createDefaultItemRegistry,
  executeChestLoot,
  unlockChest,
  type Chest,
} from "@engine";
import { isAppwriteServerConfigured } from "@/infrastructure/appwrite/config";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";
import {
  deserializeCampaign,
  deserializeCharacter,
  safeJsonParse,
  type CampaignRow,
  type CharacterRow,
} from "@/server/campaigns/serializers";
import { commitChestLootAtomic } from "@/server/economy/atomicEconomyService";
import { withResourceLock } from "@/server/economy/resourceLock";
import { loadCampaignHomebrewRegistries } from "@/server/workshop/loadCampaignHomebrew";

const ChestLootRequestSchema = z.object({
  action: z.enum(["loot", "unlock"]).default("loot"),
  rollTotal: z.number().int().optional(),
  sheet: CharacterSheetSchema.optional(),
  chest: ChestSchema,
  takeCopper: z.number().int().min(0).optional(),
  takeItems: z.array(ChestItemEntrySchema).optional(),
  persistToAppwrite: z.boolean().optional(),
  characterRowId: z.string().min(1).optional(),
  chestRowId: z.string().min(1).optional(),
});

const defaultItemRegistry = createDefaultItemRegistry();

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  const parsed = ChestLootRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Payload inválido.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (input.persistToAppwrite && input.chestRowId && isAppwriteServerConfigured()) {
    try {
      const user = await requireAuthUser(req);
      const { tablesDB, databaseId } = getAdminAppwrite();
      const chestRowId = input.chestRowId;

      return await withResourceLock(`chest:${chestRowId}`, async () => {
        const chestRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.chestsPublic,
          rowId: chestRowId,
        })) as unknown as {
          $id: string;
          campaignId: string;
          sceneId: string;
          title: string;
          isLocked: boolean;
          isOpened: boolean;
          lootJson: string;
        };
        const campaignId = chestRow.campaignId;
        const campRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.campaigns,
          rowId: campaignId,
        })) as unknown as CampaignRow;
        const campaign = deserializeCampaign(campRow, user.id);
        const isDm = campaign.dmUserId === user.id;
        if (!isDm && !campaign.memberUserIds.includes(user.id)) {
          return NextResponse.json(
            { ok: false, error: "No perteneces a esta campaña." },
            { status: 403 }
          );
        }

        const loot = safeJsonParse<{
          copper?: number;
          items?: Chest["items"];
          lockDc?: number;
        }>(chestRow.lootJson, {});
        const freshChest: Chest = {
          id: chestRow.$id,
          campaignId,
          sceneId: chestRow.sceneId,
          title: chestRow.title,
          isLocked: Boolean(chestRow.isLocked),
          isOpened: Boolean(chestRow.isOpened),
          copper: loot.copper ?? 0,
          items: loot.items ?? [],
          lockDc: loot.lockDc,
        };

        if (input.action === "unlock") {
          const unlocked = unlockChest({
            chest: freshChest,
            rollTotal: input.rollTotal ?? 10,
          });
          if (unlocked.ok && freshChest.isLocked && !unlocked.chest.isLocked) {
            await tablesDB.updateRow({
              databaseId,
              tableId: TABLE_IDS.chestsPublic,
              rowId: chestRowId,
              data: { isLocked: false },
            });
          }
          return NextResponse.json(
            {
              ok: unlocked.ok,
              chest: unlocked.chest,
              message: unlocked.message,
              error: unlocked.ok ? undefined : unlocked.message,
            },
            { status: unlocked.ok ? 200 : 400 }
          );
        }

        if (!input.characterRowId) {
          return NextResponse.json(
            { ok: false, error: "Falta characterRowId para saquear." },
            { status: 400 }
          );
        }
        const charRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.characters,
          rowId: input.characterRowId,
        })) as unknown as CharacterRow;
        if (!isDm && charRow.userId !== user.id) {
          return NextResponse.json(
            { ok: false, error: "Solo puedes saquear con tu propio personaje." },
            { status: 403 }
          );
        }

        const freshSheet = deserializeCharacter(charRow);
        const { items } = await loadCampaignHomebrewRegistries({
          tablesDB,
          databaseId,
          enabledPackIds: campaign.enabledPackIds,
        });

        const res = await commitChestLootAtomic({
          tablesDB,
          databaseId,
          campaignId,
          characterRowId: input.characterRowId,
          chestRowId,
          sheet: freshSheet,
          chest: freshChest,
          itemRegistry: items,
          takeCopper: input.takeCopper,
          takeItems: input.takeItems,
        });
        return NextResponse.json(res, { status: res.ok ? 200 : 400 });
      });
    } catch (err) {
      if (err instanceof AuthRequiredError) return unauthorizedJson(err);
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : "Error en operación de cofre." },
        { status: 500 }
      );
    }
  }

  if (input.action === "unlock") {
    const unlocked = unlockChest({
      chest: input.chest,
      rollTotal: input.rollTotal ?? 10,
    });
    return NextResponse.json(
      {
        ok: unlocked.ok,
        chest: unlocked.chest,
        message: unlocked.message,
        error: unlocked.ok ? undefined : unlocked.message,
      },
      { status: unlocked.ok ? 200 : 400 }
    );
  }

  if (!input.sheet) {
    return NextResponse.json(
      { ok: false, error: "Falta la ficha del personaje." },
      { status: 400 }
    );
  }

  const res = executeChestLoot({
    sheet: input.sheet,
    chest: input.chest,
    itemRegistry: defaultItemRegistry,
    takeCopper: input.takeCopper,
    takeItems: input.takeItems,
  });

  return NextResponse.json(res, { status: res.ok ? 200 : 400 });
}
