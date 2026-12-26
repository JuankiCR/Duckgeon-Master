import { z } from "zod";
import {
  evaluateModifiers,
  resolveEffectiveVision,
  VisionSenseSchema,
  type EvaluatedModifiers,
  type ResolvedVision,
  type SceneVisionEnvironment,
  type StatusEffectDefinition,
} from "../extensibility/modifiers";
import type { EngineRegistries } from "../extensibility/builtinRegistry";
import {
  calculateEncumbrance,
  calculateWalletWeightLbs,
  WalletSchema,
  type EncumbranceResult,
} from "../economy/currency";
import {
  calculateArmorClass,
  getAbilityModifier,
  getProficiencyBonus,
} from "../rules/character";
import { rollDiceFormula, type RngFn } from "../rules/dice";
import { MortalityStateSchema } from "../schemas/campaign";
import type { ItemRegistry } from "../items/catalog";
import { ItemInstanceSchema, type ItemDefinition } from "../items/types";
import {
  findBackground,
  type BackgroundDefinition,
  type BackgroundRegistry,
} from "./backgrounds";
import { calculateSkillBonuses, type ComputedSkillBonus } from "./skills";

export const MAX_ATTUNEMENT_SLOTS = 3;

export const CharacterAbilitiesSchema = z.object({
  str: z.number().int().min(1).max(30),
  dex: z.number().int().min(1).max(30),
  con: z.number().int().min(1).max(30),
  int: z.number().int().min(1).max(30),
  wis: z.number().int().min(1).max(30),
  cha: z.number().int().min(1).max(30),
});

export const CharacterSheetSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  campaignId: z.string().optional(),
  name: z.string().min(1),
  race: z.string().min(1),
  characterClass: z.string().min(1),
  background: z.string().default("Aventurero"),
  backgroundId: z.string().optional(),
  alignment: z.string().optional(),
  avatarUrl: z.string().optional(),
  skillProficiencies: z.array(z.string()).optional(),
  classSkillProficiencies: z.array(z.string()).optional(),
  selectedSpells: z.array(z.string()).optional(),
  backgroundGearNotes: z.array(z.string()).optional(),
  level: z.number().int().min(1).max(20).default(1),
  xp: z.number().int().min(0).default(0),
  pendingMilestoneLevels: z.number().int().min(0).optional(),
  abilities: CharacterAbilitiesSchema,
  maxHp: z.number().int().min(1),
  currentHp: z.number().int().min(0),
  tempHp: z.number().int().min(0).default(0),
  baseSpeedFeet: z.number().int().min(0).default(30),
  hitDice: z.object({
    face: z.number().int().positive(),
    total: z.number().int().min(1),
    available: z.number().int().min(0),
  }),
  spellSlots: z
    .array(
      z.object({
        level: z.number().int().min(1).max(9),
        total: z.number().int().min(0),
        used: z.number().int().min(0),
      })
    )
    .default([]),
  senses: z
    .array(VisionSenseSchema)
    .default([{ type: "normal", rangeFeet: 120 }]),
  knownLanguages: z.array(z.string()).default(["Común"]),
  activeEffectIds: z.array(z.string()).default([]),
  mortalityState: MortalityStateSchema.default("alive"),
  deathSaves: z
    .object({
      successes: z.number().int().min(0).max(3),
      failures: z.number().int().min(0).max(3),
    })
    .default({ successes: 0, failures: 0 }),
  sheetLocked: z.boolean().default(false),
  wallet: WalletSchema.default({ pc: 0, pp: 0, pe: 0, po: 0, ppt: 0 }),
  inventory: z.array(ItemInstanceSchema).default([]),
});
export type CharacterSheet = z.infer<typeof CharacterSheetSchema>;

export interface DerivedWeaponSummary {
  instanceId: string;
  name: string;
  attackBonus: number;
  damageFormula: string;
  damageBonus: number;
  damageType: string;
  rangeNormalFeet: number;
  rangeMaxFeet: number;
}

