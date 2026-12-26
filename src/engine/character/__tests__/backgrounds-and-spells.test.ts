import { describe, expect, it } from "vitest";
import {
  AlignmentDefinitionSchema,
  applyHomebrewPackToRegistries,
  BackgroundDefinitionSchema,
  BUILTIN_ALIGNMENTS,
  BUILTIN_BACKGROUNDS,
  createDefaultBackgroundRegistry,
  getLevel1SpellRules,
  getRecommendedStandardArray,
  HomebrewPackSchema,
  removeHomebrewPackFromRegistries,
} from "@/engine";

describe("Trasfondos, Alineamientos y Reglas de Nivel 1", () => {
  it("valida los 8 trasfondos oficiales y 9 alineamientos con Zod", () => {
    expect(BUILTIN_BACKGROUNDS).toHaveLength(8);
    for (const bg of BUILTIN_BACKGROUNDS) {
      expect(BackgroundDefinitionSchema.safeParse(bg).success).toBe(true);
    }

    expect(BUILTIN_ALIGNMENTS).toHaveLength(9);
    for (const a of BUILTIN_ALIGNMENTS) {
      expect(AlignmentDefinitionSchema.safeParse(a).success).toBe(true);
    }
  });

  it("calcula reglas de conjuros de nivel 1 correctamente por clase", () => {
    const scores = { str: 10, dex: 12, con: 14, int: 16, wis: 16, cha: 16 };
    expect(getLevel1SpellRules("Mago", scores)).toMatchObject({
      isSpellcaster: true,
      cantripsKnown: 3,
      level1Count: 6,
      level1Slots: 2,
      mode: "spellbook",
    });
    expect(getLevel1SpellRules("Clérigo", scores)).toMatchObject({
      isSpellcaster: true,
      cantripsKnown: 3,
      level1Count: 4, // 1 + SAB(+3)
      mode: "prepared",
    });
    expect(getLevel1SpellRules("Bardo", scores).level1Count).toBe(4);
    expect(getLevel1SpellRules("Hechicero", scores).cantripsKnown).toBe(4);
    expect(getLevel1SpellRules("Brujo", scores).level1Slots).toBe(1);
    expect(getLevel1SpellRules("Guerrero", scores).isSpellcaster).toBe(false);
  });

  it("recomienda el conjunto estándar óptimo para cada clase", () => {
    expect(getRecommendedStandardArray("Guerrero").str).toBe(15);
    expect(getRecommendedStandardArray("Pícaro").dex).toBe(15);
    expect(getRecommendedStandardArray("Mago").int).toBe(15);
    expect(getRecommendedStandardArray("Clérigo").wis).toBe(15);
    expect(getRecommendedStandardArray("Bardo").cha).toBe(15);
  });

  it("permite registrar y desregistrar trasfondos creados en el Workshop", () => {
    const bgRegistry = createDefaultBackgroundRegistry();
    const pack = HomebrewPackSchema.parse({
      id: "pack-bg-test",
      name: "Pack Trasfondos",
      entries: [
        {
          kind: "background",
          data: {
            id: "navegante_nieblas",
            name: "Navegante de las Nieblas",
            tagline: "Piloto de aguas oscuras",
            skillProficiencies: ["Percepción", "Supervivencia"],
            bonusLanguagesCount: 1,
            feature: {
              name: "Carta de Puerto",
              description: "Conoces rutas seguras en la costa brumosa.",
            },
            startingGold: 18,
          },
        },
      ],
    });

    applyHomebrewPackToRegistries(pack, { backgrounds: bgRegistry });
    expect(bgRegistry.has("navegante_nieblas")).toBe(true);
    expect(bgRegistry.size).toBe(9);

    removeHomebrewPackFromRegistries(pack, { backgrounds: bgRegistry });
    expect(bgRegistry.has("navegante_nieblas")).toBe(false);
  });
});
