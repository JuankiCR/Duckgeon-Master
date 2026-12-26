import { NextResponse } from "next/server";
import { Query } from "node-appwrite";
import { z } from "zod";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";
import {
  deserializeCampaign,
  safeJsonParse,
  type CampaignRow,
} from "@/server/campaigns/serializers";

const JoinBodySchema = z.object({
  joinCode: z.string().trim().min(4).max(16),
});

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const raw = await request.json();
    const parsed = JoinBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Introduce un código de invitación válido." },
        { status: 400 }
      );
    }

    const code = parsed.data.joinCode.toUpperCase();
    const { tablesDB, databaseId } = getAdminAppwrite();
    const found = await tablesDB.listRows({
      databaseId,
      tableId: TABLE_IDS.campaigns,
      queries: [Query.equal("joinCode", [code]), Query.limit(1)],
    });

    const row = found.rows[0] as unknown as CampaignRow | undefined;
    if (!row) {
      return NextResponse.json(
        { error: `No existe ninguna campaña con el código "${code}".` },
        { status: 404 }
      );
    }

    if (row.dmUserId === user.id) {
      return NextResponse.json({
        campaign: deserializeCampaign(row, user.id),
        role: "dm",
        alreadyMember: true,
      });
    }

    const members = safeJsonParse<string[]>(row.memberUserIdsJson, []);
    const alreadyMember = members.includes(user.id);
    let updatedRow = row;

    if (!alreadyMember) {
      const nextMembers = [...members, user.id];
      updatedRow = (await tablesDB.updateRow({
        databaseId,
        tableId: TABLE_IDS.campaigns,
        rowId: row.$id,
        data: {
          memberUserIdsJson: JSON.stringify(nextMembers),
        },
      })) as unknown as CampaignRow;
    }

    return NextResponse.json({
      campaign: deserializeCampaign(updatedRow, user.id),
      role: "player",
      alreadyMember,
    });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "No se pudo unir a la campaña.",
      },
      { status: 500 }
    );
  }
}
