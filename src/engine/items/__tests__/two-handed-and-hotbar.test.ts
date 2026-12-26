import { describe, expect, it } from "vitest";
import {
  buildCharacterHotbarSlots,
  createDefaultBackgroundRegistry,
  createDefaultEngineRegistries,
  createDefaultItemRegistry,
  deriveEffectiveCharacterStats,
  equipItem,
  type CharacterSheet,
} from "@/engine";

function makeRanger(inventory: CharacterSheet["inventory"]): CharacterSheet {
  return {
    id: "pc-archer",
    userId: "u-1",
    name: "Lyra",
    race: "Elfo",
    characterClass: "Explorador",
    background: "Forastero",
    level: 1,
    xp: 0,
    abilities: { str: 10, dex: 16, con: 12, int: 10, wis: 14, cha: 10 },
    maxHp: 11,
    currentHp: 11,
    tempHp: 0,
    baseSpeedFeet: 30,
    hitDice: { face: 10, total: 1, available: 1 },
    spellSlots: [],
    senses: [{ type: "normal", rangeFeet: 120 }],
    knownLanguages: ["Común", "Élfico"],
    activeEffectIds: [],
    mortalityState: "alive",
    deathSaves: { successes: 0, failures: 0 },
    sheetLocked: false,
    wallet: { pc: 0, pp: 0, pe: 0, po: 10, ppt: 0 },
    inventory,
  };
}

describe("Objetos excluyentes (dos manos vs escudo) y hotbar dinámica", () => {
  it("impide equipar escudo común con arco corto y viceversa", () => {
    const items = createDefaultItemRegistry();

    const withBow = makeRanger([
      { instanceId: "bow", definitionId: "arco_corto", quantity: 1, equippedSlot: "main_hand", attuned: false },
      { instanceId: "shd", definitionId: "escudo_comun", quantity: 1, attuned: false },
    ]);
    const equipShieldFail = equipItem(withBow, "shd", "off_hand", items);
    expect(equipShieldFail.ok).toBe(false);

    const withShield = makeRanger([
      { instanceId: "bow", definitionId: "arco_corto", quantity: 1, attuned: false },
      { instanceId: "shd", definitionId: "escudo_comun", quantity: 1, equippedSlot: "off_hand", attuned: false },
    ]);
    const equipBowFail = equipItem(withShield, "bow", "main_hand", items);
    expect(equipBowFail.ok).toBe(false);

    // Espada larga (una mano) + escudo común SÍ debe permitirse
    const swordAndShield = makeRanger([
      { instanceId: "swd", definitionId: "espada_larga", quantity: 1, equippedSlot: "main_hand", attuned: false },
      { instanceId: "shd", definitionId: "escudo_comun", quantity: 1, attuned: false },
    ]);
    const equipShieldOk = equipItem(swordAndShield, "shd", "off_hand", items);
    expect(equipShieldOk.ok).toBe(true);
  });

  it("construye la hotbar únicamente con armas, consumibles y conjuros reales del personaje", () => {
    const items = createDefaultItemRegistry();
    const engine = createDefaultEngineRegistries();
    const bgs = createDefaultBackgroundRegistry();

    const archer = makeRanger([
      { instanceId: "bow", definitionId: "arco_corto", quantity: 1, equippedSlot: "main_hand", attuned: false },
      { instanceId: "pot", definitionId: "pocion_curacion", quantity: 2, attuned: false },
    ]);
    const derived = deriveEffectiveCharacterStats(archer, items, engine, { lighting: "bright" }, bgs);
    const slots = buildCharacterHotbarSlots(archer, items, derived);

    expect(slots.some((s) => s.label.includes("Arco corto"))).toBe(true);
    expect(slots.some((s) => s.label.includes("Poción de curación"))).toBe(true);
    expect(slots.some((s) => s.label.toLowerCase().includes("espada"))).toBe(false);
    expect(slots[0]?.attackBonus).toBe(5); // DES(+3) + prof(+2)
  });
});
