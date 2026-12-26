import { create } from "zustand";
import {
  consumeTurnMovement,
  consumeTurnResource,
  createTurnEconomy,
  deriveMonsterGroupKey,
  finalizeInitiativeOrder,
  getAbilityModifier,
  performDash,
  performDisengage,
  performDodge,
  rollD20,
  rollInitiativeForMonsters,
  rollInitiativeForParticipant,
  type AoeShape,
  type CellCoord,
  type CharacterSheet,
  type CombatPhase,
  type DynamicHotbarSlot,
  type InitiativeParticipant,
  type TurnEconomy,
  type TurnResource,
} from "@engine";
import type { MapTokenState } from "./mapStore";

export interface SpottedEnemyAlert {
  spotterName: string;
  enemyName: string;
  enemyTokenId: string;
}

export type RollMode = "auto" | "manual";

export interface ArmedActionState {
  actorTokenId: string;
  slot: DynamicHotbarSlot;
}

export interface PendingCombatRoll {
  id: string;
  actorTokenId: string;
  actorName: string;
  targetTokenId: string;
  targetName: string;
  slot: DynamicHotbarSlot;
  distanceFeet: number;
  coverBonusAc: 0 | 2 | 5;
  isLongRange: boolean;
}

export interface PendingAoeCast {
  origin: CellCoord;
  target: CellCoord;
  shape: AoeShape;
  sizeFeet: number;
  cells: CellCoord[];
}

const ROLL_MODE_STORAGE_KEY = "duckgeon_v2_roll_mode";

function readSavedRollMode(): RollMode {
  if (typeof window === "undefined") return "auto";
  try {
    return window.localStorage.getItem(ROLL_MODE_STORAGE_KEY) === "manual"
      ? "manual"
      : "auto";
  } catch {
    return "auto";
  }
}

export type ChatChannel = "general" | "combat" | "language" | "whisper";

export interface HudMessage {
  id: string;
  sender: string;
  channel: ChatChannel;
  rawText: string;
  language?: string;
  createdAt: string;
  serverProjected?: {
    understands: boolean;
    knowsScript: boolean;
  };
}

export interface InitiativeEntry {
  tokenId: string;
  name: string;
  initiative: number;
  isHostile: boolean;
}

export interface HotbarSlot {
  slot: number;
  label: string;
  shortTag: string;
  kind: "attack" | "aoe" | "heal" | "roll" | "tool" | "effect";
  color: string;
  attackBonus?: number;
  damageFormula?: string;
  aoeShape?: AoeShape;
  aoeSizeFeet?: number;
  healFormula?: string;
  tool?: "measure" | "ping";
  effectId?: string;
}

export interface QuestObjective {
  id: string;
  text: string;
  done: boolean;
}

export interface QuestEntry {
  id: string;
  title: string;
  category: "principal" | "secundaria";
  objectives: QuestObjective[];
}

const DEFAULT_HOTBAR: readonly HotbarSlot[] = [
  { slot: 1, label: "Espada larga (+5)", shortTag: "Esp", kind: "attack", color: "#f59e0b", attackBonus: 5, damageFormula: "1d8+3" },
  { slot: 2, label: "Arco corto (+5)", shortTag: "Arc", kind: "attack", color: "#38bdf8", attackBonus: 5, damageFormula: "1d6+3" },
  { slot: 3, label: "Esfera ígnea (15 ft)", shortTag: "Esf", kind: "aoe", color: "#f97316", aoeShape: "sphere", aoeSizeFeet: 15 },
  { slot: 4, label: "Cono gélido (15 ft)", shortTag: "Con", kind: "aoe", color: "#22d3ee", aoeShape: "cone", aoeSizeFeet: 15 },
  { slot: 5, label: "Poción curación (2d4+2)", shortTag: "Poc", kind: "heal", color: "#22c55e", healFormula: "2d4+2" },
  { slot: 6, label: "Tirada 1d20", shortTag: "d20", kind: "roll", color: "#a855f7" },
  { slot: 7, label: "Regla de distancia", shortTag: "Reg", kind: "tool", color: "#eab308", tool: "measure" },
  { slot: 8, label: "Ping táctico", shortTag: "Png", kind: "tool", color: "#facc15", tool: "ping" },
  { slot: 9, label: "Alternar Vista del Diablo", shortTag: "Vis", kind: "effect", color: "#c084fc", effectId: "vista_del_diablo" },
];

