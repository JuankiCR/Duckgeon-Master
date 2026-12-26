import { describe, expect, it } from "vitest";
import {
  applyCharacterLevelUp,
  applyDamageToMortality,
  canCharacterLevelUp,
  getNextLevelXp,
  getXpProgress,
  INITIAL_DEATH_SAVES,
  isAsiLevel,
  type CharacterSheet,
} from "../../index";

function makeHero(overrides?: Partial<CharacterSheet>): CharacterSheet {
  return {
    id: "hero-1",
    userId: "user-1",
    name: "Thoren",
    race: "Enano",
    characterClass: "Guerrero",
    background: "Soldado",
    level: 1,
    xp: 0,
    abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 },
    maxHp: 12,
    currentHp: 12,
    tempHp: 0,
    baseSpeedFeet: 25,
    hitDice: { face: 10, total: 1, available: 1 },
    spellSlots: [],
    senses: [{ type: "normal", rangeFeet: 120 }],
    knownLanguages: ["Común", "Enano"],
    activeEffectIds: [],
    mortalityState: "alive",
    deathSaves: { ...INITIAL_DEATH_SAVES },
    sheetLocked: false,
    wallet: { pc: 0, pp: 0, pe: 0, po: 10, ppt: 0 },
    inventory: [],
    ...overrides,
  };
}

describe("progression 5e", () => {
  it("expone umbrales XP oficiales 5e y null en nivel 20", () => {
    expect(getNextLevelXp(1)).toBe(300);
    expect(getNextLevelXp(4)).toBe(6500);
    expect(getNextLevelXp(20)).toBeNull();
    expect(getXpProgress(1, 150).percent).toBe(50);
    expect(isAsiLevel(4)).toBe(true);
    expect(isAsiLevel(5)).toBe(false);
  });

  it("respeta allowAutoLevelUp y pendingMilestoneLevels", () => {
    const ready = makeHero({ xp: 300 });
    expect(canCharacterLevelUp(ready, true)).toBe(true);
    expect(canCharacterLevelUp(ready, false)).toBe(false);

    const milestone = makeHero({ xp: 0, pendingMilestoneLevels: 1 });
    expect(canCharacterLevelUp(milestone, false)).toBe(true);

    const maxLv = makeHero({ level: 20, xp: 999999, pendingMilestoneLevels: 1 });
    expect(canCharacterLevelUp(maxLv, true)).toBe(false);
  });

  it("sube nivel con promedio fijo y con tirada respetando mínimo 1 PG", () => {
    const avgRes = applyCharacterLevelUp(makeHero(), { hpMethod: "average" });
    expect(avgRes.ok).toBe(true);
    if (avgRes.ok) {
      // d10 avg=6 + CON(+2) = 8
      expect(avgRes.hpGain).toBe(8);
      expect(avgRes.sheet.level).toBe(2);
      expect(avgRes.sheet.maxHp).toBe(20);
      expect(avgRes.sheet.hitDice.total).toBe(2);
    }

    const lowCon = makeHero({
      abilities: { str: 10, dex: 10, con: 4, int: 10, wis: 10, cha: 10 },
      hitDice: { face: 6, total: 1, available: 1 },
    });
    const rollRes = applyCharacterLevelUp(lowCon, { hpMethod: "roll", rolledHpDie: 1 });
    expect(rollRes.ok).toBe(true);
    if (rollRes.ok) {
      expect(rollRes.hpGain).toBe(1);
    }
  });

  it("aplica ASI en nivel 4, bono retroactivo de PG por CON, tope 20 y consume hito DM", () => {
    const hero3 = makeHero({
      level: 3,
      maxHp: 28,
      currentHp: 28,
      hitDice: { face: 10, total: 3, available: 3 },
      abilities: { str: 19, dex: 12, con: 15, int: 10, wis: 10, cha: 8 },
      pendingMilestoneLevels: 1,
    });

    const overCap = applyCharacterLevelUp(hero3, {
      hpMethod: "average",
      asiIncreases: { str: 2 },
    });
    expect(overCap.ok).toBe(false);

    const ok = applyCharacterLevelUp(hero3, {
      hpMethod: "average",
      asiIncreases: { str: 1, con: 1 },
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.sheet.abilities.str).toBe(20);
      expect(ok.sheet.abilities.con).toBe(16);
      // d10 avg=6 + nuevo CON(+3) = 9 + retroactivo 3 niveles*(3-2)=3 => 12
      expect(ok.hpGain).toBe(12);
      expect(ok.sheet.maxHp).toBe(40);
      expect(ok.sheet.pendingMilestoneLevels).toBe(0);
    }
  });

  it("actualiza espacios de conjuro para lanzador y conserva usados", () => {
    const wizard = makeHero({
      characterClass: "Mago",
      level: 2,
      hitDice: { face: 6, total: 2, available: 2 },
      spellSlots: [{ level: 1, total: 3, used: 1 }],
    });
    const res = applyCharacterLevelUp(wizard, { hpMethod: "average" });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.sheet.spellSlots).toEqual([
        { level: 1, total: 4, used: 1 },
        { level: 2, total: 2, used: 0 },
      ]);
    }
  });

  it("mata inmediatamente a monstruos a 0 PG mientras PJs agonizan", () => {
    const monster = applyDamageToMortality({
      currentHp: 7,
      maxHp: 7,
      currentState: "alive",
      deathSaves: INITIAL_DEATH_SAVES,
      damage: 7,
      instantDeathAtZeroHp: true,
      policy: "standard",
    });
    expect(monster.state).toBe("dead");
    expect(monster.currentHp).toBe(0);

    const player = applyDamageToMortality({
      currentHp: 10,
      maxHp: 10,
      currentState: "alive",
      deathSaves: INITIAL_DEATH_SAVES,
      damage: 10,
      policy: "standard",
    });
    expect(player.state).toBe("dying");
  });
});
