import { describe, expect, it } from "vitest";
import {
  applyDamageToMortality,
  applyDeathSaveRoll,
  calculateArmorClass,
  calculateConcentrationDc,
  calculatePointBuyTotal,
  getAbilityModifier,
  getProficiencyBonus,
  rollD20,
  rollDiceFormula,
  stabilizeCharacter,
} from "@engine";

function makeRng(sequence: number[]) {
  let idx = 0;
  return () => sequence[idx++ % sequence.length]!;
}

describe("Dados deterministas y reglas de personaje", () => {
  it("resuelve ventaja, desventaja, críticos y fórmulas multitérmino", () => {
    const adv = rollD20({ mode: "advantage", modifier: 5, rng: makeRng([0.2, 0.99]) });
    expect(adv.natural).toBe(20);
    expect(adv.total).toBe(25);
    expect(adv.isCriticalHit).toBe(true);

    const dis = rollD20({ mode: "disadvantage", modifier: 2, rng: makeRng([0.8, 0.01]) });
    expect(dis.natural).toBe(1);
    expect(dis.isCriticalFail).toBe(true);

    // 2d6+1d4+3 en crítico -> 4d6+2d4+3; rng=0.5 -> d6=4, d4=3
    const crit = rollDiceFormula("2d6+1d4+3", { isCrit: true, rng: makeRng([0.5]) });
    expect(crit.total).toBe(4 * 4 + 2 * 3 + 3);
    expect(crit.terms).toHaveLength(2);
  });

  it("calcula modificadores, competencia, Point Buy, CA y Concentración", () => {
    expect(getAbilityModifier(15)).toBe(2);
    expect(getAbilityModifier(8)).toBe(-1);
    expect(getProficiencyBonus(1)).toBe(2);
    expect(getProficiencyBonus(5)).toBe(3);
    expect(
      calculatePointBuyTotal({ str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 })
    ).toBe(27);

    expect(
      calculateArmorClass({
        abilities: { str: 10, dex: 16, con: 14, int: 10, wis: 10, cha: 10 },
        armorBaseAc: 14,
        armorDexCap: "max_2",
        shieldEquipped: true,
        modifiers: {
          statBonuses: { ac: 1, speed: 0, attack: 0, damage: 0, save: 0, initiative: 0, perception: 0 },
        },
      })
    ).toBe(19);

    expect(calculateConcentrationDc(10)).toBe(10);
    expect(calculateConcentrationDc(26)).toBe(13);
  });
});

describe("Máquina de estados de mortalidad y permamuerte", () => {
  it("maneja 20 natural, 1 natural, estabilización y permamuerte", () => {
    const revive = applyDeathSaveRoll({
      currentState: "dying",
      deathSaves: { successes: 1, failures: 2 },
      naturalRoll: 20,
      policy: "permadeath",
    });
    expect(revive.state).toBe("alive");
    expect(revive.currentHp).toBe(1);

    const critFail = applyDeathSaveRoll({
      currentState: "dying",
      deathSaves: { successes: 0, failures: 1 },
      naturalRoll: 1,
      policy: "permadeath",
    });
    expect(critFail.state).toBe("permadead");
    expect(critFail.sheetLocked).toBe(true);
    expect(critFail.spawnLootableCorpse).toBe(true);

    const stabilized = applyDeathSaveRoll({
      currentState: "dying",
      deathSaves: { successes: 2, failures: 1 },
      naturalRoll: 12,
      policy: "standard",
    });
    expect(stabilized.state).toBe("stabilized");
    expect(stabilizeCharacter("dying").state).toBe("stabilized");
  });

  it("maneja daño masivo y golpes críticos estando agonizante", () => {
    const massive = applyDamageToMortality({
      currentHp: 5,
      maxHp: 20,
      currentState: "alive",
      deathSaves: { successes: 0, failures: 0 },
      damage: 25,
      policy: "standard",
    });
    expect(massive.state).toBe("dead");
    expect(massive.sheetLocked).toBe(false);

    const dyingCrit = applyDamageToMortality({
      currentHp: 0,
      maxHp: 20,
      currentState: "dying",
      deathSaves: { successes: 0, failures: 1 },
      damage: 4,
      isCritical: true,
      policy: "permadeath",
    });
    expect(dyingCrit.state).toBe("permadead");
    expect(dyingCrit.sheetLocked).toBe(true);
  });
});
