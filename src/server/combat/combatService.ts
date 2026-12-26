import {
  createLootableCorpseChest,
  createMemorialEntry,
  EMPTY_WALLET,
  type CharacterSheet,
  type MortalityPolicy,
} from "@engine";
import {
  runAtomicTransaction,
  type TransactionCapableTablesDB,
} from "@/infrastructure/appwrite/transactions";

/**
 * Persiste una permamuerte en una única transacción ACID (Appwrite 2.0):
 * 1) Bloquea la ficha caída y vacía su inventario/monedero.
 * 2) Inserta la entrada en `memorial_hall`.
 * 3) Crea un `chests_public` saqueable con las pertenencias del cadáver.
 */
export async function commitPermadeathAtomic(params: {
  tablesDB: TransactionCapableTablesDB;
  databaseId: string;
  campaignId: string;
  sceneId: string;
  characterRowId: string;
  sheet: CharacterSheet;
  causeOfDeath: string;
  sessionNumber: number;
  policy: MortalityPolicy;
}) {
  const memorialEntry = createMemorialEntry({
    sheet: params.sheet,
    campaignId: params.campaignId,
    causeOfDeath: params.causeOfDeath,
    sessionNumber: params.sessionNumber,
    policy: params.policy,
  });

  const corpseChest = createLootableCorpseChest({
    sheet: params.sheet,
    campaignId: params.campaignId,
    sceneId: params.sceneId,
  });

  const lockedSheet: CharacterSheet = {
    ...params.sheet,
    currentHp: 0,
    mortalityState: params.policy === "permadeath" ? "permadead" : "dead",
    sheetLocked: params.policy === "permadeath",
    wallet: { ...EMPTY_WALLET },
    inventory: [],
  };

  await runAtomicTransaction(params.tablesDB, [
    {
      action: "update",
      databaseId: params.databaseId,
      tableId: "characters",
      rowId: params.characterRowId,
      data: {
        mortalityState: lockedSheet.mortalityState,
        sheetLocked: lockedSheet.sheetLocked,
        sheetJson: JSON.stringify(lockedSheet),
      },
    },
    {
      action: "create",
      databaseId: params.databaseId,
      tableId: "memorial_hall",
      rowId: memorialEntry.id,
      data: {
        campaignId: params.campaignId,
        characterId: memorialEntry.characterId,
        characterName: memorialEntry.characterName,
        causeOfDeath: memorialEntry.causeOfDeath,
        sessionNumber: memorialEntry.sessionNumber,
        statsJson: JSON.stringify({
          race: memorialEntry.race,
          characterClass: memorialEntry.characterClass,
          level: memorialEntry.level,
          policy: memorialEntry.policy,
        }),
      },
    },
    {
      action: "create",
      databaseId: params.databaseId,
      tableId: "chests_public",
      rowId: corpseChest.id,
      data: {
        campaignId: params.campaignId,
        sceneId: params.sceneId,
        title: corpseChest.title,
        isLocked: false,
        isOpened: true,
        lootJson: JSON.stringify({
          copper: corpseChest.copper,
          items: corpseChest.items,
        }),
      },
    },
  ]);

  return { lockedSheet, memorialEntry, corpseChest };
}
