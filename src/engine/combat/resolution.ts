import {
  evaluateModifiers,
  type StatusEffectDefinition,
} from "../extensibility/modifiers";
import { calculateConcentrationDc } from "../rules/character";
import { rollD20, rollDiceFormula, type RngFn } from "../rules/dice";
import {
  applyDamageToMortality,
  type DeathSaves,
  type MortalityTransition,
} from "../rules/mortality";
import type { MortalityPolicy } from "../schemas/campaign";

export interface ConcentrationCheckResult {
  spellName: string;
  dc: number;
  rollNatural: number;
  rollTotal: number;
  maintained: boolean;
}

export interface CombatDamageApplication {
  rawDamage: number;
  damageAfterTraits: number;
  tempHpAbsorbed: number;
  hpDamage: number;
  nextTempHp: number;
  traitApplied: "normal" | "resistance" | "immunity" | "vulnerability";
  transition: MortalityTransition;
  concentrationCheck?: ConcentrationCheckResult;
}

function applyDamageTraits(
  rawDamage: number,
  damageType: string,
  defenderEffects: readonly StatusEffectDefinition[]
): { amount: number; traitApplied: CombatDamageApplication["traitApplied"] } {
  const mods = evaluateModifiers(defenderEffects);
  const normType = damageType.toLowerCase();
  if (mods.immunities.includes(normType)) {
    return { amount: 0, traitApplied: "immunity" };
  }
  if (mods.resistances.includes(normType)) {
    return { amount: Math.floor(rawDamage / 2), traitApplied: "resistance" };
  }
  if (mods.vulnerabilities.includes(normType)) {
    return { amount: rawDamage * 2, traitApplied: "vulnerability" };
  }
  return { amount: rawDamage, traitApplied: "normal" };
}

export function resolveDamageAndConcentration(params: {
  rawDamage: number;
  damageType: string;
  currentHp: number;
  maxHp: number;
  tempHp: number;
  mortalityState: MortalityTransition["state"];
  deathSaves: DeathSaves;
  isCritical: boolean;
  instantDeathAtZeroHp?: boolean;
  policy: MortalityPolicy;
  defenderEffects: readonly StatusEffectDefinition[];
  concentratingOn?: string | null;
  conSaveBonus?: number;
  rng?: RngFn;
}): CombatDamageApplication {
  const { amount: damageAfterTraits, traitApplied } = applyDamageTraits(
    params.rawDamage,
    params.damageType,
    params.defenderEffects
  );
  const tempHpAbsorbed = Math.min(params.tempHp, damageAfterTraits);
  const nextTempHp = params.tempHp - tempHpAbsorbed;
  const hpDamage = damageAfterTraits - tempHpAbsorbed;

  const transition = applyDamageToMortality({
    currentHp: params.currentHp,
    maxHp: params.maxHp,
    currentState: params.mortalityState,
    deathSaves: params.deathSaves,
    damage: hpDamage,
    isCritical: params.isCritical,
    instantDeathAtZeroHp: params.instantDeathAtZeroHp,
    policy: params.policy,
  });

  let concentrationCheck: ConcentrationCheckResult | undefined;
  if (params.concentratingOn && hpDamage > 0 && transition.state === "alive") {
    const dc = calculateConcentrationDc(hpDamage);
    const save = rollD20({ modifier: params.conSaveBonus ?? 0, rng: params.rng });
    concentrationCheck = {
      spellName: params.concentratingOn,
      dc,
      rollNatural: save.natural,
      rollTotal: save.total,
      maintained: save.total >= dc,
    };
  }

  return {
    rawDamage: params.rawDamage,
    damageAfterTraits,
    tempHpAbsorbed,
    hpDamage,
    nextTempHp,
    traitApplied,
    transition,
    concentrationCheck,
  };
}

export interface ResolveAttackInput {
  attackName: string;
  attackBonus: number;
  damageFormula: string;
  damageType: string;
  distanceFeet: number;
  coverBonusAc?: 0 | 2 | 5;
  attackerEffects?: readonly StatusEffectDefinition[];
  defenderEffects?: readonly StatusEffectDefinition[];
  defenderIsDodging?: boolean;
  defenderBaseAc: number;
  defenderHp: number;
  defenderMaxHp: number;
  defenderTempHp?: number;
  defenderMortalityState: MortalityTransition["state"];
  defenderDeathSaves: DeathSaves;
  defenderConcentratingOn?: string | null;
  defenderConSaveBonus?: number;
  instantDeathAtZeroHp?: boolean;
  policy: MortalityPolicy;
  rng?: RngFn;
}

export interface ResolveAttackResult {
  attackName: string;
  rollMode: "advantage" | "disadvantage" | "normal";
  attackNatural: number;
  attackTotal: number;
  effectiveAc: number;
  hit: boolean;
  isCritical: boolean;
  damageBreakdown?: string;
  damage?: CombatDamageApplication;
  summary: string;
}

