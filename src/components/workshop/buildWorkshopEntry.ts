import {
  RUNIC_ALPHABETS,
  type EffectTrigger,
  type EquipSlot,
  type HomebrewEntry,
  type ItemCategory,
  type ItemDefinition,
  type StatusEffectDefinition,
} from "@engine";
import type { ItemExtraModifierDraft } from "./WorkshopRulesBuilder";

export type WorkshopEntryDraft = {
  tab: HomebrewEntry["kind"];
  name: string;
  description: string;
  itemCategory: ItemCategory;
  itemRarity?: ItemDefinition["rarity"];
  itemCostCopper: number;
  itemHeal: string;
  itemAcBonus: number;
  itemEquipSlot?: EquipSlot;
  itemRequiresAttunement?: boolean;
  itemDarkvisionFeet?: string;
  itemBrightLightFeet?: string;
  itemDimLightFeet?: string;
  itemExtraModifiers?: readonly ItemExtraModifierDraft[];
  effectCategory?: StatusEffectDefinition["category"];
  effectTriggers?: readonly EffectTrigger[];
  visionCap: string;
  darkvisionFeet: string;
  effectAcBonus: number;
  attackDisadv: boolean;
  weatherCap: number;
  weatherMoveMult: number;
  langType: "standard" | "exotic" | "secret";
  langScript: string;
  bgTagline: string;
  bgSkills: string;
  bgFeatureName: string;
  bgFeatureDesc: string;
  bgGold: number;
  bgBonusLangs: number;
};

export function slugifyWorkshopId(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || `hb_${Date.now().toString(36)}`
  );
}

