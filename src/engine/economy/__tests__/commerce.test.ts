import { describe, expect, it } from "vitest";
import {
  createDefaultItemRegistry,
  executeChestLoot,
  executeShopPurchase,
  executeShopSale,
  unlockChest,
  walletToCopper,
  type CharacterSheet,
  type Chest,
  type Shop,
} from "@engine";

const items = createDefaultItemRegistry();

function makeHero(): CharacterSheet {
  return {
    id: "hero-1",
    userId: "u-1",
    name: "Borin",
    race: "Enano",
    characterClass: "Guerrero",
    background: "Soldado",
    level: 2,
    xp: 300,
    abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 },
    maxHp: 22,
    currentHp: 22,
    tempHp: 0,
    baseSpeedFeet: 25,
    hitDice: { face: 10, total: 2, available: 2 },
    spellSlots: [],
    senses: [{ type: "normal", rangeFeet: 120 }],
    knownLanguages: ["Común", "Enano"],
    activeEffectIds: [],
    mortalityState: "alive",
    deathSaves: { successes: 0, failures: 0 },
    sheetLocked: false,
    wallet: { pc: 0, pp: 0, pe: 0, po: 100, ppt: 0 },
    inventory: [
      { instanceId: "sw-1", definitionId: "espada_larga", quantity: 1, attuned: false },
    ],
  };
}

function makeShop(): Shop {
  return {
    id: "shop-1",
    campaignId: "camp-1",
    name: "Tienda",
    buyMultiplier: 1,
    sellMultiplier: 0.5,
    stock: [{ definitionId: "pocion_curacion", quantity: 2 }],
  };
}

function makeChest(): Chest {
  return {
    id: "chest-1",
    campaignId: "camp-1",
    sceneId: "scene-1",
    title: "Cofre",
    isLocked: true,
    lockDc: 12,
    isOpened: false,
    copper: 500,
    items: [{ definitionId: "pocion_curacion", quantity: 2 }],
  };
}

describe("Comercio y cofres puros", () => {
  it("compra y vende validando stock, fondos y generando ledger", () => {
    const hero = makeHero();
    const shop = makeShop();

    const buy = executeShopPurchase({
      sheet: hero,
      shop,
      definitionId: "pocion_curacion",
      quantity: 2,
      itemRegistry: items,
    });
    expect(buy.ok).toBe(true);
    if (!buy.ok) return;
    expect(walletToCopper(buy.sheet.wallet)).toBe(0);
    expect(buy.shop.stock[0]?.quantity).toBe(0);
    expect(buy.ledgerEntry.copperDelta).toBe(-10000);

    const noStock = executeShopPurchase({
      sheet: hero,
      shop: buy.shop,
      definitionId: "pocion_curacion",
      quantity: 1,
      itemRegistry: items,
    });
    expect(noStock.ok).toBe(false);

    const sell = executeShopSale({
      sheet: buy.sheet,
      shop: buy.shop,
      instanceId: "sw-1",
      quantity: 1,
      itemRegistry: items,
    });
    expect(sell.ok).toBe(true);
    if (!sell.ok) return;
    expect(walletToCopper(sell.sheet.wallet)).toBe(750);
    expect(sell.ledgerEntry.copperDelta).toBe(750);
  });

  it("bloquea cofre cerrado, desbloquea por CD y evita duplicación en saqueo parcial", () => {
    const hero = makeHero();
    const locked = makeChest();

    expect(
      executeChestLoot({ sheet: hero, chest: locked, itemRegistry: items }).ok
    ).toBe(false);
    expect(unlockChest({ chest: locked, rollTotal: 10 }).ok).toBe(false);
    const unlocked = unlockChest({ chest: locked, rollTotal: 15 });
    expect(unlocked.ok).toBe(true);

    const loot1 = executeChestLoot({
      sheet: hero,
      chest: unlocked.chest,
      itemRegistry: items,
      takeCopper: 200,
      takeItems: [{ definitionId: "pocion_curacion", quantity: 1 }],
    });
    expect(loot1.ok).toBe(true);
    if (!loot1.ok) return;
    expect(loot1.chest.copper).toBe(300);
    expect(loot1.chest.items[0]?.quantity).toBe(1);

    const dupAttempt = executeChestLoot({
      sheet: loot1.sheet,
      chest: loot1.chest,
      itemRegistry: items,
      takeCopper: 0,
      takeItems: [{ definitionId: "pocion_curacion", quantity: 2 }],
    });
    expect(dupAttempt.ok).toBe(false);
  });
});