export interface EffectiveCharacterStats {
  proficiencyBonus: number;
  effectiveAc: number;
  effectiveSpeedFeet: number;
  carriedWeightLbs: number;
  backgroundEquipmentWeightLbs: number;
  encumbrance: EncumbranceResult;
  attunedCount: number;
  effectiveVision: ResolvedVision;
  evaluatedModifiers: EvaluatedModifiers;
  equippedWeapons: DerivedWeaponSummary[];
  resolvedBackground?: BackgroundDefinition;
  skillBonuses: ComputedSkillBonus[];
}

function isItemEffectActive(
  def: ItemDefinition,
  equippedSlot: string | undefined,
  attuned: boolean
): boolean {
  if (!equippedSlot || equippedSlot === "none") return false;
  if (def.requiresAttunement && !attuned) return false;
  return true;
}

/**
 * Pipeline puro y determinista de estadísticas efectivas de personaje.
 * Combina atributos + equipo equipado/sintonizado + condiciones + clima + sobrecarga 5e.
 */
export function deriveEffectiveCharacterStats(
  sheet: CharacterSheet,
  itemRegistry: ItemRegistry,
  engineRegistries: EngineRegistries,
  environment: SceneVisionEnvironment = { lighting: "bright" },
  backgroundRegistry?: BackgroundRegistry
): EffectiveCharacterStats {
  const proficiencyBonus = getProficiencyBonus(sheet.level);
  const strMod = getAbilityModifier(sheet.abilities.str);
  const dexMod = getAbilityModifier(sheet.abilities.dex);

  let armorBaseAc: number | null = null;
  let armorDexCap: "full" | "max_2" | "none" | null = null;
  let shieldEquipped = false;
  let itemsWeight = 0;
  let attunedCount = 0;

  const syntheticEffects: StatusEffectDefinition[] = [];
  const equippedWeapons: DerivedWeaponSummary[] = [];

  for (const id of sheet.activeEffectIds) {
    const def = engineRegistries.statusEffects.get(id);
    if (def) syntheticEffects.push(def);
  }

  for (const inst of sheet.inventory) {
    const def = itemRegistry.get(inst.definitionId);
    if (!def) continue;

    itemsWeight += def.weightLbs * inst.quantity;
    if (inst.attuned) attunedCount += 1;

    if (!isItemEffectActive(def, inst.equippedSlot, inst.attuned)) continue;

    if (def.armorSpec) {
      if (def.armorSpec.isShield) {
        shieldEquipped = true;
      } else {
        armorBaseAc = def.armorSpec.baseAc;
        armorDexCap = def.armorSpec.dexCap;
      }
    }

    if (def.passiveModifiers.length > 0) {
      syntheticEffects.push({
        id: `item:${inst.instanceId}`,
        name: inst.customName ?? def.name,
        category: "item",
        description: def.description,
        icon: "sparkles",
        stackable: true,
        modifiers: def.passiveModifiers,
      });
    }

    if (def.weaponSpec) {
      const abilityMod =
        def.weaponSpec.attackAbility === "dex"
          ? dexMod
          : def.weaponSpec.attackAbility === "finesse"
            ? Math.max(strMod, dexMod)
            : strMod;
      const magicBonus = def.weaponSpec.magicBonus ?? 0;
      equippedWeapons.push({
        instanceId: inst.instanceId,
        name: inst.customName ?? def.name,
        attackBonus: proficiencyBonus + abilityMod + magicBonus,
        damageFormula: def.weaponSpec.damageFormula,
        damageBonus: abilityMod + magicBonus,
        damageType: def.weaponSpec.damageType,
        rangeNormalFeet: def.weaponSpec.rangeNormalFeet,
        rangeMaxFeet: def.weaponSpec.rangeMaxFeet,
      });
    }
  }

  const resolvedBackground = findBackground(
    sheet.backgroundId ?? sheet.background,
    backgroundRegistry
  );
  const backgroundEquipmentWeightLbs = resolvedBackground
    ? resolvedBackground.startingEquipment.reduce(
        (sum, item) => sum + item.weightLbs * item.quantity,
        0
      )
    : 0;
  const combinedProficiencies = Array.from(
    new Set([
      ...(sheet.skillProficiencies ?? []),
      ...(sheet.classSkillProficiencies ?? []),
      ...(resolvedBackground?.skillProficiencies ?? []),
    ])
  );
  const skillBonuses = calculateSkillBonuses(
    sheet.abilities,
    sheet.level,
    combinedProficiencies
  );

  const walletWeight = calculateWalletWeightLbs(sheet.wallet);
  const carriedWeightLbs = Number(
    (itemsWeight + walletWeight + backgroundEquipmentWeightLbs).toFixed(2)
  );
  const encumbrance = calculateEncumbrance(sheet.abilities.str, carriedWeightLbs);

  const evaluatedModifiers = evaluateModifiers(
    syntheticEffects,
    environment.weather
  );

  const effectiveAc = calculateArmorClass({
    abilities: sheet.abilities,
    armorBaseAc,
    armorDexCap,
    shieldEquipped,
    modifiers: evaluatedModifiers,
  });

  const rawSpeed = Math.max(
    0,
    sheet.baseSpeedFeet +
      evaluatedModifiers.statBonuses.speed -
      encumbrance.speedPenaltyFeet
  );
  const effectiveSpeedFeet = Math.round(
    rawSpeed * evaluatedModifiers.speedMultiplier
  );

  const effectiveVision = resolveEffectiveVision(
    sheet.senses,
    syntheticEffects,
    environment
  );

  return {
    proficiencyBonus,
    effectiveAc,
    effectiveSpeedFeet,
    carriedWeightLbs,
    backgroundEquipmentWeightLbs: Number(backgroundEquipmentWeightLbs.toFixed(2)),
    encumbrance,
    attunedCount,
    effectiveVision,
    evaluatedModifiers,
    equippedWeapons,
    resolvedBackground,
    skillBonuses,
  };
}

