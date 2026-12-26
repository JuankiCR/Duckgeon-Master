import { z } from "zod";
import { ModifierEffectSchema } from "../extensibility/modifiers";

export const CurrencySchema = z.object({
  name: z.string().min(1),
  code: z.enum(["pc", "pp", "pe", "po", "ppt"]),
  copperValue: z.number().int().positive(),
  goldValue: z.number().positive(),
  weightLbsPerCoin: z.number().min(0),
  description: z.string(),
});
export type Currency = z.infer<typeof CurrencySchema>;

export const ConditionSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  effects: z.string(),
});
export type Condition = z.infer<typeof ConditionSchema>;

export const EquipmentSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  category: z.string().min(1),
  subcategory: z.string().nullable().optional(),
  costCopper: z.number().int().min(0),
  costDisplay: z.string(),
  weightLbs: z.number().min(0),
  damageDice: z.string().nullable().optional(),
  damageType: z.string().nullable().optional(),
  acBase: z.number().int().min(0).nullable().optional(),
  acDexBonus: z.string().nullable().optional(),
  stealthDisadvantage: z.boolean().default(false),
  strengthRequirement: z.number().int().min(0).default(0),
  properties: z.array(z.string()).default([]),
  description: z.string().default(""),
  effects: z.array(ModifierEffectSchema).optional(),
});
export type Equipment = z.infer<typeof EquipmentSchema>;

export const SpellSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  level: z.number().int().min(0).max(9),
  school: z.string().min(1),
  castingTime: z.string().min(1),
  rangeArea: z.string().min(1),
  componentV: z.boolean().default(false),
  componentS: z.boolean().default(false),
  componentM: z.boolean().default(false),
  materialDesc: z.string().nullable().optional(),
  materialCostGold: z.number().min(0).nullable().optional(),
  materialConsumed: z.boolean().default(false),
  duration: z.string().min(1),
  concentration: z.boolean().default(false),
  ritual: z.boolean().default(false),
  classes: z.array(z.string()).default([]),
  description: z.string().default(""),
  higherLevels: z.string().nullable().optional(),
});
export type Spell = z.infer<typeof SpellSchema>;

export const MonsterSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  size: z.string().min(1),
  type: z.string().min(1),
  alignment: z.string().default("Neutral"),
  armorClass: z.number().int().min(0),
  armorType: z.string().nullable().optional(),
  hitPoints: z.number().int().min(1),
  hitDice: z.string().default("1d8"),
  speed: z.string().default("9 m"),
  str: z.number().int().min(1),
  dex: z.number().int().min(1),
  con: z.number().int().min(1),
  int: z.number().int().min(1),
  wis: z.number().int().min(1),
  cha: z.number().int().min(1),
  savingThrows: z.string().nullable().optional(),
  skills: z.string().nullable().optional(),
  damageVulnerabilities: z.string().nullable().optional(),
  damageResistances: z.string().nullable().optional(),
  damageImmunities: z.string().nullable().optional(),
  conditionImmunities: z.string().nullable().optional(),
  senses: z.string().default("Percepción pasiva 10"),
  languages: z.string().default("—"),
  challengeRating: z.union([z.string(), z.number()]).transform(String),
  xp: z.number().int().min(0).default(0),
  specialTraits: z.string().nullable().optional(),
  actions: z.union([z.string(), z.array(z.unknown())]).optional(),
  reactions: z.string().nullable().optional(),
  legendaryActions: z.string().nullable().optional(),
});
export type Monster = z.infer<typeof MonsterSchema>;

export const MagicItemSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  category: z.string().min(1),
  rarity: z.string().min(1),
  requiresAttunement: z.boolean().default(false),
  attunementDetails: z.string().nullable().optional(),
  description: z.string().default(""),
  effects: z.array(ModifierEffectSchema).optional(),
});
export type MagicItem = z.infer<typeof MagicItemSchema>;

export const RaceSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  subrace: z.string().nullable().optional(),
  size: z.string().default("Medio"),
  speed: z.number().int().min(0).default(30),
  strBonus: z.number().int().default(0),
  dexBonus: z.number().int().default(0),
  conBonus: z.number().int().default(0),
  intBonus: z.number().int().default(0),
  wisBonus: z.number().int().default(0),
  chaBonus: z.number().int().default(0),
  languages: z.array(z.string()).default(["Común"]),
  traitsSummary: z.string().default(""),
  description: z.string().default(""),
});
export type Race = z.infer<typeof RaceSchema>;

export const CharacterClassSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  hitDie: z.number().int().positive(),
  primaryAbility: z.string().min(1),
  savingThrows: z.array(z.string()).default([]),
  armorProficiencies: z.array(z.string()).default([]),
  weaponProficiencies: z.array(z.string()).default([]),
  spellcastingAbility: z.string().nullable().optional(),
  description: z.string().default(""),
});
export type CharacterClass = z.infer<typeof CharacterClassSchema>;
