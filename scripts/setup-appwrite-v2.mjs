import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client, Storage, TablesDB, TablesDBIndexType } from "node-appwrite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_V2 = path.resolve(__dirname, "..");
const ENV_PATH = path.join(ROOT_V2, ".env.local");

function loadEnvLocal() {
  if (!fs.existsSync(ENV_PATH)) {
    throw new Error(
      "No se encontró .env.local en duckgeon-master-v2/. Copia .env.example y define las variables de Appwrite."
    );
  }
  const lines = fs.readFileSync(ENV_PATH, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function getPermissionsForTier(tier) {
  // Zero-Leak: las tablas dm_only NO otorgan read("any") ni read("users").
  // Las mutaciones sensibles pasan siempre por el servidor con API key.
  switch (tier) {
    case "compendium":
      return ['read("any")'];
    case "campaign_public":
    case "per_player_private":
      return ['read("users")'];
    case "dm_only":
    default:
      return [];
  }
}

const I = {
  unique: TablesDBIndexType.Unique,
  key: TablesDBIndexType.Key,
};

/**
 * 27 tablas completas de Duckgeon Master 2 (espejo de src/infrastructure/appwrite/schema.ts).
 */
const TABLES_TO_CREATE = [
  // ── Compendio SRD 5.1 ES (8 tablas) ─────────────────────────────────────────
  {
    id: "srd_currencies",
    name: "SRD Monedas",
    tier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 80, required: true },
      { key: "code", type: "varchar", size: 8, required: true },
      { key: "copperValue", type: "integer", required: true },
      { key: "goldValue", type: "double", required: true },
      { key: "weightLbsPerCoin", type: "double", required: true },
      { key: "description", type: "text", required: true },
    ],
    indexes: [{ key: "idx_code", type: I.unique, columns: ["code"] }],
  },
  {
    id: "srd_conditions",
    name: "SRD Condiciones",
    tier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 80, required: true },
      { key: "slug", type: "varchar", size: 80, required: true },
      { key: "effects", type: "text", required: true },
    ],
    indexes: [{ key: "idx_slug", type: I.unique, columns: ["slug"] }],
  },
  {
    id: "srd_equipment",
    name: "SRD Equipo",
    tier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 120, required: true },
      { key: "slug", type: "varchar", size: 120, required: true },
      { key: "category", type: "varchar", size: 80, required: true },
      { key: "costCopper", type: "integer", required: true },
      { key: "costDisplay", type: "varchar", size: 40, required: true },
      { key: "weightLbs", type: "double", required: true },
      { key: "payloadJson", type: "text", required: true },
    ],
    indexes: [
      { key: "idx_slug", type: I.unique, columns: ["slug"] },
      { key: "idx_category", type: I.key, columns: ["category"] },
    ],
  },
  {
    id: "srd_spells",
    name: "SRD Conjuros",
    tier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 120, required: true },
      { key: "slug", type: "varchar", size: 120, required: true },
      { key: "level", type: "integer", required: true },
      { key: "school", type: "varchar", size: 60, required: true },
      { key: "payloadJson", type: "text", required: true },
    ],
    indexes: [
      { key: "idx_slug", type: I.unique, columns: ["slug"] },
      { key: "idx_level", type: I.key, columns: ["level"] },
    ],
  },
  {
    id: "srd_monsters",
    name: "SRD Monstruos",
    tier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 120, required: true },
      { key: "slug", type: "varchar", size: 120, required: true },
      { key: "type", type: "varchar", size: 80, required: true },
      { key: "challengeRating", type: "varchar", size: 16, required: true },
      { key: "payloadJson", type: "mediumtext", required: true },
    ],
    indexes: [
      { key: "idx_slug", type: I.unique, columns: ["slug"] },
      { key: "idx_cr", type: I.key, columns: ["challengeRating"] },
    ],
  },
  {
    id: "srd_magic_items",
    name: "SRD Objetos Mágicos",
    tier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 140, required: true },
      { key: "slug", type: "varchar", size: 140, required: true },
      { key: "category", type: "varchar", size: 80, required: true },
      { key: "rarity", type: "varchar", size: 60, required: true },
      { key: "payloadJson", type: "text", required: true },
    ],
    indexes: [
      { key: "idx_slug", type: I.unique, columns: ["slug"] },
      { key: "idx_rarity", type: I.key, columns: ["rarity"] },
    ],
  },
  {
    id: "srd_races",
    name: "SRD Razas",
    tier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 80, required: true },
      { key: "slug", type: "varchar", size: 80, required: true },
      { key: "payloadJson", type: "text", required: true },
    ],
    indexes: [{ key: "idx_slug", type: I.unique, columns: ["slug"] }],
  },
  {
    id: "srd_classes",
    name: "SRD Clases",
    tier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 80, required: true },
      { key: "slug", type: "varchar", size: 80, required: true },
      { key: "hitDie", type: "integer", required: true },
      { key: "payloadJson", type: "text", required: true },
    ],
    indexes: [{ key: "idx_slug", type: I.unique, columns: ["slug"] }],
  },

  // ── Campaña y VTT Públicos (11 tablas) ──────────────────────────────────────
  {
    id: "campaigns",
    name: "Campañas",
    tier: "campaign_public",
    columns: [
      { key: "name", type: "varchar", size: 140, required: true },
      { key: "joinCode", type: "varchar", size: 16, required: true },
      { key: "dmUserId", type: "varchar", size: 64, required: true },
      { key: "dmName", type: "varchar", size: 80, required: true },
      { key: "description", type: "text", required: false },
      { key: "isPublic", type: "boolean", required: true },
      { key: "sessionStatus", type: "varchar", size: 16, required: true },
      { key: "mortalityPolicy", type: "varchar", size: 24, required: true },
      { key: "defaultGridType", type: "varchar", size: 16, required: true },
      { key: "activeSceneId", type: "varchar", size: 64, required: false },
      { key: "memberUserIdsJson", type: "text", required: true },
      { key: "enabledPackIdsJson", type: "text", required: true },
    ],
    indexes: [
      { key: "idx_join_code", type: I.unique, columns: ["joinCode"] },
      { key: "idx_dm", type: I.key, columns: ["dmUserId"] },
    ],
  },
  {
    id: "scenes_public",
    name: "Escenas Públicas",
    tier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "name", type: "varchar", size: 140, required: true },
      { key: "gridType", type: "varchar", size: 16, required: true },
      { key: "hexOrientation", type: "varchar", size: 16, required: true },
      { key: "squareDiagonalRule", type: "varchar", size: 24, required: true },
      { key: "cols", type: "integer", required: true },
      { key: "rows", type: "integer", required: true },
      { key: "cellSizePx", type: "integer", required: true },
      { key: "hasFog", type: "boolean", required: true },
      { key: "environmentJson", type: "text", required: true },
      { key: "tilesJson", type: "mediumtext", required: true },
      { key: "revealedCellsJson", type: "mediumtext", required: true },
    ],
    indexes: [{ key: "idx_campaign", type: I.key, columns: ["campaignId"] }],
  },
  {
    id: "tokens_public",
    name: "Tokens Públicos",
    tier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "sceneId", type: "varchar", size: 64, required: true },
      { key: "entityType", type: "varchar", size: 24, required: true },
      { key: "displayName", type: "varchar", size: 120, required: true },
      { key: "avatarUrl", type: "varchar", size: 512, required: false },
      { key: "coordX", type: "integer", required: true },
      { key: "coordY", type: "integer", required: true },
      { key: "sizeCells", type: "integer", required: true },
      { key: "currentHp", type: "integer", required: true },
      { key: "maxHp", type: "integer", required: true },
      { key: "armorClass", type: "integer", required: true },
      { key: "activeEffectIdsJson", type: "text", required: true },
      { key: "mortalityState", type: "varchar", size: 24, required: true },
      { key: "isVisible", type: "boolean", required: true },
    ],
    indexes: [
      { key: "idx_campaign", type: I.key, columns: ["campaignId"] },
      { key: "idx_scene", type: I.key, columns: ["sceneId"] },
    ],
  },
  {
    id: "combat_states",
    name: "Estado de Combate",
    tier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "inCombat", type: "boolean", required: true },
      { key: "round", type: "integer", required: true },
      { key: "activeTurnIndex", type: "integer", required: true },
      { key: "turnOrderJson", type: "text", required: true },
      { key: "turnEconomyJson", type: "text", required: true },
    ],
    indexes: [{ key: "idx_campaign", type: I.unique, columns: ["campaignId"] }],
  },
  {
    id: "characters",
    name: "Personajes",
    tier: "campaign_public",
    columns: [
      { key: "userId", type: "varchar", size: 64, required: true },
      { key: "campaignId", type: "varchar", size: 64, required: false },
      { key: "name", type: "varchar", size: 120, required: true },
      { key: "race", type: "varchar", size: 80, required: true },
      { key: "characterClass", type: "varchar", size: 80, required: true },
      { key: "level", type: "integer", required: true },
      { key: "mortalityState", type: "varchar", size: 24, required: true },
      { key: "sheetLocked", type: "boolean", required: true },
      { key: "sheetJson", type: "mediumtext", required: true },
    ],
    indexes: [
      { key: "idx_user", type: I.key, columns: ["userId"] },
      { key: "idx_campaign", type: I.key, columns: ["campaignId"] },
    ],
  },
  {
    id: "shops",
    name: "Tiendas",
    tier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "name", type: "varchar", size: 120, required: true },
      { key: "buyMultiplier", type: "double", required: true },
      { key: "sellMultiplier", type: "double", required: true },
      { key: "inventoryJson", type: "mediumtext", required: true },
    ],
    indexes: [{ key: "idx_campaign", type: I.key, columns: ["campaignId"] }],
  },
  {
    id: "chests_public",
    name: "Cofres Públicos",
    tier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "sceneId", type: "varchar", size: 64, required: true },
      { key: "title", type: "varchar", size: 120, required: true },
      { key: "isLocked", type: "boolean", required: true },
      { key: "isOpened", type: "boolean", required: true },
      { key: "lootJson", type: "text", required: true },
    ],
    indexes: [{ key: "idx_campaign", type: I.key, columns: ["campaignId"] }],
  },
  {
    id: "economy_ledger",
    name: "Libro Mayor de Economía",
    tier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "actorId", type: "varchar", size: 64, required: true },
      { key: "txType", type: "varchar", size: 32, required: true },
      { key: "copperDelta", type: "integer", required: true },
      { key: "summary", type: "varchar", size: 255, required: true },
      { key: "metadataJson", type: "text", required: false },
    ],
    indexes: [{ key: "idx_campaign", type: I.key, columns: ["campaignId"] }],
  },
  {
    id: "quests_public",
    name: "Misiones Públicas",
    tier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "title", type: "varchar", size: 140, required: true },
      { key: "questType", type: "varchar", size: 24, required: true },
      { key: "status", type: "varchar", size: 24, required: true },
      { key: "payloadJson", type: "text", required: true },
    ],
    indexes: [{ key: "idx_campaign", type: I.key, columns: ["campaignId"] }],
  },
  {
    id: "story_timeline",
    name: "Línea Temporal de Campaña",
    tier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "actNumber", type: "integer", required: true },
      { key: "sessionNumber", type: "integer", required: true },
      { key: "title", type: "varchar", size: 160, required: true },
      { key: "summaryJson", type: "text", required: true },
    ],
    indexes: [{ key: "idx_campaign", type: I.key, columns: ["campaignId"] }],
  },
  {
    id: "memorial_hall",
    name: "Salón de los Caídos",
    tier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "characterId", type: "varchar", size: 64, required: true },
      { key: "characterName", type: "varchar", size: 120, required: true },
      { key: "causeOfDeath", type: "text", required: true },
      { key: "sessionNumber", type: "integer", required: true },
      { key: "statsJson", type: "text", required: false },
    ],
    indexes: [{ key: "idx_campaign", type: I.key, columns: ["campaignId"] }],
  },

  // ── Secretos solo DM (5 tablas) ─────────────────────────────────────────────
  {
    id: "scenes_secrets",
    name: "Secretos de Escena (DM)",
    tier: "dm_only",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "sceneId", type: "varchar", size: 64, required: true },
      { key: "hiddenTrapsJson", type: "mediumtext", required: true },
      { key: "secretNotes", type: "mediumtext", required: false },
    ],
    indexes: [{ key: "idx_scene", type: I.unique, columns: ["sceneId"] }],
  },
  {
    id: "entity_identities",
    name: "Identidades Ocultas (DM)",
    tier: "dm_only",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "entityId", type: "varchar", size: 64, required: true },
      { key: "publicProfileJson", type: "text", required: true },
      { key: "trueProfileJson", type: "text", required: true },
      { key: "revealedToUserIdsJson", type: "text", required: true },
    ],
    indexes: [{ key: "idx_entity", type: I.unique, columns: ["entityId"] }],
  },
  {
    id: "npcs_private",
    name: "PNJs Privados (DM)",
    tier: "dm_only",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "name", type: "varchar", size: 120, required: true },
      { key: "payloadJson", type: "mediumtext", required: true },
    ],
    indexes: [{ key: "idx_campaign", type: I.key, columns: ["campaignId"] }],
  },
  {
    id: "dialogues_private",
    name: "Árboles de Diálogo (DM)",
    tier: "dm_only",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "npcId", type: "varchar", size: 64, required: true },
      { key: "nodesJson", type: "mediumtext", required: true },
    ],
    indexes: [{ key: "idx_npc", type: I.key, columns: ["npcId"] }],
  },
  {
    id: "dm_notes",
    name: "Notas del DM",
    tier: "dm_only",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "title", type: "varchar", size: 160, required: true },
      { key: "content", type: "mediumtext", required: true },
    ],
    indexes: [{ key: "idx_campaign", type: I.key, columns: ["campaignId"] }],
  },

  // ── Entregas Privadas por Jugador (3 tablas Zero-Leak) ──────────────────────
  {
    id: "player_messages",
    name: "Mensajes por Jugador",
    tier: "per_player_private",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "targetUserId", type: "varchar", size: 64, required: true },
      { key: "channel", type: "varchar", size: 24, required: true },
      { key: "senderDisplayName", type: "varchar", size: 120, required: true },
      { key: "language", type: "varchar", size: 40, required: false },
      { key: "renderedText", type: "text", required: true },
      { key: "understands", type: "boolean", required: true },
      { key: "knowsScript", type: "boolean", required: true },
    ],
    indexes: [
      {
        key: "idx_campaign_target",
        type: I.key,
        columns: ["campaignId", "targetUserId"],
      },
    ],
  },
  {
    id: "player_knowledge",
    name: "Conocimiento por Jugador",
    tier: "per_player_private",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "targetUserId", type: "varchar", size: 64, required: true },
      { key: "subjectType", type: "varchar", size: 32, required: true },
      { key: "subjectId", type: "varchar", size: 64, required: true },
      { key: "revealedJson", type: "text", required: true },
    ],
    indexes: [
      {
        key: "idx_campaign_target",
        type: I.key,
        columns: ["campaignId", "targetUserId"],
      },
    ],
  },
  {
    id: "player_prompts",
    name: "Solicitudes de Tirada y Botín",
    tier: "per_player_private",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "targetUserId", type: "varchar", size: 64, required: true },
      { key: "promptType", type: "varchar", size: 32, required: true },
      { key: "status", type: "varchar", size: 24, required: true },
      { key: "payloadJson", type: "text", required: true },
    ],
    indexes: [
      {
        key: "idx_campaign_target",
        type: I.key,
        columns: ["campaignId", "targetUserId"],
      },
    ],
  },
  {
    id: "homebrew_packs",
    name: "Packs Homebrew Tipados",
    tier: "campaign_public",
    columns: [
      { key: "ownerUserId", type: "varchar", size: 64, required: true },
      { key: "name", type: "varchar", size: 140, required: true },
      { key: "version", type: "varchar", size: 32, required: true },
      { key: "author", type: "varchar", size: 120, required: true },
      { key: "description", type: "text", required: false },
      { key: "entriesJson", type: "mediumtext", required: true },
      { key: "isPublic", type: "boolean", required: true },
    ],
    indexes: [{ key: "idx_owner", type: I.key, columns: ["ownerUserId"] }],
  },
];

