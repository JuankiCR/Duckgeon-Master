import { describe, expect, it, vi } from "vitest";
import type { ActorIdentityRecord } from "@engine";
import { commitIdentityRevealAtomic } from "@/server/narrative/narrativeService";
import type { TransactionCapableTablesDB } from "@/infrastructure/appwrite/transactions";

const record: ActorIdentityRecord = {
  entityId: "npc-malakor",
  campaignId: "camp-1",
  publicProfile: {
    displayName: "Figura Encapuchada",
    title: "Desconocido",
    disposition: "mysterious",
  },
  trueProfile: {
    trueName: "Malakor el Nigromante",
    role: "Líder de Culto",
    faction: "Culto del Ojo Carmesí",
    disposition: "hostile",
    secretNotes: "Secreto solo DM",
  },
  revealedToAll: false,
  revealedToUserIds: [],
};

describe("commitIdentityRevealAtomic", () => {
  it("escribe entity_identities + player_knowledge en revelación individual", async () => {
    const createOperations = vi.fn().mockResolvedValue({ $id: "tx-n1" });
    const updateTransaction = vi.fn().mockResolvedValue({ $id: "tx-n1" });
    const tablesDB: TransactionCapableTablesDB = {
      createTransaction: vi.fn().mockResolvedValue({ $id: "tx-n1" }),
      createOperations,
      updateTransaction,
    };

    const next = await commitIdentityRevealAtomic({
      tablesDB,
      databaseId: "duckgeon_v2_db",
      campaignId: "camp-1",
      entityIdentityRowId: "row-id",
      record,
      scope: "player",
      targetUserId: "u-rogue",
    });

    expect(next.revealedToUserIds).toContain("u-rogue");
    const ops = createOperations.mock.calls[0]?.[0].operations;
    expect(ops).toHaveLength(2);
    expect(ops[1]?.tableId).toBe("player_knowledge");
    expect(ops[1]?.data.targetUserId).toBe("u-rogue");
    expect(updateTransaction).toHaveBeenCalledWith({
      transactionId: "tx-n1",
      commit: true,
    });
  });

  it("actualiza entity_identities + tokens_public en revelación global", async () => {
    const createOperations = vi.fn().mockResolvedValue({ $id: "tx-n2" });
    const tablesDB: TransactionCapableTablesDB = {
      createTransaction: vi.fn().mockResolvedValue({ $id: "tx-n2" }),
      createOperations,
      updateTransaction: vi.fn().mockResolvedValue({ $id: "tx-n2" }),
    };

    const next = await commitIdentityRevealAtomic({
      tablesDB,
      databaseId: "duckgeon_v2_db",
      campaignId: "camp-1",
      entityIdentityRowId: "row-id",
      record,
      scope: "all",
      publicTokenRowId: "tok-row-1",
    });

    expect(next.revealedToAll).toBe(true);
    const ops = createOperations.mock.calls[0]?.[0].operations;
    expect(ops).toHaveLength(2);
    expect(ops[1]?.tableId).toBe("tokens_public");
    expect(ops[1]?.data.displayName).toBe("Malakor el Nigromante");
  });
});
