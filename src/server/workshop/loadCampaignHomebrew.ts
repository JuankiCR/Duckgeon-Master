import type { TablesDB } from "node-appwrite";
import {
  applyHomebrewPackToRegistries,
  createDefaultEngineRegistries,
  createDefaultItemRegistry,
  createDefaultLanguageRegistry,
  createStarterCrimsonCryptPack,
  HomebrewPackSchema,
  type ItemRegistry,
  type LanguageRegistry,
} from "@engine";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import { safeJsonParse } from "@/server/campaigns/serializers";

type EngineRegistries = ReturnType<typeof createDefaultEngineRegistries>;

interface HomebrewPackRow {
  $id: string;
  name: string;
  version: string;
  author: string;
  description?: string | null;
  entriesJson: string;
}

function toPackRowId(packId: string): string {
  const clean = packId
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean.slice(0, 36).replace(/[-._]+$/, "");
}

export async function loadCampaignHomebrewRegistries(params: {
  tablesDB: TablesDB;
  databaseId: string;
  enabledPackIds: readonly string[];
}): Promise<{
  items: ItemRegistry;
  engine: EngineRegistries;
  languages: LanguageRegistry;
}> {
  const items = createDefaultItemRegistry();
  const engine = createDefaultEngineRegistries();
  const languages = createDefaultLanguageRegistry();

  if (params.enabledPackIds.length === 0) {
    return { items, engine, languages };
  }

  const uniqueIds = Array.from(new Set(params.enabledPackIds.filter(Boolean)));
  const starter = createStarterCrimsonCryptPack();
  const remainingIds: string[] = [];

  for (const id of uniqueIds) {
    if (id === starter.id || id === toPackRowId(starter.id)) {
      applyHomebrewPackToRegistries(starter, { items, engine, languages });
    } else {
      remainingIds.push(id);
    }
  }

  if (remainingIds.length > 0) {
    const settled = await Promise.allSettled(
      remainingIds.map((rawId) =>
        params.tablesDB.getRow({
          databaseId: params.databaseId,
          tableId: TABLE_IDS.homebrewPacks,
          rowId: toPackRowId(rawId) || rawId,
        })
      )
    );

    for (const res of settled) {
      if (res.status !== "fulfilled") continue;
      const row = res.value as unknown as HomebrewPackRow;
      const entries = safeJsonParse<unknown[]>(row.entriesJson, []);
      const parsed = HomebrewPackSchema.safeParse({
        id: row.$id,
        name: row.name,
        version: row.version || "1.0.0",
        author: row.author || "DM",
        description: row.description ?? "",
        entries,
      });
      if (parsed.success) {
        applyHomebrewPackToRegistries(parsed.data, { items, engine, languages });
      }
    }
  }

  return { items, engine, languages };
}
