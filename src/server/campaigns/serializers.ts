import {
  cellKey,
  INITIAL_DEATH_SAVES,
  offsetToAxial,
  ScenePortalSchema,
  type CharacterSheet,
  type GridType,
  type HexOrientation,
  type LightingLevel,
  type MemorialEntry,
  type MortalityPolicy,
  type MortalityState,
  type ScenePortal,
  type SquareDiagonalRule,
} from "@engine";
import type { MapTokenState, SceneState, TokenRewardConfig } from "@/store/mapStore";
import type { ChatChannel, HudMessage } from "@/store/sessionHudStore";

const JOIN_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateJoinCode(length = 6): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(Math.random() * JOIN_CODE_CHARS.length);
    code += JOIN_CODE_CHARS[idx] ?? "A";
  }
  return code;
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export interface CampaignRow {
  $id: string;
  $createdAt?: string;
  name: string;
  joinCode: string;
  dmUserId: string;
  dmName: string;
  description?: string | null;
  isPublic: boolean;
  sessionStatus: string;
  mortalityPolicy: MortalityPolicy;
  defaultGridType: GridType;
  activeSceneId?: string | null;
  memberUserIdsJson: string;
  enabledPackIdsJson: string;
}

export interface CampaignSummary {
  id: string;
  name: string;
  description: string;
  joinCode: string;
  dmUserId: string;
  dmName: string;
  role: "dm" | "player";
  sessionStatus: string;
  defaultGridType: GridType;
  mortalityPolicy: MortalityPolicy;
  activeSceneId: string;
  memberUserIds: string[];
  memberCount: number;
  enabledPackIds: string[];
  allowAutoLevelUp?: boolean;
}

export function deserializeCampaign(
  row: CampaignRow,
  viewerUserId: string
): CampaignSummary {
  const memberUserIds = safeJsonParse<string[]>(row.memberUserIdsJson, []);
  const enabledPackIds = safeJsonParse<string[]>(row.enabledPackIdsJson, []);
  const role: "dm" | "player" = row.dmUserId === viewerUserId ? "dm" : "player";
  return {
    id: row.$id,
    name: row.name,
    description: row.description ?? "",
    joinCode: row.joinCode,
    dmUserId: row.dmUserId,
    dmName: row.dmName,
    role,
    sessionStatus: row.sessionStatus || "lobby",
    defaultGridType: row.defaultGridType === "square" ? "square" : "hex",
    mortalityPolicy:
      row.mortalityPolicy === "gritty" || row.mortalityPolicy === "permadeath"
        ? row.mortalityPolicy
        : "standard",
    activeSceneId: row.activeSceneId ?? "",
    memberUserIds,
    memberCount: memberUserIds.length,
    enabledPackIds,
  };
}

export function buildBlankStarterScene(params: {
  id: string;
  name: string;
  gridType: GridType;
  cols?: number;
  rows?: number;
}): SceneState {
  const cols = params.cols ?? 16;
  const rows = params.rows ?? 12;
  const tiles: Record<string, string> = {};
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const coord =
        params.gridType === "hex" ? offsetToAxial(c, r, "pointy") : { q: c, r };
      const isEdge = c === 0 || r === 0 || c === cols - 1 || r === rows - 1;
      tiles[cellKey(coord)] = isEdge ? "wall_stone" : "floor_stone";
    }
  }
  return {
    id: params.id,
    name: params.name,
    gridType: params.gridType,
    hexOrientation: "pointy",
    squareDiagonalRule: "5e_standard",
    cols,
    rows,
    cellSizePx: 40,
    hasFog: false,
    lighting: "bright",
    weatherId: "despejado",
    tiles,
    revealedKeys: [],
    portals: [],
  };
}

export interface ScenePublicRow {
  $id: string;
  campaignId: string;
  name: string;
  gridType: string;
  hexOrientation: string;
  squareDiagonalRule: string;
  cols: number;
  rows: number;
  cellSizePx: number;
  hasFog: boolean;
  environmentJson: string;
  tilesJson: string;
  revealedCellsJson: string;
}

