import { describe, expect, it, vi } from "vitest";
import {
  createDefaultItemRegistry,
  type CharacterSheet,
  type Chest,
  type Shop,
} from "@engine";
import {
  commitChestLootAtomic,
  commitShopTradeAtomic,
} from "@/server/economy/atomicEconomyService";
import type { TransactionCapableTablesDB } from "@/infrastructure/appwrite/transactions";

const items = createDefaultItemRegistry();

const hero: CharacterSheet = {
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
  inventory: [],
};

const shop: Shop = {
  id: "shop-1",
  campaignId: "camp-1",
  name: "Tienda",
  buyMultiplier: 1,
  sellMultiplier: 0.5,
  stock: [{ definitionId: "pocion_curacion", quantity: 2 }],
};

const chest: Chest = {
  id: "chest-1",
  campaignId: "camp-1",
  sceneId: "scene-1",
  title: "Cofre",
  isLocked: false,
  isOpened: false,
  copper: 500,
  items: [{ definitionId: "pocion_curacion", quantity: 1 }],
};

describe("atomicEconomyService (Appwrite 2.0 ACID)", () => {
  it("ejecuta compra y saqueo en transacciones ACID de 3 operaciones", async () => {
    const createOperations = vi.fn().mockResolvedValue({ $id: "tx-1" });
    const updateTransaction = vi.fn().mockResolvedValue({ $id: "tx-1" });
    const tablesDB: TransactionCapableTablesDB = {
      createTransaction: vi.fn().mockResolvedValue({ $id: "tx-1" }),
      createOperations,
      updateTransaction,
    };

    const tradeRes = await commitShopTradeAtomic({
      tablesDB,
      databaseId: "duckgeon_v2_db",
      campaignId: "camp-1",
      characterRowId: "row-hero",
      shopRowId: "row-shop",
      sheet: hero,
      shop,
      mode: "buy",
      definitionId: "pocion_curacion",
      quantity: 1,
      itemRegistry: items,
    });
    expect(tradeRes.ok).toBe(true);
    expect(createOperations.mock.calls[0]?.[0].operations).toHaveLength(3);
    expect(updateTransaction).toHaveBeenCalledWith({
      transactionId: "tx-1",
      commit: true,
    });

    const lootRes = await commitChestLootAtomic({
      tablesDB,
      databaseId: "duckgeon_v2_db",
      campaignId: "camp-1",
      characterRowId: "row-hero",
      chestRowId: "row-chest",
      sheet: hero,
      chest,
      itemRegistry: items,
    });
    expect(lootRes.ok).toBe(true);
    expect(createOperations.mock.calls[1]?.[0].operations).toHaveLength(3);
  });
});
