import type { CharacterSheet } from "../character/sheet";
import { getAbilityModifier } from "./character";

export type AbilityKey = keyof CharacterSheet["abilities"];

/**
 * Tabla oficial de experiencia D&D 5e (SRD 5.1) para niveles 1–20.
 * El índice i corresponde al nivel (i + 1).
 */
export const XP_THRESHOLDS_5E: readonly number[] = [
  0, // 1
  300, // 2
  900, // 3
  2700, // 4
  6500, // 5
  14000, // 6
  23000, // 7
  34000, // 8
  48000, // 9
  64000, // 10
  85000, // 11
  100000, // 12
  120000, // 13
  140000, // 14
  165000, // 15
  195000, // 16
  225000, // 17
  265000, // 18
  305000, // 19
  355000, // 20
];

export const ASI_LEVELS_5E: readonly number[] = [4, 8, 12, 16, 19];

const FULL_CASTER_SLOTS: Readonly<Record<number, readonly number[]>> = {
  1: [2],
  2: [3],
  3: [4, 2],
  4: [4, 3],
  5: [4, 3, 2],
  6: [4, 3, 3],
  7: [4, 3, 3, 1],
  8: [4, 3, 3, 2],
  9: [4, 3, 3, 3, 1],
  10: [4, 3, 3, 3, 2],
  11: [4, 3, 3, 3, 2, 1],
  12: [4, 3, 3, 3, 2, 1],
  13: [4, 3, 3, 3, 2, 1, 1],
  14: [4, 3, 3, 3, 2, 1, 1],
  15: [4, 3, 3, 3, 2, 1, 1, 1],
  16: [4, 3, 3, 3, 2, 1, 1, 1],
  17: [4, 3, 3, 3, 2, 1, 1, 1, 1],
  18: [4, 3, 3, 3, 3, 1, 1, 1, 1],
  19: [4, 3, 3, 3, 3, 2, 1, 1, 1],
  20: [4, 3, 3, 3, 3, 2, 2, 1, 1],
};

const HALF_CASTER_SLOTS: Readonly<Record<number, readonly number[]>> = {
  1: [],
  2: [2],
  3: [3],
  4: [3],
  5: [4, 2],
  6: [4, 2],
  7: [4, 3],
  8: [4, 3],
  9: [4, 3, 2],
  10: [4, 3, 2],
  11: [4, 3, 3],
  12: [4, 3, 3],
  13: [4, 3, 3, 1],
  14: [4, 3, 3, 1],
  15: [4, 3, 3, 2],
  16: [4, 3, 3, 2],
  17: [4, 3, 3, 3, 1],
  18: [4, 3, 3, 3, 1],
  19: [4, 3, 3, 3, 2],
  20: [4, 3, 3, 3, 2],
};

const WARLOCK_PACT_SLOTS: Readonly<Record<number, { level: number; total: number }>> = {
  1: { level: 1, total: 1 },
  2: { level: 1, total: 2 },
  3: { level: 2, total: 2 },
  4: { level: 2, total: 2 },
  5: { level: 3, total: 2 },
  6: { level: 3, total: 2 },
  7: { level: 4, total: 2 },
  8: { level: 4, total: 2 },
  9: { level: 5, total: 2 },
  10: { level: 5, total: 2 },
  11: { level: 5, total: 3 },
  12: { level: 5, total: 3 },
  13: { level: 5, total: 3 },
  14: { level: 5, total: 3 },
  15: { level: 5, total: 3 },
  16: { level: 5, total: 3 },
  17: { level: 5, total: 4 },
  18: { level: 5, total: 4 },
  19: { level: 5, total: 4 },
  20: { level: 5, total: 4 },
};

function normalizeClassName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function getXpThresholdForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(20, Math.floor(level)));
  return XP_THRESHOLDS_5E[clamped - 1] ?? 0;
}

export function getNextLevelXp(level: number): number | null {
  const clamped = Math.max(1, Math.floor(level));
  if (clamped >= 20) return null;
  return XP_THRESHOLDS_5E[clamped] ?? null;
}

