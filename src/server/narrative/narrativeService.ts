import {
  revealIdentityToAll,
  revealIdentityToPlayer,
  type ActorIdentityRecord,
} from "@engine";
import {
  runAtomicTransaction,
  type AtomicOperation,
  type TransactionCapableTablesDB,
} from "@/infrastructure/appwrite/transactions";

/**
 * Revela una identidad oculta de forma atómica y Zero-Leak en Appwrite 2.0:
 * - scope "player": actualiza `entity_identities` + crea entrega en `player_knowledge`
 *   filtrada por `targetUserId` (solo ese jugador recibe el evento Realtime).
 * - scope "all": actualiza `entity_identities` + `tokens_public.displayName`.
 */
export async function commitIdentityRevealAtomic(params: {
  tablesDB: TransactionCapableTablesDB;
  databaseId: string;
  campaignId: string;
  entityIdentityRowId: string;
  record: ActorIdentityRecord;
  scope: "player" | "all";
  targetUserId?: string;
  publicTokenRowId?: string;
}) {
  const nextRecord =
    params.scope === "all"
      ? revealIdentityToAll(params.record)
      : params.targetUserId
        ? revealIdentityToPlayer(params.record, params.targetUserId)
        : params.record;

  const ops: AtomicOperation[] = [
    {
      action: "update",
      databaseId: params.databaseId,
      tableId: "entity_identities",
      rowId: params.entityIdentityRowId,
      data: {
        revealedToUserIdsJson: JSON.stringify(nextRecord.revealedToUserIds),
        publicProfileJson: JSON.stringify(
          nextRecord.revealedToAll
            ? {
                displayName: nextRecord.trueProfile.trueName,
                title: nextRecord.trueProfile.role,
                disposition: nextRecord.trueProfile.disposition,
              }
            : nextRecord.publicProfile
        ),
      },
    },
  ];

  if (params.scope === "player" && params.targetUserId) {
    ops.push({
      action: "create",
      databaseId: params.databaseId,
      tableId: "player_knowledge",
      rowId: `kn-${params.record.entityId}-${params.targetUserId}-${Date.now().toString(36)}`,
      data: {
        campaignId: params.campaignId,
        targetUserId: params.targetUserId,
        subjectType: "identity",
        subjectId: params.record.entityId,
        revealedJson: JSON.stringify({
          trueName: nextRecord.trueProfile.trueName,
          role: nextRecord.trueProfile.role,
          faction: nextRecord.trueProfile.faction,
        }),
      },
    });
  } else if (params.scope === "all" && params.publicTokenRowId) {
    ops.push({
      action: "update",
      databaseId: params.databaseId,
      tableId: "tokens_public",
      rowId: params.publicTokenRowId,
      data: {
        displayName: nextRecord.trueProfile.trueName,
      },
    });
  }

  await runAtomicTransaction(params.tablesDB, ops);
  return nextRecord;
}
