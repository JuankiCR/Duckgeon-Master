import { z } from "zod";

export const SenseTypeSchema = z.enum([
  "normal",
  "darkvision",
  "blindsight",
  "tremorsense",
  "truesight",
]);
export type SenseType = z.infer<typeof SenseTypeSchema>;

export const LightingLevelSchema = z.enum([
  "bright",
  "dim",
  "darkness",
  "magical_darkness",
]);
export type LightingLevel = z.infer<typeof LightingLevelSchema>;

export const VisionSenseSchema = z.object({
  type: SenseTypeSchema,
  rangeFeet: z.number().int().min(0),
  piercesMagicalDarkness: z.boolean().optional(),
});
export type VisionSense = z.infer<typeof VisionSenseSchema>;

export const StatTargetSchema = z.enum([
  "ac",
  "speed",
  "attack",
  "damage",
  "save",
  "initiative",
  "perception",
]);
export type StatTarget = z.infer<typeof StatTargetSchema>;

export const RollScopeSchema = z.enum([
  "attack",
  "attack_against",
  "save",
  "ability_check",
  "perception_sight",
]);
export type RollScope = z.infer<typeof RollScopeSchema>;

export const RollModeSchema = z.enum([
  "advantage",
  "disadvantage",
  "auto_fail",
  "auto_crit_within_5ft",
]);
export type RollMode = z.infer<typeof RollModeSchema>;

export const ObscurementLevelSchema = z.enum([
  "lightly_obscured",
  "heavily_obscured",
]);
export type ObscurementLevel = z.infer<typeof ObscurementLevelSchema>;

export const AbilityShortSchema = z.enum([
  "str",
  "dex",
  "con",
  "int",
  "wis",
  "cha",
]);
export type AbilityShort = z.infer<typeof AbilityShortSchema>;

export const EffectTriggerEventSchema = z.enum([
  "on_turn_start",
  "on_turn_end",
  "on_concentration_start",
  "on_cast_spell",
]);
export type EffectTriggerEvent = z.infer<typeof EffectTriggerEventSchema>;

export const EffectTriggerSchema = z.object({
  id: z.string().min(1),
  event: EffectTriggerEventSchema,
  saveAbility: AbilityShortSchema.optional(),
  saveDc: z.number().int().min(1).max(30).optional(),
  damageFormula: z.string().min(1).optional(),
  damageType: z.string().min(1).optional(),
  applyAttackDisadvantageThisTurn: z.boolean().optional(),
  applyConditionId: z.string().min(1).optional(),
  endEffectOnSaveSuccess: z.boolean().optional(),
  suppressOnSaveSuccess: z.boolean().optional(),
  note: z.string().optional(),
});
export type EffectTrigger = z.infer<typeof EffectTriggerSchema>;

export const ModifierEffectSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("stat_bonus"),
    target: StatTargetSchema,
    value: z.number(),
    reason: z.string().optional(),
  }),
  z.object({
    kind: z.literal("speed_multiplier"),
    multiplier: z.number().min(0),
    reason: z.string().optional(),
  }),
  z.object({
    kind: z.literal("roll_modifier"),
    scope: RollScopeSchema,
    mode: RollModeSchema,
    reason: z.string().optional(),
  }),
  z.object({
    kind: z.literal("vision_sense"),
    sense: SenseTypeSchema,
    rangeFeet: z.number().int().min(0),
    piercesMagicalDarkness: z.boolean().optional(),
    reason: z.string().optional(),
  }),
  z.object({
    kind: z.literal("vision_cap"),
    maxRangeFeet: z.number().int().min(0),
    reason: z.string(),
    appliesToSenses: z.array(SenseTypeSchema).optional(),
  }),
  z.object({
    kind: z.literal("obscurement"),
    level: ObscurementLevelSchema,
    beyondFeet: z.number().int().min(0),
    reason: z.string().optional(),
  }),
  z.object({
    kind: z.literal("damage_trait"),
    mode: z.enum(["resistance", "immunity", "vulnerability"]),
    damageType: z.string().min(1),
    reason: z.string().optional(),
  }),
  z.object({
    kind: z.literal("light_source"),
    brightRadiusFeet: z.number().int().min(0),
    dimRadiusFeet: z.number().int().min(0).default(0),
    reason: z.string().optional(),
  }),
  z.object({
    kind: z.literal("save_bonus"),
    value: z.number().int(),
    ability: AbilityShortSchema.optional(),
    againstCondition: z.string().min(1).optional(),
    reason: z.string().optional(),
  }),
]);
export type ModifierEffect = z.infer<typeof ModifierEffectSchema>;

export const StatusEffectCategorySchema = z.enum([
  "condition",
  "buff",
  "debuff",
  "racial",
  "class_feature",
  "item",
  "spell",
  "weather",
]);
export type StatusEffectCategory = z.infer<typeof StatusEffectCategorySchema>;

