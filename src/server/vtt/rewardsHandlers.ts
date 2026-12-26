import { NextResponse } from "next/server";
import { ID, Permission, Query, Role } from "node-appwrite";
import {
  addCopperToWallet,
  createDefaultItemRegistry,
  formatCopperDisplay,
  projectMessageForRecipient,
  transferBetweenCharacters,
  type CharacterSheet,
} from "@engine";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import type { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import {
  deserializeCharacter,
  deserializeScene,
  serializeSceneData,
  type CampaignSummary,
  type CharacterRow,
  type ScenePublicRow,
  type TokenPublicRow,
} from "@/server/campaigns/serializers";

const itemRegistry = createDefaultItemRegistry();

type AdminDb = ReturnType<typeof getAdminAppwrite>["tablesDB"];

export async function postCampaignChatMessage(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  channel: "general" | "combat" | "language" | "whisper";
  senderName: string;
  rawText: string;
  language?: string;
}) {
  const { tablesDB, databaseId, campaign, channel, senderName, rawText, language } = params;
  const recipients = Array.from(new Set([campaign.dmUserId, ...campaign.memberUserIds]));
  await Promise.allSettled(
    recipients.map((targetUserId) => {
      const recipientRole = targetUserId === campaign.dmUserId ? "dm" : "player";
      const projected = projectMessageForRecipient({
        rawText,
        language,
        recipientRole,
        recipientKnownLanguages: ["Común"],
      });
      return tablesDB.createRow({
        databaseId,
        tableId: TABLE_IDS.playerMessages,
        rowId: ID.unique(),
        data: {
          campaignId: campaign.id,
          targetUserId,
          channel,
          senderDisplayName: senderName.slice(0, 120),
          language: language ?? null,
          renderedText: projected.renderedText,
          understands: projected.understands,
          knowsScript: projected.knowsScript,
        },
        permissions: [Permission.read(Role.user(targetUserId))],
      });
    })
  );
}

export async function removeDeadMonstersInScene(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaignId: string;
  sceneId: string;
}): Promise<string[]> {
  const { tablesDB, databaseId, campaignId, sceneId } = params;
  const tokRes = await tablesDB.listRows({
    databaseId,
    tableId: TABLE_IDS.tokensPublic,
    queries: [
      Query.equal("campaignId", [campaignId]),
      Query.equal("sceneId", [sceneId]),
      Query.equal("entityType", ["monster"]),
      Query.limit(100),
    ],
  });
  const deadRows = (tokRes.rows as unknown as TokenPublicRow[]).filter(
    (r) => r.currentHp <= 0 || r.mortalityState === "dead" || r.mortalityState === "permadead"
  );
  if (deadRows.length === 0) return [];

  await Promise.allSettled(
    deadRows.map((r) =>
      tablesDB.deleteRow({
        databaseId,
        tableId: TABLE_IDS.tokensPublic,
        rowId: r.$id,
      })
    )
  );

  const removedIds = deadRows.map((r) => r.$id);
  try {
    const scRow = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.scenesPublic,
      rowId: sceneId,
    })) as unknown as ScenePublicRow;
    const sc = deserializeScene(scRow);
    if (sc.tokenRewards) {
      const nextRewards = { ...sc.tokenRewards };
      let changed = false;
      for (const id of removedIds) {
        if (id in nextRewards) {
          delete nextRewards[id];
          changed = true;
        }
      }
      if (changed) {
        sc.tokenRewards = nextRewards;
        await tablesDB.updateRow({
          databaseId,
          tableId: TABLE_IDS.scenesPublic,
          rowId: sceneId,
          data: serializeSceneData(campaignId, sc),
        });
      }
    }
  } catch {
    // Escena no encontrada o sin recompensas previas
  }

  return removedIds;
}

export async function updateSceneTokenReward(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaignId: string;
  sceneId: string;
  tokenId: string;
  reward: { xpReward: number; lootCopper: number; lootItemIds: string[] };
}) {
  const { tablesDB, databaseId, campaignId, sceneId, tokenId, reward } = params;
  const scRow = (await tablesDB.getRow({
    databaseId,
    tableId: TABLE_IDS.scenesPublic,
    rowId: sceneId,
  })) as unknown as ScenePublicRow;
  const sc = deserializeScene(scRow);
  sc.tokenRewards = {
    ...(sc.tokenRewards ?? {}),
    [tokenId]: {
      xpReward: Math.max(0, Math.floor(reward.xpReward)),
      lootCopper: Math.max(0, Math.floor(reward.lootCopper)),
      lootItemIds: reward.lootItemIds.filter(Boolean),
    },
  };
  await tablesDB.updateRow({
    databaseId,
    tableId: TABLE_IDS.scenesPublic,
    rowId: sceneId,
    data: serializeSceneData(campaignId, sc),
  });
}

