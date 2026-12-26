import { create } from "zustand";
import {
  applyDamageToMortality,
  applyDeathSaveRoll,
  cellKey,
  INITIAL_DEATH_SAVES,
  offsetToAxial,
  rollD20,
  stabilizeCharacter,
  type AoeShape,
  type CellCoord,
  type DeathSaves,
  type GridType,
  type HexOrientation,
  type LightingLevel,
  type MortalityPolicy,
  type MortalityState,
  type MortalityTransition,
  type ScenePortal,
  type SquareDiagonalRule,
  type VisionSense,
} from "@engine";

export type VttTool =
  | "select"
  | "pan"
  | "paint"
  | "erase"
  | "fog_reveal"
  | "fog_hide"
  | "portal"
  | "aoe"
  | "measure"
  | "ping";

export interface MapTokenState {
  id: string;
  sceneId: string;
  name: string;
  entityType: "character" | "npc" | "monster";
  coord: CellCoord;
  sizeCells: number;
  color: string;
  avatarUrl?: string;
  currentHp: number;
  maxHp: number;
  baseAc: number;
  speedFeet: number;
  senses: VisionSense[];
  knownLanguages: string[];
  activeEffectIds: string[];
  mortalityState: MortalityState;
  deathSaves: DeathSaves;
  concentratingOn: string | null;
  lightRadiusFeet?: number;
  isHostile: boolean;
  reachFeet: number;
}

export interface SceneSnapshot {
  tiles: Record<string, string>;
  revealedKeys: string[];
}

export interface TokenRewardConfig {
  xpReward: number;
  lootCopper: number;
  lootItemIds: string[];
}

export interface SceneState {
  id: string;
  name: string;
  gridType: GridType;
  hexOrientation: HexOrientation;
  squareDiagonalRule: SquareDiagonalRule;
  cols: number;
  rows: number;
  cellSizePx: number;
  hasFog: boolean;
  lighting: LightingLevel;
  weatherId: string;
  tiles: Record<string, string>;
  revealedKeys: string[];
  portals: ScenePortal[];
  tokenRewards?: Record<string, TokenRewardConfig>;
}

export interface PendingPortalPrompt {
  portal: ScenePortal;
  sourceSceneId: string;
  tokenId: string;
  tokenName: string;
  tileKind?: "portal" | "stairs_up" | "stairs_down";
}

export interface UnlinkedStairsPrompt {
  coord: CellCoord;
  tileId: "floor_stairs_up" | "floor_stairs_down";
  sceneId: string;
}

export type PingKind = "normal" | "enemy" | "ally";

export interface PingMarker {
  id: string;
  coord: CellCoord;
  label: string;
  senderName: string;
  kind: PingKind;
  targetTokenId?: string;
  targetName?: string;
  targetEntityType?: "character" | "npc" | "monster";
  targetHp?: number;
  targetMaxHp?: number;
  targetAc?: number;
  targetAvatarUrl?: string;
  targetEffects?: string[];
  createdAt: number;
}

export interface CombatFxEvent {
  id: string;
  kind: "slash" | "projectile" | "spell" | "heal" | "floating_text";
  fromCoord?: CellCoord;
  toCoord: CellCoord;
  color: string;
  text?: string;
  createdAt: number;
}

const MAX_HISTORY = 40;

function hexKey(col: number, row: number): string {
  return cellKey(offsetToAxial(col, row, "pointy"));
}

