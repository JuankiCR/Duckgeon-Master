import { describe, expect, it } from "vitest";
import {
  consumeTurnMovement,
  consumeTurnResource,
  createDefaultEngineRegistries,
  createLootableCorpseChest,
  createMemorialEntry,
  createTurnEconomy,
  performDash,
  performDisengage,
  performDodge,
  resolveAoeEffect,
  resolveAttack,
  type CharacterSheet,
} from "@engine";

const registries = createDefaultEngineRegistries();

function makeRng(seq: number[]) {
  let idx = 0;
  return () => seq[idx++ % seq.length]!;
}

describe("TurnEconomy", () => {
  it("controla recursos, movimiento, Dash, Dodge y Disengage", () => {
    let econ = createTurnEconomy("tok-1", 1, 30);
    const dash = performDash(econ, 30);
    expect(dash.ok).toBe(true);
    if (!dash.ok) return;
    econ = dash.economy;
    expect(econ.actionUsed).toBe(true);
    expect(econ.movementMaxFeet).toBe(60);
    expect(consumeTurnResource(econ, "action").ok).toBe(false);

    const moved = consumeTurnMovement(econ, 45);
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(consumeTurnMovement(moved.economy, 20).ok).toBe(false);

    const dodge = performDodge(createTurnEconomy("tok-1", 2, 30));
    expect(dodge.ok && dodge.economy.isDodging).toBe(true);

    const dis = performDisengage(createTurnEconomy("tok-1", 2, 30));
    expect(dis.ok && dis.economy.isDisengaging).toBe(true);
  });
});

describe("resolveAttack y resolveAoeEffect", () => {
  it("aplica cobertura +2, auto-crítico a 5 pies contra paralizado, PG temp y Concentración", () => {
    const paralyzed = registries.statusEffects.getOrThrow("paralizado");
    // rng: d20 atk=11 (+5=16 vs CA 12+2=14), crit 2d8 (5,5=10), d20 conc=1 (pierde)
    const res = resolveAttack({
      attackName: "Espada",
      attackBonus: 5,
      damageFormula: "1d8",
      damageType: "cortante",
      distanceFeet: 5,
      coverBonusAc: 2,
      defenderEffects: [paralyzed],
      defenderBaseAc: 12,
      defenderHp: 20,
      defenderMaxHp: 20,
      defenderTempHp: 4,
      defenderMortalityState: "alive",
      defenderDeathSaves: { successes: 0, failures: 0 },
      defenderConcentratingOn: "Bendición",
      defenderConSaveBonus: 1,
      policy: "standard",
      rng: makeRng([0.5, 0.5, 0.5, 0.5, 0.0]),
    });

    expect(res.hit).toBe(true);
    expect(res.isCritical).toBe(true);
    expect(res.effectiveAc).toBe(14);
    expect(res.damage?.tempHpAbsorbed).toBe(4);
    expect(res.damage?.hpDamage).toBe(6);
    expect(res.damage?.concentrationCheck?.maintained).toBe(false);
  });

  it("cancela ventaja + desventaja a normal y aplica resistencia en AoE", () => {
    const invisible = registries.statusEffects.getOrThrow("invisible");
    const poisoned = registries.statusEffects.getOrThrow("envenenado");

    const atk = resolveAttack({
      attackName: "Flecha",
      attackBonus: 5,
      damageFormula: "1d6",
      damageType: "perforante",
      distanceFeet: 30,
      attackerEffects: [invisible, poisoned],
      defenderBaseAc: 12,
      defenderHp: 10,
      defenderMaxHp: 10,
      defenderMortalityState: "alive",
      defenderDeathSaves: { successes: 0, failures: 0 },
      policy: "permadeath",
      rng: makeRng([0.6, 0.5]),
    });
    expect(atk.rollMode).toBe("normal");

    const aoe = resolveAoeEffect({
      name: "Bola de fuego",
      damageFormula: "4d6",
      damageType: "fuego",
      saveDc: 15,
      halfOnSave: true,
      policy: "standard",
      targets: [
        {
          id: "t1",
          name: "Resistente",
          saveBonus: 5,
          currentHp: 30,
          maxHp: 30,
          mortalityState: "alive",
          deathSaves: { successes: 0, failures: 0 },
          effects: [
            {
              id: "fire_res",
              name: "Resistencia fuego",
              category: "buff",
              description: "Mitad daño de fuego",
              icon: "flame",
              stackable: false,
              modifiers: [{ kind: "damage_trait", mode: "resistance", damageType: "fuego" }],
            },
          ],
        },
      ],
      // 4d6 con 0.5 -> 16 base; save d20=11+5=16>=15 (mitad=8); resistencia (mitad=4)
      rng: makeRng([0.5]),
    });
    expect(aoe.results[0]?.saved).toBe(true);
    expect(aoe.results[0]?.damage.hpDamage).toBe(4);
  });

  it("genera cadáver saqueable y entrada en Salón de los Caídos", () => {
    const sheet: CharacterSheet = {
      id: "hero-dead",
      userId: "u-1",
      name: "Kael",
      race: "Humano",
      characterClass: "Paladín",
      background: "Noble",
      level: 4,
      xp: 2700,
      abilities: { str: 16, dex: 10, con: 14, int: 10, wis: 12, cha: 16 },
      maxHp: 36,
      currentHp: 0,
      tempHp: 0,
      baseSpeedFeet: 30,
      hitDice: { face: 10, total: 4, available: 0 },
      spellSlots: [],
      senses: [{ type: "normal", rangeFeet: 120 }],
      knownLanguages: ["Común"],
      activeEffectIds: [],
      mortalityState: "permadead",
      deathSaves: { successes: 0, failures: 3 },
      sheetLocked: true,
      wallet: { pc: 5, pp: 2, pe: 0, po: 10, ppt: 0 },
      inventory: [
        { instanceId: "i1", definitionId: "pocion_curacion", quantity: 2, attuned: false },
      ],
    };

    const corpse = createLootableCorpseChest({
      sheet,
      campaignId: "camp-1",
      sceneId: "scene-1",
    });
    expect(corpse.copper).toBe(1025);
    expect(corpse.items).toEqual([{ definitionId: "pocion_curacion", quantity: 2 }]);
    expect(corpse.isLocked).toBe(false);

    const mem = createMemorialEntry({
      sheet,
      campaignId: "camp-1",
      causeOfDeath: "Maldición de Malakor",
      sessionNumber: 3,
      policy: "permadeath",
    });
    expect(mem.characterName).toBe("Kael");
    expect(mem.policy).toBe("permadeath");
  });
});
