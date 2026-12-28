import { z } from "zod";
import {
  BackgroundDefinitionSchema,
  type BackgroundRegistry,
} from "../character/backgrounds";
import {
  BUILTIN_STATUS_EFFECTS,
  BUILTIN_WEATHERS,
  SRD_BASE_PACK_ID,
  type EngineRegistries,
} from "../extensibility/builtinRegistry";
import {
  StatusEffectDefinitionSchema,
  WeatherDefinitionSchema,
  type StatusEffectDefinition,
} from "../extensibility/modifiers";
import type { ItemRegistry } from "../items/catalog";
import { ItemDefinitionSchema } from "../items/types";
import {
  BUILTIN_LANGUAGES,
  RUNIC_ALPHABETS,
  type LanguageDefinition,
  type LanguageRegistry,
} from "../languages/polyglot";

export const LanguageDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(["standard", "exotic", "secret"]).default("exotic"),
  script: z.string().min(1),
  typicalSpeakers: z.string().default("Desconocidos"),
  description: z.string().default(""),
  runes: z.array(z.string().min(1)).min(1),
});

export const HomebrewEntrySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("item"),
    data: ItemDefinitionSchema,
  }),
  z.object({
    kind: z.literal("status_effect"),
    data: StatusEffectDefinitionSchema,
  }),
  z.object({
    kind: z.literal("weather"),
    data: WeatherDefinitionSchema,
  }),
  z.object({
    kind: z.literal("language"),
    data: LanguageDefinitionSchema,
  }),
  z.object({
    kind: z.literal("background"),
    data: BackgroundDefinitionSchema,
  }),
]);
export type HomebrewEntry = z.infer<typeof HomebrewEntrySchema>;

export const PackTypeSchema = z.enum(["base", "expansion", "session"]);
export type PackType = z.infer<typeof PackTypeSchema>;

export const HomebrewPackSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().default("1.0.0"),
  author: z.string().default("DM"),
  description: z.string().default(""),
  packType: PackTypeSchema.default("expansion"),
  basePackId: z.string().nullable().optional(),
  campaignId: z.string().nullable().optional(),
  entries: z.array(HomebrewEntrySchema).default([]),
});
export type HomebrewPack = z.infer<typeof HomebrewPackSchema>;

export interface EncodedPackMetadata {
  packType: PackType;
  basePackId: string | null;
  campaignId: string | null;
  entries: unknown[];
}

export function getSessionPackId(campaignId: string): string {
  const clean = campaignId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 30);
  return `sess-${clean}`.slice(0, 36);
}

/**
 * Serializa metadatos de jerarquía (`base` | `expansion` | `session`) junto a `entries`
 * dentro de la columna `entriesJson` de Appwrite sin requerir migración de esquema.
 */
export function encodePackEntriesJson(
  pack: Pick<HomebrewPack, "packType" | "basePackId" | "campaignId" | "entries">
): string {
  const packType: PackType = pack.packType ?? "expansion";
  const basePackId =
    packType === "base" ? null : (pack.basePackId ?? SRD_BASE_PACK_ID);
  const campaignId = packType === "session" ? (pack.campaignId ?? null) : null;
  return JSON.stringify({
    _v: 2,
    packType,
    basePackId,
    campaignId,
    entries: pack.entries,
  });
}

/**
 * Decodifica tanto el formato legado (array plano) como el envelope v2 con metadata.
 */
export function decodePackEntriesJson(rawJson: string): EncodedPackMetadata {
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (Array.isArray(parsed)) {
      return {
        packType: "expansion",
        basePackId: SRD_BASE_PACK_ID,
        campaignId: null,
        entries: parsed,
      };
    }
    if (parsed && typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>;
      const rawEntries = Array.isArray(obj.entries) ? obj.entries : [];
      const typeRes = PackTypeSchema.safeParse(obj.packType);
      const packType: PackType = typeRes.success ? typeRes.data : "expansion";
      const basePackId =
        packType === "base"
          ? null
          : typeof obj.basePackId === "string" && obj.basePackId.trim()
            ? obj.basePackId.trim()
            : SRD_BASE_PACK_ID;
      const campaignId =
        packType === "session" && typeof obj.campaignId === "string" && obj.campaignId.trim()
          ? obj.campaignId.trim()
          : null;
      return { packType, basePackId, campaignId, entries: rawEntries };
    }
  } catch {
    // Fallback abajo
  }
  return {
    packType: "expansion",
    basePackId: SRD_BASE_PACK_ID,
    campaignId: null,
    entries: [],
  };
}

/**
 * Construye el pack base oficial SRD 5.1 ES (solo lectura) para consulta en `/workshop`
 * y para alimentar selectores agrupados de condiciones/climas/idiomas.
 */