async function ignoreConflict(label, fn) {
  try {
    await fn();
    console.log(`  OK  ${label}`);
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && err.code === 409) {
      console.log(`  --  ${label} (ya existe)`);
      return;
    }
    throw err;
  }
}

async function createColumn(tablesDB, databaseId, tableId, col) {
  await ignoreConflict(`col ${tableId}.${col.key}`, async () => {
    switch (col.type) {
      case "varchar":
        await tablesDB.createVarcharColumn({
          databaseId,
          tableId,
          key: col.key,
          size: col.size,
          required: col.required,
        });
        break;
      case "text":
        await tablesDB.createTextColumn({
          databaseId,
          tableId,
          key: col.key,
          required: col.required,
        });
        break;
      case "mediumtext":
        await tablesDB.createMediumtextColumn({
          databaseId,
          tableId,
          key: col.key,
          required: col.required,
        });
        break;
      case "integer":
        await tablesDB.createIntegerColumn({
          databaseId,
          tableId,
          key: col.key,
          required: col.required,
        });
        break;
      case "double":
        await tablesDB.createFloatColumn({
          databaseId,
          tableId,
          key: col.key,
          required: col.required,
        });
        break;
      case "boolean":
        await tablesDB.createBooleanColumn({
          databaseId,
          tableId,
          key: col.key,
          required: col.required,
        });
        break;
      default:
        throw new Error(`Tipo de columna no soportado: ${col.type}`);
    }
  });
}