function createInitialMessages(): HudMessage[] {
  const now = new Date().toISOString();
  return [
    {
      id: "msg-welcome",
      sender: "Sistema",
      channel: "general",
      rawText: "HUD modular WoW/MMO listo. Usa el candado para arrastrar o redimensionar widgets.",
      createdAt: now,
    },
    {
      id: "msg-dwarf",
      sender: "Grom",
      channel: "language",
      language: "Enano",
      rawText: "La entrada secreta está tras la chimenea del Jabalí Tuerto.",
      createdAt: now,
    },
    {
      id: "msg-draconic",
      sender: "Inscripción",
      channel: "language",
      language: "Dracónico",
      rawText: "Solo el heredero del Sol Naciente abrirá el sello.",
      createdAt: now,
    },
  ];
}

function createInitialQuests(): QuestEntry[] {
  return [
    {
      id: "q-relic",
      title: "El Relicario del Sol Naciente",
      category: "principal",
      objectives: [
        { id: "o-1", text: "Hablar con Grom en la taberna", done: true },
        { id: "o-2", text: "Cruzar el Sendero de los Susurros", done: false },
        { id: "o-3", text: "Recuperar el relicario en el Sanctum", done: false },
      ],
    },
    {
      id: "q-runes",
      title: "Pista en lengua antigua",
      category: "secundaria",
      objectives: [
        { id: "o-4", text: "Traducir las runas Dracónicas", done: false },
      ],
    },
  ];
}

export interface SessionHudStoreState {
  messages: HudMessage[];
  inCombat: boolean;
  combatPhase: CombatPhase;
  round: number;
  activeTurnIndex: number;
  initiativeOrder: InitiativeEntry[];
  initiativeParticipants: InitiativeParticipant[];
  groupMonstersInitiative: boolean;
  autoCombatOnSight: boolean;
  spottedAlert: SpottedEnemyAlert | null;
  turnEconomy: TurnEconomy | null;
  movementPaused: boolean;
  showEnemyAc: boolean;
  allowAutoLevelUp: boolean;
  rewardsModalOpen: boolean;
  armedAction: ArmedActionState | null;
  pendingRoll: PendingCombatRoll | null;
  pendingAoe: PendingAoeCast | null;
  rollMode: RollMode;
  hotbarSlots: readonly HotbarSlot[];
  quests: QuestEntry[];

  addMessage: (msg: Omit<HudMessage, "id" | "createdAt">) => void;
  startCombat: (tokens: readonly MapTokenState[]) => void;
  beginInitiativePhase: (
    tokens: readonly MapTokenState[],
    sheets: readonly CharacterSheet[],
    groupMonsters?: boolean
  ) => void;
  toggleInitiativeParticipant: (tokenId: string) => void;
  setGroupMonstersInitiative: (enabled: boolean) => void;
  setAutoCombatOnSight: (enabled: boolean) => void;
  setSpottedAlert: (alert: SpottedEnemyAlert | null) => void;
  submitParticipantInitiative: (tokenId: string, rollNatural: number, total: number) => void;
  rollAllMonsterInitiatives: () => void;
  commitInitiativeAndStartCombat: (tokens: readonly MapTokenState[]) => void;
  cancelInitiativePhase: () => void;
  nextTurn: (tokens?: readonly MapTokenState[]) => void;
  endCombat: () => void;
  spendTurnResource: (resource: TurnResource) => { ok: boolean; error?: string };
  spendTurnMovement: (feet: number) => { ok: boolean; error?: string };
  triggerDash: (speedFeet?: number) => { ok: boolean; error?: string };
  triggerDodge: () => { ok: boolean; error?: string };
  triggerDisengage: () => { ok: boolean; error?: string };
  setMovementPaused: (paused: boolean) => void;
  setShowEnemyAc: (show: boolean) => void;
  setAllowAutoLevelUp: (allow: boolean) => void;
  setRewardsModalOpen: (open: boolean) => void;
  setArmedAction: (action: ArmedActionState | null) => void;
  setPendingRoll: (roll: PendingCombatRoll | null) => void;
  setPendingAoe: (aoe: PendingAoeCast | null) => void;
  setRollMode: (mode: RollMode) => void;
  toggleQuestObjective: (questId: string, objectiveId: string) => void;
  setMessages: (messages: HudMessage[]) => void;
  upsertRemoteMessage: (msg: HudMessage) => void;
  hydrateCombatState: (payload: {
    inCombat: boolean;
    round: number;
    activeTurnIndex: number;
    initiativeOrder: InitiativeEntry[];
    turnEconomy: TurnEconomy | null;
    movementPaused?: boolean;
    showEnemyAc?: boolean;
    allowAutoLevelUp?: boolean;
    combatPhase?: CombatPhase;
    initiativeParticipants?: InitiativeParticipant[];
    groupMonstersInitiative?: boolean;
    autoCombatOnSight?: boolean;
  }) => void;
  clearSessionHud: () => void;
  resetSessionHud: () => void;
}