function buildInitialScenes(): SceneState[] {
  const tavernTiles: Record<string, string> = {};
  for (let col = 0; col < 16; col++) {
    for (let row = 0; row < 12; row++) {
      const isEdge = col === 0 || row === 0 || col === 15 || row === 11;
      tavernTiles[hexKey(col, row)] = isEdge ? "wall_stone" : "floor_wood";
    }
  }
  tavernTiles[hexKey(8, 11)] = "door_wood_closed";
  tavernTiles[hexKey(4, 3)] = "cover_table";
  tavernTiles[hexKey(5, 3)] = "cover_table";
  tavernTiles[hexKey(10, 4)] = "cover_pillar";
  tavernTiles[hexKey(12, 2)] = "hazard_fire";
  tavernTiles[hexKey(7, 7)] = "difficult_rubble";
  tavernTiles[hexKey(8, 7)] = "difficult_rubble";
  tavernTiles[hexKey(3, 6)] = "cover_table";

  const forestTiles: Record<string, string> = {};
  for (let col = 0; col < 22; col++) {
    for (let row = 0; row < 16; row++) {
      const isEdge = col <= 1 || col >= 20 || row === 0 || row === 15;
      forestTiles[hexKey(col, row)] = isEdge ? "wall_trees" : "floor_grass";
    }
  }
  for (let r = 2; r < 14; r++) {
    forestTiles[hexKey(10, r)] = "difficult_mud";
  }
  forestTiles[hexKey(6, 5)] = "wall_trees";
  forestTiles[hexKey(6, 6)] = "wall_trees";
  forestTiles[hexKey(14, 7)] = "cover_bush";
  forestTiles[hexKey(15, 7)] = "cover_bush";
  forestTiles[hexKey(11, 8)] = "hazard_pit_hidden";
  forestTiles[hexKey(13, 11)] = "water_shallow";
  forestTiles[hexKey(14, 11)] = "water_shallow";

  return [
    {
      id: "scene-tavern",
      name: "Taberna del Jabalí Tuerto",
      gridType: "hex",
      hexOrientation: "pointy",
      squareDiagonalRule: "5e_standard",
      cols: 16,
      rows: 12,
      cellSizePx: 40,
      hasFog: false,
      lighting: "bright",
      weatherId: "despejado",
      tiles: tavernTiles,
      revealedKeys: [],
      portals: [],
    },
    {
      id: "scene-forest",
      name: "Sendero de los Susurros",
      gridType: "hex",
      hexOrientation: "pointy",
      squareDiagonalRule: "5e_standard",
      cols: 22,
      rows: 16,
      cellSizePx: 38,
      hasFog: true,
      lighting: "darkness",
      weatherId: "niebla_densa",
      tiles: forestTiles,
      revealedKeys: [hexKey(9, 13), hexKey(10, 13), hexKey(11, 13)],
      portals: [],
    },
  ];
}