async function main() {
  loadEnvLocal();
  const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
  const projectId = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
  const databaseId =
    process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || "duckgeon_v2_db";
  const apiKey = process.env.APPWRITE_API_KEY;

  if (!endpoint || !projectId || !apiKey) {
    throw new Error("Faltan variables de entorno de Appwrite en .env.local.");
  }

  const client = new Client()
    .setEndpoint(endpoint)
    .setProject(projectId)
    .setKey(apiKey);
  const tablesDB = new TablesDB(client);

  console.log(
    `Configurando Appwrite 2.0 TablesDB (${databaseId}, ${TABLES_TO_CREATE.length} tablas)...\n`
  );
  await ignoreConflict(`database ${databaseId}`, () =>
    tablesDB.create({ databaseId, name: "Duckgeon Master 2" })
  );

  for (const table of TABLES_TO_CREATE) {
    await ignoreConflict(`table ${table.id}`, () =>
      tablesDB.createTable({
        databaseId,
        tableId: table.id,
        name: table.name,
        permissions: getPermissionsForTier(table.tier),
        rowSecurity: table.tier === "per_player_private",
      })
    );
    for (const col of table.columns) {
      await createColumn(tablesDB, databaseId, table.id, col);
    }
    for (const idx of table.indexes ?? []) {
      await ignoreConflict(`index ${table.id}.${idx.key}`, () =>
        tablesDB.createIndex({
          databaseId,
          tableId: table.id,
          key: idx.key,
          type: idx.type,
          columns: idx.columns,
        })
      );
    }
  }

  const storage = new Storage(client);
  await ignoreConflict("bucket dmv2_avatars", () =>
    storage.createBucket({
      bucketId: "dmv2_avatars",
      name: "Duckgeon v2 Avatares",
      permissions: ['read("any")'],
      fileSecurity: false,
      enabled: true,
      maximumFileSize: 5 * 1024 * 1024,
      allowedFileExtensions: ["png", "jpg", "jpeg", "webp"],
    })
  );

  console.log(
    `\nSetup de Appwrite 2.0 completado (${TABLES_TO_CREATE.length} tablas + bucket dmv2_avatars).`
  );
}

main().catch((err) => {
  console.error("Error configurando Appwrite 2.0:", err);
  process.exit(1);
});
