import { getAbilityModifier, getProficiencyBonus, type AbilityScores } from "../rules/character";

export interface SkillDefinition {
  id: string;
  name: string;
  ability: keyof AbilityScores;
}

export const DND_SKILLS: readonly SkillDefinition[] = [
  { id: "acrobacias", name: "Acrobacias", ability: "dex" },
  { id: "trato-con-animales", name: "Trato con Animales", ability: "wis" },
  { id: "arcanos", name: "Arcanos", ability: "int" },
  { id: "atletismo", name: "Atletismo", ability: "str" },
  { id: "engano", name: "Engaño", ability: "cha" },
  { id: "historia", name: "Historia", ability: "int" },
  { id: "intuicion", name: "Intuición", ability: "wis" },
  { id: "intimidacion", name: "Intimidación", ability: "cha" },
  { id: "investigacion", name: "Investigación", ability: "int" },
  { id: "medicina", name: "Medicina", ability: "wis" },
  { id: "naturaleza", name: "Naturaleza", ability: "int" },
  { id: "percepcion", name: "Percepción", ability: "wis" },
  { id: "interpretacion", name: "Interpretación", ability: "cha" },
  { id: "persuasion", name: "Persuasión", ability: "cha" },
  { id: "religion", name: "Religión", ability: "int" },
  { id: "juego-de-manos", name: "Juego de Manos", ability: "dex" },
  { id: "sigilo", name: "Sigilo", ability: "dex" },
  { id: "supervivencia", name: "Supervivencia", ability: "wis" },
];

export interface ClassSkillRule {
  count: number;
  options: readonly string[];
}

const ALL_SKILL_NAMES = DND_SKILLS.map((s) => s.name);

function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

export function getClassSkillRule(className: string): ClassSkillRule {
  const cls = norm(className);
  switch (cls) {
    case "barbaro":
    case "barbarian":
      return { count: 2, options: ["Trato con Animales", "Atletismo", "Intimidación", "Naturaleza", "Percepción", "Supervivencia"] };
    case "bardo":
    case "bard":
      return { count: 3, options: ALL_SKILL_NAMES };
    case "brujo":
    case "warlock":
      return { count: 2, options: ["Arcanos", "Engaño", "Historia", "Intimidación", "Investigación", "Naturaleza", "Religión"] };
    case "clerigo":
    case "cleric":
      return { count: 2, options: ["Historia", "Intuición", "Medicina", "Persuasión", "Religión"] };
    case "druida":
    case "druid":
      return { count: 2, options: ["Arcanos", "Trato con Animales", "Intuición", "Medicina", "Naturaleza", "Percepción", "Religión", "Supervivencia"] };
    case "explorador":
    case "ranger":
      return { count: 3, options: ["Trato con Animales", "Atletismo", "Intuición", "Investigación", "Naturaleza", "Percepción", "Sigilo", "Supervivencia"] };
    case "guerrero":
    case "fighter":
      return { count: 2, options: ["Acrobacias", "Trato con Animales", "Atletismo", "Historia", "Intuición", "Intimidación", "Percepción", "Supervivencia"] };
    case "hechicero":
    case "sorcerer":
      return { count: 2, options: ["Arcanos", "Engaño", "Intuición", "Intimidación", "Persuasión", "Religión"] };
    case "mago":
    case "wizard":
      return { count: 2, options: ["Arcanos", "Historia", "Intuición", "Investigación", "Medicina", "Religión"] };
    case "monje":
    case "monk":
      return { count: 2, options: ["Acrobacias", "Atletismo", "Historia", "Intuición", "Religión", "Sigilo"] };
    case "paladin":
      return { count: 2, options: ["Atletismo", "Intuición", "Intimidación", "Medicina", "Persuasión", "Religión"] };
    case "picaro":
    case "rogue":
      return { count: 4, options: ["Acrobacias", "Atletismo", "Engaño", "Intuición", "Intimidación", "Investigación", "Percepción", "Interpretación", "Persuasión", "Juego de Manos", "Sigilo"] };
    default:
      return { count: 2, options: ALL_SKILL_NAMES };
  }
}

export interface ComputedSkillBonus {
  id: string;
  name: string;
  ability: keyof AbilityScores;
  proficient: boolean;
  bonus: number;
}

export function calculateSkillBonuses(
  abilities: AbilityScores,
  level: number,
  proficiencies: readonly string[]
): ComputedSkillBonus[] {
  const profBonus = getProficiencyBonus(level);
  const profSet = new Set(proficiencies.map(norm));
  return DND_SKILLS.map((skill) => {
    const proficient = profSet.has(norm(skill.name)) || profSet.has(norm(skill.id));
    const bonus = getAbilityModifier(abilities[skill.ability]) + (proficient ? profBonus : 0);
    return {
      id: skill.id,
      name: skill.name,
      ability: skill.ability,
      proficient,
      bonus,
    };
  });
}
