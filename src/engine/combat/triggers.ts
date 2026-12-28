import type { AbilityScores } from "../rules/character";
import { getAbilityModifier } from "../rules/character";
import { rollD20, rollDiceFormula, type RngFn } from "../rules/dice";
import {
  getSaveBonusForCheck,
  type EffectTriggerEvent,
  type EvaluatedModifiers,
  type StatusEffectDefinition,
} from "../extensibility/modifiers";

const ABILITY_LABEL: Readonly<Record<string, string>> = {
  str: "FUE",
  dex: "DES",
  con: "CON",
  int: "INT",
  wis: "SAB",
  cha: "CAR",
};

export interface TriggerDamageEntry {
  effectName: string;
  amount: number;
  damageType: string;
}

export interface TriggerResolutionSummary {
  totalDamage: number;
  damageEntries: TriggerDamageEntry[];
  attackDisadvantageThisTurn: boolean;
  appliedConditionIds: string[];
  endedEffectIds: string[];
  logs: string[];
}

export function evaluateEffectTriggers(params: {
  event: EffectTriggerEvent;
  actorName: string;
  activeEffects: readonly StatusEffectDefinition[];
  abilities?: AbilityScores;
  evaluatedModifiers?: EvaluatedModifiers;
  rng?: RngFn;
}): TriggerResolutionSummary {
  const { event, actorName, activeEffects, abilities, evaluatedModifiers, rng } = params;
  const damageEntries: TriggerDamageEntry[] = [];
  const appliedConditionIds: string[] = [];
  const endedEffectIds: string[] = [];
  const logs: string[] = [];
  let totalDamage = 0;
  let attackDisadvantageThisTurn = false;

  for (const eff of activeEffects) {
    const triggers = eff.triggers ?? [];
    for (const trig of triggers) {
      if (trig.event !== event) continue;

      let savePrefix = "";
      if (trig.saveAbility && trig.saveDc) {
        const baseMod = abilities ? getAbilityModifier(abilities[trig.saveAbility]) : 0;
        const extraMod = evaluatedModifiers
          ? getSaveBonusForCheck(evaluatedModifiers, {
              ability: trig.saveAbility,
              conditionId: eff.id,
            })
          : 0;
        const roll = rollD20({ modifier: baseMod + extraMod, rng });
        const abLabel = ABILITY_LABEL[trig.saveAbility] ?? trig.saveAbility.toUpperCase();

        if (roll.total >= trig.saveDc) {
          if (trig.endEffectOnSaveSuccess) {
            endedEffectIds.push(eff.id);
            logs.push(
              `${actorName} supera ${eff.name} (${abLabel} ${roll.total} vs CD ${trig.saveDc}): estado terminado.`
            );
          } else {
            logs.push(
              `${actorName} supera ${eff.name} (${abLabel} ${roll.total} vs CD ${trig.saveDc})${
                trig.suppressOnSaveSuccess ? " · suprimido este turno." : "."
              }`
            );
          }
          continue;
        }
        savePrefix = `falla ${abLabel} (${roll.total} vs CD ${trig.saveDc}) `;
      }

      const outcomes: string[] = [];
      if (trig.damageFormula) {
        const rolled = rollDiceFormula(trig.damageFormula, { rng });
        const dmg = Math.max(0, rolled.total);
        if (dmg > 0) {
          const dtype = trig.damageType?.trim() || "psíquico";
          totalDamage += dmg;
          damageEntries.push({ effectName: eff.name, amount: dmg, damageType: dtype });
          outcomes.push(`-${dmg} PG (${dtype})`);
        }
      }
      if (trig.applyAttackDisadvantageThisTurn) {
        attackDisadvantageThisTurn = true;
        outcomes.push("desventaja en ataques este turno");
      }
      if (trig.applyConditionId) {
        appliedConditionIds.push(trig.applyConditionId);
        outcomes.push(`aplica ${trig.applyConditionId}`);
      }
      if (trig.note?.trim()) {
        outcomes.push(trig.note.trim());
      }

      if (outcomes.length > 0 || savePrefix) {
        logs.push(
          `${actorName} — ${eff.name}: ${savePrefix}${outcomes.join(" · ") || "activado"}.`
        );
      }
    }
  }

  return {
    totalDamage,
    damageEntries,
    attackDisadvantageThisTurn,
    appliedConditionIds: Array.from(new Set(appliedConditionIds)),
    endedEffectIds: Array.from(new Set(endedEffectIds)),
    logs,
  };
}