export interface XpProgress {
  currentFloor: number;
  nextThreshold: number | null;
  xpIntoLevel: number;
  xpNeeded: number;
  percent: number;
}

export function getXpProgress(level: number, xp: number): XpProgress {
  const currentFloor = getXpThresholdForLevel(level);
  const nextThreshold = getNextLevelXp(level);
  if (nextThreshold === null) {
    return {
      currentFloor,
      nextThreshold: null,
      xpIntoLevel: Math.max(0, xp - currentFloor),
      xpNeeded: 0,
      percent: 100,
    };
  }
  const xpNeeded = Math.max(1, nextThreshold - currentFloor);
  const xpIntoLevel = Math.max(0, xp - currentFloor);
  const percent = Math.max(0, Math.min(100, Math.round((xpIntoLevel / xpNeeded) * 100)));
  return { currentFloor, nextThreshold, xpIntoLevel, xpNeeded, percent };
}

export function isAsiLevel(level: number): boolean {
  return ASI_LEVELS_5E.includes(Math.floor(level));
}

export function getHitDieFixedAverage(face: number): number {
  const safeFace = Math.max(4, Math.floor(face));
  return Math.floor(safeFace / 2) + 1;
}

export function canCharacterLevelUp(
  sheet: Pick<
    CharacterSheet,
    "level" | "xp" | "pendingMilestoneLevels" | "sheetLocked" | "mortalityState"
  >,
  allowAutoLevelUp: boolean
): boolean {
  if (sheet.sheetLocked || sheet.mortalityState === "permadead") return false;
  if (sheet.level >= 20) return false;
  if ((sheet.pendingMilestoneLevels ?? 0) > 0) return true;
  if (!allowAutoLevelUp) return false;
  const nextXp = getNextLevelXp(sheet.level);
  return nextXp !== null && sheet.xp >= nextXp;
}

export function getSpellSlotsForClassLevel(
  characterClass: string,
  level: number
): Array<{ level: number; total: number; used: number }> {
  const clamped = Math.max(1, Math.min(20, Math.floor(level)));
  const norm = normalizeClassName(characterClass);

  if (norm.includes("brujo") || norm.includes("warlock")) {
    const pact = WARLOCK_PACT_SLOTS[clamped];
    return pact ? [{ level: pact.level, total: pact.total, used: 0 }] : [];
  }

  const isFull =
    norm.includes("mago") ||
    norm.includes("wizard") ||
    norm.includes("clerigo") ||
    norm.includes("cleric") ||
    norm.includes("bardo") ||
    norm.includes("bard") ||
    norm.includes("druida") ||
    norm.includes("druid") ||
    norm.includes("hechicero") ||
    norm.includes("sorcerer");

  if (isFull) {
    const table = FULL_CASTER_SLOTS[clamped] ?? [];
    return table.map((total, idx) => ({ level: idx + 1, total, used: 0 }));
  }

  const isHalf =
    norm.includes("paladin") ||
    norm.includes("explorador") ||
    norm.includes("ranger");

  if (isHalf) {
    const table = HALF_CASTER_SLOTS[clamped] ?? [];
    return table.map((total, idx) => ({ level: idx + 1, total, used: 0 }));
  }

  return [];
}

function mergeSpellSlots(
  current: CharacterSheet["spellSlots"],
  next: Array<{ level: number; total: number; used: number }>
): CharacterSheet["spellSlots"] {
  if (next.length === 0) return current;
  return next.map((entry) => {
    const prev = current.find((s) => s.level === entry.level);
    return {
      level: entry.level,
      total: entry.total,
      used: prev ? Math.min(prev.used, entry.total) : 0,
    };
  });
}

export interface LevelUpChoices {
  hpMethod: "average" | "roll";
  rolledHpDie?: number;
  asiIncreases?: Partial<Record<AbilityKey, number>>;
}

export type LevelUpResult =
  | {
      ok: true;
      sheet: CharacterSheet;
      summary: string;
      hpGain: number;
      newLevel: number;
    }
  | { ok: false; error: string };

