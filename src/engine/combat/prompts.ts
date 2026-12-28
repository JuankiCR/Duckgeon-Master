import { z } from "zod";
import { calculateSkillBonuses } from "../character/skills";
import {
  AbilityShortSchema,
  getSaveBonusForCheck,
  type AbilityShort,
  type EvaluatedModifiers,
  type StatusEffectDefinition,
} from "../extensibility/modifiers";
import { ItemDefinitionSchema, type ItemCategory } from "../items/types";
import { getAbilityModifier, type AbilityScores } from "../rules/character";
import { rollD20, rollDiceFormula, type RngFn } from "../rules/dice";
import {
  applyDeathSaveRoll,
  type DeathSaves,
  type MortalityTransition,
} from "../rules/mortality";
import type { MortalityPolicy, MortalityState } from "../schemas/campaign";
import { resolveDamageAndConcentration } from "./resolution";

export const PlayerPromptKindSchema = z.enum([
  "saving_throw",
  "skill_check",
  "ability_check",
  "death_save",
  "concentration_save",
  "trap_save",
  "effect_trigger_save",
  "aoe_save",
  "craft_proposal",
]);
export type PlayerPromptKind = z.infer<typeof PlayerPromptKindSchema>;

export const PlayerPromptStatusSchema = z.enum([
  "pending",
  "resolved",
  "cancelled",
]);
export type PlayerPromptStatus = z.infer<typeof PlayerPromptStatusSchema>;

export const PlayerPromptResolutionSchema = z.object({
  natural: z.number().int(),
  total: z.number().int(),
  bonus: z.number().int(),
  succeeded: z.boolean(),
  appliedDamage: z.number().int().optional(),
  appliedConditionId: z.string().optional(),
  removedEffectId: z.string().optional(),
  attackDisadvantageThisTurn: z.boolean().optional(),
  grantedItemName: z.string().optional(),
  mortalityState: z.enum(["alive", "dying", "stabilized", "dead", "permadead"]).optional(),
  deathSaves: z.object({ successes: z.number().int(), failures: z.number().int() }).optional(),
  summary: z.string(),
  resolvedByDm: z.boolean().optional(),
  resolvedAt: z.string(),
});
export type PlayerPromptResolution = z.infer<typeof PlayerPromptResolutionSchema>;

export const PlayerPromptPayloadSchema = z.object({
  title: z.string().min(1).max(160),
  reason: z.string().max(400).default(""),
  targetCharacterId: z.string().optional(),
  targetTokenId: z.string().optional(),
  targetName: z.string().min(1).max(120),
  ability: AbilityShortSchema.optional(),
  skillId: z.string().optional(),
  againstCondition: z.string().optional(),
  dc: z.number().int().min(1).max(30).optional(),
  hideDc: z.boolean().default(false),
  rollMode: z.enum(["normal", "advantage", "disadvantage"]).default("normal"),
  onFailDamageFormula: z.string().optional(),
  onFailDamageType: z.string().optional(),
  halfDamageOnSave: z.boolean().optional(),
  negateDamageOnSave: z.boolean().optional(),
  preRolledBaseDamage: z.number().int().min(0).optional(),
  onFailConditionId: z.string().optional(),
  onSuccessRemoveEffectId: z.string().optional(),
  onFailAttackDisadvantageThisTurn: z.boolean().optional(),
  sourceSpellName: z.string().optional(),
  sourceEffectId: z.string().optional(),
  craftProposalId: z.string().optional(),
  craftItemDraft: ItemDefinitionSchema.optional(),
  resolution: PlayerPromptResolutionSchema.optional(),
});
export type PlayerPromptPayload = z.infer<typeof PlayerPromptPayloadSchema>;

export interface PlayerPromptRecord {
  id: string;
  campaignId: string;
  targetUserId: string;
  promptType: PlayerPromptKind;
  status: PlayerPromptStatus;
  payload: PlayerPromptPayload;
  createdAt?: string;
}

export const CraftProposalPayloadSchema = z.object({
  proposerUserId: z.string().min(1),
  proposerCharacterId: z.string().min(1),
  proposerName: z.string().min(1).max(120),
  itemName: z.string().min(1).max(120),
  category: z.enum(["weapon", "armor", "consumable", "magic_item", "gear", "quest"]),
  description: z.string().max(600).default(""),
  proposedMechanicsNote: z.string().max(400).default(""),
  dmNote: z.string().max(400).optional(),
  decision: z.enum(["approve_direct", "require_roll", "reject"]).optional(),
  linkedRollPromptId: z.string().optional(),
  createdItemId: z.string().optional(),
});
export type CraftProposalPayload = z.infer<typeof CraftProposalPayloadSchema>;

export interface CraftProposalRecord {
  id: string;
  campaignId: string;
  status: PlayerPromptStatus;
  payload: CraftProposalPayload;
  createdAt?: string;
}

export const CRAFT_PROPOSAL_ROW_TYPE = "craft_proposal_request" as const;

export const ABILITY_LABELS_ES: Readonly<Record<AbilityShort, string>> = {
  str: "FUE",
  dex: "DES",
  con: "CON",
  int: "INT",
  wis: "SAB",
  cha: "CAR",
};

