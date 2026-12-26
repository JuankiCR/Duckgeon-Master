import { Query, type TablesDB } from "node-appwrite";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import { generateJoinCode } from "./serializers";

/**
 * Genera un código de invitación único verificando contra Appwrite TablesDB (solo servidor).
 */
export async function generateUniqueJoinCode(
  tablesDB: TablesDB,
  databaseId: string,
  length = 6
): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = generateJoinCode(length);
    const existing = await tablesDB.listRows({
      databaseId,
      tableId: TABLE_IDS.campaigns,
      queries: [Query.equal("joinCode", [candidate]), Query.limit(1)],
    });
    if (existing.total === 0) {
      return candidate;
    }
  }
  return generateJoinCode(8);
}