const ABILITY_LABELS: Readonly<Record<AbilityKey, string>> = {
  str: "FUE",
  dex: "DES",
  con: "CON",
  int: "INT",
  wis: "SAB",
  cha: "CAR",
};

export function applyCharacterLevelUp(
  sheet: CharacterSheet,
  choices: LevelUpChoices
): LevelUpResult {
  if (sheet.sheetLocked || sheet.mortalityState === "permadead") {
    return { ok: false, error: "La ficha está bloqueada por muerte permanente." };
  }
  if (sheet.level >= 20) {
    return { ok: false, error: "El personaje ya alcanzó el nivel máximo (20)." };
  }

  const newLevel = sheet.level + 1;
  const oldConMod = getAbilityModifier(sheet.abilities.con);
  const nextAbilities = { ...sheet.abilities };
  const asiNotes: string[] = [];

  if (isAsiLevel(newLevel) && choices.asiIncreases) {
    let totalPoints = 0;
    for (const [k, rawDelta] of Object.entries(choices.asiIncreases)) {
      const key = k as AbilityKey;
      const delta = Number(rawDelta ?? 0);
      if (delta === 0) continue;
      if (!Number.isInteger(delta) || delta < 1 || delta > 2) {
        return { ok: false, error: "Cada mejora de atributo debe ser +1 o +2." };
      }
      totalPoints += delta;
      if (nextAbilities[key] + delta > 20) {
        return {
          ok: false,
          error: `${ABILITY_LABELS[key]} no puede superar 20 con una mejora de característica.`,
        };
      }
      nextAbilities[key] += delta;
      asiNotes.push(`+${delta} ${ABILITY_LABELS[key]}`);
    }
    if (totalPoints > 2) {
      return { ok: false, error: "Solo puedes asignar hasta 2 puntos de atributo en total." };
    }
  }

  const newConMod = getAbilityModifier(nextAbilities.con);
  const retroactiveConHp =
    newConMod > oldConMod ? sheet.level * (newConMod - oldConMod) : 0;

  let baseDieValue: number;
  if (choices.hpMethod === "roll") {
    if (
      typeof choices.rolledHpDie !== "number" ||
      !Number.isFinite(choices.rolledHpDie)
    ) {
      return { ok: false, error: "Debes tirar el dado de golpe antes de confirmar." };
    }
    baseDieValue = Math.max(
      1,
      Math.min(sheet.hitDice.face, Math.round(choices.rolledHpDie))
    );
  } else {
    baseDieValue = getHitDieFixedAverage(sheet.hitDice.face);
  }

  const levelHpGain = Math.max(1, baseDieValue + newConMod);
  const totalHpGain = levelHpGain + retroactiveConHp;

  const nextSpellSlots = mergeSpellSlots(
    sheet.spellSlots,
    getSpellSlotsForClassLevel(sheet.characterClass, newLevel)
  );

  const pendingMilestoneLevels =
    (sheet.pendingMilestoneLevels ?? 0) > 0
      ? (sheet.pendingMilestoneLevels ?? 0) - 1
      : sheet.pendingMilestoneLevels;

  const nextSheet: CharacterSheet = {
    ...sheet,
    level: newLevel,
    abilities: nextAbilities,
    maxHp: sheet.maxHp + totalHpGain,
    currentHp: sheet.currentHp + totalHpGain,
    hitDice: {
      ...sheet.hitDice,
      total: sheet.hitDice.total + 1,
      available: sheet.hitDice.available + 1,
    },
    spellSlots: nextSpellSlots,
    ...(pendingMilestoneLevels !== undefined ? { pendingMilestoneLevels } : {}),
  };

  const parts = [`${sheet.name} subió a Nivel ${newLevel}`, `+${totalHpGain} PG máx.`];
  if (asiNotes.length > 0) parts.push(`ASI: ${asiNotes.join(", ")}`);
  if (nextSpellSlots.length > 0 && nextSpellSlots !== sheet.spellSlots) {
    parts.push("Espacios de conjuro actualizados");
  }

  return {
    ok: true,
    sheet: nextSheet,
    summary: parts.join(" · "),
    hpGain: totalHpGain,
    newLevel,
  };
}