export function serializeSceneData(campaignId: string, scene: SceneState) {
  return {
    campaignId,
    name: scene.name.slice(0, 140),
    gridType: scene.gridType,
    hexOrientation: scene.hexOrientation,
    squareDiagonalRule: scene.squareDiagonalRule,
    cols: Math.max(4, Math.floor(scene.cols)),
    rows: Math.max(4, Math.floor(scene.rows)),
    cellSizePx: Math.max(16, Math.floor(scene.cellSizePx)),
    hasFog: Boolean(scene.hasFog),
    environmentJson: JSON.stringify({
      lighting: scene.lighting,
      weatherId: scene.weatherId,
      portals: scene.portals ?? [],
      tokenRewards: scene.tokenRewards ?? {},
    }),
    tilesJson: JSON.stringify(scene.tiles),
    revealedCellsJson: JSON.stringify(scene.revealedKeys),
  };
}

export function deserializeScene(row: ScenePublicRow): SceneState {
  const env = safeJsonParse<{
    lighting?: LightingLevel;
    weatherId?: string;
    portals?: unknown[];
    tokenRewards?: Record<string, TokenRewardConfig>;
  }>(row.environmentJson, {});
  const portals: ScenePortal[] = [];
  if (Array.isArray(env.portals)) {
    for (const raw of env.portals) {
      const parsed = ScenePortalSchema.safeParse(raw);
      if (parsed.success) portals.push(parsed.data);
    }
  }
  const tokenRewards: Record<string, TokenRewardConfig> = {};
  if (env.tokenRewards && typeof env.tokenRewards === "object") {
    for (const [tid, cfg] of Object.entries(env.tokenRewards)) {
      if (!cfg || typeof cfg !== "object") continue;
      tokenRewards[tid] = {
        xpReward: typeof cfg.xpReward === "number" && cfg.xpReward >= 0 ? Math.floor(cfg.xpReward) : 0,
        lootCopper: typeof cfg.lootCopper === "number" && cfg.lootCopper >= 0 ? Math.floor(cfg.lootCopper) : 0,
        lootItemIds: Array.isArray(cfg.lootItemIds)
          ? cfg.lootItemIds.filter((id): id is string => typeof id === "string" && id.length > 0)
          : [],
      };
    }
  }
  return {
    id: row.$id,
    name: row.name,
    gridType: row.gridType === "square" ? "square" : "hex",
    hexOrientation:
      row.hexOrientation === "flat" ? "flat" : ("pointy" as HexOrientation),
    squareDiagonalRule:
      row.squareDiagonalRule === "5_10_5"
        ? "5_10_5"
        : ("5e_standard" as SquareDiagonalRule),
    cols: row.cols,
    rows: row.rows,
    cellSizePx: row.cellSizePx,
    hasFog: Boolean(row.hasFog),
    lighting: env.lighting ?? "bright",
    weatherId: env.weatherId ?? "despejado",
    tiles: safeJsonParse<Record<string, string>>(row.tilesJson, {}),
    revealedKeys: safeJsonParse<string[]>(row.revealedCellsJson, []),
    portals,
    tokenRewards,
  };
}

export interface TokenPublicRow {
  $id: string;
  campaignId: string;
  sceneId: string;
  entityType: string;
  displayName: string;
  avatarUrl?: string | null;
  coordX: number;
  coordY: number;
  sizeCells: number;
  currentHp: number;
  maxHp: number;
  armorClass: number;
  activeEffectIdsJson: string;
  mortalityState: string;
  isVisible: boolean;
}

const CONC_PREFIX = "__conc__:";
const LIGHT_PREFIX = "__light__:";

export function encodeTokenEffectsWithConcentration(
  effectIds: readonly string[],
  concentratingOn: string | null | undefined,
  lightRadiusFeet?: number | null
): string[] {
  const cleaned = effectIds.filter(
    (id) => !id.startsWith(CONC_PREFIX) && !id.startsWith(LIGHT_PREFIX)
  );
  const spell = concentratingOn?.trim();
  if (spell) {
    cleaned.push(`${CONC_PREFIX}${spell.slice(0, 80)}`);
  }
  if (typeof lightRadiusFeet === "number" && Number.isFinite(lightRadiusFeet) && lightRadiusFeet > 0) {
    cleaned.push(`${LIGHT_PREFIX}${Math.min(120, Math.round(lightRadiusFeet))}`);
  }
  return cleaned;
}

