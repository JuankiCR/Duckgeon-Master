import {
  executeChestLoot,
  executeShopPurchase,
  executeShopSale,
  type CharacterSheet,
  type Chest,
  type ChestItemEntry,
  type ItemRegistry,
  type Shop,
} from "@engine";
import {
  runAtomicTransaction,
  type TransactionCapableTablesDB,
} from "@/infrastructure/appwrite/transactions";

export async function commitShopTradeAtomic(params: {
  tablesDB: TransactionCapableTablesDB;
  databaseId: string;
  campaignId: string;
  characterRowId: string;
  shopRowId: string;
  sheet: CharacterSheet;
  shop: Shop;
  mode: "buy" | "sell";
  definitionId?: string;
  instanceId?: string;
  quantity: number;
  itemRegistry: ItemRegistry;
}) {
  const result =
    params.mode === "buy"
      ? executeShopPurchase({
          sheet: params.sheet,
          shop: params.shop,
          definitionId: params.definitionId ?? "",
          quantity: params.quantity,
          itemRegistry: params.itemRegistry,
        })
      : executeShopSale({
          sheet: params.sheet,
          shop: params.shop,
          instanceId: params.instanceId ?? "",
          quantity: params.quantity,
          itemRegistry: params.itemRegistry,
        });

  if (!result.ok) return result;

  await runAtomicTransaction(params.tablesDB, [
    {
      action: "update",
      databaseId: params.databaseId,
      tableId: "characters",
      rowId: params.characterRowId,
      data: {
        sheetJson: JSON.stringify(result.sheet),
      },
    },
    {
      action: "update",
      databaseId: params.databaseId,
      tableId: "shops",
      rowId: params.shopRowId,
      data: {
        inventoryJson: JSON.stringify(result.shop.stock),
      },
    },
    {
      action: "create",
      databaseId: params.databaseId,
      tableId: "economy_ledger",
      rowId: result.ledgerEntry.id,
      data: {
        campaignId: params.campaignId,
        actorId: result.ledgerEntry.actorId,
        txType: result.ledgerEntry.txType,
        copperDelta: result.ledgerEntry.copperDelta,
        summary: result.ledgerEntry.summary,
      },
    },
  ]);

  return result;
}

export async function commitChestLootAtomic(params: {
  tablesDB: TransactionCapableTablesDB;
  databaseId: string;
  campaignId: string;
  characterRowId: string;
  chestRowId: string;
  sheet: CharacterSheet;
  chest: Chest;
  itemRegistry: ItemRegistry;
  takeCopper?: number;
  takeItems?: readonly ChestItemEntry[];
}) {
  const result = executeChestLoot({
    sheet: params.sheet,
    chest: params.chest,
    itemRegistry: params.itemRegistry,
    takeCopper: params.takeCopper,
    takeItems: params.takeItems,
  });

  if (!result.ok) return result;

  await runAtomicTransaction(params.tablesDB, [
    {
      action: "update",
      databaseId: params.databaseId,
      tableId: "characters",
      rowId: params.characterRowId,
      data: {
        sheetJson: JSON.stringify(result.sheet),
      },
    },
    {
      action: "update",
      databaseId: params.databaseId,
      tableId: "chests_public",
      rowId: params.chestRowId,
      data: {
        isLocked: result.chest.isLocked,
        isOpened: result.chest.isOpened,
        lootJson: JSON.stringify({
          copper: result.chest.copper,
          items: result.chest.items,
          ...(result.chest.lockDc !== undefined ? { lockDc: result.chest.lockDc } : {}),
        }),
      },
    },
    {
      action: "create",
      databaseId: params.databaseId,
      tableId: "economy_ledger",
      rowId: result.ledgerEntry.id,
      data: {
        campaignId: params.campaignId,
        actorId: result.ledgerEntry.actorId,
        txType: result.ledgerEntry.txType,
        copperDelta: result.ledgerEntry.copperDelta,
        summary: result.ledgerEntry.summary,
      },
    },
  ]);

  return result;
}
