import { NextResponse } from "next/server";
import { createDefaultEngineRegistries } from "@/engine";
import { getPublicAppwriteConfig, isAppwriteServerConfigured } from "@/infrastructure/appwrite/config";
import currencies from "@/data/srd/currencies.json";
import conditions from "@/data/srd/conditions.json";
import equipment from "@/data/srd/equipment.json";
import races from "@/data/srd/races.json";
import classes from "@/data/srd/classes.json";
import spells from "@/data/srd/spells.json";
import monsters from "@/data/srd/monsters.json";
import magicItems from "@/data/srd/magic-items.json";

export const dynamic = "force-dynamic";

export async function GET() {
  const registries = createDefaultEngineRegistries();
  const publicConfig = getPublicAppwriteConfig();

  return NextResponse.json({
    ok: true,
    app: "duckgeon-master-v2",
    phase: "1-foundations",
    appwrite: {
      clientConfigured: Boolean(publicConfig.endpoint && publicConfig.projectId),
      serverConfigured: isAppwriteServerConfigured(),
      databaseId: publicConfig.databaseId,
    },
    extensibility: {
      statusEffects: registries.statusEffects.size,
      weathers: registries.weathers.size,
    },
    srdCounts: {
      currencies: currencies.length,
      conditions: conditions.length,
      equipment: equipment.length,
      races: races.length,
      classes: classes.length,
      spells: spells.length,
      monsters: monsters.length,
      magicItems: magicItems.length,
    },
  });
}
