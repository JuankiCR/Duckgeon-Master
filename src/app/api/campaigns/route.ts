import { NextResponse } from "next/server";
import { ID, Query } from "node-appwrite";
import { z } from "zod";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";
import {
  buildBlankStarterScene,
  deserializeCampaign,
  serializeSceneData,
  type CampaignRow,
} from "@/server/campaigns/serializers";
import { generateUniqueJoinCode } from "@/server/campaigns/joinCode";

const CreateCampaignBodySchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(""),
  defaultGridType: z.enum(["hex", "square"]).default("hex"),
  mortalityPolicy: z.enum(["standard", "gritty", "permadeath"]).default("standard"),
  allowAutoLevelUp: z.boolean().optional().default(true),
});

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const { tablesDB, databaseId } = getAdminAppwrite();
    const list = await tablesDB.listRows({
      databaseId,
      tableId: TABLE_IDS.campaigns,
      queries: [Query.orderDesc("$createdAt"), Query.limit(100)],
    });

    const campaigns = (list.rows as unknown as CampaignRow[])
      .map((row) => deserializeCampaign(row, user.id))
      .filter(
        (camp) =>
          camp.dmUserId === user.id || camp.memberUserIds.includes(user.id)
      );

    return NextResponse.json({ campaigns });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "No se pudieron listar las campañas.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const raw = await request.json();
    const parsed = CreateCampaignBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos de campaña inválidos." },
        { status: 400 }
      );
    }

    const { tablesDB, databaseId } = getAdminAppwrite();
    const campaignId = ID.unique();
    const sceneId = ID.unique();
    const joinCode = await generateUniqueJoinCode(tablesDB, databaseId, 6);

    const campaignRow = (await tablesDB.createRow({
      databaseId,
      tableId: TABLE_IDS.campaigns,
      rowId: campaignId,
      data: {
        name: parsed.data.name,
        joinCode,
        dmUserId: user.id,
        dmName: user.name.slice(0, 80),
        description: parsed.data.description,
        isPublic: false,
        sessionStatus: "lobby",
        mortalityPolicy: parsed.data.mortalityPolicy,
        defaultGridType: parsed.data.defaultGridType,
        activeSceneId: sceneId,
        memberUserIdsJson: "[]",
        enabledPackIdsJson: "[]",
      },
    })) as unknown as CampaignRow;

    const starterScene = buildBlankStarterScene({
      id: sceneId,
      name: "Escena 1 — Mapa Inicial",
      gridType: parsed.data.defaultGridType,
      cols: 16,
      rows: 12,
    });

    await tablesDB.createRow({
      databaseId,
      tableId: TABLE_IDS.scenesPublic,
      rowId: sceneId,
      data: serializeSceneData(campaignId, starterScene),
    });

    await tablesDB.createRow({
      databaseId,
      tableId: TABLE_IDS.combatStates,
      rowId: ID.unique(),
      data: {
        campaignId,
        inCombat: false,
        round: 1,
        activeTurnIndex: 0,
        turnOrderJson: "[]",
        turnEconomyJson: JSON.stringify({
          economy: null,
          movementPaused: false,
          showEnemyAc: false,
          allowAutoLevelUp: parsed.data.allowAutoLevelUp,
        }),
      },
    });

    return NextResponse.json(
      {
        campaign: {
          ...deserializeCampaign(campaignRow, user.id),
          allowAutoLevelUp: parsed.data.allowAutoLevelUp,
        },
        scene: starterScene,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "No se pudo crear la campaña.",
      },
      { status: 500 }
    );
  }
}
