import { describe, expect, it } from "vitest";
import {
  applyHomebrewPackToRegistries,
  createDefaultBackgroundRegistry,
  createDefaultEngineRegistries,
  createDefaultItemRegistry,
  createDefaultLanguageRegistry,
  createStarterCrimsonCryptPack,
  type CharacterSheet,
} from "@engine";
import { checkCharacterCampaignHomebrewCompatibility } from "../loadCampaignHomebrew";

function makeBaseSheet(): CharacterSheet {
  return {
    id: "ch-1",
    userId: "u-1",
    name: "Tester",
    race: "Humano",
    characterClass: "Guerrero",
    background: "Soldado",
    backgroundId: "soldado",
    level: 1,
    xp: 0,
    abilities: { str: 14, dex: 12, con: 14, int: 10, wis: 10, cha: 10 },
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
    wallet: { pc: 0, pp: 0, pe: 0, po: 10, ppt: 0 },
    inventory: [
      {
        instanceId: "wpn-1",
        definitionId: "espada_larga",
        quantity: 1,
        equippedSlot: "main_hand",
        attuned: false,
      },
    ],
  };
}

function makeDefaultRegistries() {
  return {
    items: createDefaultItemRegistry(),
    engine: createDefaultEngineRegistries(),
    languages: createDefaultLanguageRegistry(),
    backgrounds: createDefaultBackgroundRegistry(),
  };
}

describe("checkCharacterCampaignHomebrewCompatibility", () => {
  it("no emite advertencias para un personaje 100% SRD/base", () => {
    const warnings = checkCharacterCampaignHomebrewCompatibility(
      makeBaseSheet(),
      makeDefaultRegistries()
    );
    expect(warnings).toEqual([]);
  });

  it("emite advertencias cuando faltan entradas Homebrew y 0 cuando el pack está habilitado", () => {
    const homebrewSheet: CharacterSheet = {
      ...makeBaseSheet(),
      background: "Cultista",
      backgroundId: "bg_inexistente",
      knownLanguages: ["Común", "Antiguo Carmesí"],
      activeEffectIds: ["miasma_carmesi"],
      inventory: [
        {
          instanceId: "amu-1",
          definitionId: "amuleto_ojo_carmesi",
          customName: "Amuleto del Ojo Carmesí",
          quantity: 1,
          attuned: false,
        },
      ],
    };

    const disabledRegs = makeDefaultRegistries();
    const missingWarnings = checkCharacterCampaignHomebrewCompatibility(
      homebrewSheet,
      disabledRegs
    );
    expect(missingWarnings).toHaveLength(4);
    expect(missingWarnings.some((w) => w.includes("Cultista"))).toBe(true);
    expect(missingWarnings.some((w) => w.includes("Amuleto del Ojo Carmesí"))).toBe(true);
    expect(missingWarnings.some((w) => w.includes("Antiguo Carmesí"))).toBe(true);
    expect(missingWarnings.some((w) => w.includes("miasma_carmesi"))).toBe(true);

    const enabledRegs = makeDefaultRegistries();
    applyHomebrewPackToRegistries(createStarterCrimsonCryptPack(), enabledRegs);
    enabledRegs.backgrounds.upsert({
      id: "bg_inexistente",
      name: "Cultista",
      tagline: "Devoto secreto",
      description: "Sirve a un culto.",
      skillProficiencies: ["Engaño"],
      toolOrLanguageProficiencies: "1 idioma",
      bonusLanguagesCount: 1,
      feature: { name: "Sello", description: "Reconoce símbolos." },
      startingGold: 10,
      startingEquipment: [],
    });

    const okWarnings = checkCharacterCampaignHomebrewCompatibility(
      homebrewSheet,
      enabledRegs
    );
    expect(okWarnings).toEqual([]);
  });
});
