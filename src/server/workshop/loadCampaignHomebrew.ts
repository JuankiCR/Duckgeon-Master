import type { TablesDB } from "node-appwrite";
import {
  applyHomebrewPackToRegistries,
  createDefaultBackgroundRegistry,
  createDefaultEngineRegistries,
  createDefaultItemRegistry,
  createDefaultLanguageRegistry,
  createStarterCrimsonCryptPack,
  decodePackEntriesJson,
  getSessionPackId,
  HomebrewPackSchema,
  type BackgroundRegistry,
  type CharacterSheet,
  type HomebrewPack,
  type ItemRegistry,
  type LanguageRegistry,
} from "@engine";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";

type EngineRegistries = ReturnType<typeof createDefaultEngineRegistries>;

export interface CampaignHomebrewRegistries {
  items: ItemRegistry;
  engine: EngineRegistries;
  languages: LanguageRegistry;
  backgrounds: BackgroundRegistry;
  loadedPacks: HomebrewPack[];
}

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
  campaignId?: string;
}): Promise<CampaignHomebrewRegistries & { sessionPack: HomebrewPack | null }> {
  const items = createDefaultItemRegistry();
  const engine = createDefaultEngineRegistries();
  const languages = createDefaultLanguageRegistry();
  const backgrounds = createDefaultBackgroundRegistry();
  const loadedPacks: HomebrewPack[] = [];
  let sessionPack: HomebrewPack | null = null;

  const sessionPackRowId = params.campaignId
    ? getSessionPackId(params.campaignId)
    : null;

  const uniqueIds = Array.from(
    new Set([
      ...params.enabledPackIds.filter(Boolean),
      ...(sessionPackRowId ? [sessionPackRowId] : []),
    ])
  );
  if (uniqueIds.length === 0) {
    return { items, engine, languages, backgrounds, loadedPacks, sessionPack };
  }

  const starter = createStarterCrimsonCryptPack();
  const remainingIds: string[] = [];

  for (const id of uniqueIds) {
    if (id === starter.id || id === toPackRowId(starter.id)) {
      applyHomebrewPackToRegistries(starter, { items, engine, languages, backgrounds });
      loadedPacks.push(starter);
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

    const parsedPacks: HomebrewPack[] = [];
    for (const res of settled) {
      if (res.status !== "fulfilled") continue;
      const row = res.value as unknown as HomebrewPackRow;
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
      if (parsed.success) {
        parsedPacks.push(parsed.data);
      }
    }

    // Orden determinista: primero packs base, luego expansiones, al final el pack de sesión.
    const orderRank = (t: HomebrewPack["packType"]) =>
      t === "base" ? 0 : t === "expansion" ? 1 : 2;
    parsedPacks.sort((a, b) => orderRank(a.packType) - orderRank(b.packType));

    for (const pack of parsedPacks) {
      applyHomebrewPackToRegistries(pack, { items, engine, languages, backgrounds });
      loadedPacks.push(pack);
      if (
        pack.packType === "session" &&
        (!sessionPackRowId || pack.id === sessionPackRowId)
      ) {
        sessionPack = pack;
      }
    }
  }

  return { items, engine, languages, backgrounds, loadedPacks, sessionPack };
}

function normalizeToken(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function checkCharacterCampaignHomebrewCompatibility(
  sheet: CharacterSheet,
  registries: Pick<CampaignHomebrewRegistries, "items" | "engine" | "languages" | "backgrounds">
): string[] {
  const warnings = new Set<string>();

  if (sheet.backgroundId && !registries.backgrounds.has(sheet.backgroundId)) {
    warnings.add(
      `El trasfondo "${sheet.background || sheet.backgroundId}" no está habilitado en los packs de esta campaña.`
    );
  }

  for (const inst of sheet.inventory) {
    if (!registries.items.has(inst.definitionId)) {
      warnings.add(
        `El objeto "${inst.customName || inst.definitionId}" no existe en los packs habilitados de esta campaña.`
      );
    }
  }

  const knownLangKeys = new Set<string>();
  for (const lang of registries.languages.list()) {
    knownLangKeys.add(normalizeToken(lang.id));
    knownLangKeys.add(normalizeToken(lang.name));
  }
  for (const langName of sheet.knownLanguages) {
    if (!knownLangKeys.has(normalizeToken(langName))) {
      warnings.add(
        `El idioma "${langName}" no está habilitado en los packs de esta campaña (no se cifrará con Polyglot).`
      );
    }
  }

  for (const effectId of sheet.activeEffectIds) {
    if (!registries.engine.statusEffects.has(effectId)) {
      warnings.add(
        `El estado "${effectId}" no está habilitado en los packs de esta campaña.`
      );
    }
  }

  return Array.from(warnings);
}
