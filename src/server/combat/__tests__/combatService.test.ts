import { describe, expect, it, vi } from "vitest";
import type { CharacterSheet } from "@engine";
import { commitPermadeathAtomic } from "@/server/combat/combatService";
import type { TransactionCapableTablesDB } from "@/infrastructure/appwrite/transactions";

const hero: CharacterSheet = {
  id: "hero-1",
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
  mortalityState: "dying",
  deathSaves: { successes: 0, failures: 2 },
  sheetLocked: false,
  wallet: { pc: 0, pp: 0, pe: 0, po: 25, ppt: 0 },
  inventory: [
    { instanceId: "i1", definitionId: "espada_larga", quantity: 1, attuned: false },
  ],
};

describe("commitPermadeathAtomic", () => {
  it("bloquea ficha, crea entrada en memorial_hall y genera cadáver saqueable en ACID", async () => {
    const createOperations = vi.fn().mockResolvedValue({ $id: "tx-p1" });
    const updateTransaction = vi.fn().mockResolvedValue({ $id: "tx-p1" });
    const tablesDB: TransactionCapableTablesDB = {
      createTransaction: vi.fn().mockResolvedValue({ $id: "tx-p1" }),
      createOperations,
      updateTransaction,
    };

    const res = await commitPermadeathAtomic({
      tablesDB,
      databaseId: "duckgeon_v2_db",
      campaignId: "camp-1",
      sceneId: "scene-1",
      characterRowId: "row-hero",
      sheet: hero,
      causeOfDeath: "Crítico del Boss",
      sessionNumber: 2,
      policy: "permadeath",
    });

    expect(res.lockedSheet.sheetLocked).toBe(true);
    expect(res.lockedSheet.mortalityState).toBe("permadead");
    expect(res.corpseChest.copper).toBe(2500);
    expect(createOperations.mock.calls[0]?.[0].operations).toHaveLength(3);
    expect(updateTransaction).toHaveBeenCalledWith({
      transactionId: "tx-p1",
      commit: true,
    });
  });
});