export const useSessionHudStore = create<SessionHudStoreState>((set, get) => ({
  messages: [],
  inCombat: false,
  combatPhase: "idle",
  round: 1,
  activeTurnIndex: 0,
  initiativeOrder: [],
  initiativeParticipants: [],
  groupMonstersInitiative: true,
  autoCombatOnSight: false,
  spottedAlert: null,
  turnEconomy: null,
  movementPaused: false,
  showEnemyAc: false,
  allowAutoLevelUp: true,
  rewardsModalOpen: false,
  armedAction: null,
  pendingRoll: null,
  pendingAoe: null,
  rollMode: readSavedRollMode(),
  hotbarSlots: DEFAULT_HOTBAR,
  quests: [],

  addMessage: (msg) =>
    set((state) => ({
      messages: [
        ...state.messages,
        {
          ...msg,
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toISOString(),
        },
      ].slice(-60),
    })),

  startCombat: (tokens) =>
    set(() => {
      const order: InitiativeEntry[] = tokens
        .map((t) => ({
          tokenId: t.id,
          name: t.name,
          initiative: rollD20({ modifier: t.isHostile ? 2 : 1 }).total,
          isHostile: t.isHostile,
        }))
        .sort((a, b) => b.initiative - a.initiative);
      const first = order[0];
      const firstToken = first ? tokens.find((t) => t.id === first.tokenId) : undefined;
      return {
        inCombat: order.length > 0,
        combatPhase: order.length > 0 ? "active" : "idle",
        round: 1,
        activeTurnIndex: 0,
        initiativeOrder: order,
        initiativeParticipants: [],
        spottedAlert: null,
        turnEconomy: first
          ? createTurnEconomy(first.tokenId, 1, firstToken?.speedFeet ?? 30)
          : null,
      };
    }),

  beginInitiativePhase: (tokens, sheets, groupMonsters) =>
    set((state) => {
      const participants: InitiativeParticipant[] = tokens
        .filter((t) => t.currentHp > 0 && t.mortalityState !== "permadead")
        .map((t) => {
          const sheet =
            t.entityType === "character"
              ? sheets.find((s) => s.id === t.id || `tok-${s.id}`.slice(0, 36) === t.id)
              : undefined;
          const dexMod = sheet ? getAbilityModifier(sheet.abilities.dex) : t.isHostile ? 1 : 0;
          return {
            tokenId: t.id,
            name: t.name,
            groupKey: t.entityType === "monster" ? deriveMonsterGroupKey(t.name) : undefined,
            isHostile: t.isHostile,
            entityType: t.entityType,
            dexMod,
            ownerUserId: sheet?.userId,
            included: t.entityType !== "npc",
          };
        });
      return {
        combatPhase: "rolling_initiative",
        inCombat: false,
        initiativeParticipants: participants,
        groupMonstersInitiative: groupMonsters ?? state.groupMonstersInitiative,
        spottedAlert: null,
        armedAction: null,
        pendingRoll: null,
      };
    }),

  toggleInitiativeParticipant: (tokenId) =>
    set((state) => ({
      initiativeParticipants: state.initiativeParticipants.map((p) =>
        p.tokenId === tokenId ? { ...p, included: !p.included } : p
      ),
    })),

  setGroupMonstersInitiative: (groupMonstersInitiative) => set({ groupMonstersInitiative }),
  setAutoCombatOnSight: (autoCombatOnSight) => set({ autoCombatOnSight }),
  setSpottedAlert: (spottedAlert) => set({ spottedAlert }),

  submitParticipantInitiative: (tokenId, rollNatural, total) =>
    set((state) => ({
      initiativeParticipants: state.initiativeParticipants.map((p) =>
        p.tokenId === tokenId ? { ...p, rollNatural, total } : p
      ),
    })),

  rollAllMonsterInitiatives: () =>
    set((state) => ({
      initiativeParticipants: rollInitiativeForMonsters(
        state.initiativeParticipants,
        state.groupMonstersInitiative
      ),
    })),

  commitInitiativeAndStartCombat: (tokens) =>
    set((state) => {
      const withMonsters = rollInitiativeForMonsters(
        state.initiativeParticipants,
        state.groupMonstersInitiative
      );
      const completed = withMonsters.map((p) => {
        if (!p.included || p.total !== undefined) return p;
        const r = rollInitiativeForParticipant(p);
        return { ...p, rollNatural: r.rollNatural, total: r.total };
      });
      const order = finalizeInitiativeOrder(completed);
      const first = order[0];
      const firstToken = first ? tokens.find((t) => t.id === first.tokenId) : undefined;
      return {
        inCombat: order.length > 0,
        combatPhase: order.length > 0 ? "active" : "idle",
        round: 1,
        activeTurnIndex: 0,
        initiativeOrder: order,
        initiativeParticipants: completed,
        spottedAlert: null,
        turnEconomy: first
          ? createTurnEconomy(first.tokenId, 1, firstToken?.speedFeet ?? 30)
          : null,
      };
    }),

  cancelInitiativePhase: () =>
    set({
      combatPhase: "idle",
      initiativeParticipants: [],
      inCombat: false,
    }),

  nextTurn: (tokens = []) =>
    set((state) => {
      if (!state.inCombat || state.initiativeOrder.length === 0) return state;
      const len = state.initiativeOrder.length;
      let nextIdx = state.activeTurnIndex;
      let nextRound = state.round;
      for (let i = 0; i < len; i++) {
        nextIdx += 1;
        if (nextIdx >= len) {
          nextIdx = 0;
          nextRound += 1;
        }
        const cand = state.initiativeOrder[nextIdx]!;
        const tok = tokens.find((t) => t.id === cand.tokenId);
        const isDead =
          tok?.mortalityState === "dead" ||
          tok?.mortalityState === "permadead" ||
          (tok?.entityType === "monster" && tok.currentHp <= 0);
        if (!isDead) break;
      }
      const entry = state.initiativeOrder[nextIdx]!;
      const token = tokens.find((t) => t.id === entry.tokenId);
      return {
        activeTurnIndex: nextIdx,
        round: nextRound,
        turnEconomy: createTurnEconomy(
          entry.tokenId,
          nextRound,
          token?.speedFeet ?? 30
        ),
      };
    }),

  endCombat: () =>
    set({
      inCombat: false,
      combatPhase: "idle",
      round: 1,
      activeTurnIndex: 0,
      initiativeOrder: [],
      initiativeParticipants: [],
      turnEconomy: null,
      armedAction: null,
      pendingRoll: null,
      spottedAlert: null,
    }),

  spendTurnResource: (resource) => {
    const econ = get().turnEconomy;
    if (!econ) return { ok: true };
    const res = consumeTurnResource(econ, resource);
    if (!res.ok) return { ok: false, error: res.error };
    set({ turnEconomy: res.economy });
    return { ok: true };
  },

  spendTurnMovement: (feet) => {
    const econ = get().turnEconomy;
    if (!econ) return { ok: true };
    const res = consumeTurnMovement(econ, feet);
    if (!res.ok) return { ok: false, error: res.error };
    set({ turnEconomy: res.economy });
    return { ok: true };
  },

  triggerDash: (speedFeet = 30) => {
    const econ = get().turnEconomy;
    if (!econ) return { ok: false, error: "Fuera de combate." };
    const res = performDash(econ, speedFeet);
    if (!res.ok) return { ok: false, error: res.error };
    set({ turnEconomy: res.economy });
    return { ok: true };
  },

  triggerDodge: () => {
    const econ = get().turnEconomy;
    if (!econ) return { ok: false, error: "Fuera de combate." };
    const res = performDodge(econ);
    if (!res.ok) return { ok: false, error: res.error };
    set({ turnEconomy: res.economy });
    return { ok: true };
  },

  triggerDisengage: () => {
    const econ = get().turnEconomy;
    if (!econ) return { ok: false, error: "Fuera de combate." };
    const res = performDisengage(econ);
    if (!res.ok) return { ok: false, error: res.error };
    set({ turnEconomy: res.economy });
    return { ok: true };
  },

  setMovementPaused: (movementPaused) => set({ movementPaused }),
  setShowEnemyAc: (showEnemyAc) => set({ showEnemyAc }),
  setAllowAutoLevelUp: (allowAutoLevelUp) => set({ allowAutoLevelUp }),
  setRewardsModalOpen: (rewardsModalOpen) => set({ rewardsModalOpen }),
  setArmedAction: (armedAction) => set({ armedAction }),
  setPendingRoll: (pendingRoll) => set({ pendingRoll }),
  setPendingAoe: (pendingAoe) => set({ pendingAoe }),
  setRollMode: (rollMode) => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(ROLL_MODE_STORAGE_KEY, rollMode);
      } catch {
        // Ignorar error de cuota
      }
    }
    set({ rollMode });
  },

  toggleQuestObjective: (questId, objectiveId) =>
    set((state) => ({
      quests: state.quests.map((q) =>
        q.id !== questId
          ? q
          : {
              ...q,
              objectives: q.objectives.map((o) =>
                o.id === objectiveId ? { ...o, done: !o.done } : o
              ),
            }
      ),
    })),

  setMessages: (messages) => set({ messages: messages.slice(-60) }),

  upsertRemoteMessage: (msg) =>
    set((state) => {
      if (state.messages.some((m) => m.id === msg.id)) return state;
      return { messages: [...state.messages, msg].slice(-60) };
    }),

  hydrateCombatState: (payload) =>
    set((state) => ({
      inCombat: payload.inCombat,
      combatPhase: payload.combatPhase ?? (payload.inCombat ? "active" : "idle"),
      round: payload.round,
      activeTurnIndex: payload.activeTurnIndex,
      initiativeOrder: payload.initiativeOrder,
      initiativeParticipants: payload.initiativeParticipants ?? state.initiativeParticipants,
      groupMonstersInitiative: payload.groupMonstersInitiative ?? state.groupMonstersInitiative,
      autoCombatOnSight: payload.autoCombatOnSight ?? state.autoCombatOnSight,
      turnEconomy: payload.turnEconomy,
      movementPaused: payload.movementPaused ?? state.movementPaused,
      showEnemyAc: payload.showEnemyAc ?? state.showEnemyAc,
      allowAutoLevelUp: payload.allowAutoLevelUp ?? state.allowAutoLevelUp,
    })),

  clearSessionHud: () =>
    set({
      messages: [],
      inCombat: false,
      combatPhase: "idle",
      round: 1,
      activeTurnIndex: 0,
      initiativeOrder: [],
      initiativeParticipants: [],
      spottedAlert: null,
      turnEconomy: null,
      movementPaused: false,
      showEnemyAc: false,
      armedAction: null,
      pendingRoll: null,
      quests: [],
    }),

  resetSessionHud: () =>
    set({
      messages: createInitialMessages(),
      inCombat: false,
      round: 1,
      activeTurnIndex: 0,
      initiativeOrder: [],
      turnEconomy: null,
      quests: createInitialQuests(),
    }),
}));
