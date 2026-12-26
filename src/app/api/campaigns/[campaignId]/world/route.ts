import { NextResponse } from "next/server";
import { ID } from "node-appwrite";
import { z } from "zod";
import {
  ActorIdentityRecordSchema,
  CampaignQuestSchema,
  ChestSchema,
  DialogueTreeSchema,
  ShopSchema,
  StoryTimelineEntrySchema,
} from "@engine";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";
import {
  deserializeCampaign,
  type CampaignRow,
} from "@/server/campaigns/serializers";

const WorldMutationSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("upsert_shop"), shop: ShopSchema }),
  z.object({ type: z.literal("upsert_chest"), chest: ChestSchema }),
  z.object({ type: z.literal("upsert_npc_identity"), identity: ActorIdentityRecordSchema }),
  z.object({ type: z.literal("upsert_dialogue"), dialogue: DialogueTreeSchema }),
  z.object({ type: z.literal("upsert_quest"), quest: CampaignQuestSchema }),
  z.object({ type: z.literal("add_timeline_entry"), entry: StoryTimelineEntrySchema }),
]);

function rowKey(id: string): string {
  return id.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 36).replace(/^-+|-+$/g, "") || ID.unique();
}

export async function POST(
  request: Request,
  context: { params: Promise<{ campaignId: string }> }
) {
  try {
    const user = await requireAuthUser(request);
    const { campaignId } = await context.params;
    const raw = await request.json();
    const parsed = WorldMutationSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos de mundo inválidos." },
        { status: 400 }
      );
    }

    const { tablesDB, databaseId } = getAdminAppwrite();
    const campRow = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.campaigns,
      rowId: campaignId,
    })) as unknown as CampaignRow;
    const camp = deserializeCampaign(campRow, user.id);

    if (camp.dmUserId !== user.id) {
      return NextResponse.json(
        { error: "Solo el DM puede modificar entidades de la campaña." },
        { status: 403 }
      );
    }

    const body = parsed.data;
    switch (body.type) {
      case "upsert_shop": {
        await tablesDB.upsertRow({
          databaseId,
          tableId: TABLE_IDS.shops,
          rowId: rowKey(body.shop.id),
          data: {
            campaignId,
            name: body.shop.name.slice(0, 120),
            buyMultiplier: body.shop.buyMultiplier,
            sellMultiplier: body.shop.sellMultiplier,
            inventoryJson: JSON.stringify(body.shop.stock),
          },
        });
        return NextResponse.json({ ok: true, id: body.shop.id });
      }
      case "upsert_chest": {
        await tablesDB.upsertRow({
          databaseId,
          tableId: TABLE_IDS.chestsPublic,
          rowId: rowKey(body.chest.id),
          data: {
            campaignId,
            sceneId: body.chest.sceneId,
            title: body.chest.title.slice(0, 120),
            isLocked: body.chest.isLocked,
            isOpened: body.chest.isOpened,
            lootJson: JSON.stringify({
              copper: body.chest.copper,
              items: body.chest.items,
              lockDc: body.chest.lockDc,
            }),
          },
        });
        return NextResponse.json({ ok: true, id: body.chest.id });
      }
      case "upsert_npc_identity": {
        await tablesDB.upsertRow({
          databaseId,
          tableId: TABLE_IDS.entityIdentities,
          rowId: rowKey(body.identity.entityId),
          data: {
            campaignId,
            entityId: body.identity.entityId,
            publicProfileJson: JSON.stringify(body.identity.publicProfile),
            trueProfileJson: JSON.stringify(body.identity.trueProfile),
            revealedToUserIdsJson: JSON.stringify({
              revealedToAll: body.identity.revealedToAll,
              revealedToUserIds: body.identity.revealedToUserIds,
            }),
          },
        });
        await tablesDB.upsertRow({
          databaseId,
          tableId: TABLE_IDS.npcsPrivate,
          rowId: rowKey(body.identity.entityId),
          data: {
            campaignId,
            name: body.identity.trueProfile.trueName.slice(0, 120),
            payloadJson: JSON.stringify(body.identity),
          },
        });
        return NextResponse.json({ ok: true, id: body.identity.entityId });
      }
      case "upsert_dialogue": {
        await tablesDB.upsertRow({
          databaseId,
          tableId: TABLE_IDS.dialoguesPrivate,
          rowId: rowKey(body.dialogue.id),
          data: {
            campaignId,
            npcId: body.dialogue.npcEntityId,
            nodesJson: JSON.stringify(body.dialogue),
          },
        });
        return NextResponse.json({ ok: true, id: body.dialogue.id });
      }
      case "upsert_quest": {
        await tablesDB.upsertRow({
          databaseId,
          tableId: TABLE_IDS.questsPublic,
          rowId: rowKey(body.quest.id),
          data: {
            campaignId,
            title: body.quest.title.slice(0, 140),
            questType: body.quest.category,
            status: body.quest.status,
            payloadJson: JSON.stringify(body.quest),
          },
        });
        return NextResponse.json({ ok: true, id: body.quest.id });
      }
      case "add_timeline_entry": {
        const rowId = rowKey(body.entry.id || ID.unique());
        await tablesDB.upsertRow({
          databaseId,
          tableId: TABLE_IDS.storyTimeline,
          rowId,
          data: {
            campaignId,
            actNumber: body.entry.actNumber,
            sessionNumber: body.entry.sessionNumber,
            title: body.entry.title.slice(0, 160),
            summaryJson: JSON.stringify({ ...body.entry, id: rowId }),
          },
        });
        return NextResponse.json({ ok: true, id: rowId });
      }
    }
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error persistiendo mundo." },
      { status: 500 }
    );
  }
}