export function buildWorkshopEntry(s: WorkshopEntryDraft): HomebrewEntry {
  const id = slugifyWorkshopId(s.name);
  const desc = s.description.trim();

  if (s.tab === "item") {
    const passiveModifiers: Extract<HomebrewEntry, { kind: "item" }>["data"]["passiveModifiers"] = [];
    if (s.itemAcBonus) {
      passiveModifiers.push({ kind: "stat_bonus", target: "ac", value: s.itemAcBonus, reason: s.name });
    }
    if (s.itemDarkvisionFeet && Number(s.itemDarkvisionFeet) > 0) {
      passiveModifiers.push({
        kind: "vision_sense",
        sense: "darkvision",
        rangeFeet: Math.floor(Number(s.itemDarkvisionFeet)),
        reason: s.name,
      });
    }
    if (s.itemBrightLightFeet && Number(s.itemBrightLightFeet) > 0) {
      const bright = Math.floor(Number(s.itemBrightLightFeet));
      const dim =
        s.itemDimLightFeet !== undefined && s.itemDimLightFeet.trim() !== ""
          ? Math.max(0, Math.floor(Number(s.itemDimLightFeet)))
          : bright;
      passiveModifiers.push({
        kind: "light_source",
        brightRadiusFeet: bright,
        dimRadiusFeet: dim,
        reason: s.name,
      });
    }
    for (const extra of s.itemExtraModifiers ?? []) {
      if (extra.kind === "save_bonus") {
        passiveModifiers.push({
          kind: "save_bonus",
          value: extra.value,
          ...(extra.ability ? { ability: extra.ability } : {}),
          ...(extra.againstCondition ? { againstCondition: extra.againstCondition } : {}),
          reason: s.name,
        });
      } else {
        passiveModifiers.push({
          kind: "damage_trait",
          mode: extra.mode,
          damageType: extra.damageType,
          reason: s.name,
        });
      }
    }
    const chosenSlot: EquipSlot =
      s.itemEquipSlot && s.itemEquipSlot !== "none"
        ? s.itemEquipSlot
        : passiveModifiers.length > 0 || s.itemRequiresAttunement
          ? "amulet"
          : "none";

    return {
      kind: "item",
      data: {
        id,
        name: s.name,
        category: s.itemCategory,
        rarity: s.itemRarity ?? (s.itemCategory === "magic_item" ? "poco_comun" : "comun"),
        baseCostCopper: Math.max(0, Math.floor(s.itemCostCopper)),
        weightLbs: 1,
        equipSlot: chosenSlot,
        requiresAttunement: Boolean(s.itemRequiresAttunement),
        stackable: s.itemCategory === "consumable",
        consumeOnUse: Boolean(s.itemHeal.trim()),
        passiveModifiers,
        useActions: s.itemHeal.trim() ? [{ kind: "heal", formula: s.itemHeal.trim() }] : [],
        description: desc || "Objeto homebrew creado en el Taller.",
      },
    };
  }

  if (s.tab === "status_effect") {
    const modifiers: Extract<HomebrewEntry, { kind: "status_effect" }>["data"]["modifiers"] = [];
    if (s.visionCap !== "" && Number(s.visionCap) >= 0) {
      modifiers.push({
        kind: "vision_cap",
        maxRangeFeet: Math.floor(Number(s.visionCap)),
        reason: `${s.name} (máx. ${s.visionCap} pies)`,
        appliesToSenses: ["normal", "darkvision"],
      });
    }
    if (s.darkvisionFeet !== "" && Number(s.darkvisionFeet) > 0) {
      modifiers.push({
        kind: "vision_sense",
        sense: "darkvision",
        rangeFeet: Math.floor(Number(s.darkvisionFeet)),
        reason: s.name,
      });
    }
    if (s.effectAcBonus !== 0) {
      modifiers.push({ kind: "stat_bonus", target: "ac", value: s.effectAcBonus, reason: s.name });
    }
    if (s.attackDisadv) {
      modifiers.push({ kind: "roll_modifier", scope: "attack", mode: "disadvantage", reason: s.name });
    }
    return {
      kind: "status_effect",
      data: {
        id,
        name: s.name,
        category: s.effectCategory ?? "debuff",
        description: desc || "Estado personalizado del Taller.",
        icon: "sparkles",
        stackable: false,
        modifiers,
        triggers: [...(s.effectTriggers ?? [])],
      },
    };
  }

  if (s.tab === "weather") {
    return {
      kind: "weather",
      data: {
        id,
        name: s.name,
        description: desc || "Clima personalizado del Taller.",
        icon: "cloud-fog",
        movementCostMultiplier: Math.max(1, Number(s.weatherMoveMult) || 1),
        visionCapFeet: Math.max(0, Math.floor(Number(s.weatherCap) || 0)),
        obscurement: "lightly_obscured",
        effects: [],
        canvasOverlayId: "weather_fog",
      },
    };
  }

  if (s.tab === "background") {
    const skills = s.bgSkills
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    return {
      kind: "background",
      data: {
        id,
        name: s.name,
        tagline: s.bgTagline.trim() || "Trasfondo personalizado de campaña",
        description: desc || "Trasfondo creado en el Taller.",
        skillProficiencies: skills.length > 0 ? skills : ["Percepción"],
        toolOrLanguageProficiencies:
          s.bgBonusLangs > 0
            ? `${s.bgBonusLangs} idioma(s) adicional(es) a elección`
            : "Según acuerdo con el DM",
        bonusLanguagesCount: Math.max(0, Math.min(4, Math.floor(s.bgBonusLangs))),
        feature: {
          name: s.bgFeatureName.trim() || "Rasgo de origen",
          description: s.bgFeatureDesc.trim() || "Beneficio narrativo definido por el DM.",
        },
        startingGold: Math.max(0, Math.floor(s.bgGold)),
        startingEquipment: [],
      },
    };
  }

  const runes = RUNIC_ALPHABETS[s.langScript] ?? RUNIC_ALPHABETS.Dethek ?? ["ᚨ", "ᛒ", "ᚲ"];
  return {
    kind: "language",
    data: {
      id,
      name: s.name,
      type: s.langType,
      script: s.langScript,
      typicalSpeakers: "Cultos y pueblos de la campaña",
      description: desc || "Idioma homebrew cifrado con runas.",
      runes: [...runes],
    },
  };
}