export function decodeTokenEffectsWithConcentration(rawIds: readonly string[]): {
  activeEffectIds: string[];
  concentratingOn: string | null;
  lightRadiusFeet: number;
} {
  const activeEffectIds: string[] = [];
  let concentratingOn: string | null = null;
  let lightRadiusFeet = 0;
  for (const id of rawIds) {
    if (typeof id !== "string") continue;
    if (id.startsWith(CONC_PREFIX)) {
      if (concentratingOn === null) {
        const name = id.slice(CONC_PREFIX.length).trim();
        if (name) concentratingOn = name;
      }
    } else if (id.startsWith(LIGHT_PREFIX)) {
      const parsed = Number(id.slice(LIGHT_PREFIX.length));
      if (Number.isFinite(parsed) && parsed > 0) {
        lightRadiusFeet = Math.min(120, Math.round(parsed));
      }
    } else {
      activeEffectIds.push(id);
    }
  }
  return { activeEffectIds, concentratingOn, lightRadiusFeet };
}

export function serializeTokenData(campaignId: string, token: MapTokenState) {
  return {
    campaignId,
    sceneId: token.sceneId,
    entityType: token.entityType,
    displayName: token.name.slice(0, 120),
    avatarUrl: token.avatarUrl ?? null,
    coordX: Math.round(token.coord.q),
    coordY: Math.round(token.coord.r),
    sizeCells: Math.max(1, Math.round(token.sizeCells)),
    currentHp: Math.max(0, Math.round(token.currentHp)),
    maxHp: Math.max(1, Math.round(token.maxHp)),
    armorClass: Math.max(1, Math.round(token.baseAc)),
    activeEffectIdsJson: JSON.stringify(
      encodeTokenEffectsWithConcentration(
        token.activeEffectIds,
        token.concentratingOn,
        token.lightRadiusFeet
      )
    ),
    mortalityState: token.mortalityState,
    isVisible: true,
  };
}

export function deserializeToken(
  row: TokenPublicRow,
  characterLookup?: Map<string, CharacterSheet>
): MapTokenState {
  const sheet =
    row.entityType === "character" && characterLookup
      ? characterLookup.get(row.$id.replace(/^tok-/, ""))
      : undefined;
  const entityType: MapTokenState["entityType"] =
    row.entityType === "npc"
      ? "npc"
      : row.entityType === "monster"
        ? "monster"
        : "character";
  const color =
    entityType === "monster"
      ? "#ef4444"
      : entityType === "npc"
        ? "#10b981"
        : "#38bdf8";
  const decodedEffects = decodeTokenEffectsWithConcentration(
    safeJsonParse<string[]>(row.activeEffectIdsJson, [])
  );

  return {
    id: row.$id,
    sceneId: row.sceneId,
    name: row.displayName,
    entityType,
    coord: { q: row.coordX, r: row.coordY },
    sizeCells: row.sizeCells || 1,
    color,
    avatarUrl: row.avatarUrl || sheet?.avatarUrl || undefined,
    currentHp: row.currentHp,
    maxHp: row.maxHp,
    baseAc: row.armorClass,
    speedFeet: sheet?.baseSpeedFeet ?? 30,
    senses: sheet?.senses ?? [{ type: "normal", rangeFeet: 120 }],
    knownLanguages: sheet?.knownLanguages ?? ["Común"],
    activeEffectIds: decodedEffects.activeEffectIds,
    mortalityState: (row.mortalityState as MortalityState) || "alive",
    deathSaves: sheet?.deathSaves ?? { ...INITIAL_DEATH_SAVES },
    concentratingOn: decodedEffects.concentratingOn,
    ...(decodedEffects.lightRadiusFeet > 0
      ? { lightRadiusFeet: decodedEffects.lightRadiusFeet }
      : {}),
    isHostile: entityType === "monster",
    reachFeet: 5,
  };
}

export interface CharacterRow {
  $id: string;
  userId: string;
  campaignId?: string | null;
  name: string;
  race: string;
  characterClass: string;
  level: number;
  mortalityState: string;
  sheetLocked: boolean;
  sheetJson: string;
}

