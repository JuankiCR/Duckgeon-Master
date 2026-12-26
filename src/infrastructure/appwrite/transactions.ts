import type { Models } from "node-appwrite";

export type AtomicOperationAction =
  | "create"
  | "update"
  | "upsert"
  | "increment"
  | "decrement"
  | "delete";

export interface AtomicOperation {
  action: AtomicOperationAction;
  databaseId: string;
  tableId: string;
  rowId: string;
  data?: Record<string, unknown>;
}

export interface TransactionCapableTablesDB {
  createTransaction(params?: { ttl?: number }): Promise<Models.Transaction>;
  createOperations(params: {
    transactionId: string;
    operations?: object[];
  }): Promise<Models.Transaction>;
  updateTransaction(params: {
    transactionId: string;
    commit?: boolean;
    rollback?: boolean;
  }): Promise<Models.Transaction>;
}

/**
 * Ejecuta múltiples escrituras de Appwrite 2.0 `TablesDB` dentro de una transacción ACID.
 * Si cualquier paso falla, intenta rollback automático antes de relanzar el error.
 */
export async function runAtomicTransaction(
  tablesDB: TransactionCapableTablesDB,
  operations: readonly AtomicOperation[],
  options?: { ttl?: number }
): Promise<Models.Transaction> {
  if (operations.length === 0) {
    throw new Error("No se puede ejecutar una transacción sin operaciones.");
  }

  const tx = await tablesDB.createTransaction(
    options?.ttl !== undefined ? { ttl: options.ttl } : undefined
  );

  try {
    await tablesDB.createOperations({
      transactionId: tx.$id,
      operations: [...operations],
    });

    return await tablesDB.updateTransaction({
      transactionId: tx.$id,
      commit: true,
    });
  } catch (err) {
    try {
      await tablesDB.updateTransaction({
        transactionId: tx.$id,
        rollback: true,
      });
    } catch {
      // Preservar el error original de negocio/conflicto
    }
    throw err;
  }
}