function buildInitialTokens(): MapTokenState[] {
  return [
    {
      id: "tok-elara",
      sceneId: "scene-tavern",
      name: "Elara",
      entityType: "character",
      coord: offsetToAxial(6, 8, "pointy"),
      sizeCells: 1,
      color: "#38bdf8",
      currentHp: 22,
      maxHp: 24,
      baseAc: 15,
      speedFeet: 30,
      senses: [{ type: "normal", rangeFeet: 120 }],
      knownLanguages: ["Común", "Élfico", "Silvano"],
      activeEffectIds: ["vision_en_la_oscuridad_60"],
      mortalityState: "alive",
      deathSaves: { ...INITIAL_DEATH_SAVES },
      concentratingOn: "Marca del cazador",
      isHostile: false,
      reachFeet: 5,
    },
    {
      id: "tok-borin",
      sceneId: "scene-tavern",
      name: "Borin",
      entityType: "character",
      coord: offsetToAxial(9, 8, "pointy"),
      sizeCells: 1,
      color: "#f59e0b",
      currentHp: 28,
      maxHp: 30,
      baseAc: 17,
      speedFeet: 30,
      senses: [{ type: "normal", rangeFeet: 120 }],
      knownLanguages: ["Común", "Enano"],
      activeEffectIds: [],
      mortalityState: "alive",
      deathSaves: { ...INITIAL_DEATH_SAVES },
      concentratingOn: null,
      isHostile: false,
      reachFeet: 5,
    },
    {
      id: "tok-grom",
      sceneId: "scene-tavern",
      name: "Grom",
      entityType: "npc",
      coord: offsetToAxial(4, 2, "pointy"),
      sizeCells: 1,
      color: "#10b981",
      currentHp: 20,
      maxHp: 20,
      baseAc: 12,
      speedFeet: 25,
      senses: [{ type: "normal", rangeFeet: 120 }],
      knownLanguages: ["Común", "Enano"],
      activeEffectIds: ["vision_en_la_oscuridad_60"],
      mortalityState: "alive",
      deathSaves: { ...INITIAL_DEATH_SAVES },
      concentratingOn: null,
      isHostile: false,
      reachFeet: 5,
    },
    {
      id: "tok-goblin-t",
      sceneId: "scene-tavern",
      name: "Goblin",
      entityType: "monster",
      coord: offsetToAxial(11, 6, "pointy"),
      sizeCells: 1,
      color: "#ef4444",
      currentHp: 7,
      maxHp: 7,
      baseAc: 15,
      speedFeet: 30,
      senses: [{ type: "normal", rangeFeet: 60 }],
      knownLanguages: ["Común", "Trasgo"],
      activeEffectIds: ["vision_en_la_oscuridad_60"],
      mortalityState: "alive",
      deathSaves: { ...INITIAL_DEATH_SAVES },
      concentratingOn: null,
      isHostile: true,
      reachFeet: 5,
    },
    {
      id: "tok-elara-f",
      sceneId: "scene-forest",
      name: "Elara",
      entityType: "character",
      coord: offsetToAxial(10, 13, "pointy"),
      sizeCells: 1,
      color: "#38bdf8",
      currentHp: 24,
      maxHp: 24,
      baseAc: 15,
      speedFeet: 30,
      senses: [{ type: "normal", rangeFeet: 120 }],
      knownLanguages: ["Común", "Élfico", "Silvano"],
      activeEffectIds: ["vision_en_la_oscuridad_60"],
      mortalityState: "alive",
      deathSaves: { ...INITIAL_DEATH_SAVES },
      concentratingOn: null,
      isHostile: false,
      reachFeet: 5,
    },
    {
      id: "tok-goblin-f",
      sceneId: "scene-forest",
      name: "Emboscador",
      entityType: "monster",
      coord: offsetToAxial(14, 7, "pointy"),
      sizeCells: 1,
      color: "#ef4444",
      currentHp: 7,
      maxHp: 7,
      baseAc: 15,
      speedFeet: 30,
      senses: [{ type: "normal", rangeFeet: 60 }],
      knownLanguages: ["Común", "Trasgo"],
      activeEffectIds: ["vision_en_la_oscuridad_60"],
      mortalityState: "alive",
      deathSaves: { ...INITIAL_DEATH_SAVES },
      concentratingOn: null,
      isHostile: true,
      reachFeet: 5,
    },
  ];
}

function snapshotOf(scene: SceneState): SceneSnapshot {
  return {
    tiles: { ...scene.tiles },
    revealedKeys: [...scene.revealedKeys],
  };
}

export interface MapStoreState {
  activeCampaignId: string | null;
  scenes: SceneState[];
  activeSceneId: string;
  tokens: MapTokenState[];
  selectedTokenId: string | null;
  targetTokenId: string | null;
  activeTool: VttTool;
  selectedTerrainId: string;
  brushRadius: 0 | 1;
  aoeShape: AoeShape;
  aoeSizeFeet: number;
  isDmMode: boolean;
  mortalityPolicy: MortalityPolicy;
  perspectiveTokenId: string | null;
  performanceMode: boolean;
  showCoordinates: boolean;
  pings: PingMarker[];
  combatFx: CombatFxEvent[];
  portalDraftCoord: CellCoord | null;
  pendingPortalPrompt: PendingPortalPrompt | null;
  unlinkedStairsPrompt: UnlinkedStairsPrompt | null;
  undoStacks: Record<string, SceneSnapshot[]>;
  redoStacks: Record<string, SceneSnapshot[]>;

