import { describe, expect, it, vi } from "vitest";
import { Channel, Query, type Realtime } from "appwrite";
import { CampaignRealtimeManager } from "../realtime";
import {
  runAtomicTransaction,
  type TransactionCapableTablesDB,
} from "../transactions";

describe("CampaignRealtimeManager", () => {
  it("usa Channel.tablesdb con filtrado Query server-side y cierra con unsubscribe()", async () => {
    const unsubscribeSpy = vi.fn().mockResolvedValue(undefined);
    const disconnectSpy = vi.fn().mockResolvedValue(undefined);
    const subscribeSpy = vi.fn().mockResolvedValue({
      unsubscribe: unsubscribeSpy,
      update: vi.fn(),
      close: vi.fn(),
    });

    const mockRealtime = {
      subscribe: subscribeSpy,
      disconnect: disconnectSpy,
    } as unknown as Realtime;

    const manager = new CampaignRealtimeManager(mockRealtime);
    const onEvent = vi.fn();

    const unsub = await manager.subscribeCampaignTable({
      databaseId: "duckgeon_v2_db",
      tableId: "player_messages",
      campaignId: "camp-1",
      targetUserId: "user-42",
      onEvent,
    });

    expect(manager.activeCount).toBe(1);
    expect(subscribeSpy).toHaveBeenCalledTimes(1);

    const [channelArg, callbackArg, queriesArg] = subscribeSpy.mock.calls[0]!;
    expect(String(channelArg)).toBe(
      String(Channel.tablesdb("duckgeon_v2_db").table("player_messages").row())
    );
    expect(callbackArg).toBe(onEvent);
    expect(queriesArg).toEqual([
      Query.equal("campaignId", ["camp-1"]),
      Query.equal("targetUserId", ["user-42"]),
    ]);

    await unsub();
    await unsub(); // idempotente
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
    expect(manager.activeCount).toBe(0);

    await manager.disconnect();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });
});

describe("runAtomicTransaction", () => {
  it("hace createTransaction -> createOperations -> commit en éxito", async () => {
    const order: string[] = [];
    const tablesDB: TransactionCapableTablesDB = {
      createTransaction: vi.fn(async () => {
        order.push("create");
        return { $id: "tx-1" } as Awaited<
          ReturnType<TransactionCapableTablesDB["createTransaction"]>
        >;
      }),
      createOperations: vi.fn(async () => {
        order.push("ops");
        return { $id: "tx-1" } as Awaited<
          ReturnType<TransactionCapableTablesDB["createOperations"]>
        >;
      }),
      updateTransaction: vi.fn(async ({ commit }) => {
        order.push(commit ? "commit" : "rollback");
        return { $id: "tx-1" } as Awaited<
          ReturnType<TransactionCapableTablesDB["updateTransaction"]>
        >;
      }),
    };

    await runAtomicTransaction(tablesDB, [
      {
        action: "update",
        databaseId: "duckgeon_v2_db",
        tableId: "characters",
        rowId: "char-1",
        data: { level: 2 },
      },
    ]);

    expect(order).toEqual(["create", "ops", "commit"]);
  });

  it("ejecuta rollback cuando falla createOperations o commit", async () => {
    const updateTransaction = vi.fn().mockResolvedValue({ $id: "tx-2" });
    const tablesDB: TransactionCapableTablesDB = {
      createTransaction: vi.fn().mockResolvedValue({ $id: "tx-2" }),
      createOperations: vi.fn().mockRejectedValue(new Error("conflict")),
      updateTransaction,
    };

    await expect(
      runAtomicTransaction(tablesDB, [
        {
          action: "delete",
          databaseId: "duckgeon_v2_db",
          tableId: "chests_public",
          rowId: "chest-1",
        },
      ])
    ).rejects.toThrow("conflict");

    expect(updateTransaction).toHaveBeenCalledWith({
      transactionId: "tx-2",
      rollback: true,
    });
  });
});
