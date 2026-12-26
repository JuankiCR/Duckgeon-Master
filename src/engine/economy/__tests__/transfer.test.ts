import { describe, expect, it } from "vitest";
import {
  createDefaultItemRegistry,
  INITIAL_DEATH_SAVES,
  transferBetweenCharacters,
  walletToCopper,
  type CharacterSheet,
} from "../../index";

const itemRegistry = createDefaultItemRegistry();

function makeChar(id: string, name: string, overrides?: Partial<CharacterSheet>): CharacterSheet {
  return {
    id,
    userId: `u-${id}`,
    name,
    race: "Humano",
    characterClass: "Guerrero",
    background: "Soldado",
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
    deathSaves: { ...INITIAL_DEATH_SAVES },
    sheetLocked: false,
    wallet: { pc: 0, pp: 0, pe: 0, po: 10, ppt: 0 },
    inventory: [
      { instanceId: "i-pot", definitionId: "pocion_curacion", quantity: 3, attuned: false },
      { instanceId: "i-swd", definitionId: "espada_larga", quantity: 1, attuned: false, equippedSlot: "main_hand" },
    ],
    ...overrides,
  };
}

describe("transferBetweenCharacters", () => {
  it("transfiere monedas correctamente y valida fondos insuficientes", () => {
    const a = makeChar("a", "Ayla");
    const b = makeChar("b", "Bram", { wallet: { pc: 0, pp: 0, pe: 0, po: 0, ppt: 0 }, inventory: [] });

    const ok = transferBetweenCharacters({ fromSheet: a, toSheet: b, copper: 250, itemRegistry });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(walletToCopper(ok.fromSheet.wallet)).toBe(750);
      expect(walletToCopper(ok.toSheet.wallet)).toBe(250);
    }

    const fail = transferBetweenCharacters({ fromSheet: a, toSheet: b, copper: 5000, itemRegistry });
    expect(fail.ok).toBe(false);
  });

  it("transfiere objetos apilables parciales y rechaza objetos equipados", () => {
    const a = makeChar("a", "Ayla");
    const b = makeChar("b", "Bram", { inventory: [] });

    const equippedFail = transferBetweenCharacters({
      fromSheet: a,
      toSheet: b,
      itemInstanceId: "i-swd",
      quantity: 1,
      itemRegistry,
    });
    expect(equippedFail.ok).toBe(false);

    const partial = transferBetweenCharacters({
      fromSheet: a,
      toSheet: b,
      itemInstanceId: "i-pot",
      quantity: 2,
      itemRegistry,
    });
    expect(partial.ok).toBe(true);
    if (partial.ok) {
      expect(partial.fromSheet.inventory.find((i) => i.instanceId === "i-pot")?.quantity).toBe(1);
      expect(partial.toSheet.inventory.find((i) => i.definitionId === "pocion_curacion")?.quantity).toBe(2);
    }
  });

  it("rechaza transferencias a sí mismo o con ficha bloqueada", () => {
    const a = makeChar("a", "Ayla");
    const b = makeChar("b", "Bram", { sheetLocked: true, mortalityState: "permadead" });
    expect(transferBetweenCharacters({ fromSheet: a, toSheet: a, copper: 10, itemRegistry }).ok).toBe(false);
    expect(transferBetweenCharacters({ fromSheet: a, toSheet: b, copper: 10, itemRegistry }).ok).toBe(false);
  });
});
