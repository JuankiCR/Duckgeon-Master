import { describe, expect, it } from "vitest";
import {
  BUILTIN_ITEMS,
  calculateArmorClass,
  createDefaultBackgroundRegistry,
  createDefaultEngineRegistries,
  createDefaultItemRegistry,
  deriveEffectiveCharacterStats,
  getClassSkillRule,
  HomebrewPackSchema,
  applyHomebrewPackToRegistries,
  type CharacterSheet,
} from "@/engine";

function baseSheet(overrides: Partial<CharacterSheet> = {}): CharacterSheet {
  return {
    id: "pc-test",
    userId: "u-1",
    name: "Aria",
    race: "Humano",
    characterClass: "Guerrero",
    background: "Acólito",
    backgroundId: "acolito",
    alignment: "Neutral Bueno",
    level: 1, // profBonus = +2
    xp: 0,
    abilities: { str: 14, dex: 12, con: 14, int: 10, wis: 12, cha: 10 },
    maxHp: 12,
    currentHp: 12,
    tempHp: 0,
    baseSpeedFeet: 30,
    hitDice: { face: 10, total: 1, available: 1 },
    spellSlots: [],
    senses: [{ type: "normal", rangeFeet: 120 }],
    knownLanguages: ["Común"],
    activeEffectIds: [],
    mortalityState: "alive",
    deathSaves: { successes: 0, failures: 0 },
    sheetLocked: false,
    wallet: { pc: 0, pp: 0, pe: 0, po: 15, ppt: 0 },
    inventory: [],
    ...overrides,
  };
}

describe("Trasfondos funcionales, habilidades 5e y escudo común", () => {
  it("el escudo común otorga estrictamente +2 CA mientras el Escudo del Guardián +1 otorga +3 CA", () => {
    const items = createDefaultItemRegistry();
    const engine = createDefaultEngineRegistries();
    const bgs = createDefaultBackgroundRegistry();

    expect(BUILTIN_ITEMS.some((i) => i.id === "escudo_comun")).toBe(true);

    const common = deriveEffectiveCharacterStats(
      baseSheet({
        inventory: [{ instanceId: "sh1", definitionId: "escudo_comun", quantity: 1, equippedSlot: "off_hand", attuned: false }],
      }),
      items,
      engine,
      { lighting: "bright" },
      bgs
    );
    expect(common.effectiveAc).toBe(13); // 10 + DES(+1) + Escudo común(+2)

    const magic = deriveEffectiveCharacterStats(
      baseSheet({
        inventory: [{ instanceId: "sh2", definitionId: "escudo_guardian_1", quantity: 1, equippedSlot: "off_hand", attuned: false }],
      }),
      items,
      engine,
      { lighting: "bright" },
      bgs
    );
    expect(magic.effectiveAc).toBe(14); // 10 + DES(+1) + Escudo(+2) + mágico(+1)
    expect(calculateArmorClass({ abilities: baseSheet().abilities, shieldEquipped: true })).toBe(13);
  });

  it("aplica competencias, peso del equipo inicial y rasgo real del trasfondo sin duplicar bonos", () => {
    const items = createDefaultItemRegistry();
    const engine = createDefaultEngineRegistries();
    const bgs = createDefaultBackgroundRegistry();

    const stats = deriveEffectiveCharacterStats(
      baseSheet({
        background: "Acólito",
        backgroundId: "acolito",
        skillProficiencies: ["Religión"], // Duplicada con Acólito
        classSkillProficiencies: ["Atletismo", "Percepción"],
      }),
      items,
      engine,
      { lighting: "bright" },
      bgs
    );

    expect(stats.resolvedBackground?.feature.name).toBe("Refugio de los Fieles");
    expect(stats.backgroundEquipmentWeightLbs).toBe(14); // 1 + 5 + 0.5 + 4 + 3 + 0.5
    expect(stats.carriedWeightLbs).toBeGreaterThanOrEqual(14);

    const byName = new Map(stats.skillBonuses.map((s) => [s.name, s]));
    expect(byName.get("Religión")?.proficient).toBe(true);
    expect(byName.get("Religión")?.bonus).toBe(2); // INT(+0) + prof(+2), SIN duplicar
    expect(byName.get("Intuición")?.bonus).toBe(3); // SAB(+1) + prof(+2)
    expect(byName.get("Atletismo")?.bonus).toBe(4); // FUE(+2) + prof(+2)
    expect(byName.get("Percepción")?.bonus).toBe(3); // SAB(+1) + prof(+2)
    expect(byName.get("Sigilo")?.proficient).toBe(false);
    expect(byName.get("Sigilo")?.bonus).toBe(1); // DES(+1)
  });

  it("un trasfondo creado en el Workshop impacta realmente habilidades y peso en la ficha", () => {
    const items = createDefaultItemRegistry();
    const engine = createDefaultEngineRegistries();
    const bgs = createDefaultBackgroundRegistry();

    const pack = HomebrewPackSchema.parse({
      id: "pack-corsario",
      name: "Corsarios",
      entries: [
        {
          kind: "background",
          data: {
            id: "corsario_bruma",
            name: "Corsario de la Bruma",
            skillProficiencies: ["Acrobacias", "Engaño"],
            bonusLanguagesCount: 1,
            feature: { name: "Señal de Faro", description: "Acceso a muelles ocultos." },
            startingGold: 20,
            startingEquipment: [{ name: "Cuerda embreada", quantity: 1, weightLbs: 5 }],
          },
        },
      ],
    });
    applyHomebrewPackToRegistries(pack, { backgrounds: bgs });

    const stats = deriveEffectiveCharacterStats(
      baseSheet({ background: "Corsario de la Bruma", backgroundId: "corsario_bruma" }),
      items,
      engine,
      { lighting: "bright" },
      bgs
    );
    expect(stats.resolvedBackground?.feature.name).toBe("Señal de Faro");
    expect(stats.backgroundEquipmentWeightLbs).toBe(5);
    const byName = new Map(stats.skillBonuses.map((s) => [s.name, s]));
    expect(byName.get("Acrobacias")?.bonus).toBe(3); // DES(+1) + prof(+2)
    expect(byName.get("Engaño")?.bonus).toBe(2); // CAR(+0) + prof(+2)
  });

  it("define correctamente las reglas de competencias de clase", () => {
    expect(getClassSkillRule("Guerrero").count).toBe(2);
    expect(getClassSkillRule("Pícaro").count).toBe(4);
    expect(getClassSkillRule("Bardo").options).toHaveLength(18);
    expect(getClassSkillRule("Mago").options).toContain("Arcanos");
  });
});