export function applyShortRest(
  sheet: CharacterSheet,
  hitDiceToSpend: number,
  rng?: RngFn
): { sheet: CharacterSheet; healedAmount: number; diceSpent: number; log: string } {
  if (sheet.sheetLocked || sheet.mortalityState === "permadead") {
    return {
      sheet,
      healedAmount: 0,
      diceSpent: 0,
      log: "La ficha está bloqueada por muerte permanente.",
    };
  }

  const diceSpent = Math.max(
    0,
    Math.min(sheet.hitDice.available, Math.floor(hitDiceToSpend))
  );
  const conMod = getAbilityModifier(sheet.abilities.con);
  let healed = 0;

  for (let i = 0; i < diceSpent; i++) {
    const roll = rollDiceFormula(`1d${sheet.hitDice.face}`, { rng });
    healed += Math.max(1, roll.total + conMod);
  }

  const nextHp = Math.min(sheet.maxHp, sheet.currentHp + healed);
  const actualHealed = nextHp - sheet.currentHp;

  return {
    sheet: {
      ...sheet,
      currentHp: nextHp,
      mortalityState: nextHp > 0 ? "alive" : sheet.mortalityState,
      deathSaves: nextHp > 0 ? { successes: 0, failures: 0 } : sheet.deathSaves,
      hitDice: {
        ...sheet.hitDice,
        available: sheet.hitDice.available - diceSpent,
      },
    },
    healedAmount: actualHealed,
    diceSpent,
    log: `Descanso corto: gastó ${diceSpent} dado(s) de golpe y recuperó ${actualHealed} PG.`,
  };
}

export function applyLongRest(
  sheet: CharacterSheet
): { sheet: CharacterSheet; log: string } {
  if (sheet.sheetLocked || sheet.mortalityState === "permadead") {
    return { sheet, log: "La ficha está bloqueada por muerte permanente." };
  }

  const recoveredDice = Math.max(1, Math.floor(sheet.hitDice.total / 2));
  const nextAvailable = Math.min(
    sheet.hitDice.total,
    sheet.hitDice.available + recoveredDice
  );

  return {
    sheet: {
      ...sheet,
      currentHp: sheet.maxHp,
      tempHp: 0,
      mortalityState: "alive",
      deathSaves: { successes: 0, failures: 0 },
      hitDice: { ...sheet.hitDice, available: nextAvailable },
      spellSlots: sheet.spellSlots.map((s) => ({ ...s, used: 0 })),
    },
    log: `Descanso largo: PG al máximo (${sheet.maxHp}), espacios de conjuro restaurados y +${recoveredDice} dado(s) de golpe.`,
  };
}
