import { z } from "zod";
import {
  BackgroundDefinitionSchema,
  type BackgroundRegistry,
} from "../character/backgrounds";
import type { EngineRegistries } from "../extensibility/builtinRegistry";
import {
  StatusEffectDefinitionSchema,
  WeatherDefinitionSchema,
} from "../extensibility/modifiers";
import type { ItemRegistry } from "../items/catalog";
import { ItemDefinitionSchema } from "../items/types";
import {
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

export const HomebrewPackSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().default("1.0.0"),
  author: z.string().default("DM"),
  description: z.string().default(""),
  entries: z.array(HomebrewEntrySchema).default([]),
});
export type HomebrewPack = z.infer<typeof HomebrewPackSchema>;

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