export function deserializeCharacter(row: CharacterRow): CharacterSheet {
  const parsed = safeJsonParse<Partial<CharacterSheet>>(row.sheetJson, {});
  return {
    id: row.$id,
    userId: row.userId,
    campaignId: row.campaignId ?? parsed.campaignId,
    name: row.name,
    race: row.race,
    characterClass: row.characterClass,
    background: parsed.background ?? "Aventurero",
    backgroundId: parsed.backgroundId,
    alignment: parsed.alignment ?? "Neutral Bueno",
    avatarUrl: parsed.avatarUrl,
    skillProficiencies: parsed.skillProficiencies ?? [],
    classSkillProficiencies: parsed.classSkillProficiencies ?? [],
    selectedSpells: parsed.selectedSpells ?? [],
    backgroundGearNotes: parsed.backgroundGearNotes ?? [],
    level: row.level,
    xp: parsed.xp ?? 0,
    ...(typeof parsed.pendingMilestoneLevels === "number" && parsed.pendingMilestoneLevels > 0
      ? { pendingMilestoneLevels: parsed.pendingMilestoneLevels }
      : {}),
    abilities: parsed.abilities ?? {
      str: 10,
      dex: 10,
      con: 10,
      int: 10,
      wis: 10,
      cha: 10,
    },
    maxHp: parsed.maxHp ?? 10,
    currentHp: parsed.currentHp ?? 10,
    tempHp: parsed.tempHp ?? 0,
    baseSpeedFeet: parsed.baseSpeedFeet ?? 30,
    hitDice: parsed.hitDice ?? { face: 8, total: 1, available: 1 },
    spellSlots: parsed.spellSlots ?? [],
    senses: parsed.senses ?? [{ type: "normal", rangeFeet: 120 }],
    knownLanguages: parsed.knownLanguages ?? ["Común"],
    activeEffectIds: parsed.activeEffectIds ?? [],
    mortalityState: (row.mortalityState as MortalityState) || "alive",
    deathSaves: parsed.deathSaves ?? { ...INITIAL_DEATH_SAVES },
    sheetLocked: Boolean(row.sheetLocked),
    wallet: parsed.wallet ?? { pc: 0, pp: 0, pe: 0, po: 0, ppt: 0 },
    inventory: parsed.inventory ?? [],
  };
}

export interface PlayerMessageRow {
  $id: string;
  $createdAt?: string;
  campaignId: string;
  targetUserId: string;
  channel: string;
  senderDisplayName: string;
  language?: string | null;
  renderedText: string;
  understands: boolean;
  knowsScript: boolean;
}

export function deserializePlayerMessage(row: PlayerMessageRow): HudMessage {
  const ch: ChatChannel =
    row.channel === "combat" ||
    row.channel === "language" ||
    row.channel === "whisper"
      ? row.channel
      : "general";
  return {
    id: row.$id,
    sender: row.senderDisplayName,
    channel: ch,
    rawText: row.renderedText,
    language: row.language ?? undefined,
    createdAt: row.$createdAt ?? new Date().toISOString(),
    serverProjected: {
      understands: Boolean(row.understands),
      knowsScript: Boolean(row.knowsScript),
    },
  };
}

export interface MemorialHallRow {
  $id: string;
  $createdAt?: string;
  campaignId: string;
  characterId: string;
  characterName: string;
  causeOfDeath: string;
  sessionNumber: number;
  statsJson?: string | null;
}

export function deserializeMemorialRow(row: MemorialHallRow): MemorialEntry {
  const stats = safeJsonParse<{
    race?: string;
    characterClass?: string;
    level?: number;
    policy?: MortalityPolicy;
    diedAt?: string;
  }>(row.statsJson, {});
  const policy: MortalityPolicy =
    stats.policy === "gritty" || stats.policy === "permadeath"
      ? stats.policy
      : "standard";
  return {
    id: row.$id,
    campaignId: row.campaignId,
    characterId: row.characterId,
    characterName: row.characterName,
    race: stats.race ?? "Desconocida",
    characterClass: stats.characterClass ?? "Aventurero",
    level: typeof stats.level === "number" && stats.level >= 1 ? Math.floor(stats.level) : 1,
    causeOfDeath: row.causeOfDeath || "Cayó en combate",
    sessionNumber:
      typeof row.sessionNumber === "number" && row.sessionNumber >= 1
        ? Math.floor(row.sessionNumber)
        : 1,
    policy,
    diedAt: stats.diedAt ?? row.$createdAt ?? new Date().toISOString(),
  };
}
