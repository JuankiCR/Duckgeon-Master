import type { AbilityScores } from "./character";
import { rollDiceFormula, type RngFn } from "./dice";

export const MAX_FULL_ABILITY_ROLLS = 3;
export const MAX_INDIVIDUAL_REROLLS = 3;

export const ABILITY_KEYS_ORDER: readonly (keyof AbilityScores)[] = [
  "str",
  "dex",
  "con",
  "int",
  "wis",
  "cha",
];

export interface SingleAbilityRoll {
  dice: [number, number, number, number];
  /** Índice (0..3) del dado más bajo descartado */
  droppedIndex: number;
  total: number;
}

export interface AbilityRollSessionState {
  /** Tiradas completas restantes (máximo 3; también cubre el primer bloque si se tira uno por uno) */
  fullRollsLeft: number;
  /** Reintentos individuales restantes dentro del bloque actual (se resetean a 3 con cada tirada completa) */
  individualRerollsLeft: number;
  rolls: Partial<Record<keyof AbilityScores, SingleAbilityRoll>>;
}

export function createInitialRollSession(): AbilityRollSessionState {
  return {
    fullRollsLeft: MAX_FULL_ABILITY_ROLLS,
    individualRerollsLeft: MAX_INDIVIDUAL_REROLLS,
    rolls: {},
  };
}

export function roll4d6DropLowest(rng?: RngFn): SingleAbilityRoll {
  const dice: [number, number, number, number] = [
    rollDiceFormula("1d6", { rng }).total,
    rollDiceFormula("1d6", { rng }).total,
    rollDiceFormula("1d6", { rng }).total,
    rollDiceFormula("1d6", { rng }).total,
  ];
  let droppedIndex = 0;
  for (let i = 1; i < 4; i++) {
    if (dice[i]! < dice[droppedIndex]!) {
      droppedIndex = i;
    }
  }
  const total =
    dice[0] + dice[1] + dice[2] + dice[3] - dice[droppedIndex]!;
  return { dice, droppedIndex, total };
}

export function countRolledAttributes(state: AbilityRollSessionState): number {
  return Object.keys(state.rolls).length;
}

export function canRollAllAbilities(state: AbilityRollSessionState): boolean {
  return state.fullRollsLeft > 0;
}

export function consumeFullRollBlock(
  state: AbilityRollSessionState
):
  | { ok: true; nextState: AbilityRollSessionState }
  | { ok: false; error: string } {
  if (state.fullRollsLeft <= 0) {
    return {
      ok: false,
      error: "Ya usaste tus 3 tiradas completas.",
    };
  }
  return {
    ok: true,
    nextState: {
      fullRollsLeft: state.fullRollsLeft - 1,
      individualRerollsLeft: MAX_INDIVIDUAL_REROLLS,
      rolls: state.rolls,
    },
  };
}

export function canRollOrRerollAttribute(
  state: AbilityRollSessionState,
  key: keyof AbilityScores
): { allowed: boolean; mode: "initial" | "reroll" | "exhausted" } {
  const hasRoll = Boolean(state.rolls[key]);
  if (!hasRoll) {
    const startedBlock = countRolledAttributes(state) > 0;
    if (startedBlock || state.fullRollsLeft > 0) {
      return { allowed: true, mode: "initial" };
    }
    return { allowed: false, mode: "exhausted" };
  }
  if (state.individualRerollsLeft > 0) {
    return { allowed: true, mode: "reroll" };
  }
  return { allowed: false, mode: "exhausted" };
}

export function applySingleAttributeRoll(
  state: AbilityRollSessionState,
  key: keyof AbilityScores,
  roll: SingleAbilityRoll
):
  | {
      ok: true;
      nextState: AbilityRollSessionState;
      mode: "initial" | "reroll";
    }
  | { ok: false; error: string } {
  const check = canRollOrRerollAttribute(state, key);
  if (!check.allowed) {
    return {
      ok: false,
      error:
        check.mode === "exhausted"
          ? "No te quedan reintentos individuales en este bloque."
          : "No hay tiradas disponibles.",
    };
  }

  if (check.mode === "initial") {
    const isFirstEverRoll = countRolledAttributes(state) === 0;
    return {
      ok: true,
      mode: "initial",
      nextState: {
        fullRollsLeft: isFirstEverRoll
          ? Math.max(0, state.fullRollsLeft - 1)
          : state.fullRollsLeft,
        individualRerollsLeft: state.individualRerollsLeft,
        rolls: {
          ...state.rolls,
          [key]: roll,
        },
      },
    };
  }

  return {
    ok: true,
    mode: "reroll",
    nextState: {
      fullRollsLeft: state.fullRollsLeft,
      individualRerollsLeft: Math.max(0, state.individualRerollsLeft - 1),
      rolls: {
        ...state.rolls,
        [key]: roll,
      },
    },
  };
}
