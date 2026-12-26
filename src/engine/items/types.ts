import { z } from "zod";
import { ModifierEffectSchema } from "../extensibility/modifiers";

export const EquipSlotSchema = z.enum([
  "main_hand",
  "off_hand",
  "armor",
  "head",
  "cloak",
  "ring_1",
  "ring_2",
  "amulet",
  "boots",
  "none",
]);
export type EquipSlot = z.infer<typeof EquipSlotSchema>;

export const ItemCategorySchema = z.enum([
  "weapon",
  "armor",
  "shield",
  "consumable",
  "magic_item",
  "ammo",
  "gear",
  "quest",
]);
export type ItemCategory = z.infer<typeof ItemCategorySchema>;

export const ItemActionEffectSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("heal"),
    formula: z.string().min(1),
  }),
  z.object({
    kind: z.literal("temp_hp"),
    amount: z.number().int().min(1),
  }),
  z.object({
    kind: z.literal("apply_effect"),
    effectId: z.string().min(1),
  }),
  z.object({
    kind: z.literal("cure_effects"),
    effectIds: z.array(z.string().min(1)).min(1),
  }),
  z.object({
    kind: z.literal("damage_target"),
    formula: z.string().min(1),
    damageType: z.string().min(1),
  }),
  z.object({
    kind: z.literal("custom_log"),
    message: z.string().min(1),
  }),
]);
export type ItemActionEffect = z.infer<typeof ItemActionEffectSchema>;

export const ArmorSpecSchema = z.object({
  baseAc: z.number().int().min(0),
  dexCap: z.enum(["full", "max_2", "none"]),
  isShield: z.boolean().optional(),
});
export type ArmorSpec = z.infer<typeof ArmorSpecSchema>;

export const WeaponSpecSchema = z.object({
  damageFormula: z.string().min(1),
  damageType: z.string().min(1),
  attackAbility: z.enum(["str", "dex", "finesse"]),
  rangeNormalFeet: z.number().int().min(5),
  rangeMaxFeet: z.number().int().min(5),
  magicBonus: z.number().int().default(0),
  twoHanded: z.boolean().optional(),
});
export type WeaponSpec = z.infer<typeof WeaponSpecSchema>;

export const ItemDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: ItemCategorySchema,
  rarity: z
    .enum(["comun", "poco_comun", "raro", "muy_raro", "legendario"])
    .default("comun"),
  baseCostCopper: z.number().int().min(0),
  weightLbs: z.number().min(0),
  equipSlot: EquipSlotSchema.default("none"),
  requiresAttunement: z.boolean().default(false),
  stackable: z.boolean().default(false),
  maxCharges: z.number().int().positive().optional(),
  consumeOnUse: z.boolean().default(false),
  armorSpec: ArmorSpecSchema.optional(),
  weaponSpec: WeaponSpecSchema.optional(),
  passiveModifiers: z.array(ModifierEffectSchema).default([]),
  useActions: z.array(ItemActionEffectSchema).default([]),
  description: z.string().default(""),
});
export type ItemDefinition = z.infer<typeof ItemDefinitionSchema>;

export const ItemInstanceSchema = z.object({
  instanceId: z.string().min(1),
  definitionId: z.string().min(1),
  quantity: z.number().int().min(1).default(1),
  equippedSlot: EquipSlotSchema.optional(),
  attuned: z.boolean().default(false),
  chargesRemaining: z.number().int().min(0).optional(),
  customName: z.string().optional(),
});
export type ItemInstance = z.infer<typeof ItemInstanceSchema>;
