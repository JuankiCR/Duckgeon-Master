import { describe, expect, it } from "vitest";
import {
  applySingleAttributeRoll,
  canRollAllAbilities,
  canRollOrRerollAttribute,
  consumeFullRollBlock,
  countRolledAttributes,
  createInitialRollSession,
  MAX_FULL_ABILITY_ROLLS,
  MAX_INDIVIDUAL_REROLLS,
  roll4d6DropLowest,
} from "../abilityRolls";

function fixedRng(values: number[]) {
  let i = 0;
  return () => {
    const v = values[i % values.length]!;
    i += 1;
    return v;
  };
}

describe("Reglas de tiradas 4d6 (3 bloques + 3 reintentos individuales)", () => {
  it("descarta exactamente el menor de los 4 dados y suma los 3 mayores", () => {
    // 0.0 -> 1, 0.99 -> 6, 0.5 -> 4, 0.5 -> 4
    const r = roll4d6DropLowest(fixedRng([0.0, 0.99, 0.5, 0.5]));
    expect(r.dice).toEqual([1, 6, 4, 4]);
    expect(r.droppedIndex).toBe(0);
    expect(r.total).toBe(14);
  });

  it("permite máximo 3 tiradas completas y cada una resetea los 3 reintentos individuales", () => {
    let session = createInitialRollSession();
    expect(session.fullRollsLeft).toBe(MAX_FULL_ABILITY_ROLLS);
    expect(session.individualRerollsLeft).toBe(MAX_INDIVIDUAL_REROLLS);

    // Bloque 1
    const b1 = consumeFullRollBlock(session);
    expect(b1.ok).toBe(true);
    if (!b1.ok) return;
    session = {
      ...b1.nextState,
      rolls: {
        str: { dice: [4, 4, 3, 2], droppedIndex: 3, total: 11 },
        dex: { dice: [5, 4, 2, 1], droppedIndex: 3, total: 11 },
        con: { dice: [6, 4, 3, 2], droppedIndex: 3, total: 13 },
        int: { dice: [3, 3, 2, 1], droppedIndex: 3, total: 8 },
        wis: { dice: [5, 5, 4, 1], droppedIndex: 3, total: 14 },
        cha: { dice: [4, 3, 3, 2], droppedIndex: 3, total: 10 },
      },
    };
    expect(session.fullRollsLeft).toBe(2);

    // Gastar los 3 reintentos individuales: 2 en INT y 1 en STR
    for (const key of ["int", "int", "str"] as const) {
      const r = applySingleAttributeRoll(session, key, {
        dice: [5, 5, 5, 1],
        droppedIndex: 3,
        total: 15,
      });
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.mode).toBe("reroll");
        session = r.nextState;
      }
    }
    expect(session.individualRerollsLeft).toBe(0);

    // 4º reintento individual bloqueado
    expect(canRollOrRerollAttribute(session, "dex")).toEqual({
      allowed: false,
      mode: "exhausted",
    });

    // Bloque 2: resetea reintentos a 3
    const b2 = consumeFullRollBlock(session);
    expect(b2.ok).toBe(true);
    if (!b2.ok) return;
    session = b2.nextState;
    expect(session.fullRollsLeft).toBe(1);
    expect(session.individualRerollsLeft).toBe(3);

    // Bloque 3
    const b3 = consumeFullRollBlock(session);
    expect(b3.ok).toBe(true);
    if (!b3.ok) return;
    session = b3.nextState;
    expect(session.fullRollsLeft).toBe(0);
    expect(canRollAllAbilities(session)).toBe(false);

    // Bloque 4 rechazado
    const b4 = consumeFullRollBlock(session);
    expect(b4.ok).toBe(false);
  });

  it("tirar atributos individualmente desde cero consume el 1er bloque y deja intactos los 3 reintentos", () => {
    let session = createInitialRollSession();
    const keys = ["str", "dex", "con", "int", "wis", "cha"] as const;

    for (const k of keys) {
      const r = applySingleAttributeRoll(session, k, {
        dice: [4, 4, 4, 2],
        droppedIndex: 3,
        total: 12,
      });
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.mode).toBe("initial");
        session = r.nextState;
      }
    }

    expect(countRolledAttributes(session)).toBe(6);
    expect(session.fullRollsLeft).toBe(2); // Se consumió el bloque inicial al tirar el 1er atributo
    expect(session.individualRerollsLeft).toBe(3); // Los 3 cambios siguen intactos
  });
});
