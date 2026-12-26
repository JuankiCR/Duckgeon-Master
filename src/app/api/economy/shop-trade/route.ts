import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CharacterSheetSchema,
  createDefaultItemRegistry,
  executeShopPurchase,
  executeShopSale,
  ShopSchema,
  type Shop,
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
import { commitShopTradeAtomic } from "@/server/economy/atomicEconomyService";
import { withResourceLock } from "@/server/economy/resourceLock";
import { loadCampaignHomebrewRegistries } from "@/server/workshop/loadCampaignHomebrew";

const ShopTradeRequestSchema = z.object({
  mode: z.enum(["buy", "sell"]),
  sheet: CharacterSheetSchema,
  shop: ShopSchema,
  definitionId: z.string().min(1).optional(),
  instanceId: z.string().min(1).optional(),
  quantity: z.number().int().min(1).default(1),
  persistToAppwrite: z.boolean().optional(),
  characterRowId: z.string().min(1).optional(),
  shopRowId: z.string().min(1).optional(),
});

const defaultItemRegistry = createDefaultItemRegistry();

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  const parsed = ShopTradeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Payload inválido.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (
    input.persistToAppwrite &&
    input.characterRowId &&
    input.shopRowId &&
    isAppwriteServerConfigured()
  ) {
    try {
      const user = await requireAuthUser(req);
      const { tablesDB, databaseId } = getAdminAppwrite();
      const characterRowId = input.characterRowId;
      const shopRowId = input.shopRowId;

      return await withResourceLock(`shop:${shopRowId}`, async () => {
        const shopRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.shops,
          rowId: shopRowId,
        })) as unknown as {
          $id: string;
          campaignId: string;
          name: string;
          buyMultiplier?: number;
          sellMultiplier?: number;
          inventoryJson: string;
        };

        const campaignId = shopRow.campaignId;
        const [campRow, charRow] = await Promise.all([
          tablesDB.getRow({
            databaseId,
            tableId: TABLE_IDS.campaigns,
            rowId: campaignId,
          }) as unknown as Promise<CampaignRow>,
          tablesDB.getRow({
            databaseId,
            tableId: TABLE_IDS.characters,
            rowId: characterRowId,
          }) as unknown as Promise<CharacterRow>,
        ]);

        const campaign = deserializeCampaign(campRow, user.id);
        const isDm = campaign.dmUserId === user.id;
        const isMember = isDm || campaign.memberUserIds.includes(user.id);
        if (!isMember) {
          return NextResponse.json(
            { ok: false, error: "No perteneces a esta campaña." },
            { status: 403 }
          );
        }
        if (!isDm && charRow.userId !== user.id) {
          return NextResponse.json(
            { ok: false, error: "Solo puedes comerciar con tu propio personaje." },
            { status: 403 }
          );
        }

        const freshSheet = deserializeCharacter(charRow);
        const freshShop: Shop = {
          id: shopRow.$id,
          campaignId,
          name: shopRow.name,
          buyMultiplier: shopRow.buyMultiplier ?? 1,
          sellMultiplier: shopRow.sellMultiplier ?? 0.5,
          stock: safeJsonParse(shopRow.inventoryJson, []),
        };

        const { items } = await loadCampaignHomebrewRegistries({
          tablesDB,
          databaseId,
          enabledPackIds: campaign.enabledPackIds,
        });

        const res = await commitShopTradeAtomic({
          tablesDB,
          databaseId,
          campaignId,
          characterRowId,
          shopRowId,
          sheet: freshSheet,
          shop: freshShop,
          mode: input.mode,
          definitionId: input.definitionId,
          instanceId: input.instanceId,
          quantity: input.quantity,
          itemRegistry: items,
        });
        return NextResponse.json(res, { status: res.ok ? 200 : 400 });
      });
    } catch (err) {
      if (err instanceof AuthRequiredError) return unauthorizedJson(err);
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : "Error en transacción de tienda." },
        { status: 500 }
      );
    }
  }

  const res =
    input.mode === "buy"
      ? executeShopPurchase({
          sheet: input.sheet,
          shop: input.shop,
          definitionId: input.definitionId ?? "",
          quantity: input.quantity,
          itemRegistry: defaultItemRegistry,
        })
      : executeShopSale({
          sheet: input.sheet,
          shop: input.shop,
          instanceId: input.instanceId ?? "",
          quantity: input.quantity,
          itemRegistry: defaultItemRegistry,
        });

  return NextResponse.json(res, { status: res.ok ? 200 : 400 });
}