  setActiveScene: (sceneId: string) => void;
  createScene: (input: {
    name: string;
    gridType: GridType;
    cols: number;
    rows: number;
  }) => void;
  updateActiveScene: (
    patch: Partial<
      Pick<
        SceneState,
        | "gridType"
        | "hexOrientation"
        | "squareDiagonalRule"
        | "hasFog"
        | "lighting"
        | "weatherId"
        | "name"
        | "cols"
        | "rows"
        | "portals"
      >
    >
  ) => void;
  resizeActiveScene: (cols: number, rows: number) => SceneState | null;
  upsertPortal: (sceneId: string, portal: ScenePortal) => void;
  removePortal: (sceneId: string, portalId: string) => void;
  setPortalDraftCoord: (coord: CellCoord | null) => void;
  setPendingPortalPrompt: (prompt: PendingPortalPrompt | null) => void;
  setUnlinkedStairsPrompt: (prompt: UnlinkedStairsPrompt | null) => void;
  pushHistorySnapshot: () => void;
  applyTerrainStroke: (keys: string[], terrainId: string | null) => void;
  applyFogStroke: (keys: string[], mode: "reveal" | "hide") => void;
  undo: () => void;
  redo: () => void;
  selectToken: (tokenId: string | null) => void;
  setTargetToken: (tokenId: string | null) => void;
  moveToken: (tokenId: string, coord: CellCoord) => void;
  removeToken: (tokenId: string) => void;
  updateTokenMeta: (
    tokenId: string,
    patch: Partial<
      Pick<
        MapTokenState,
        | "name"
        | "avatarUrl"
        | "maxHp"
        | "currentHp"
        | "baseAc"
        | "sceneId"
        | "coord"
        | "entityType"
        | "color"
        | "isHostile"
        | "speedFeet"
        | "mortalityState"
      >
    >
  ) => void;
  adjustTokenHp: (tokenId: string, delta: number) => void;
  applyTokenMortalityResult: (tokenId: string, transition: MortalityTransition) => void;
  rollTokenDeathSave: (
    tokenId: string
  ) => { naturalRoll: number; transition: MortalityTransition } | null;
  stabilizeToken: (tokenId: string) => void;
  setTokenConcentration: (tokenId: string, spellName: string | null) => void;
  setTokenLight: (tokenId: string, lightRadiusFeet: number) => void;
  setMortalityPolicy: (policy: MortalityPolicy) => void;
  toggleTokenEffect: (tokenId: string, effectId: string) => void;
  setTool: (tool: VttTool) => void;
  setSelectedTerrain: (terrainId: string) => void;
  setBrushRadius: (radius: 0 | 1) => void;
  setAoeShape: (shape: AoeShape) => void;
  setAoeSizeFeet: (feet: number) => void;
  setIsDmMode: (isDm: boolean) => void;
  setPerspectiveTokenId: (tokenId: string | null) => void;
  setPerformanceMode: (enabled: boolean) => void;
  setShowCoordinates: (show: boolean) => void;
  addPing: (
    coordOrInput: CellCoord | Omit<PingMarker, "id" | "createdAt">,
    label?: string
  ) => void;
  addCombatFx: (fx: Omit<CombatFxEvent, "id" | "createdAt">) => void;
  pruneExpiredPings: (now?: number) => void;
  clearCampaignState: () => void;
  hydrateCampaignMap: (payload: {
    campaignId: string;
    isDm: boolean;
    scenes: SceneState[];
    activeSceneId: string;
    tokens: MapTokenState[];
  }) => void;
  upsertRemoteScene: (scene: SceneState) => void;
  upsertRemoteToken: (token: MapTokenState) => void;
  removeRemoteToken: (tokenId: string) => void;
  removeTokens: (tokenIds: readonly string[]) => void;
  setTokenReward: (sceneId: string, tokenId: string, reward: TokenRewardConfig | null) => void;
  resetDemoState: () => void;
}

