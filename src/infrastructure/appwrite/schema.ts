export type TableAccessTier =
  | "compendium"
  | "campaign_public"
  | "dm_only"
  | "per_player_private";

export type AppwriteColumnType =
  | "varchar"
  | "text"
  | "mediumtext"
  | "integer"
  | "double"
  | "boolean";

export interface AppwriteColumnSpec {
  key: string;
  type: AppwriteColumnType;
  size?: number;
  required: boolean;
  default?: string | number | boolean;
  array?: boolean;
}

export interface AppwriteTableSpec {
  id: string;
  name: string;
  accessTier: TableAccessTier;
  columns: AppwriteColumnSpec[];
  indexes?: Array<{
    key: string;
    type: "key" | "unique" | "fulltext";
    attributes: string[];
  }>;
}

/**
 * Definición declarativa del esquema Appwrite 2.0 (TablesDB).
 * - Usa tipos explícitos `varchar` (indexables inline), `text` y `mediumtext` (off-page, sin compresión zlib).
 * - Separa estrictamente tablas públicas, `dm_only` y entregas privadas por jugador (Zero-Leak en Realtime).
 */
export const APPWRITE_TABLES_V2: readonly AppwriteTableSpec[] = [
  // ── Compendio SRD 5.1 ES ────────────────────────────────────────────────────
  {
    id: "srd_currencies",
    name: "SRD Monedas",
    accessTier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 80, required: true },
      { key: "code", type: "varchar", size: 8, required: true },
      { key: "copperValue", type: "integer", required: true },
      { key: "goldValue", type: "double", required: true },
      { key: "weightLbsPerCoin", type: "double", required: true },
      { key: "description", type: "text", required: true },
    ],
    indexes: [{ key: "idx_code", type: "unique", attributes: ["code"] }],
  },
  {
    id: "srd_conditions",
    name: "SRD Condiciones",
    accessTier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 80, required: true },
      { key: "slug", type: "varchar", size: 80, required: true },
      { key: "effects", type: "text", required: true },
    ],
    indexes: [{ key: "idx_slug", type: "unique", attributes: ["slug"] }],
  },
  {
    id: "srd_equipment",
    name: "SRD Equipo",
    accessTier: "compendium",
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
      { key: "idx_slug", type: "unique", attributes: ["slug"] },
      { key: "idx_category", type: "key", attributes: ["category"] },
    ],
  },
  {
    id: "srd_spells",
    name: "SRD Conjuros",
    accessTier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 120, required: true },
      { key: "slug", type: "varchar", size: 120, required: true },
      { key: "level", type: "integer", required: true },
      { key: "school", type: "varchar", size: 60, required: true },
      { key: "payloadJson", type: "text", required: true },
    ],
    indexes: [
      { key: "idx_slug", type: "unique", attributes: ["slug"] },
      { key: "idx_level", type: "key", attributes: ["level"] },
    ],
  },
  {
    id: "srd_monsters",
    name: "SRD Monstruos",
    accessTier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 120, required: true },
      { key: "slug", type: "varchar", size: 120, required: true },
      { key: "type", type: "varchar", size: 80, required: true },
      { key: "challengeRating", type: "varchar", size: 16, required: true },
      { key: "payloadJson", type: "mediumtext", required: true },
    ],
    indexes: [
      { key: "idx_slug", type: "unique", attributes: ["slug"] },
      { key: "idx_cr", type: "key", attributes: ["challengeRating"] },
    ],
  },
  {
    id: "srd_magic_items",
    name: "SRD Objetos Mágicos",
    accessTier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 140, required: true },
      { key: "slug", type: "varchar", size: 140, required: true },
      { key: "category", type: "varchar", size: 80, required: true },
      { key: "rarity", type: "varchar", size: 60, required: true },
      { key: "payloadJson", type: "text", required: true },
    ],
    indexes: [
      { key: "idx_slug", type: "unique", attributes: ["slug"] },
      { key: "idx_rarity", type: "key", attributes: ["rarity"] },
    ],
  },
  {
    id: "srd_races",
    name: "SRD Razas",
    accessTier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 80, required: true },
      { key: "slug", type: "varchar", size: 80, required: true },
      { key: "payloadJson", type: "text", required: true },
    ],
    indexes: [{ key: "idx_slug", type: "unique", attributes: ["slug"] }],
  },
  {
    id: "srd_classes",
    name: "SRD Clases",
    accessTier: "compendium",
    columns: [
      { key: "name", type: "varchar", size: 80, required: true },
      { key: "slug", type: "varchar", size: 80, required: true },
      { key: "hitDie", type: "integer", required: true },
      { key: "payloadJson", type: "text", required: true },
    ],
    indexes: [{ key: "idx_slug", type: "unique", attributes: ["slug"] }],
  },

  // ── Campaña y VTT Públicos (Realtime filtrado por campaignId) ───────────────
  {
    id: "campaigns",
    name: "Campañas",
    accessTier: "campaign_public",
    columns: [
      { key: "name", type: "varchar", size: 140, required: true },
      { key: "joinCode", type: "varchar", size: 16, required: true },
      { key: "dmUserId", type: "varchar", size: 64, required: true },
      { key: "dmName", type: "varchar", size: 80, required: true },
      { key: "description", type: "text", required: false },
      { key: "isPublic", type: "boolean", required: true, default: false },
      { key: "sessionStatus", type: "varchar", size: 16, required: true },
      { key: "mortalityPolicy", type: "varchar", size: 24, required: true },
      { key: "defaultGridType", type: "varchar", size: 16, required: true },
      { key: "activeSceneId", type: "varchar", size: 64, required: false },
      { key: "memberUserIdsJson", type: "text", required: true },
      { key: "enabledPackIdsJson", type: "text", required: true },
    ],
    indexes: [
      { key: "idx_join_code", type: "unique", attributes: ["joinCode"] },
      { key: "idx_dm", type: "key", attributes: ["dmUserId"] },
    ],
  },
  {
    id: "scenes_public",
    name: "Escenas Públicas",
    accessTier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "name", type: "varchar", size: 140, required: true },
      { key: "gridType", type: "varchar", size: 16, required: true },
      { key: "hexOrientation", type: "varchar", size: 16, required: true },
      { key: "squareDiagonalRule", type: "varchar", size: 24, required: true },
      { key: "cols", type: "integer", required: true },
      { key: "rows", type: "integer", required: true },
      { key: "cellSizePx", type: "integer", required: true },
      { key: "hasFog", type: "boolean", required: true, default: true },
      { key: "environmentJson", type: "text", required: true },
      { key: "tilesJson", type: "mediumtext", required: true },
      { key: "revealedCellsJson", type: "mediumtext", required: true },
    ],
    indexes: [
      { key: "idx_campaign", type: "key", attributes: ["campaignId"] },
    ],
  },
  {
    id: "tokens_public",
    name: "Tokens Públicos",
    accessTier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "sceneId", type: "varchar", size: 64, required: true },
      { key: "entityType", type: "varchar", size: 24, required: true },
      { key: "displayName", type: "varchar", size: 120, required: true },
      { key: "avatarUrl", type: "varchar", size: 512, required: false },
      { key: "coordX", type: "integer", required: true },
      { key: "coordY", type: "integer", required: true },
      { key: "sizeCells", type: "integer", required: true, default: 1 },
      { key: "currentHp", type: "integer", required: true },
      { key: "maxHp", type: "integer", required: true },
      { key: "armorClass", type: "integer", required: true },
      { key: "activeEffectIdsJson", type: "text", required: true },
      { key: "mortalityState", type: "varchar", size: 24, required: true },
      { key: "isVisible", type: "boolean", required: true, default: true },
    ],
    indexes: [
      { key: "idx_campaign", type: "key", attributes: ["campaignId"] },
      { key: "idx_scene", type: "key", attributes: ["sceneId"] },
    ],
  },
  {
    id: "combat_states",
    name: "Estado de Combate",
    accessTier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "inCombat", type: "boolean", required: true, default: false },
      { key: "round", type: "integer", required: true, default: 1 },
      { key: "activeTurnIndex", type: "integer", required: true, default: 0 },
      { key: "turnOrderJson", type: "text", required: true },
      { key: "turnEconomyJson", type: "text", required: true },
    ],
    indexes: [
      { key: "idx_campaign", type: "unique", attributes: ["campaignId"] },
    ],
  },
  {
    id: "characters",
    name: "Personajes",
    accessTier: "campaign_public",
    columns: [
      { key: "userId", type: "varchar", size: 64, required: true },
      { key: "campaignId", type: "varchar", size: 64, required: false },
      { key: "name", type: "varchar", size: 120, required: true },
      { key: "race", type: "varchar", size: 80, required: true },
      { key: "characterClass", type: "varchar", size: 80, required: true },
      { key: "level", type: "integer", required: true, default: 1 },
      { key: "mortalityState", type: "varchar", size: 24, required: true },
      { key: "sheetLocked", type: "boolean", required: true, default: false },
      { key: "sheetJson", type: "mediumtext", required: true },
    ],
    indexes: [
      { key: "idx_user", type: "key", attributes: ["userId"] },
      { key: "idx_campaign", type: "key", attributes: ["campaignId"] },
    ],
  },
  {
    id: "shops",
    name: "Tiendas",
    accessTier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "name", type: "varchar", size: 120, required: true },
      { key: "buyMultiplier", type: "double", required: true, default: 1 },
      { key: "sellMultiplier", type: "double", required: true, default: 0.5 },
      { key: "inventoryJson", type: "mediumtext", required: true },
    ],
    indexes: [
      { key: "idx_campaign", type: "key", attributes: ["campaignId"] },
    ],
  },
  {
    id: "chests_public",
    name: "Cofres Públicos",
    accessTier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "sceneId", type: "varchar", size: 64, required: true },
      { key: "title", type: "varchar", size: 120, required: true },
      { key: "isLocked", type: "boolean", required: true, default: false },
      { key: "isOpened", type: "boolean", required: true, default: false },
      { key: "lootJson", type: "text", required: true },
    ],
    indexes: [
      { key: "idx_campaign", type: "key", attributes: ["campaignId"] },
    ],
  },
  {
    id: "economy_ledger",
    name: "Libro Mayor de Economía",
    accessTier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "actorId", type: "varchar", size: 64, required: true },
      { key: "txType", type: "varchar", size: 32, required: true },
      { key: "copperDelta", type: "integer", required: true },
      { key: "summary", type: "varchar", size: 255, required: true },
      { key: "metadataJson", type: "text", required: false },
    ],
    indexes: [
      { key: "idx_campaign", type: "key", attributes: ["campaignId"] },
    ],
  },
  {
    id: "quests_public",
    name: "Misiones Públicas",
    accessTier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "title", type: "varchar", size: 140, required: true },
      { key: "questType", type: "varchar", size: 24, required: true },
      { key: "status", type: "varchar", size: 24, required: true },
      { key: "payloadJson", type: "text", required: true },
    ],
    indexes: [
      { key: "idx_campaign", type: "key", attributes: ["campaignId"] },
    ],
  },
  {
    id: "story_timeline",
    name: "Línea Temporal de Campaña",
    accessTier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "actNumber", type: "integer", required: true },
      { key: "sessionNumber", type: "integer", required: true },
      { key: "title", type: "varchar", size: 160, required: true },
      { key: "summaryJson", type: "text", required: true },
    ],
    indexes: [
      { key: "idx_campaign", type: "key", attributes: ["campaignId"] },
    ],
  },
  {
    id: "memorial_hall",
    name: "Salón de los Caídos",
    accessTier: "campaign_public",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "characterId", type: "varchar", size: 64, required: true },
      { key: "characterName", type: "varchar", size: 120, required: true },
      { key: "causeOfDeath", type: "text", required: true },
      { key: "sessionNumber", type: "integer", required: true },
      { key: "statsJson", type: "text", required: false },
    ],
    indexes: [
      { key: "idx_campaign", type: "key", attributes: ["campaignId"] },
    ],
  },

  // ── Secretos solo DM (Nunca suscritos por clientes jugador) ─────────────────
  {
    id: "scenes_secrets",
    name: "Secretos de Escena (DM)",
    accessTier: "dm_only",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "sceneId", type: "varchar", size: 64, required: true },
      { key: "hiddenTrapsJson", type: "mediumtext", required: true },
      { key: "secretNotes", type: "mediumtext", required: false },
    ],
    indexes: [
      { key: "idx_scene", type: "unique", attributes: ["sceneId"] },
    ],
  },
  {
    id: "entity_identities",
    name: "Identidades Ocultas (DM)",
    accessTier: "dm_only",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "entityId", type: "varchar", size: 64, required: true },
      { key: "publicProfileJson", type: "text", required: true },
      { key: "trueProfileJson", type: "text", required: true },
      { key: "revealedToUserIdsJson", type: "text", required: true },
    ],
    indexes: [
      { key: "idx_entity", type: "unique", attributes: ["entityId"] },
    ],
  },
  {
    id: "npcs_private",
    name: "PNJs Privados (DM)",
    accessTier: "dm_only",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "name", type: "varchar", size: 120, required: true },
      { key: "payloadJson", type: "mediumtext", required: true },
    ],
    indexes: [
      { key: "idx_campaign", type: "key", attributes: ["campaignId"] },
    ],
  },
  {
    id: "dialogues_private",
    name: "Árboles de Diálogo (DM)",
    accessTier: "dm_only",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "npcId", type: "varchar", size: 64, required: true },
      { key: "nodesJson", type: "mediumtext", required: true },
    ],
    indexes: [
      { key: "idx_npc", type: "key", attributes: ["npcId"] },
    ],
  },
  {
    id: "dm_notes",
    name: "Notas del DM",
    accessTier: "dm_only",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "title", type: "varchar", size: 160, required: true },
      { key: "content", type: "mediumtext", required: true },
    ],
    indexes: [
      { key: "idx_campaign", type: "key", attributes: ["campaignId"] },
    ],
  },

  // ── Entregas Privadas por Jugador (Zero-Leak Realtime con Polyglot 2.0) ────
  {
    id: "player_messages",
    name: "Mensajes por Jugador",
    accessTier: "per_player_private",
    columns: [
      { key: "campaignId", type: "varchar", size: 64, required: true },
      { key: "targetUserId", type: "varchar", size: 64, required: true },
      { key: "channel", type: "varchar", size: 24, required: true },
      { key: "senderDisplayName", type: "varchar", size: 120, required: true },
      { key: "language", type: "varchar", size: 40, required: false },
      { key: "renderedText", type: "text", required: true },
      { key: "understands", type: "boolean", required: true, default: true },
      { key: "knowsScript", type: "boolean", required: true, default: true },
    ],
    indexes: [
      {
        key: "idx_campaign_target",
        type: "key",
        attributes: ["campaignId", "targetUserId"],
      },
    ],
  },
  {
    id: "player_knowledge",
    name: "Conocimiento por Jugador",
    accessTier: "per_player_private",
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
        type: "key",
        attributes: ["campaignId", "targetUserId"],
      },
    ],
  },
  {
    id: "player_prompts",
    name: "Solicitudes de Tirada y Botín",
    accessTier: "per_player_private",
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
        type: "key",
        attributes: ["campaignId", "targetUserId"],
      },
    ],
  },
  {
    id: "homebrew_packs",
    name: "Packs Homebrew Tipados",
    accessTier: "campaign_public",
    columns: [
      { key: "ownerUserId", type: "varchar", size: 64, required: true },
      { key: "name", type: "varchar", size: 140, required: true },
      { key: "version", type: "varchar", size: 32, required: true },
      { key: "author", type: "varchar", size: 120, required: true },
      { key: "description", type: "text", required: false },
      { key: "entriesJson", type: "mediumtext", required: true },
      { key: "isPublic", type: "boolean", required: true },
    ],
    indexes: [{ key: "idx_owner", type: "key", attributes: ["ownerUserId"] }],
  },
];

export const TABLE_IDS = {
  campaigns: "campaigns",
  scenesPublic: "scenes_public",
  tokensPublic: "tokens_public",
  combatStates: "combat_states",
  characters: "characters",
  shops: "shops",
  chestsPublic: "chests_public",
  economyLedger: "economy_ledger",
  questsPublic: "quests_public",
  storyTimeline: "story_timeline",
  memorialHall: "memorial_hall",
  scenesSecrets: "scenes_secrets",
  entityIdentities: "entity_identities",
  npcsPrivate: "npcs_private",
  dialoguesPrivate: "dialogues_private",
  dmNotes: "dm_notes",
  playerMessages: "player_messages",
  playerKnowledge: "player_knowledge",
  playerPrompts: "player_prompts",
  homebrewPacks: "homebrew_packs",
} as const;

export const BUCKET_IDS = {
  avatars: "dmv2_avatars",
} as const;
