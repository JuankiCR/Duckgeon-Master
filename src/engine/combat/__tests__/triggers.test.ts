import { describe, expect, it } from "vitest";
import {
  createDefaultItemRegistry,
  equipItem,
  evaluateEffectTriggers,
  evaluateModifiers,
  getSaveBonusForCheck,
  type CharacterSheet,
  type StatusEffectDefinition,
} from "@/engine";

function makeRng(values: number[]) {
  let i = 0;
  return () => {
    const v = values[i % values.length]!;
    i += 1;
    return v;
  };
}

describe("save_bonus, EffectTrigger y ranuras inteligentes de anillo", () => {
  it("aplica save_bonus condicional solo contra la condición o atributo correspondiente", () => {
    const lanternEffect: StatusEffectDefinition = {
      id: "item:linterna",
      name: "Linterna de Ojo de Cobre",
      category: "item",
      description: "+1 a salvaciones contra cegado.",
      icon: "sun",
      stackable: false,
      modifiers: [
        { kind: "save_bonus", value: 1, againstCondition: "cegado", reason: "Linterna" },
        { kind: "save_bonus", value: 2, ability: "con", reason: "Amuleto" },
      ],
    };

    const evaluated = evaluateModifiers([lanternEffect]);
    expect(getSaveBonusForCheck(evaluated, { ability: "con", conditionId: "cegado" })).toBe(3);
    expect(getSaveBonusForCheck(evaluated, { ability: "dex", conditionId: "cegado" })).toBe(1);
    expect(getSaveBonusForCheck(evaluated, { ability: "dex", conditionId: "envenenado" })).toBe(0);
    expect(getSaveBonusForCheck(evaluated, { ability: "con", conditionId: "envenenado" })).toBe(2);
  });

  it("evalúa Pulso de Bruma: salvación CON CD 12 al inicio de turno y 1d4 psíquico al concentrar", () => {
    const pulso: StatusEffectDefinition = {
      id: "pulso_de_bruma",
      name: "Pulso de Bruma",
      category: "debuff",
      description: "Desventaja al fallar CON CD 12 y 1d4 psíquico al concentrar.",
      icon: "cloud-fog",
      stackable: false,
      modifiers: [],
      triggers: [
        {
          id: "t-start",
          event: "on_turn_start",
          saveAbility: "con",
          saveDc: 12,
          applyAttackDisadvantageThisTurn: true,
          suppressOnSaveSuccess: true,
        },
        {
          id: "t-conc",
          event: "on_concentration_start",
          damageFormula: "1d4",
          damageType: "psíquico",
        },
      ],
    };

    const failTurn = evaluateEffectTriggers({
      event: "on_turn_start",
      actorName: "Lyra",
      activeEffects: [pulso],
      abilities: { str: 8, dex: 14, con: 12, int: 17, wis: 12, cha: 11 }, // CON +1
      rng: makeRng([0.2]), // d20 = 5 + 1 = 6 < 12
    });
    expect(failTurn.attackDisadvantageThisTurn).toBe(true);
    expect(failTurn.logs[0]).toContain("falla CON");

    const passTurn = evaluateEffectTriggers({
      event: "on_turn_start",
      actorName: "Lyra",
      activeEffects: [pulso],
      abilities: { str: 8, dex: 14, con: 12, int: 17, wis: 12, cha: 11 },
      rng: makeRng([0.8]), // d20 = 17 + 1 = 18 >= 12
    });
    expect(passTurn.attackDisadvantageThisTurn).toBe(false);
    expect(passTurn.logs[0]).toContain("suprimido este turno");

    const concRes = evaluateEffectTriggers({
      event: "on_concentration_start",
      actorName: "Lyra",
      activeEffects: [pulso],
      rng: makeRng([0.5]), // 1d4 = 3
    });
    expect(concRes.totalDamage).toBe(3);
    expect(concRes.damageEntries[0]?.damageType).toBe("psíquico");
  });

  it("equipa automáticamente el segundo anillo en ring_2 si ring_1 está ocupado", () => {
    const items = createDefaultItemRegistry();
    items.upsert({
      id: "anillo_prueba",
      name: "Anillo de Prueba",
      category: "magic_item",
      rarity: "poco_comun",
      baseCostCopper: 1000,
      weightLbs: 0,
      equipSlot: "ring_1",
      requiresAttunement: false,
      stackable: false,
      consumeOnUse: false,
      passiveModifiers: [],
      useActions: [],
      description: "Anillo equipable en cualquier ranura.",
    });

    const sheet: CharacterSheet = {
      id: "pc-1",
      userId: "u-1",
      name: "Sora",
      race: "Mediano",
      characterClass: "Pícaro",
      background: "Criminal",
      level: 3,
      xp: 900,
      abilities: { str: 10, dex: 16, con: 14, int: 12, wis: 13, cha: 14 },
      maxHp: 24,
      currentHp: 24,
      tempHp: 0,
      baseSpeedFeet: 25,
      hitDice: { face: 8, total: 3, available: 3 },
      spellSlots: [],
      senses: [{ type: "normal", rangeFeet: 120 }],
      knownLanguages: ["Común"],
      activeEffectIds: [],
      mortalityState: "alive",
      deathSaves: { successes: 0, failures: 0 },
      sheetLocked: false,
      wallet: { pc: 0, pp: 0, pe: 0, po: 10, ppt: 0 },
      inventory: [
        { instanceId: "r-1", definitionId: "anillo_prueba", quantity: 1, attuned: false },
        { instanceId: "r-2", definitionId: "anillo_prueba", quantity: 1, attuned: false },
      ],
    };

    const res1 = equipItem(sheet, "r-1", "ring_1", items);
    expect(res1.ok).toBe(true);
    if (!res1.ok) return;
    expect(res1.sheet.inventory.find((i) => i.instanceId === "r-1")?.equippedSlot).toBe("ring_1");

    const res2 = equipItem(res1.sheet, "r-2", "ring_1", items);
    expect(res2.ok).toBe(true);
    if (!res2.ok) return;
    expect(res2.sheet.inventory.find((i) => i.instanceId === "r-1")?.equippedSlot).toBe("ring_1");
    expect(res2.sheet.inventory.find((i) => i.instanceId === "r-2")?.equippedSlot).toBe("ring_2");
  });
});
