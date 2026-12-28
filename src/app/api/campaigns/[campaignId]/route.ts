import { NextResponse } from "next/server";
import { Query } from "node-appwrite";
import { z } from "zod";
import {
  CRAFT_PROPOSAL_ROW_TYPE,
  projectActorIdentityForViewer,
  projectMessageForRecipient,
  projectPromptForViewer,
  type ActorIdentityRecord,
  type CampaignQuest,
  type CharacterSheet,
  type Chest,
  type CraftProposalRecord,
  type DialogueTree,
  type PlayerPromptRecord,
  type Shop,
  type StoryTimelineEntry,
} from "@engine";
import { loadCampaignHomebrewRegistries } from "@/server/workshop/loadCampaignHomebrew";
import { deserializePromptRow, type PlayerPromptRow } from "@/server/vtt/promptsHandlers";
import { deserializeCraftProposalRow } from "@/server/vtt/craftProposalHandlers";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";
import {
  deserializeCampaign,
  deserializeCharacter,
  deserializeMemorialRow,
  deserializePlayerMessage,
  deserializeScene,
  deserializeToken,
  safeJsonParse,
  type CampaignRow,
  type CharacterRow,
  type MemorialHallRow,
  type PlayerMessageRow,
  type ScenePublicRow,
  type TokenPublicRow,
} from "@/server/campaigns/serializers";
import { generateUniqueJoinCode } from "@/server/campaigns/joinCode";

const PatchCampaignSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  sessionStatus: z
    .enum(["lobby", "activa", "pausada", "finalizada", "archivada"])
    .optional(),
  defaultGridType: z.enum(["hex", "square"]).optional(),
  mortalityPolicy: z.enum(["standard", "gritty", "permadeath"]).optional(),
  enabledPackIds: z.array(z.string()).optional(),
  allowAutoLevelUp: z.boolean().optional(),
  regenerateJoinCode: z.boolean().optional(),
  kickUserId: z.string().min(1).optional(),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ campaignId: string }> }
) {
  try {
    const user = await requireAuthUser(request);
    const { campaignId } = await context.params;
    const { tablesDB, users, databaseId } = getAdminAppwrite();

    let campaignRow: CampaignRow;
    try {
      campaignRow = (await tablesDB.getRow({
        databaseId,
        tableId: TABLE_IDS.campaigns,
        rowId: campaignId,
      })) as unknown as CampaignRow;
    } catch {
      return NextResponse.json({ error: "Campaña no encontrada." }, { status: 404 });
    }

    const campaign = deserializeCampaign(campaignRow, user.id);
    const isDm = campaign.dmUserId === user.id;
    if (!isDm && !campaign.memberUserIds.includes(user.id)) {
      return NextResponse.json(
        { error: "No perteneces a esta campaña. Únete con el código de invitación." },
        { status: 403 }
      );
    }

    const q = [Query.equal("campaignId", [campaignId]), Query.limit(100)];
    const [
      scenesRes, tokensRes, charsRes, combatRes, messagesRes, memorialRes,
      shopsRes, chestsRes, questsRes, timelineRes, idRes, dlgRes, promptsRes,
    ] = await Promise.all([
      tablesDB.listRows({ databaseId, tableId: TABLE_IDS.scenesPublic, queries: q }),
      tablesDB.listRows({ databaseId, tableId: TABLE_IDS.tokensPublic, queries: q }),
      tablesDB.listRows({ databaseId, tableId: TABLE_IDS.characters, queries: q }),
      tablesDB.listRows({ databaseId, tableId: TABLE_IDS.combatStates, queries: [Query.equal("campaignId", [campaignId]), Query.limit(1)] }),
      tablesDB.listRows({
        databaseId, tableId: TABLE_IDS.playerMessages,
        queries: [Query.equal("campaignId", [campaignId]), Query.equal("targetUserId", [user.id]), Query.orderAsc("$createdAt"), Query.limit(60)],
      }),
      tablesDB.listRows({ databaseId, tableId: TABLE_IDS.memorialHall, queries: q }),
      tablesDB.listRows({ databaseId, tableId: TABLE_IDS.shops, queries: q }),
      tablesDB.listRows({ databaseId, tableId: TABLE_IDS.chestsPublic, queries: q }),
      tablesDB.listRows({ databaseId, tableId: TABLE_IDS.questsPublic, queries: q }),
      tablesDB.listRows({ databaseId, tableId: TABLE_IDS.storyTimeline, queries: q }),
      tablesDB.listRows({ databaseId, tableId: TABLE_IDS.entityIdentities, queries: q }),
      tablesDB.listRows({ databaseId, tableId: TABLE_IDS.dialoguesPrivate, queries: q }),
      tablesDB.listRows({ databaseId, tableId: TABLE_IDS.playerPrompts, queries: [Query.equal("campaignId", [campaignId]), Query.orderDesc("$createdAt"), Query.limit(100)] }),
    ]);

    const prompts: PlayerPromptRecord[] = [];
    const craftProposals: CraftProposalRecord[] = [];
    for (const rawRow of promptsRes.rows as unknown as PlayerPromptRow[]) {
      if (rawRow.promptType === CRAFT_PROPOSAL_ROW_TYPE) {
        const prop = deserializeCraftProposalRow(rawRow);
        if (prop && (isDm || prop.payload.proposerUserId === user.id)) {
          craftProposals.push(prop);
        }
      } else {
        const prompt = deserializePromptRow(rawRow);
        if (prompt && (isDm || prompt.targetUserId === user.id)) {
          prompts.push(projectPromptForViewer(prompt, isDm ? "dm" : "player"));
        }
      }
    }

    const characters = (charsRes.rows as unknown as CharacterRow[]).map(deserializeCharacter);
    const charLookup = new Map<string, CharacterSheet>(characters.map((ch) => [ch.id, ch]));
    const scenes = (scenesRes.rows as unknown as ScenePublicRow[]).map(deserializeScene);
    const tokens = (tokensRes.rows as unknown as TokenPublicRow[]).map((row) => deserializeToken(row, charLookup));
    const messages = (messagesRes.rows as unknown as PlayerMessageRow[]).map(deserializePlayerMessage);

    const shops: Shop[] = shopsRes.rows.map((r) => {
      const row = r as unknown as { $id: string; name: string; buyMultiplier: number; sellMultiplier: number; inventoryJson: string };
      return {
        id: row.$id, campaignId, name: row.name,
        buyMultiplier: row.buyMultiplier ?? 1, sellMultiplier: row.sellMultiplier ?? 0.5,
        stock: safeJsonParse(row.inventoryJson, []),
      };
    });
    const chests: Chest[] = chestsRes.rows.map((r) => {
      const row = r as unknown as { $id: string; sceneId: string; title: string; isLocked: boolean; isOpened: boolean; lootJson: string };
      const loot = safeJsonParse<{ copper?: number; items?: Chest["items"]; lockDc?: number }>(row.lootJson, {});
      return {
        id: row.$id, campaignId, sceneId: row.sceneId, title: row.title,
        isLocked: Boolean(row.isLocked), isOpened: Boolean(row.isOpened),
        copper: loot.copper ?? 0, items: loot.items ?? [], lockDc: loot.lockDc,
      };
    });
    const quests: CampaignQuest[] = questsRes.rows
      .map((r) => safeJsonParse<CampaignQuest | null>((r as unknown as { payloadJson: string }).payloadJson, null))
      .filter((x): x is CampaignQuest => Boolean(x));
    const timeline: StoryTimelineEntry[] = timelineRes.rows
      .map((r) => safeJsonParse<StoryTimelineEntry | null>((r as unknown as { summaryJson: string }).summaryJson, null))
      .filter((x): x is StoryTimelineEntry => Boolean(x));
    const identities: ActorIdentityRecord[] = idRes.rows.map((r) => {
      const row = r as unknown as { entityId: string; publicProfileJson: string; trueProfileJson: string; revealedToUserIdsJson: string };
      const rev = safeJsonParse<{ revealedToAll?: boolean; revealedToUserIds?: string[] }>(row.revealedToUserIdsJson, {});
      const fullRecord: ActorIdentityRecord = {
        entityId: row.entityId,
        campaignId,
        publicProfile: safeJsonParse(row.publicProfileJson, { displayName: "Desconocido", title: "Desconocido", disposition: "mysterious" }),
        trueProfile: safeJsonParse(row.trueProfileJson, { trueName: "Desconocido", role: "PNJ", disposition: "neutral", secretNotes: "" }),
        revealedToAll: Boolean(rev.revealedToAll),
        revealedToUserIds: rev.revealedToUserIds ?? [],
      };
      if (isDm) return fullRecord;
      const proj = projectActorIdentityForViewer({ record: fullRecord, viewerRole: "player", viewerUserId: user.id });
      return {
        entityId: fullRecord.entityId,
        campaignId,
        publicProfile: fullRecord.publicProfile,
        trueProfile: proj.isIdentityRevealed
          ? { trueName: proj.displayName, role: proj.roleLabel, faction: proj.faction, disposition: proj.disposition, secretNotes: "" }
          : { trueName: "", role: "", disposition: "neutral", secretNotes: "" },
        revealedToAll: fullRecord.revealedToAll,
        revealedToUserIds: proj.isIdentityRevealed ? [user.id] : [],
      };
    });
    const memorialEntries = (memorialRes.rows as unknown as MemorialHallRow[]).map(deserializeMemorialRow);
    const rawDialogues: DialogueTree[] = dlgRes.rows
      .map((r) => safeJsonParse<DialogueTree | null>((r as unknown as { nodesJson: string }).nodesJson, null))
      .filter((x): x is DialogueTree => Boolean(x));

    const { languages: campaignLanguages, loadedPacks, sessionPack } =
      await loadCampaignHomebrewRegistries({
        tablesDB,
        databaseId,
        enabledPackIds: campaign.enabledPackIds,
        campaignId,
      });

    let dialogues: DialogueTree[] = rawDialogues;
    if (!isDm && rawDialogues.length > 0) {
      const myLangs = Array.from(
        new Set(
          characters
            .filter((c) => c.userId === user.id)
            .flatMap((c) => c.knownLanguages)
        )
      );
      dialogues = rawDialogues.map((tree) => {
        const projectedNodes: DialogueTree["nodes"] = {};
        for (const [nodeId, node] of Object.entries(tree.nodes)) {
          if (node.language) {
            const proj = projectMessageForRecipient({
              rawText: node.rawText,
              language: node.language,
              recipientRole: "player",
              recipientKnownLanguages: myLangs.length > 0 ? myLangs : ["Común"],
              registry: campaignLanguages,
            });
            projectedNodes[nodeId] = {
              ...node,
              rawText: proj.renderedText,
              ...(proj.understands ? { language: undefined } : {}),
            };
          } else {
            projectedNodes[nodeId] = node;
          }
        }
        return { ...tree, nodes: projectedNodes };
      });
    }

    const memberIds = Array.from(new Set([campaign.dmUserId, ...campaign.memberUserIds]));
    const settledUsers = await Promise.allSettled(memberIds.map((userId) => users.get({ userId })));
    const members = memberIds.map((id, idx) => {
      const s = settledUsers[idx];
      const prefs = s?.status === "fulfilled" ? ((s.value.prefs ?? {}) as { avatarUrl?: string }) : {};
      const name = s?.status === "fulfilled" ? s.value.name || s.value.email : id === campaign.dmUserId ? campaign.dmName : "Jugador";
      return { id, name, avatarUrl: prefs.avatarUrl ?? "", role: id === campaign.dmUserId ? ("dm" as const) : ("player" as const) };
    });

    const combatRow = combatRes.rows[0] as { inCombat?: boolean; round?: number; activeTurnIndex?: number; turnOrderJson?: string; turnEconomyJson?: string } | undefined;
    const rawEcon = safeJsonParse<Record<string, unknown> | null>(combatRow?.turnEconomyJson, null);
    const hasEnvelope = Boolean(rawEcon && ("economy" in rawEcon || "movementPaused" in rawEcon || "showEnemyAc" in rawEcon));
    const parsedEconomy = hasEnvelope ? (rawEcon?.economy ?? null) : rawEcon;
    const parsedMovementPaused = hasEnvelope ? Boolean(rawEcon?.movementPaused) : false;
    const parsedShowEnemyAc = hasEnvelope ? Boolean(rawEcon?.showEnemyAc) : false;
    const parsedAllowAutoLevelUp =
      hasEnvelope && typeof rawEcon?.allowAutoLevelUp === "boolean"
        ? rawEcon.allowAutoLevelUp
        : true;
    const parsedCombatPhase = hasEnvelope && (rawEcon?.combatPhase === "rolling_initiative" || rawEcon?.combatPhase === "active" || rawEcon?.combatPhase === "idle")
      ? rawEcon.combatPhase
      : combatRow?.inCombat ? "active" : "idle";
    const parsedInitiativeParticipants = hasEnvelope && Array.isArray(rawEcon?.initiativeParticipants)
      ? rawEcon.initiativeParticipants
      : [];
    const parsedGroupMonsters = hasEnvelope && typeof rawEcon?.groupMonstersInitiative === "boolean"
      ? rawEcon.groupMonstersInitiative
      : true;
    const parsedAutoCombatOnSight = hasEnvelope ? Boolean(rawEcon?.autoCombatOnSight) : false;

    return NextResponse.json({
      campaign: { ...campaign, allowAutoLevelUp: parsedAllowAutoLevelUp },
      viewerRole: campaign.role,
      members,
      scenes,
      tokens,
      characters,
      shops,
      chests,
      quests,
      timeline,
      identities,
      dialogues,
      enabledPacks: loadedPacks,
      sessionPack,
      prompts,
      craftProposals,
      combatState: {
        inCombat: Boolean(combatRow?.inCombat),
        round: combatRow?.round ?? 1,
        activeTurnIndex: combatRow?.activeTurnIndex ?? 0,
        initiativeOrder: safeJsonParse(combatRow?.turnOrderJson, []),
        turnEconomy: parsedEconomy,
        movementPaused: parsedMovementPaused,
        showEnemyAc: parsedShowEnemyAc,
        allowAutoLevelUp: parsedAllowAutoLevelUp,
        combatPhase: parsedCombatPhase,
        initiativeParticipants: parsedInitiativeParticipants,
        groupMonstersInitiative: parsedGroupMonsters,
        autoCombatOnSight: parsedAutoCombatOnSight,
      },
      messages,
      memorialEntries,
      memorial: memorialRes.rows,
    });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo cargar la campaña." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ campaignId: string }> }
) {
  try {
    const user = await requireAuthUser(request);
    const { campaignId } = await context.params;
    const raw = await request.json();
    const parsed = PatchCampaignSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Datos inválidos." }, { status: 400 });
    }

    const { tablesDB, databaseId } = getAdminAppwrite();
    const row = (await tablesDB.getRow({ databaseId, tableId: TABLE_IDS.campaigns, rowId: campaignId })) as unknown as CampaignRow;
    if (row.dmUserId !== user.id) {
      return NextResponse.json({ error: "Solo el DM puede editar la campaña." }, { status: 403 });
    }

    const patch: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) patch.name = parsed.data.name;
    if (parsed.data.description !== undefined) patch.description = parsed.data.description;
    if (parsed.data.sessionStatus !== undefined) patch.sessionStatus = parsed.data.sessionStatus;
    if (parsed.data.defaultGridType !== undefined) patch.defaultGridType = parsed.data.defaultGridType;
    if (parsed.data.mortalityPolicy !== undefined) patch.mortalityPolicy = parsed.data.mortalityPolicy;
    if (parsed.data.enabledPackIds !== undefined) patch.enabledPackIdsJson = JSON.stringify(parsed.data.enabledPackIds);
    if (parsed.data.regenerateJoinCode) patch.joinCode = await generateUniqueJoinCode(tablesDB, databaseId, 6);
    if (parsed.data.kickUserId) {
      const currentMembers = safeJsonParse<string[]>(row.memberUserIdsJson, []);
      patch.memberUserIdsJson = JSON.stringify(currentMembers.filter((id) => id !== parsed.data.kickUserId));
    }

    let nextAllowAutoLevelUp: boolean | undefined;
    if (parsed.data.allowAutoLevelUp !== undefined) {
      nextAllowAutoLevelUp = parsed.data.allowAutoLevelUp;
      const combatRes = await tablesDB.listRows({
        databaseId,
        tableId: TABLE_IDS.combatStates,
        queries: [Query.equal("campaignId", [campaignId]), Query.limit(1)],
      });
      const combatRow = combatRes.rows[0] as { $id: string; turnEconomyJson?: string } | undefined;
      if (combatRow) {
        const prevEnv = safeJsonParse<Record<string, unknown>>(combatRow.turnEconomyJson, {});
        await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.combatStates,
          rowId: combatRow.$id,
          data: {
            turnEconomyJson: JSON.stringify({
              ...prevEnv,
              allowAutoLevelUp: parsed.data.allowAutoLevelUp,
            }),
          },
        });
      }
    }

    const updated =
      Object.keys(patch).length > 0
        ? ((await tablesDB.updateRow({
            databaseId, tableId: TABLE_IDS.campaigns, rowId: campaignId, data: patch,
          })) as unknown as CampaignRow)
        : row;

    return NextResponse.json({
      campaign: {
        ...deserializeCampaign(updated, user.id),
        ...(nextAllowAutoLevelUp !== undefined ? { allowAutoLevelUp: nextAllowAutoLevelUp } : {}),
      },
    });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo actualizar la campaña." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ campaignId: string }> }
) {
  try {
    const user = await requireAuthUser(request);
    const { campaignId } = await context.params;
    const { tablesDB, databaseId } = getAdminAppwrite();
    const row = (await tablesDB.getRow({ databaseId, tableId: TABLE_IDS.campaigns, rowId: campaignId })) as unknown as CampaignRow;
    if (row.dmUserId !== user.id) {
      return NextResponse.json({ error: "Solo el DM puede eliminar la campaña." }, { status: 403 });
    }

    const childTables = [
      TABLE_IDS.scenesPublic, TABLE_IDS.tokensPublic, TABLE_IDS.combatStates,
      TABLE_IDS.shops, TABLE_IDS.chestsPublic, TABLE_IDS.questsPublic,
      TABLE_IDS.storyTimeline, TABLE_IDS.entityIdentities, TABLE_IDS.npcsPrivate,
      TABLE_IDS.dialoguesPrivate, TABLE_IDS.playerMessages, TABLE_IDS.memorialHall,
    ];
    for (const tableId of childTables) {
      const res = await tablesDB.listRows({ databaseId, tableId, queries: [Query.equal("campaignId", [campaignId]), Query.limit(100)] });
      await Promise.allSettled(res.rows.map((r) => tablesDB.deleteRow({ databaseId, tableId, rowId: r.$id })));
    }
    await tablesDB.deleteRow({ databaseId, tableId: TABLE_IDS.campaigns, rowId: campaignId });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo eliminar la campaña." }, { status: 500 });
  }
}
