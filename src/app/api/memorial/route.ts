import { NextResponse } from "next/server";
import { Query } from "node-appwrite";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";
import {
  deserializeCampaign,
  deserializeMemorialRow,
  type CampaignRow,
  type MemorialHallRow,
} from "@/server/campaigns/serializers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const { searchParams } = new URL(request.url);
    const campaignId = searchParams.get("campaignId")?.trim() || null;
    const { tablesDB, databaseId } = getAdminAppwrite();

    if (campaignId) {
      let campRow: CampaignRow;
      try {
        campRow = (await tablesDB.getRow({
          databaseId,
          tableId: TABLE_IDS.campaigns,
          rowId: campaignId,
        })) as unknown as CampaignRow;
      } catch {
        return NextResponse.json({ error: "Campaña no encontrada." }, { status: 404 });
      }
      const campaign = deserializeCampaign(campRow, user.id);
      if (campaign.dmUserId !== user.id && !campaign.memberUserIds.includes(user.id)) {
        return NextResponse.json({ error: "No perteneces a esta campaña." }, { status: 403 });
      }
      const res = await tablesDB.listRows({
        databaseId,
        tableId: TABLE_IDS.memorialHall,
        queries: [Query.equal("campaignId", [campaignId]), Query.orderDesc("$createdAt"), Query.limit(100)],
      });
      return NextResponse.json({
        memorialEntries: (res.rows as unknown as MemorialHallRow[]).map(deserializeMemorialRow),
      });
    }

    const campsRes = await tablesDB.listRows({
      databaseId,
      tableId: TABLE_IDS.campaigns,
      queries: [Query.limit(100)],
    });
    const myCampaignIds = (campsRes.rows as unknown as CampaignRow[])
      .map((r) => deserializeCampaign(r, user.id))
      .filter((c) => c.dmUserId === user.id || c.memberUserIds.includes(user.id))
      .map((c) => c.id);

    if (myCampaignIds.length === 0) {
      return NextResponse.json({ memorialEntries: [] });
    }

    const res = await tablesDB.listRows({
      databaseId,
      tableId: TABLE_IDS.memorialHall,
      queries: [Query.equal("campaignId", myCampaignIds), Query.orderDesc("$createdAt"), Query.limit(100)],
    });
    return NextResponse.json({
      memorialEntries: (res.rows as unknown as MemorialHallRow[]).map(deserializeMemorialRow),
    });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error cargando Salón de los Caídos." },
      { status: 500 }
    );
  }
}
