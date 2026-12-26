import { describe, expect, it } from "vitest";
import {
  applyLongRest,
  applyShortRest,
  createDefaultEngineRegistries,
  createDefaultItemRegistry,
  deriveEffectiveCharacterStats,
  equipItem,
  toggleAttunement,
  unequipItem,
  activateItem,
  type CharacterSheet,
} from "@engine";

const items = createDefaultItemRegistry();
const registries = createDefaultEngineRegistries();

function makeHero(overrides: Partial<CharacterSheet> = {}): CharacterSheet {
  return {
    id: "hero-1",
    userId: "u-1",
    name: "Hero",
    race: "Humano",
    characterClass: "Guerrero",
    background: "Soldado",
    level: 3,
    xp: 900,
    abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 10 },
    maxHp: 30,
    currentHp: 15,
    tempHp: 0,
    baseSpeedFeet: 30,
    hitDice: { face: 10, total: 3, available: 2 },
    spellSlots: [{ level: 1, total: 2, used: 2 }],
    senses: [{ type: "normal", rangeFeet: 120 }],
    knownLanguages: ["Común"],
    activeEffectIds: [],
    mortalityState: "alive",
    deathSaves: { successes: 0, failures: 0 },
    sheetLocked: false,
    wallet: { pc: 0, pp: 0, pe: 0, po: 10, ppt: 0 },
    inventory: [
      { instanceId: "i-swd", definitionId: "espada_larga", quantity: 1, attuned: false },
      { instanceId: "i-shd", definitionId: "escudo_guardian_1", quantity: 1, attuned: false },
      { instanceId: "i-gog", definitionId: "gafas_noche", quantity: 1, attuned: false },
      { instanceId: "i-cap", definitionId: "capa_ignea", quantity: 1, attuned: false },
      { instanceId: "i-pot", definitionId: "pocion_curacion", quantity: 2, attuned: false },
      { instanceId: "i-ant", definitionId: "antidoto", quantity: 1, attuned: false },
      { instanceId: "i-wnd", definitionId: "varita_proyectiles", quantity: 1, attuned: false, chargesRemaining: 2 },
    ],
    ...overrides,
  };
}

describe("Items data-driven y ficha reactiva", () => {
  it("aplica pasivos solo cuando el ítem está equipado (y sintonizado si lo requiere)", () => {
    let hero = makeHero();
    // Sin escudo ni gafas
    let stats = deriveEffectiveCharacterStats(hero, items, registries, { lighting: "darkness" });
    expect(stats.effectiveAc).toBe(12); // 10 + DES(+2)
    expect(stats.effectiveVision.effectiveRangeFeet).toBe(0);

    // Equipar Escudo del Guardián +1 (+2 escudo + 1 mágico = +3 CA)
    const eqShd = equipItem(hero, "i-shd", "off_hand", items);
    expect(eqShd.ok).toBe(true);
    if (!eqShd.ok) return;
    hero = eqShd.sheet;

    // Equipar Gafas sin sintonizar -> aún NO da darkvision
    const eqGog = equipItem(hero, "i-gog", "head", items);
    if (!eqGog.ok) return;
    hero = eqGog.sheet;

    stats = deriveEffectiveCharacterStats(hero, items, registries, { lighting: "darkness" });
    expect(stats.effectiveAc).toBe(15);
    expect(stats.effectiveVision.effectiveRangeFeet).toBe(0);

    // Sintonizar Gafas -> ahora sí otorga darkvision 60 pies
    const attGog = toggleAttunement(hero, "i-gog", items);
    if (!attGog.ok) return;
    hero = attGog.sheet;

    stats = deriveEffectiveCharacterStats(hero, items, registries, { lighting: "darkness" });
    expect(stats.effectiveVision.effectiveRangeFeet).toBe(60);

    // Desequipar limpia el slot
    const uneq = unequipItem(hero, "i-shd");
    if (!uneq.ok) return;
    stats = deriveEffectiveCharacterStats(uneq.sheet, items, registries);
    expect(stats.effectiveAc).toBe(12);
  });

  it("impone el límite máximo de 3 objetos sintonizados", () => {
    const hero = makeHero({
      inventory: [
        { instanceId: "a1", definitionId: "gafas_noche", quantity: 1, attuned: true },
        { instanceId: "a2", definitionId: "capa_ignea", quantity: 1, attuned: true },
        { instanceId: "a3", definitionId: "gafas_noche", quantity: 1, attuned: true },
        { instanceId: "a4", definitionId: "capa_ignea", quantity: 1, attuned: false },
      ],
    });
    const res = toggleAttunement(hero, "a4", items);
    expect(res.ok).toBe(false);
  });

  it("ejecuta acciones de pociones, antídotos y cargas de varita sin regex", () => {
    let hero = makeHero({ activeEffectIds: ["envenenado"] });

    // Antídoto cura envenenado y se consume
    const ant = activateItem(hero, "i-ant", items);
    expect(ant.ok).toBe(true);
    if (!ant.ok) return;
    expect(ant.curedEffects).toEqual(["envenenado"]);
    expect(ant.sheet.activeEffectIds).not.toContain("envenenado");
    expect(ant.sheet.inventory.some((i) => i.instanceId === "i-ant")).toBe(false);
    hero = ant.sheet;

    // Poción de curación con RNG determinista (0.5 -> d4=3 -> 3+3+2 = 8 PG)
    const pot = activateItem(hero, "i-pot", items, () => 0.5);
    expect(pot.ok).toBe(true);
    if (!pot.ok) return;
    expect(pot.healedAmount).toBe(8);
    expect(pot.sheet.inventory.find((i) => i.instanceId === "i-pot")?.quantity).toBe(1);
    hero = pot.sheet;

    // Varita gasta cargas hasta 0 y luego bloquea
    const w1 = activateItem(hero, "i-wnd", items, () => 0.5);
    expect(w1.ok).toBe(true);
    if (!w1.ok) return;
    const w2 = activateItem(w1.sheet, "i-wnd", items, () => 0.5);
    expect(w2.ok).toBe(true);
    if (!w2.ok) return;
    const w3 = activateItem(w2.sheet, "i-wnd", items, () => 0.5);
    expect(w3.ok).toBe(false);
  });

  it("ejecuta descansos corto/largo y bloquea mutaciones en permadead", () => {
    const hero = makeHero();
    const shortRes = applyShortRest(hero, 1, () => 0.5); // d10=6 + CON(+2) = 8
    expect(shortRes.healedAmount).toBe(8);
    expect(shortRes.sheet.hitDice.available).toBe(1);

    const longRes = applyLongRest(shortRes.sheet);
    expect(longRes.sheet.currentHp).toBe(30);
    expect(longRes.sheet.spellSlots[0]?.used).toBe(0);

    const dead = makeHero({ mortalityState: "permadead", sheetLocked: true });
    expect(applyLongRest(dead).sheet.currentHp).toBe(15);
    expect(activateItem(dead, "i-pot", items).ok).toBe(false);
  });
});