export const useMapStore = create<MapStoreState>((set, get) => ({
  activeCampaignId: null,
  scenes: [],
  activeSceneId: "",
  tokens: [],
  selectedTokenId: null,
  targetTokenId: null,
  activeTool: "select",
  selectedTerrainId: "wall_stone",
  brushRadius: 0,
  aoeShape: "sphere",
  aoeSizeFeet: 15,
  isDmMode: false,
  mortalityPolicy: "standard",
  perspectiveTokenId: null,
  performanceMode: true,
  showCoordinates: false,
  pings: [],
  combatFx: [],
  portalDraftCoord: null,
  pendingPortalPrompt: null,
  unlinkedStairsPrompt: null,
  undoStacks: {},
  redoStacks: {},

  setActiveScene: (sceneId) =>
    set((state) => {
      const sceneTokens = state.tokens.filter((t) => t.sceneId === sceneId);
      const firstHero = sceneTokens.find((t) => !t.isHostile) ?? sceneTokens[0];
      const firstHostile = sceneTokens.find((t) => t.isHostile);
      return {
        activeSceneId: sceneId,
        selectedTokenId: firstHero?.id ?? null,
        targetTokenId: firstHostile?.id ?? null,
        perspectiveTokenId: null,
      };
    }),

  createScene: ({ name, gridType, cols, rows }) =>
    set((state) => {
      const id = `scene-${Date.now().toString(36)}`;
      const tiles: Record<string, string> = {};
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const coord =
            gridType === "hex" ? offsetToAxial(c, r, "pointy") : { q: c, r };
          tiles[cellKey(coord)] = "floor_stone";
        }
      }
      const nextScene: SceneState = {
        id,
        name: name.trim() || "Nueva Escena",
        gridType,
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
      return {
        scenes: [...state.scenes, nextScene],
        activeSceneId: id,
        selectedTokenId: null,
        targetTokenId: null,
        perspectiveTokenId: null,
      };
    }),

  updateActiveScene: (patch) =>
    set((state) => ({
      scenes: state.scenes.map((scene) =>
        scene.id === state.activeSceneId ? { ...scene, ...patch } : scene
      ),
    })),

  resizeActiveScene: (rawCols, rawRows) => {
    const cols = Math.max(6, Math.min(40, Math.round(rawCols)));
    const rows = Math.max(6, Math.min(32, Math.round(rawRows)));
    const state = get();
    const active = state.scenes.find((s) => s.id === state.activeSceneId);
    if (!active) return null;

    const validKeys = new Set<string>();
    const nextTiles: Record<string, string> = {};
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const coord =
          active.gridType === "hex"
            ? offsetToAxial(c, r, active.hexOrientation)
            : { q: c, r };
        const key = cellKey(coord);
        validKeys.add(key);
        nextTiles[key] = active.tiles[key] ?? "floor_stone";
      }
    }
    const nextRevealed = active.revealedKeys.filter((k) => validKeys.has(k));
    const nextPortals = (active.portals ?? []).filter((p) =>
      validKeys.has(cellKey(p.coord))
    );
    const updated: SceneState = {
      ...active,
      cols,
      rows,
      tiles: nextTiles,
      revealedKeys: nextRevealed,
      portals: nextPortals,
    };
    set((prev) => ({
      scenes: prev.scenes.map((s) => (s.id === active.id ? updated : s)),
    }));
    return updated;
  },

  upsertPortal: (sceneId, portal) =>
    set((state) => ({
      scenes: state.scenes.map((scene) => {
        if (scene.id !== sceneId) return scene;
        const current = scene.portals ?? [];
        const exists = current.some((p) => p.id === portal.id);
        return {
          ...scene,
          portals: exists
            ? current.map((p) => (p.id === portal.id ? portal : p))
            : [...current, portal],
        };
      }),
    })),

  removePortal: (sceneId, portalId) =>
    set((state) => ({
      scenes: state.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              portals: (scene.portals ?? []).filter((p) => p.id !== portalId),
            }
          : scene
      ),
    })),

  setPortalDraftCoord: (portalDraftCoord) => set({ portalDraftCoord }),
  setPendingPortalPrompt: (pendingPortalPrompt) => set({ pendingPortalPrompt }),
  setUnlinkedStairsPrompt: (unlinkedStairsPrompt) => set({ unlinkedStairsPrompt }),

  pushHistorySnapshot: () =>
    set((state) => {
      const active = state.scenes.find((s) => s.id === state.activeSceneId);
      if (!active) return state;
      const stack = state.undoStacks[active.id] ?? [];
      const nextUndo = [...stack, snapshotOf(active)].slice(-MAX_HISTORY);
      return {
        undoStacks: { ...state.undoStacks, [active.id]: nextUndo },
        redoStacks: { ...state.redoStacks, [active.id]: [] },
      };
    }),

  applyTerrainStroke: (keys, terrainId) =>
    set((state) => {
      if (keys.length === 0) return state;
      return {
        scenes: state.scenes.map((scene) => {
          if (scene.id !== state.activeSceneId) return scene;
          const nextTiles = { ...scene.tiles };
          for (const k of keys) {
            if (terrainId === null) delete nextTiles[k];
            else nextTiles[k] = terrainId;
          }
          return { ...scene, tiles: nextTiles };
        }),
      };
    }),

  applyFogStroke: (keys, mode) =>
    set((state) => {
      if (keys.length === 0) return state;
      return {
        scenes: state.scenes.map((scene) => {
          if (scene.id !== state.activeSceneId) return scene;
          const setKeys = new Set(scene.revealedKeys);
          for (const k of keys) {
            if (mode === "reveal") setKeys.add(k);
            else setKeys.delete(k);
          }
          return { ...scene, revealedKeys: Array.from(setKeys) };
        }),
      };
    }),

  undo: () =>
    set((state) => {
      const active = state.scenes.find((s) => s.id === state.activeSceneId);
      if (!active) return state;
      const undoStack = [...(state.undoStacks[active.id] ?? [])];
      const prev = undoStack.pop();
      if (!prev) return state;
      const redoStack = [
        ...(state.redoStacks[active.id] ?? []),
        snapshotOf(active),
      ].slice(-MAX_HISTORY);
      return {
        scenes: state.scenes.map((s) =>
          s.id === active.id
            ? { ...s, tiles: prev.tiles, revealedKeys: prev.revealedKeys }
            : s
        ),
        undoStacks: { ...state.undoStacks, [active.id]: undoStack },
        redoStacks: { ...state.redoStacks, [active.id]: redoStack },
      };
    }),

  redo: () =>
    set((state) => {
      const active = state.scenes.find((s) => s.id === state.activeSceneId);
      if (!active) return state;
      const redoStack = [...(state.redoStacks[active.id] ?? [])];
      const next = redoStack.pop();
      if (!next) return state;
      const undoStack = [
        ...(state.undoStacks[active.id] ?? []),
        snapshotOf(active),
      ].slice(-MAX_HISTORY);
      return {
        scenes: state.scenes.map((s) =>
          s.id === active.id
            ? { ...s, tiles: next.tiles, revealedKeys: next.revealedKeys }
            : s
        ),
        undoStacks: { ...state.undoStacks, [active.id]: undoStack },
        redoStacks: { ...state.redoStacks, [active.id]: redoStack },
      };
    }),

  selectToken: (tokenId) => set({ selectedTokenId: tokenId }),
  setTargetToken: (targetTokenId) => set({ targetTokenId }),

  moveToken: (tokenId, coord) =>
    set((state) => ({
      tokens: state.tokens.map((t) =>
        t.id === tokenId ? { ...t, coord: { q: coord.q, r: coord.r } } : t
      ),
    })),

  removeToken: (tokenId) =>
    set((state) => ({
      tokens: state.tokens.filter((t) => t.id !== tokenId),
      selectedTokenId: state.selectedTokenId === tokenId ? null : state.selectedTokenId,
      targetTokenId: state.targetTokenId === tokenId ? null : state.targetTokenId,
    })),

  updateTokenMeta: (tokenId, patch) =>
    set((state) => ({
      tokens: state.tokens.map((t) => (t.id === tokenId ? { ...t, ...patch } : t)),
    })),

  adjustTokenHp: (tokenId, delta) =>
    set((state) => ({
      tokens: state.tokens.map((t) => {
        if (t.id !== tokenId) return t;
        if (delta < 0) {
          const transition = applyDamageToMortality({
            currentHp: t.currentHp,
            maxHp: t.maxHp,
            currentState: t.mortalityState,
            deathSaves: t.deathSaves,
            damage: Math.abs(delta),
            instantDeathAtZeroHp: t.entityType === "monster",
            policy: state.mortalityPolicy,
          });
          return {
            ...t,
            currentHp: transition.currentHp,
            mortalityState: transition.state,
            deathSaves: transition.deathSaves,
            concentratingOn:
              transition.state === "alive" ? t.concentratingOn : null,
          };
        }
        if (t.mortalityState === "permadead") return t;
        const nextHp = Math.min(t.maxHp, t.currentHp + Math.max(0, delta));
        return {
          ...t,
          currentHp: nextHp,
          mortalityState: nextHp > 0 ? "alive" : t.mortalityState,
          deathSaves: nextHp > 0 ? { ...INITIAL_DEATH_SAVES } : t.deathSaves,
        };
      }),
    })),

  applyTokenMortalityResult: (tokenId, transition) =>
    set((state) => ({
      tokens: state.tokens.map((t) =>
        t.id === tokenId
          ? {
              ...t,
              currentHp: transition.currentHp,
              mortalityState: transition.state,
              deathSaves: transition.deathSaves,
              concentratingOn:
                transition.state === "alive" ? t.concentratingOn : null,
            }
          : t
      ),
    })),

  rollTokenDeathSave: (tokenId) => {
    const state = get();
    const token = state.tokens.find((t) => t.id === tokenId);
    if (!token) return null;
    const roll = rollD20();
    const transition = applyDeathSaveRoll({
      currentState: token.mortalityState,
      deathSaves: token.deathSaves,
      naturalRoll: roll.natural,
      policy: state.mortalityPolicy,
    });
    state.applyTokenMortalityResult(tokenId, transition);
    return { naturalRoll: roll.natural, transition };
  },

  stabilizeToken: (tokenId) =>
    set((state) => ({
      tokens: state.tokens.map((t) => {
        if (t.id !== tokenId) return t;
        const res = stabilizeCharacter(t.mortalityState);
        return {
          ...t,
          mortalityState: res.state,
          deathSaves: res.deathSaves,
        };
      }),
    })),

  setTokenConcentration: (tokenId, spellName) =>
    set((state) => ({
      tokens: state.tokens.map((t) =>
        t.id === tokenId ? { ...t, concentratingOn: spellName } : t
      ),
    })),

  setTokenLight: (tokenId, lightRadiusFeet) =>
    set((state) => ({
      tokens: state.tokens.map((t) =>
        t.id === tokenId
          ? { ...t, lightRadiusFeet: Math.max(0, Math.min(120, Math.round(lightRadiusFeet))) }
          : t
      ),
    })),

  setMortalityPolicy: (mortalityPolicy) => set({ mortalityPolicy }),

  toggleTokenEffect: (tokenId, effectId) =>
    set((state) => ({
      tokens: state.tokens.map((t) => {
        if (t.id !== tokenId) return t;
        const exists = t.activeEffectIds.includes(effectId);
        return {
          ...t,
          activeEffectIds: exists
            ? t.activeEffectIds.filter((id) => id !== effectId)
            : [...t.activeEffectIds, effectId],
        };
      }),
    })),

  setTool: (activeTool) => set({ activeTool }),
  setSelectedTerrain: (selectedTerrainId) => set({ selectedTerrainId }),
  setBrushRadius: (brushRadius) => set({ brushRadius }),
  setAoeShape: (aoeShape) => set({ aoeShape }),
  setAoeSizeFeet: (aoeSizeFeet) => set({ aoeSizeFeet }),
  setIsDmMode: (isDmMode) => set({ isDmMode, perspectiveTokenId: null }),
  setPerspectiveTokenId: (perspectiveTokenId) => set({ perspectiveTokenId }),
  setPerformanceMode: (performanceMode) => set({ performanceMode }),
  setShowCoordinates: (showCoordinates) => set({ showCoordinates }),

  addPing: (coordOrInput, label) =>
    set((state) => {
      const entry: PingMarker =
        "coord" in coordOrInput
          ? {
              ...coordOrInput,
              id: `ping-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              createdAt: Date.now(),
            }
          : {
              id: `ping-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              coord: coordOrInput,
              label: label ?? "Ping",
              senderName: label ?? "Aventurero",
              kind: "normal",
              createdAt: Date.now(),
            };
      return { pings: [...state.pings, entry].slice(-6) };
    }),

  addCombatFx: (fx) =>
    set((state) => ({
      combatFx: [
        ...state.combatFx,
        {
          ...fx,
          id: `fx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: Date.now(),
        },
      ].slice(-18),
    })),

  pruneExpiredPings: (now = Date.now()) =>
    set((state) => {
      const nextPings = state.pings.filter((p) => now - p.createdAt < 4200);
      const nextFx = state.combatFx.filter((f) => now - f.createdAt < 1200);
      if (nextPings.length === state.pings.length && nextFx.length === state.combatFx.length) {
        return state;
      }
      return { pings: nextPings, combatFx: nextFx };
    }),

  clearCampaignState: () =>
    set({
      activeCampaignId: null,
      scenes: [],
      activeSceneId: "",
      tokens: [],
      selectedTokenId: null,
      targetTokenId: null,
      perspectiveTokenId: null,
      isDmMode: false,
      activeTool: "select",
      undoStacks: {},
      redoStacks: {},
      pings: [],
    }),

  hydrateCampaignMap: ({ campaignId, isDm, scenes, activeSceneId, tokens }) =>
    set({
      activeCampaignId: campaignId,
      isDmMode: isDm,
      scenes,
      activeSceneId: activeSceneId || scenes[0]?.id || "",
      tokens,
      selectedTokenId:
        tokens.find((t) => t.sceneId === (activeSceneId || scenes[0]?.id) && !t.isHostile)?.id ??
        tokens.find((t) => t.sceneId === (activeSceneId || scenes[0]?.id))?.id ??
        null,
      targetTokenId:
        tokens.find((t) => t.sceneId === (activeSceneId || scenes[0]?.id) && t.isHostile)?.id ??
        null,
      perspectiveTokenId: null,
      undoStacks: {},
      redoStacks: {},
      pings: [],
    }),

  upsertRemoteScene: (scene) =>
    set((state) => {
      const exists = state.scenes.some((s) => s.id === scene.id);
      return {
        scenes: exists
          ? state.scenes.map((s) => (s.id === scene.id ? scene : s))
          : [...state.scenes, scene],
      };
    }),

  upsertRemoteToken: (token) =>
    set((state) => {
      const exists = state.tokens.some((t) => t.id === token.id);
      return {
        tokens: exists
          ? state.tokens.map((t) => (t.id === token.id ? token : t))
          : [...state.tokens, token],
      };
    }),

  removeRemoteToken: (tokenId) =>
    set((state) => ({
      tokens: state.tokens.filter((t) => t.id !== tokenId),
      selectedTokenId: state.selectedTokenId === tokenId ? null : state.selectedTokenId,
      targetTokenId: state.targetTokenId === tokenId ? null : state.targetTokenId,
    })),

  removeTokens: (tokenIds) =>
    set((state) => {
      if (tokenIds.length === 0) return state;
      const drop = new Set(tokenIds);
      return {
        tokens: state.tokens.filter((t) => !drop.has(t.id)),
        selectedTokenId:
          state.selectedTokenId && drop.has(state.selectedTokenId) ? null : state.selectedTokenId,
        targetTokenId:
          state.targetTokenId && drop.has(state.targetTokenId) ? null : state.targetTokenId,
        scenes: state.scenes.map((sc) => {
          if (!sc.tokenRewards) return sc;
          let changed = false;
          const nextRewards = { ...sc.tokenRewards };
          for (const id of drop) {
            if (id in nextRewards) {
              delete nextRewards[id];
              changed = true;
            }
          }
          return changed ? { ...sc, tokenRewards: nextRewards } : sc;
        }),
      };
    }),

  setTokenReward: (sceneId, tokenId, reward) =>
    set((state) => ({
      scenes: state.scenes.map((sc) => {
        if (sc.id !== sceneId) return sc;
        const nextRewards = { ...(sc.tokenRewards ?? {}) };
        if (reward === null) delete nextRewards[tokenId];
        else nextRewards[tokenId] = reward;
        return { ...sc, tokenRewards: nextRewards };
      }),
    })),

  resetDemoState: () =>
    set({
      activeCampaignId: "demo-camp",
      scenes: buildInitialScenes(),
      activeSceneId: "scene-tavern",
      tokens: buildInitialTokens(),
      selectedTokenId: "tok-elara",
      targetTokenId: "tok-goblin-t",
      isDmMode: true,
      activeTool: "select",
      undoStacks: {},
      redoStacks: {},
      pings: [],
    }),
}));