export function createOfficialSrdBasePack(): HomebrewPack {
  return HomebrewPackSchema.parse({
    id: SRD_BASE_PACK_ID,
    name: "SRD 5.1 ES Oficial (Base)",
    version: "5.1.0",
    author: "Duckgeon Master 2",
    description:
      "Catálogo raíz oficial con las 15 condiciones SRD 5.1, sentidos/visión, climas e idiomas base de la plataforma.",
    packType: "base",
    basePackId: null,
    campaignId: null,
    entries: [
      ...BUILTIN_STATUS_EFFECTS.map((data) => ({
        kind: "status_effect" as const,
        data,
      })),
      ...BUILTIN_WEATHERS.map((data) => ({
        kind: "weather" as const,
        data,
      })),
      ...BUILTIN_LANGUAGES.map((lang) => ({
        kind: "language" as const,
        data: {
          id: lang.id,
          name: lang.name,
          type: lang.type,
          script: lang.script,
          typicalSpeakers: lang.typicalSpeakers,
          description: lang.description,
          runes: [...lang.runes],
        },
      })),
    ],
  });
}

export interface SelectableConditionGroups {
  basePackName: string;
  baseConditions: StatusEffectDefinition[];
  packConditions: StatusEffectDefinition[];
}

export function collectSelectableConditionsForPack(params: {
  currentPack?: HomebrewPack | null;
  allPacks: readonly HomebrewPack[];
}): SelectableConditionGroups {
  const { currentPack, allPacks } = params;
  const resolvedBaseId =
    currentPack?.packType === "base"
      ? SRD_BASE_PACK_ID
      : (currentPack?.basePackId ?? SRD_BASE_PACK_ID);

  const customBase =
    resolvedBaseId && resolvedBaseId !== SRD_BASE_PACK_ID
      ? allPacks.find((p) => p.id === resolvedBaseId && p.packType === "base")
      : undefined;

  const baseConditions: StatusEffectDefinition[] = customBase
    ? customBase.entries
        .filter((e): e is Extract<HomebrewEntry, { kind: "status_effect" }> => e.kind === "status_effect")
        .map((e) => e.data)
    : [...BUILTIN_STATUS_EFFECTS];

  const baseIds = new Set(baseConditions.map((c) => c.id));
  const packConditions: StatusEffectDefinition[] = currentPack
    ? currentPack.entries
        .filter((e): e is Extract<HomebrewEntry, { kind: "status_effect" }> => e.kind === "status_effect")
        .map((e) => e.data)
        .filter((c) => !baseIds.has(c.id))
    : [];

  return {
    basePackName: customBase ? customBase.name : "Pack Base (SRD 5.1 ES)",
    baseConditions,
    packConditions,
  };
}

export interface WorkshopRegistryTargets {
  items?: ItemRegistry;
  engine?: EngineRegistries;
  languages?: LanguageRegistry;
  backgrounds?: BackgroundRegistry;
}

export function parseHomebrewPackJson(
  rawJson: string
): { ok: true; pack: HomebrewPack } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `JSON inválido: ${err.message}`
          : "No se pudo parsear el JSON.",
    };
  }

  const result = HomebrewPackSchema.safeParse(parsed);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path.join(".") || "raíz";
    return {
      ok: false,
      error: `Esquema inválido en "${path}": ${issue?.message ?? "error de validación"}`,
    };
  }

  return { ok: true, pack: result.data };
}

export function serializeHomebrewPack(pack: HomebrewPack): string {
  return JSON.stringify(HomebrewPackSchema.parse(pack), null, 2);
}

/**
 * Valida e inyecta todas las entradas de un pack Homebrew en los registros del motor.
 * Usa `upsert` para permitir recarga en caliente sin errores de duplicado.
 */
export function applyHomebrewPackToRegistries(
  pack: HomebrewPack,
  targets: WorkshopRegistryTargets
): { registeredIds: string[] } {
  const validated = HomebrewPackSchema.parse(pack);
  const registeredIds: string[] = [];

  for (const entry of validated.entries) {
    switch (entry.kind) {
      case "item":
        if (targets.items) {
          targets.items.upsert(entry.data);
          registeredIds.push(entry.data.id);
        }
        break;
      case "status_effect":
        if (targets.engine) {
          targets.engine.statusEffects.upsert(entry.data);
          registeredIds.push(entry.data.id);
        }
        break;
      case "weather":
        if (targets.engine) {
          targets.engine.weathers.upsert(entry.data);
          registeredIds.push(entry.data.id);
        }
        break;
      case "language":
        if (targets.languages) {
          const langDef: LanguageDefinition = {
            id: entry.data.id,
            name: entry.data.name,
            type: entry.data.type,
            script: entry.data.script,
            typicalSpeakers: entry.data.typicalSpeakers,
            description: entry.data.description,
            runes: entry.data.runes,
          };
          targets.languages.upsert(langDef);
          registeredIds.push(langDef.id);
        }
        break;
      case "background":
        if (targets.backgrounds) {
          targets.backgrounds.upsert(entry.data);
          registeredIds.push(entry.data.id);
        }
        break;
    }
  }

  return { registeredIds };
}