export function formatItemCategoryEs(cat: ItemCategory): string {
  switch (cat) {
    case "weapon":
      return "Arma";
    case "armor":
      return "Armadura";
    case "consumable":
      return "Consumible";
    case "magic_item":
      return "Objeto mágico";
    case "quest":
      return "Misión";
    default:
      return "Equipo";
  }
}

/**
 * Proyección Zero-Leak: cuando `hideDc` está activo, un jugador nunca recibe el valor numérico de `dc`.
 */
export function projectPromptForViewer(
  prompt: PlayerPromptRecord,
  viewerRole: "dm" | "player"
): PlayerPromptRecord {
  if (viewerRole === "dm" || !prompt.payload.hideDc) return prompt;
  return {
    ...prompt,
    payload: {
      ...prompt.payload,
      dc: undefined,
    },
  };
}

export interface ComputedPromptBonus {
  bonus: number;
  breakdown: string[];
}

export function computePromptRollBonus(params: {
  kind: PlayerPromptKind;
  abilities?: AbilityScores;
  level?: number;
  skillProficiencies?: readonly string[];
  evaluatedModifiers?: EvaluatedModifiers;
  ability?: AbilityShort;
  skillId?: string;
  againstCondition?: string;
}): ComputedPromptBonus {
  const {
    kind,
    abilities,
    level = 1,
    skillProficiencies = [],
    evaluatedModifiers,
    ability = "dex",
    skillId,
    againstCondition,
  } = params;

  if (kind === "death_save") {
    return { bonus: 0, breakdown: ["Salvación contra la muerte (CD 10)"] };
  }

  if ((kind === "skill_check" || kind === "craft_proposal") && skillId && abilities) {
    const computed = calculateSkillBonuses(abilities, level, skillProficiencies);
    const skill = computed.find((s) => s.id === skillId);
    if (skill) {
      const sign = skill.bonus >= 0 ? "+" : "";
      return {
        bonus: skill.bonus,
        breakdown: [
          `${skill.name} ${sign}${skill.bonus}${skill.proficient ? " (comp.)" : ""}`,
        ],
      };
    }
  }

  const baseMod = abilities ? getAbilityModifier(abilities[ability]) : 0;
  const abLabel = ABILITY_LABELS_ES[ability];
  const breakdown = [`${abLabel} ${baseMod >= 0 ? "+" : ""}${baseMod}`];

  const isSave =
    kind === "saving_throw" ||
    kind === "concentration_save" ||
    kind === "trap_save" ||
    kind === "effect_trigger_save" ||
    kind === "aoe_save";

  let extra = 0;
  if (isSave && evaluatedModifiers) {
    extra = getSaveBonusForCheck(evaluatedModifiers, {
      ability,
      conditionId: againstCondition,
    });
    if (extra !== 0) {
      breakdown.push(
        `${extra >= 0 ? "+" : ""}${extra}${againstCondition ? ` vs ${againstCondition}` : " equipo/efecto"}`
      );
    }
  }

  return { bonus: baseMod + extra, breakdown };
}

export interface EvaluatedPromptOutcome {
  resolution: PlayerPromptResolution;
  mortalityTransition?: MortalityTransition;
  shouldRemoveConcentration: boolean;
  shouldApplyConditionId?: string;
  shouldRemoveEffectId?: string;
  shouldGrantCraftItem: boolean;
}