function addItemToSheet(sheet: CharacterSheet, definitionId: string, quantity: number): CharacterSheet {
  const def = itemRegistry.get(definitionId);
  if (def?.stackable) {
    const existing = sheet.inventory.find((i) => i.definitionId === definitionId && !i.equippedSlot);
    if (existing) {
      return {
        ...sheet,
        inventory: sheet.inventory.map((i) =>
          i.instanceId === existing.instanceId ? { ...i, quantity: i.quantity + quantity } : i
        ),
      };
    }
  }
  return {
    ...sheet,
    inventory: [
      ...sheet.inventory,
      {
        instanceId: `loot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        definitionId,
        quantity,
        attuned: false,
        chargesRemaining: def?.maxCharges,
      },
    ],
  };
}

export async function handleFinishCombatRewards(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  isDm: boolean;
  action: {
    sceneId: string;
    cleanupCorpses: boolean;
    distributionMode: "direct" | "chest";
    chestTitle?: string;
    participantCharacterIds: string[];
    totalXp: number;
    totalCopper: number;
    itemAssignments: Array<{ definitionId: string; quantity: number; characterId?: string }>;
    bonusNote?: string;
  };
}) {
  const { tablesDB, databaseId, campaign, isDm, action } = params;
  if (!isDm) {
    return NextResponse.json({ error: "Solo el DM puede finalizar y repartir recompensas." }, { status: 403 });
  }

  const charsRes = await tablesDB.listRows({
    databaseId,
    tableId: TABLE_IDS.characters,
    queries: [Query.equal("campaignId", [campaign.id]), Query.limit(100)],
  });
  const allSheets = (charsRes.rows as unknown as CharacterRow[]).map(deserializeCharacter);
  const participantSet = new Set(action.participantCharacterIds);
  const participants = allSheets.filter((s) => participantSet.has(s.id));

  const updatedMap = new Map<string, CharacterSheet>();
  const xpEach = participants.length > 0 ? Math.floor(Math.max(0, action.totalXp) / participants.length) : 0;
  const copperEach =
    action.distributionMode === "direct" && participants.length > 0
      ? Math.floor(Math.max(0, action.totalCopper) / participants.length)
      : 0;
  const copperRemainder =
    action.distributionMode === "direct" && participants.length > 0
      ? Math.max(0, action.totalCopper) - copperEach * participants.length
      : 0;

  participants.forEach((sheet, idx) => {
    const copperGain = copperEach + (idx === 0 ? copperRemainder : 0);
    updatedMap.set(sheet.id, {
      ...sheet,
      xp: sheet.xp + xpEach,
      wallet: copperGain > 0 ? addCopperToWallet(sheet.wallet, copperGain) : sheet.wallet,
    });
  });

  const chestItems: Array<{ definitionId: string; quantity: number }> = [];
  if (action.distributionMode === "direct") {
    for (const item of action.itemAssignments) {
      const targetId = item.characterId || participants[0]?.id;
      if (!targetId) continue;
      const base = updatedMap.get(targetId) ?? allSheets.find((s) => s.id === targetId);
      if (!base) continue;
      updatedMap.set(targetId, addItemToSheet(base, item.definitionId, Math.max(1, item.quantity)));
    }
  } else {
    for (const item of action.itemAssignments) {
      chestItems.push({ definitionId: item.definitionId, quantity: Math.max(1, item.quantity) });
    }
  }

  const updatedCharacters = Array.from(updatedMap.values());
  await Promise.all(
    updatedCharacters.map((sheet) =>
      tablesDB.updateRow({
        databaseId,
        tableId: TABLE_IDS.characters,
        rowId: sheet.id,
        data: {
          level: sheet.level,
          sheetJson: JSON.stringify(sheet),
        },
      })
    )
  );

  let createdChest: { id: string; campaignId: string; sceneId: string; title: string; isLocked: boolean; isOpened: boolean; copper: number; items: typeof chestItems } | null = null;
  if (action.distributionMode === "chest" && (action.totalCopper > 0 || chestItems.length > 0)) {
    const chestTitle = action.chestTitle?.trim() || "Botín de combate";
    const chestId = ID.unique();
    await tablesDB.createRow({
      databaseId,
      tableId: TABLE_IDS.chestsPublic,
      rowId: chestId,
      data: {
        campaignId: campaign.id,
        sceneId: action.sceneId,
        title: chestTitle.slice(0, 120),
        isLocked: false,
        isOpened: false,
        lootJson: JSON.stringify({ copper: Math.max(0, action.totalCopper), items: chestItems }),
      },
    });
    createdChest = {
      id: chestId,
      campaignId: campaign.id,
      sceneId: action.sceneId,
      title: chestTitle,
      isLocked: false,
      isOpened: false,
      copper: Math.max(0, action.totalCopper),
      items: chestItems,
    };
  }

  if (action.totalCopper > 0) {
    await tablesDB
      .createRow({
        databaseId,
        tableId: TABLE_IDS.economyLedger,
        rowId: ID.unique(),
        data: {
          campaignId: campaign.id,
          actorId: "combat_reward",
          txType: "reward",
          copperDelta: Math.round(action.totalCopper),
          summary: `Recompensa de combate: ${formatCopperDisplay(action.totalCopper)} (${participants.length} PJ)`.slice(0, 255),
          metadataJson: JSON.stringify({ xpEach, mode: action.distributionMode }),
        },
      })
      .catch(() => undefined);
  }

  const removedTokenIds = action.cleanupCorpses
    ? await removeDeadMonstersInScene({
        tablesDB,
        databaseId,
        campaignId: campaign.id,
        sceneId: action.sceneId,
      })
    : [];

  // Cerrar combate preservando configuración de campaña
  const combatRes = await tablesDB.listRows({
    databaseId,
    tableId: TABLE_IDS.combatStates,
    queries: [Query.equal("campaignId", [campaign.id]), Query.limit(1)],
  });
  const combatRow = combatRes.rows[0] as unknown as { $id: string; turnEconomyJson?: string } | undefined;
  if (combatRow) {
    let prevEnv: Record<string, unknown> = {};
    try {
      prevEnv = combatRow.turnEconomyJson ? (JSON.parse(combatRow.turnEconomyJson) as Record<string, unknown>) : {};
    } catch {
      prevEnv = {};
    }
    await tablesDB.updateRow({
      databaseId,
      tableId: TABLE_IDS.combatStates,
      rowId: combatRow.$id,
      data: {
        inCombat: false,
        round: 1,
        activeTurnIndex: 0,
        turnOrderJson: "[]",
        turnEconomyJson: JSON.stringify({
          ...prevEnv,
          economy: null,
          combatPhase: "idle",
          initiativeParticipants: [],
        }),
      },
    });
  }

  const parts: string[] = ["Combate finalizado."];
  if (xpEach > 0 && participants.length > 0) parts.push(`+${xpEach} XP para ${participants.map((p) => p.name).join(", ")}.`);
  if (action.totalCopper > 0) {
    parts.push(
      action.distributionMode === "direct"
        ? `Botín repartido: ${formatCopperDisplay(action.totalCopper)}.`
        : `Cofre "${createdChest?.title ?? "Botín de combate"}" creado con ${formatCopperDisplay(action.totalCopper)}.`
    );
  }
  if (action.itemAssignments.length > 0) {
    const names = action.itemAssignments.map((it) => `${it.quantity}× ${itemRegistry.get(it.definitionId)?.name ?? it.definitionId}`);
    parts.push(`Objetos: ${names.join(", ")}.`);
  }
  if (action.bonusNote?.trim()) parts.push(action.bonusNote.trim());

  await postCampaignChatMessage({
    tablesDB,
    databaseId,
    campaign,
    channel: "combat",
    senderName: "Sistema",
    rawText: parts.join(" "),
  });

  return NextResponse.json({
    ok: true,
    updatedCharacters,
    removedTokenIds,
    createdChest,
  });
}

export async function handleTransferResources(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  userId: string;
  isDm: boolean;
  action: {
    fromCharacterId: string;
    toCharacterId: string;
    copper?: number;
    itemInstanceId?: string;
    quantity?: number;
  };
}) {
  const { tablesDB, databaseId, campaign, userId, isDm, action } = params;
  const [fromRow, toRow] = (await Promise.all([
    tablesDB.getRow({ databaseId, tableId: TABLE_IDS.characters, rowId: action.fromCharacterId }),
    tablesDB.getRow({ databaseId, tableId: TABLE_IDS.characters, rowId: action.toCharacterId }),
  ])) as unknown as [CharacterRow, CharacterRow];

  if (fromRow.campaignId !== campaign.id || toRow.campaignId !== campaign.id) {
    return NextResponse.json({ error: "Ambos personajes deben pertenecer a esta campaña." }, { status: 403 });
  }
  if (!isDm && fromRow.userId !== userId) {
    return NextResponse.json({ error: "Solo puedes entregar recursos desde tu propio personaje." }, { status: 403 });
  }

  const res = transferBetweenCharacters({
    fromSheet: deserializeCharacter(fromRow),
    toSheet: deserializeCharacter(toRow),
    copper: action.copper,
    itemInstanceId: action.itemInstanceId,
    quantity: action.quantity,
    itemRegistry,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }

  await Promise.all([
    tablesDB.updateRow({
      databaseId,
      tableId: TABLE_IDS.characters,
      rowId: res.fromSheet.id,
      data: { sheetJson: JSON.stringify(res.fromSheet) },
    }),
    tablesDB.updateRow({
      databaseId,
      tableId: TABLE_IDS.characters,
      rowId: res.toSheet.id,
      data: { sheetJson: JSON.stringify(res.toSheet) },
    }),
  ]);

  await tablesDB
    .createRow({
      databaseId,
      tableId: TABLE_IDS.economyLedger,
      rowId: ID.unique(),
      data: {
        campaignId: campaign.id,
        actorId: res.fromSheet.id,
        txType: "manual",
        copperDelta: res.copperTransferred,
        summary: res.summary.slice(0, 255),
        metadataJson: JSON.stringify({ toId: res.toSheet.id, itemLabel: res.itemLabel }),
      },
    })
    .catch(() => undefined);

  await postCampaignChatMessage({
    tablesDB,
    databaseId,
    campaign,
    channel: "general",
    senderName: res.fromSheet.name,
    rawText: res.summary,
  });

  return NextResponse.json({
    ok: true,
    fromSheet: res.fromSheet,
    toSheet: res.toSheet,
    summary: res.summary,
  });
}

export async function handleGrantMilestoneLevel(params: {
  tablesDB: AdminDb;
  databaseId: string;
  campaign: CampaignSummary;
  isDm: boolean;
  action: {
    characterId: string;
    bonusXp?: number;
    reason?: string;
  };
}) {
  const { tablesDB, databaseId, campaign, isDm, action } = params;
  if (!isDm) {
    return NextResponse.json({ error: "Solo el DM puede conceder subidas de nivel manuales." }, { status: 403 });
  }
  const row = (await tablesDB.getRow({
    databaseId,
    tableId: TABLE_IDS.characters,
    rowId: action.characterId,
  })) as unknown as CharacterRow;
  if (row.campaignId !== campaign.id) {
    return NextResponse.json({ error: "Personaje ajeno a esta campaña." }, { status: 403 });
  }
  const sheet = deserializeCharacter(row);
  if (sheet.level >= 20) {
    return NextResponse.json({ error: "El personaje ya está en nivel máximo (20)." }, { status: 400 });
  }
  const updated: CharacterSheet = {
    ...sheet,
    xp: sheet.xp + Math.max(0, Math.floor(action.bonusXp ?? 0)),
    pendingMilestoneLevels: (sheet.pendingMilestoneLevels ?? 0) + 1,
  };
  await tablesDB.updateRow({
    databaseId,
    tableId: TABLE_IDS.characters,
    rowId: updated.id,
    data: { sheetJson: JSON.stringify(updated) },
  });
  await postCampaignChatMessage({
    tablesDB,
    databaseId,
    campaign,
    channel: "general",
    senderName: "DM",
    rawText: `${updated.name} ha recibido una subida de nivel${action.reason ? ` (${action.reason})` : ""}. ¡Abre tu ficha para subir a Nivel ${Math.min(20, updated.level + 1)}!`,
  });
  return NextResponse.json({ ok: true, sheet: updated });
}