export const StatusEffectDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: StatusEffectCategorySchema,
  description: z.string(),
  icon: z.string().default("sparkles"),
  stackable: z.boolean().default(false),
  modifiers: z.array(ModifierEffectSchema).default([]),
  triggers: z.array(EffectTriggerSchema).optional(),
});
export type StatusEffectDefinition = z.infer<typeof StatusEffectDefinitionSchema>;

export const WeatherDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  icon: z.string().default("cloud"),
  movementCostMultiplier: z.number().min(1).default(1),
  visionCapFeet: z.number().int().min(0).optional(),
  obscurement: ObscurementLevelSchema.optional(),
  effects: z.array(ModifierEffectSchema).default([]),
  canvasOverlayId: z.string().optional(),
});
export type WeatherDefinition = z.infer<typeof WeatherDefinitionSchema>;

export interface SceneVisionEnvironment {
  lighting: LightingLevel;
  weather?: WeatherDefinition;
  normalBrightRangeFeet?: number;
}

export type EffectiveVisionMode =
  | "normal"
  | "dim_grayscale"
  | "blind"
  | "special";

export interface ResolvedVision {
  effectiveRangeFeet: number;
  visionMode: EffectiveVisionMode;
  sightDisadvantage: boolean;
  sightAutoFail: boolean;
  activeSenses: VisionSense[];
  appliedReasons: string[];
}

const DEFAULT_BRIGHT_VISION_FEET = 120;
const NON_SIGHT_SENSES = new Set<SenseType>(["blindsight", "tremorsense"]);

function collectAllModifiers(
  activeEffects: readonly StatusEffectDefinition[],
  weather?: WeatherDefinition
): Array<{ effectName: string; modifier: ModifierEffect }> {
  const collected: Array<{ effectName: string; modifier: ModifierEffect }> = [];
  for (const eff of activeEffects) {
    for (const modifier of eff.modifiers) {
      collected.push({ effectName: eff.name, modifier });
    }
  }
  if (weather) {
    for (const modifier of weather.effects) {
      collected.push({ effectName: weather.name, modifier });
    }
  }
  return collected;
}

function mergeSenses(
  baseSenses: readonly VisionSense[],
  modifiers: ReadonlyArray<{ effectName: string; modifier: ModifierEffect }>
): VisionSense[] {
  const senseMap = new Map<SenseType, VisionSense>();

  const upsertSense = (sense: VisionSense) => {
    const existing = senseMap.get(sense.type);
    if (!existing) {
      senseMap.set(sense.type, { ...sense });
      return;
    }
    senseMap.set(sense.type, {
      type: sense.type,
      rangeFeet: Math.max(existing.rangeFeet, sense.rangeFeet),
      piercesMagicalDarkness: Boolean(
        existing.piercesMagicalDarkness || sense.piercesMagicalDarkness
      ),
    });
  };

  for (const s of baseSenses) {
    upsertSense(s);
  }
  for (const { modifier } of modifiers) {
    if (modifier.kind === "vision_sense") {
      upsertSense({
        type: modifier.sense,
        rangeFeet: modifier.rangeFeet,
        piercesMagicalDarkness: modifier.piercesMagicalDarkness,
      });
    }
  }

  return Array.from(senseMap.values());
}

/**
 * Resuelve el alcance efectivo de visión combinando:
 * - sentidos base de la criatura (normal, darkvision, blindsight, tremorsense, truesight)
 * - rasgos/buffs/debuffs/condiciones activos (ej. Visión en la oscuridad, Vista del Diablo, Cegado)
 * - iluminación de escena y clima (ej. niebla densa, oscuridad mágica)
 */
