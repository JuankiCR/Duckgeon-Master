import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CharacterSheetSchema,
  ChestItemEntrySchema,
  ChestSchema,
  createDefaultItemRegistry,
  executeChestLoot,
} from "@engine";
import { isAppwriteServerConfigured } from "@/infrastructure/appwrite/config";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import { commitChestLootAtomic } from "@/server/economy/atomicEconomyService";

const ChestLootRequestSchema = z.object({
  sheet: CharacterSheetSchema,
  chest: ChestSchema,
  takeCopper: z.number().int().min(0).optional(),
  takeItems: z.array(ChestItemEntrySchema).optional(),
  persistToAppwrite: z.boolean().optional(),
  characterRowId: z.string().min(1).optional(),
  chestRowId: z.string().min(1).optional(),
});

const itemRegistry = createDefaultItemRegistry();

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
  if (
    input.persistToAppwrite &&
    input.characterRowId &&
    input.chestRowId &&
    isAppwriteServerConfigured()
  ) {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const res = await commitChestLootAtomic({
      tablesDB,
      databaseId,
      campaignId: input.chest.campaignId,
      characterRowId: input.characterRowId,
      chestRowId: input.chestRowId,
      sheet: input.sheet,
      chest: input.chest,
      itemRegistry,
      takeCopper: input.takeCopper,
      takeItems: input.takeItems,
    });
    return NextResponse.json(res, { status: res.ok ? 200 : 400 });
  }

  const res = executeChestLoot({
    sheet: input.sheet,
    chest: input.chest,
    itemRegistry,
    takeCopper: input.takeCopper,
    takeItems: input.takeItems,
  });

  return NextResponse.json(res, { status: res.ok ? 200 : 400 });
}
