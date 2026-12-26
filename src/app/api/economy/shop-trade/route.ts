import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CharacterSheetSchema,
  createDefaultItemRegistry,
  executeShopPurchase,
  executeShopSale,
  ShopSchema,
} from "@engine";
import { isAppwriteServerConfigured } from "@/infrastructure/appwrite/config";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import { commitShopTradeAtomic } from "@/server/economy/atomicEconomyService";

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

const itemRegistry = createDefaultItemRegistry();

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
    const { tablesDB, databaseId } = getAdminAppwrite();
    const res = await commitShopTradeAtomic({
      tablesDB,
      databaseId,
      campaignId: input.shop.campaignId,
      characterRowId: input.characterRowId,
      shopRowId: input.shopRowId,
      sheet: input.sheet,
      shop: input.shop,
      mode: input.mode,
      definitionId: input.definitionId,
      instanceId: input.instanceId,
      quantity: input.quantity,
      itemRegistry,
    });
    return NextResponse.json(res, { status: res.ok ? 200 : 400 });
  }

  const res =
    input.mode === "buy"
      ? executeShopPurchase({
          sheet: input.sheet,
          shop: input.shop,
          definitionId: input.definitionId ?? "",
          quantity: input.quantity,
          itemRegistry,
        })
      : executeShopSale({
          sheet: input.sheet,
          shop: input.shop,
          instanceId: input.instanceId ?? "",
          quantity: input.quantity,
          itemRegistry,
        });

  return NextResponse.json(res, { status: res.ok ? 200 : 400 });
}