export function resolveEffectiveVision(
  baseSenses: readonly VisionSense[],
  activeEffects: readonly StatusEffectDefinition[],
  environment: SceneVisionEnvironment
): ResolvedVision {
  const allModifiers = collectAllModifiers(activeEffects, environment.weather);
  const activeSenses = mergeSenses(baseSenses, allModifiers);
  const appliedReasons: string[] = [];

  const sightCaps: Array<{ max: number; reason: string; senses?: SenseType[] }> =
    [];
  let sightDisadvantage = false;
  let sightAutoFail = false;

  for (const { effectName, modifier } of allModifiers) {
    if (modifier.kind === "vision_cap") {
      sightCaps.push({
        max: modifier.maxRangeFeet,
        reason: modifier.reason || effectName,
        senses: modifier.appliesToSenses,
      });
    } else if (modifier.kind === "obscurement") {
      if (modifier.level === "heavily_obscured") {
        sightCaps.push({
          max: modifier.beyondFeet,
          reason: modifier.reason ?? `${effectName} (muy oscurecido)`,
          senses: ["normal", "darkvision"],
        });
      } else {
        sightDisadvantage = true;
        appliedReasons.push(
          modifier.reason ?? `${effectName} (ligeramente oscurecido)`
        );
      }
    } else if (
      modifier.kind === "roll_modifier" &&
      modifier.scope === "perception_sight"
    ) {
      if (modifier.mode === "disadvantage") {
        sightDisadvantage = true;
        appliedReasons.push(modifier.reason ?? effectName);
      } else if (modifier.mode === "auto_fail") {
        sightAutoFail = true;
        appliedReasons.push(modifier.reason ?? effectName);
      }
    }
  }

  if (environment.weather?.visionCapFeet !== undefined) {
    sightCaps.push({
      max: environment.weather.visionCapFeet,
      reason: `${environment.weather.name} (límite de visión)`,
      senses: ["normal", "darkvision"],
    });
  }
  if (environment.weather?.obscurement === "lightly_obscured") {
    sightDisadvantage = true;
    appliedReasons.push(`${environment.weather.name} (ligeramente oscurecido)`);
  }

  const normalFallbackRange =
    environment.normalBrightRangeFeet ?? DEFAULT_BRIGHT_VISION_FEET;

  let bestRange = 0;
  let bestMode: EffectiveVisionMode = "blind";
  const appliedCapReasons = new Set<string>();

  for (const sense of activeSenses) {
    let range = 0;
    let mode: EffectiveVisionMode = "blind";

    switch (sense.type) {
      case "normal": {
        const baseRange =
          sense.rangeFeet > 0 ? sense.rangeFeet : normalFallbackRange;
        if (environment.lighting === "bright") {
          range = baseRange;
          mode = "normal";
        } else if (environment.lighting === "dim") {
          range = baseRange;
          mode = "normal";
          sightDisadvantage = true;
          appliedReasons.push("Luz tenue (desventaja en percepción visual)");
        } else {
          range = 0;
          mode = "blind";
          appliedReasons.push("Oscuridad sin visión especial");
        }
        break;
      }
      case "darkvision": {
        if (environment.lighting === "magical_darkness") {
          if (sense.piercesMagicalDarkness) {
            range = sense.rangeFeet;
            mode = "special";
            appliedReasons.push("Perfora oscuridad mágica");
          } else {
            range = 0;
            mode = "blind";
            appliedReasons.push("Oscuridad mágica bloquea visión en la oscuridad");
          }
        } else if (environment.lighting === "darkness") {
          range = sense.rangeFeet;
          mode = "dim_grayscale";
          sightDisadvantage = true;
          appliedReasons.push("Visión en la oscuridad (escala de grises)");
        } else {
          range = sense.rangeFeet;
          mode = "normal";
        }
        break;
      }
      case "truesight": {
        range = sense.rangeFeet;
        mode = "special";
        break;
      }
      case "blindsight":
      case "tremorsense": {
        range = sense.rangeFeet;
        mode = "special";
        break;
      }
    }

    for (const cap of sightCaps) {
      const applies =
        !cap.senses || cap.senses.length === 0
          ? !NON_SIGHT_SENSES.has(sense.type)
          : cap.senses.includes(sense.type);
      if (applies && range > cap.max) {
        range = cap.max;
        appliedCapReasons.add(cap.reason);
      }
    }

    if (range > bestRange) {
      bestRange = range;
      bestMode = mode;
    } else if (range === bestRange && range > 0) {
      // Preferir color/normal o especial sobre escala de grises si comparten alcance
      const rank: Record<EffectiveVisionMode, number> = {
        blind: 0,
        dim_grayscale: 1,
        special: 2,
        normal: 3,
      };
      if (rank[mode] > rank[bestMode]) {
        bestMode = mode;
      }
    }
  }

  for (const r of appliedCapReasons) {
    appliedReasons.push(r);
  }

  if (bestRange === 0) {
    bestMode = "blind";
    sightAutoFail = true;
  }

  return {
    effectiveRangeFeet: bestRange,
    visionMode: bestMode,
    sightDisadvantage,
    sightAutoFail,
    activeSenses,
    appliedReasons: Array.from(new Set(appliedReasons)),
  };
}

export interface RollScopeSummary {
  hasAdvantage: boolean;
  hasDisadvantage: boolean;
  autoFail: boolean;
  autoCritWithin5ft: boolean;
  netMode: "advantage" | "disadvantage" | "normal";
}

export interface ConditionalSaveBonus {
  value: number;
  ability?: AbilityShort;
  againstCondition?: string;
  reason: string;
}