/**
 * Desregistra limpiamente las entradas de un pack Homebrew de los registros indicados.
 */
export function removeHomebrewPackFromRegistries(
  pack: HomebrewPack,
  targets: WorkshopRegistryTargets
): { removedIds: string[] } {
  const removedIds: string[] = [];

  for (const entry of pack.entries) {
    switch (entry.kind) {
      case "item":
        if (targets.items?.unregister(entry.data.id)) {
          removedIds.push(entry.data.id);
        }
        break;
      case "status_effect":
        if (targets.engine?.statusEffects.unregister(entry.data.id)) {
          removedIds.push(entry.data.id);
        }
        break;
      case "weather":
        if (targets.engine?.weathers.unregister(entry.data.id)) {
          removedIds.push(entry.data.id);
        }
        break;
      case "language":
        if (targets.languages?.unregister(entry.data.id)) {
          removedIds.push(entry.data.id);
        }
        break;
      case "background":
        if (targets.backgrounds?.unregister(entry.data.id)) {
          removedIds.push(entry.data.id);
        }
        break;
    }
  }

  return { removedIds };
}

/**
 * Pack Homebrew de ejemplo alineado con el One-Shot "La Cripta del Ojo Carmesí".
 */
export function createStarterCrimsonCryptPack(): HomebrewPack {
  const barazhadRunes = RUNIC_ALPHABETS.Barazhad
    ? [...RUNIC_ALPHABETS.Barazhad]
    : ["⛧", "⛥", "⛦", "⚚", "⚕"];

  return HomebrewPackSchema.parse({
    id: "pack-cripta-ojo-carmesi",
    name: "Pack La Cripta del Ojo Carmesí",
    version: "1.0.0",
    author: "Duckgeon Master 2",
    description:
      "Contenido extensible oficial para el one-shot de prueba: reliquia con visión oscura mágica, miasma reductor de visión, tormenta de ceniza y dialecto secreto.",
    packType: "expansion",
    basePackId: SRD_BASE_PACK_ID,
    campaignId: null,
    entries: [
      {
        kind: "item",
        data: {
          id: "amuleto_ojo_carmesi",
          name: "Amuleto del Ojo Carmesí",
          category: "magic_item",
          rarity: "raro",
          baseCostCopper: 65000,
          weightLbs: 0.5,
          equipSlot: "amulet",
          requiresAttunement: true,
          stackable: false,
          consumeOnUse: false,
          passiveModifiers: [
            {
              kind: "vision_sense",
              sense: "darkvision",
              rangeFeet: 120,
              piercesMagicalDarkness: true,
              reason: "Ojo Carmesí",
            },
          ],
          useActions: [{ kind: "temp_hp", amount: 8 }],
          description:
            "Requiere sintonización. Otorga visión en la oscuridad 120 pies que perfora oscuridad mágica y permite absorber 8 PG temporales.",
        },
      },
      {
        kind: "status_effect",
        data: {
          id: "miasma_carmesi",
          name: "Miasma Carmesí",
          category: "debuff",
          description:
            "Niebla profana que limita la visión a 10 pies e impone desventaja en los ataques.",
          icon: "cloud-fog",
          stackable: false,
          modifiers: [
            {
              kind: "vision_cap",
              maxRangeFeet: 10,
              reason: "Miasma Carmesí (límite 10 pies)",
              appliesToSenses: ["normal", "darkvision"],
            },
            {
              kind: "roll_modifier",
              scope: "attack",
              mode: "disadvantage",
              reason: "Miasma Carmesí",
            },
          ],
        },
      },
      {
        kind: "weather",
        data: {
          id: "tormenta_ceniza",
          name: "Tormenta de Ceniza",
          description:
            "Cenizas ardientes que dificultan el avance y limitan la visibilidad a 20 pies.",
          icon: "wind",
          movementCostMultiplier: 1.5,
          visionCapFeet: 20,
          obscurement: "lightly_obscured",
          effects: [],
          canvasOverlayId: "weather_fog",
        },
      },
      {
        kind: "language",
        data: {
          id: "antiguo_carmesi",
          name: "Antiguo Carmesí",
          type: "secret",
          script: "Barazhad",
          typicalSpeakers: "Cultistas del Ojo Carmesí y nigromantes antiguos",
          description:
            "Dialecto ritual cifrado con runas Barazhad usado en los textos de Malakor.",
          runes: barazhadRunes,
        },
      },
    ],
  });
}
