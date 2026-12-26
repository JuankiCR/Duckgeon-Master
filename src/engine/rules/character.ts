import type { EvaluatedModifiers } from "../extensibility/modifiers";

export interface AbilityScores {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
}

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;
export const POINT_BUY_BUDGET = 27;

export const POINT_BUY_COSTS: Readonly<Record<number, number>> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};

export function getAbilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function getProficiencyBonus(level: number): number {
  const safeLevel = Math.max(1, Math.min(20, Math.trunc(level)));
  return Math.ceil(safeLevel / 4) + 1;
}

export function calculatePointBuyTotal(scores: AbilityScores): number {
  const values = [
    scores.str,
    scores.dex,
    scores.con,
    scores.int,
    scores.wis,
    scores.cha,
  ];
  return values.reduce((sum, val) => sum + (POINT_BUY_COSTS[val] ?? 99), 0);
}

export interface ArmorClassInput {
  abilities: AbilityScores;
  armorBaseAc?: number | null;
  armorDexCap?: "full" | "max_2" | "none" | null;
  shieldEquipped?: boolean;
  unarmoredDefense?: "barbarian" | "monk" | null;
  modifiers?: Pick<EvaluatedModifiers, "statBonuses">;
}

export function calculateArmorClass(input: ArmorClassInput): number {
  const dexMod = getAbilityModifier(input.abilities.dex);
  let baseAc = 10 + dexMod;

  if (input.armorBaseAc !== undefined && input.armorBaseAc !== null) {
    const cap = input.armorDexCap ?? "full";
    if (cap === "full") baseAc = input.armorBaseAc + dexMod;
    else if (cap === "max_2") baseAc = input.armorBaseAc + Math.min(2, dexMod);
    else baseAc = input.armorBaseAc;
  } else if (input.unarmoredDefense === "barbarian") {
    baseAc = 10 + dexMod + getAbilityModifier(input.abilities.con);
  } else if (input.unarmoredDefense === "monk" && !input.shieldEquipped) {
    baseAc = 10 + dexMod + getAbilityModifier(input.abilities.wis);
  }

  const shieldBonus = input.shieldEquipped ? 2 : 0;
  const effectBonus = input.modifiers?.statBonuses.ac ?? 0;
  return baseAc + shieldBonus + effectBonus;
}

/** CD de salvación de Constitución para mantener concentración al recibir daño. */
export function calculateConcentrationDc(damageTaken: number): number {
  return Math.max(10, Math.floor(Math.max(0, damageTaken) / 2));
}

export interface Level1SpellRules {
  isSpellcaster: boolean;
  ability: "int" | "wis" | "cha" | null;
  cantripsKnown: number;
  level1Count: number;
  level1Slots: number;
  mode: "none" | "known" | "prepared" | "spellbook";
}

function normClass(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function getLevel1SpellRules(
  className: string,
  abilities: AbilityScores
): Level1SpellRules {
  const cls = normClass(className);
  const wisMod = getAbilityModifier(abilities.wis);

  if (cls === "mago" || cls === "wizard") {
    return {
      isSpellcaster: true,
      ability: "int",
      cantripsKnown: 3,
      level1Count: 6,
      level1Slots: 2,
      mode: "spellbook",
    };
  }
  if (cls === "clerigo" || cls === "cleric") {
    return {
      isSpellcaster: true,
      ability: "wis",
      cantripsKnown: 3,
      level1Count: Math.max(1, 1 + wisMod),
      level1Slots: 2,
      mode: "prepared",
    };
  }
  if (cls === "druida" || cls === "druid") {
    return {
      isSpellcaster: true,
      ability: "wis",
      cantripsKnown: 2,
      level1Count: Math.max(1, 1 + wisMod),
      level1Slots: 2,
      mode: "prepared",
    };
  }
  if (cls === "bardo" || cls === "bard") {
    return {
      isSpellcaster: true,
      ability: "cha",
      cantripsKnown: 2,
      level1Count: 4,
      level1Slots: 2,
      mode: "known",
    };
  }
  if (cls === "hechicero" || cls === "sorcerer") {
    return {
      isSpellcaster: true,
      ability: "cha",
      cantripsKnown: 4,
      level1Count: 2,
      level1Slots: 2,
      mode: "known",
    };
  }
  if (cls === "brujo" || cls === "warlock") {
    return {
      isSpellcaster: true,
      ability: "cha",
      cantripsKnown: 2,
      level1Count: 2,
      level1Slots: 1,
      mode: "known",
    };
  }

  return {
    isSpellcaster: false,
    ability: null,
    cantripsKnown: 0,
    level1Count: 0,
    level1Slots: 0,
    mode: "none",
  };
}

export function getRecommendedStandardArray(className: string): AbilityScores {
  const cls = normClass(className);
  if (["guerrero", "barbaro", "paladin", "fighter", "barbarian"].includes(cls)) {
    return { str: 15, con: 14, dex: 13, wis: 12, cha: 10, int: 8 };
  }
  if (["picaro", "explorador", "monje", "rogue", "ranger", "monk"].includes(cls)) {
    return { dex: 15, con: 14, wis: 13, str: 12, cha: 10, int: 8 };
  }
  if (["mago", "wizard"].includes(cls)) {
    return { int: 15, con: 14, dex: 13, wis: 12, cha: 10, str: 8 };
  }
  if (["clerigo", "druida", "cleric", "druid"].includes(cls)) {
    return { wis: 15, con: 14, str: 13, dex: 12, cha: 10, int: 8 };
  }
  if (["bardo", "brujo", "hechicero", "bard", "warlock", "sorcerer"].includes(cls)) {
    return { cha: 15, con: 14, dex: 13, wis: 12, int: 10, str: 8 };
  }
  return { str: 15, dex: 14, con: 13, wis: 12, cha: 10, int: 8 };
}