export function evaluatePromptResolution(params: {
  prompt: PlayerPromptRecord;
  effectiveDc?: number;
  bonus: number;
  currentHp: number;
  maxHp: number;
  tempHp?: number;
  mortalityState: MortalityState;
  deathSaves: DeathSaves;
  policy: MortalityPolicy;
  defenderEffects?: readonly StatusEffectDefinition[];
  resolvedByDm?: boolean;
  nowIso?: string;
  rng?: RngFn;
}): EvaluatedPromptOutcome {
  const {
    prompt,
    effectiveDc,
    bonus,
    currentHp,
    maxHp,
    tempHp = 0,
    mortalityState,
    deathSaves,
    policy,
    defenderEffects = [],
    resolvedByDm,
    nowIso = new Date().toISOString(),
    rng,
  } = params;
  const p = prompt.payload;

  // ── Caso especial: Salvación contra la muerte ──
  if (prompt.promptType === "death_save") {
    const roll = rollD20({ mode: p.rollMode, modifier: 0, rng });
    const transition = applyDeathSaveRoll({
      currentState: mortalityState,
      deathSaves,
      naturalRoll: roll.natural,
      policy,
    });
    const succeeded = roll.natural >= 10;
    const summary = `${p.targetName} — Salvación contra muerte: d20=${roll.natural} · ${transition.reason}`;
    return {
      resolution: {
        natural: roll.natural,
        total: roll.total,
        bonus: 0,
        succeeded,
        mortalityState: transition.state,
        deathSaves: transition.deathSaves,
        summary,
        resolvedByDm,
        resolvedAt: nowIso,
      },
      mortalityTransition: transition,
      shouldRemoveConcentration: transition.state !== "alive",
      shouldGrantCraftItem: false,
    };
  }

  const dc = effectiveDc ?? p.dc;
  const roll = rollD20({ mode: p.rollMode, modifier: bonus, rng });
  const succeeded = dc !== undefined ? roll.total >= dc : roll.natural >= 10;
  const dcPart = dc !== undefined && !p.hideDc ? ` vs CD ${dc}` : "";
  const modeTag =
    p.rollMode === "advantage"
      ? " [Vent.]"
      : p.rollMode === "disadvantage"
        ? " [Desv.]"
        : "";

  let appliedDamage = 0;
  let mortalityTransition: MortalityTransition | undefined;
  let shouldApplyConditionId: string | undefined;
  let shouldRemoveEffectId: string | undefined;
  let shouldRemoveConcentration = false;
  let attackDisadvantageThisTurn = false;
  const detailParts: string[] = [];

  if (prompt.promptType === "concentration_save") {
    shouldRemoveConcentration = !succeeded;
    detailParts.push(
      succeeded
        ? `mantiene concentración${p.sourceSpellName ? ` en ${p.sourceSpellName}` : ""}`
        : `pierde concentración${p.sourceSpellName ? ` en ${p.sourceSpellName}` : ""}`
    );
  } else if (prompt.promptType === "craft_proposal") {
    if (succeeded && p.craftItemDraft) {
      detailParts.push(`crea "${p.craftItemDraft.name}" con éxito`);
    } else if (!succeeded) {
      detailParts.push("no logra completar la creación");
    }
  } else {
    // Daño (trampa, AoE, trigger o prompt manual con daño)
    const hasDamage =
      p.preRolledBaseDamage !== undefined || Boolean(p.onFailDamageFormula?.trim());
    if (hasDamage) {
      const baseDmg =
        p.preRolledBaseDamage !== undefined
          ? p.preRolledBaseDamage
          : rollDiceFormula(p.onFailDamageFormula!, { rng }).total;
      const rawDmg = succeeded
        ? p.negateDamageOnSave
          ? 0
          : p.halfDamageOnSave
            ? Math.floor(baseDmg / 2)
            : 0
        : baseDmg;

      if (rawDmg > 0) {
        const dmgRes = resolveDamageAndConcentration({
          rawDamage: rawDmg,
          damageType: p.onFailDamageType?.trim() || "contundente",
          currentHp,
          maxHp,
          tempHp,
          mortalityState,
          deathSaves,
          isCritical: false,
          policy,
          defenderEffects,
          concentratingOn: null, // Encadenamos un prompt separado si aplica
          rng,
        });
        appliedDamage = dmgRes.hpDamage;
        mortalityTransition = dmgRes.transition;
        detailParts.push(
          `-${dmgRes.hpDamage} PG (${p.onFailDamageType?.trim() || "daño"})`
        );
      }
    }

    if (!succeeded && p.onFailConditionId) {
      shouldApplyConditionId = p.onFailConditionId;
      detailParts.push(`aplica condición "${p.onFailConditionId}"`);
    }
    if (!succeeded && p.onFailAttackDisadvantageThisTurn) {
      attackDisadvantageThisTurn = true;
      detailParts.push("desventaja en ataques este turno");
    }
    if (succeeded && p.onSuccessRemoveEffectId) {
      shouldRemoveEffectId = p.onSuccessRemoveEffectId;
      detailParts.push(`termina efecto "${p.onSuccessRemoveEffectId}"`);
    }
  }

  const outcomeWord =
    dc !== undefined ? (succeeded ? "ÉXITO" : "FALLO") : `Total ${roll.total}`;
  const suffix = detailParts.length > 0 ? ` · ${detailParts.join(", ")}` : "";
  const summary = `${p.targetName} — ${p.title}${modeTag}: ${roll.total} (d20=${roll.natural}${bonus >= 0 ? `+${bonus}` : bonus})${dcPart} → ${outcomeWord}${suffix}.`;

  return {
    resolution: {
      natural: roll.natural,
      total: roll.total,
      bonus,
      succeeded,
      ...(appliedDamage > 0 ? { appliedDamage } : {}),
      ...(shouldApplyConditionId ? { appliedConditionId: shouldApplyConditionId } : {}),
      ...(shouldRemoveEffectId ? { removedEffectId: shouldRemoveEffectId } : {}),
      ...(attackDisadvantageThisTurn ? { attackDisadvantageThisTurn } : {}),
      ...(prompt.promptType === "craft_proposal" && succeeded && p.craftItemDraft
        ? { grantedItemName: p.craftItemDraft.name }
        : {}),
      ...(mortalityTransition
        ? {
            mortalityState: mortalityTransition.state,
            deathSaves: mortalityTransition.deathSaves,
          }
        : {}),
      summary,
      resolvedByDm,
      resolvedAt: nowIso,
    },
    mortalityTransition,
    shouldRemoveConcentration,
    shouldApplyConditionId,
    shouldRemoveEffectId,
    shouldGrantCraftItem: Boolean(
      prompt.promptType === "craft_proposal" && succeeded && p.craftItemDraft
    ),
  };
}