export function resolveAttack(input: ResolveAttackInput): ResolveAttackResult {
  const attackerEffects = input.attackerEffects ?? [];
  const defenderEffects = input.defenderEffects ?? [];
  const attMods = evaluateModifiers(attackerEffects);
  const defMods = evaluateModifiers(defenderEffects);

  const hasAdvantage =
    attMods.rolls.attack.hasAdvantage ||
    defMods.rolls.attack_against.hasAdvantage;
  const hasDisadvantage =
    attMods.rolls.attack.hasDisadvantage ||
    defMods.rolls.attack_against.hasDisadvantage ||
    Boolean(input.defenderIsDodging);

  const rollMode: ResolveAttackResult["rollMode"] =
    hasAdvantage && !hasDisadvantage
      ? "advantage"
      : hasDisadvantage && !hasAdvantage
        ? "disadvantage"
        : "normal";

  const cover = input.coverBonusAc ?? 0;
  const effectiveAc = input.defenderBaseAc + defMods.statBonuses.ac + cover;
  const totalBonus = input.attackBonus + attMods.statBonuses.attack;

  const atk = rollD20({ mode: rollMode, modifier: totalBonus, rng: input.rng });
  const hit = atk.isCriticalHit || (!atk.isCriticalFail && atk.total >= effectiveAc);
  const autoCrit =
    hit &&
    defMods.rolls.attack_against.autoCritWithin5ft &&
    input.distanceFeet <= 5;
  const isCritical = hit && (atk.isCriticalHit || autoCrit);

  if (!hit) {
    return {
      attackName: input.attackName,
      rollMode,
      attackNatural: atk.natural,
      attackTotal: atk.total,
      effectiveAc,
      hit: false,
      isCritical: false,
      summary: `${input.attackName}: fallo (${atk.total} vs CA ${effectiveAc}${cover > 0 ? `, cob. +${cover}` : ""}).`,
    };
  }

  const dmgRoll = rollDiceFormula(input.damageFormula, {
    isCrit: isCritical,
    rng: input.rng,
  });
  const damage = resolveDamageAndConcentration({
    rawDamage: Math.max(0, dmgRoll.total + attMods.statBonuses.damage),
    damageType: input.damageType,
    currentHp: input.defenderHp,
    maxHp: input.defenderMaxHp,
    tempHp: input.defenderTempHp ?? 0,
    mortalityState: input.defenderMortalityState,
    deathSaves: input.defenderDeathSaves,
    isCritical,
    instantDeathAtZeroHp: input.instantDeathAtZeroHp,
    policy: input.policy,
    defenderEffects,
    concentratingOn: input.defenderConcentratingOn,
    conSaveBonus: input.defenderConSaveBonus,
    rng: input.rng,
  });

  const concNote = damage.concentrationCheck
    ? damage.concentrationCheck.maintained
      ? ` · Conc. mantenida (${damage.concentrationCheck.rollTotal}/${damage.concentrationCheck.dc})`
      : ` · ¡Pierde Conc. en ${damage.concentrationCheck.spellName}! (${damage.concentrationCheck.rollTotal}/${damage.concentrationCheck.dc})`
    : "";

  return {
    attackName: input.attackName,
    rollMode,
    attackNatural: atk.natural,
    attackTotal: atk.total,
    effectiveAc,
    hit: true,
    isCritical,
    damageBreakdown: dmgRoll.breakdown,
    damage,
    summary: `${input.attackName}${isCritical ? " [CRÍTICO]" : ""}: ${atk.total} vs CA ${effectiveAc} · ${damage.hpDamage} daño ${input.damageType}${damage.traitApplied !== "normal" ? ` (${damage.traitApplied})` : ""}${concNote}.`,
  };
}

export interface AoeTargetInput {
  id: string;
  name: string;
  saveBonus: number;
  currentHp: number;
  maxHp: number;
  tempHp?: number;
  mortalityState: MortalityTransition["state"];
  deathSaves: DeathSaves;
  effects?: readonly StatusEffectDefinition[];
  concentratingOn?: string | null;
  conSaveBonus?: number;
}

export function resolveAoeEffect(params: {
  name: string;
  damageFormula: string;
  damageType: string;
  saveDc: number;
  halfOnSave: boolean;
  targets: readonly AoeTargetInput[];
  policy: MortalityPolicy;
  rng?: RngFn;
}) {
  const baseRoll = rollDiceFormula(params.damageFormula, { rng: params.rng });
  const results = params.targets.map((t) => {
    const save = rollD20({ modifier: t.saveBonus, rng: params.rng });
    const saved = save.total >= params.saveDc;
    const rawDamage = saved
      ? params.halfOnSave
        ? Math.floor(baseRoll.total / 2)
        : 0
      : baseRoll.total;
    const damage = resolveDamageAndConcentration({
      rawDamage,
      damageType: params.damageType,
      currentHp: t.currentHp,
      maxHp: t.maxHp,
      tempHp: t.tempHp ?? 0,
      mortalityState: t.mortalityState,
      deathSaves: t.deathSaves,
      isCritical: false,
      policy: params.policy,
      defenderEffects: t.effects ?? [],
      concentratingOn: t.concentratingOn,
      conSaveBonus: t.conSaveBonus,
      rng: params.rng,
    });
    return { targetId: t.id, name: t.name, saveTotal: save.total, saved, damage };
  });

  return {
    name: params.name,
    baseBreakdown: baseRoll.breakdown,
    baseDamage: baseRoll.total,
    results,
  };
}

export function formatAttackSummary(
  result: ResolveAttackResult,
  options: { revealAc: boolean }
): string {
  const acPart = options.revealAc ? ` vs CA ${result.effectiveAc}` : "";
  if (!result.hit) {
    return `${result.attackName}: ${result.attackTotal}${acPart} → FALLO.`;
  }
  const critTag = result.isCritical ? " [CRÍTICO]" : "";
  const dmgText = result.damage
    ? ` · ${result.damage.hpDamage} daño${result.damage.traitApplied !== "normal" ? ` (${result.damage.traitApplied})` : ""}`
    : "";
  const concNote = result.damage?.concentrationCheck
    ? result.damage.concentrationCheck.maintained
      ? ` · Conc. mantenida (${result.damage.concentrationCheck.rollTotal}/${result.damage.concentrationCheck.dc})`
      : ` · ¡Pierde Conc. en ${result.damage.concentrationCheck.spellName}!`
    : "";
  return `${result.attackName}${critTag}: ${result.attackTotal}${acPart} → ¡IMPACTO!${dmgText}${concNote}.`;
}