export interface EvaluatedModifiers {
  statBonuses: Record<StatTarget, number>;
  speedMultiplier: number;
  rolls: Record<RollScope, RollScopeSummary>;
  resistances: string[];
  immunities: string[];
  vulnerabilities: string[];
  brightLightRadiusFeet: number;
  lightRadiusFeet: number;
  saveBonuses: ConditionalSaveBonus[];
}

function normalizeConditionKey(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function getSaveBonusForCheck(
  evaluated: EvaluatedModifiers,
  context: { ability?: AbilityShort; conditionId?: string }
): number {
  let total = evaluated.statBonuses.save;
  const condKey = context.conditionId
    ? normalizeConditionKey(context.conditionId)
    : null;
  for (const bonus of evaluated.saveBonuses) {
    if (bonus.ability && bonus.ability !== context.ability) continue;
    if (bonus.againstCondition) {
      if (!condKey || normalizeConditionKey(bonus.againstCondition) !== condKey) {
        continue;
      }
    }
    total += bonus.value;
  }
  return total;
}

function createEmptyRollSummary(): RollScopeSummary {
  return {
    hasAdvantage: false,
    hasDisadvantage: false,
    autoFail: false,
    autoCritWithin5ft: false,
    netMode: "normal",
  };
}

/**
 * Evalúa y combina todos los modificadores numéricos, de tiradas y de daño
 * provenientes de estados activos y clima.
 */
export function evaluateModifiers(
  activeEffects: readonly StatusEffectDefinition[],
  weather?: WeatherDefinition
): EvaluatedModifiers {
  const allModifiers = collectAllModifiers(activeEffects, weather);

  const statBonuses: Record<StatTarget, number> = {
    ac: 0,
    speed: 0,
    attack: 0,
    damage: 0,
    save: 0,
    initiative: 0,
    perception: 0,
  };

  let speedMultiplier = weather ? 1 / weather.movementCostMultiplier : 1;

  const rolls: Record<RollScope, RollScopeSummary> = {
    attack: createEmptyRollSummary(),
    attack_against: createEmptyRollSummary(),
    save: createEmptyRollSummary(),
    ability_check: createEmptyRollSummary(),
    perception_sight: createEmptyRollSummary(),
  };

  const resistances = new Set<string>();
  const immunities = new Set<string>();
  const vulnerabilities = new Set<string>();
  const saveBonuses: ConditionalSaveBonus[] = [];
  let brightLightRadiusFeet = 0;
  let lightRadiusFeet = 0;

  for (const { effectName, modifier } of allModifiers) {
    switch (modifier.kind) {
      case "stat_bonus":
        statBonuses[modifier.target] += modifier.value;
        break;
      case "speed_multiplier":
        speedMultiplier = Math.min(speedMultiplier, modifier.multiplier);
        break;
      case "roll_modifier": {
        const summary = rolls[modifier.scope];
        if (modifier.mode === "advantage") summary.hasAdvantage = true;
        if (modifier.mode === "disadvantage") summary.hasDisadvantage = true;
        if (modifier.mode === "auto_fail") summary.autoFail = true;
        if (modifier.mode === "auto_crit_within_5ft") {
          summary.autoCritWithin5ft = true;
        }
        break;
      }
      case "damage_trait": {
        const dt = modifier.damageType.toLowerCase();
        if (modifier.mode === "resistance") resistances.add(dt);
        if (modifier.mode === "immunity") immunities.add(dt);
        if (modifier.mode === "vulnerability") vulnerabilities.add(dt);
        break;
      }
      case "light_source": {
        brightLightRadiusFeet = Math.max(brightLightRadiusFeet, modifier.brightRadiusFeet);
        lightRadiusFeet = Math.max(
          lightRadiusFeet,
          modifier.brightRadiusFeet + (modifier.dimRadiusFeet ?? 0)
        );
        break;
      }
      case "save_bonus": {
        saveBonuses.push({
          value: modifier.value,
          ability: modifier.ability,
          againstCondition: modifier.againstCondition,
          reason: modifier.reason ?? effectName,
        });
        break;
      }
      case "vision_sense":
      case "vision_cap":
      case "obscurement":
        break;
    }
  }

  for (const scope of Object.keys(rolls) as RollScope[]) {
    const s = rolls[scope];
    if (s.hasAdvantage && !s.hasDisadvantage) {
      s.netMode = "advantage";
    } else if (s.hasDisadvantage && !s.hasAdvantage) {
      s.netMode = "disadvantage";
    } else {
      s.netMode = "normal";
    }
  }

  return {
    statBonuses,
    speedMultiplier: Number(speedMultiplier.toFixed(4)),
    rolls,
    resistances: Array.from(resistances),
    immunities: Array.from(immunities),
    vulnerabilities: Array.from(vulnerabilities),
    brightLightRadiusFeet,
    lightRadiusFeet,
    saveBonuses,
  };
}
