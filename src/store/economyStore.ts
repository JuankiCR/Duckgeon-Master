import { create } from "zustand";
import {
  applyLongRest,
  applyShortRest,
  createDefaultItemRegistry,
  createLootableCorpseChest,
  createMemorialEntry,
  EMPTY_WALLET,
  equipItem,
  executeChestLoot,
  executeShopPurchase,
  executeShopSale,
  toggleAttunement,
  unequipItem,
  unlockChest,
  activateItem,
  type CharacterSheet,
  type Chest,
  type ChestItemEntry,
  type EquipSlot,
  type LedgerEntry,
  type MemorialEntry,
  type MortalityPolicy,
  type Shop,
} from "@engine";

export const SHARED_ITEM_REGISTRY = createDefaultItemRegistry();

function buildInitialSheets(): CharacterSheet[] {
  return [
    {
      id: "tok-elara",
      userId: "demo-user-1",
      campaignId: "demo-camp",
      name: "Elara",
      race: "Elfo",
      characterClass: "Explorador",
      background: "Forastero",
      level: 3,
      xp: 900,
      abilities: { str: 10, dex: 16, con: 14, int: 12, wis: 15, cha: 10 },
      maxHp: 24,
      currentHp: 22,
      tempHp: 0,
      baseSpeedFeet: 30,
      hitDice: { face: 10, total: 3, available: 3 },
      spellSlots: [{ level: 1, total: 3, used: 1 }],
      senses: [{ type: "normal", rangeFeet: 120 }],
      knownLanguages: ["Común", "Élfico", "Silvano"],
      activeEffectIds: ["vision_en_la_oscuridad_60"],
      mortalityState: "alive",
      deathSaves: { successes: 0, failures: 0 },
      sheetLocked: false,
      wallet: { pc: 10, pp: 5, pe: 0, po: 120, ppt: 0 },
      inventory: [
        { instanceId: "el-bow", definitionId: "arco_corto", quantity: 1, equippedSlot: "main_hand", attuned: false },
        { instanceId: "el-arm", definitionId: "cuero_tachonado", quantity: 1, equippedSlot: "armor", attuned: false },
        { instanceId: "el-arr", definitionId: "flechas", quantity: 20, attuned: false },
        { instanceId: "el-pot", definitionId: "pocion_curacion", quantity: 2, attuned: false },
        { instanceId: "el-ant", definitionId: "antidoto", quantity: 1, attuned: false },
        { instanceId: "el-wnt", definitionId: "varita_proyectiles", quantity: 1, attuned: false, chargesRemaining: 7 },
      ],
    },
    {
      id: "tok-borin",
      userId: "demo-user-2",
      campaignId: "demo-camp",
      name: "Borin",
      race: "Enano",
      characterClass: "Guerrero",
      background: "Soldado",
      level: 3,
      xp: 900,
      abilities: { str: 16, dex: 12, con: 16, int: 10, wis: 12, cha: 8 },
      maxHp: 30,
      currentHp: 28,
      tempHp: 0,
      baseSpeedFeet: 25,
      hitDice: { face: 10, total: 3, available: 3 },
      spellSlots: [],
      senses: [{ type: "normal", rangeFeet: 120 }],
      knownLanguages: ["Común", "Enano"],
      activeEffectIds: ["vision_en_la_oscuridad_60"],
      mortalityState: "alive",
      deathSaves: { successes: 0, failures: 0 },
      sheetLocked: false,
      wallet: { pc: 0, pp: 12, pe: 0, po: 95, ppt: 0 },
      inventory: [
        { instanceId: "bo-swd", definitionId: "espada_larga", quantity: 1, equippedSlot: "main_hand", attuned: false },
        { instanceId: "bo-arm", definitionId: "cota_mallas", quantity: 1, equippedSlot: "armor", attuned: false },
        { instanceId: "bo-pot", definitionId: "pocion_curacion_mayor", quantity: 1, attuned: false },
        { instanceId: "bo-rac", definitionId: "racion_viaje", quantity: 3, attuned: false },
      ],
    },
  ];
}

function buildInitialShops(): Shop[] {
  return [
    {
      id: "shop-grom",
      campaignId: "demo-camp",
      name: "Almacén de Grom — El Jabalí Tuerto",
      buyMultiplier: 1,
      sellMultiplier: 0.5,
      stock: [
        { definitionId: "pocion_curacion", quantity: 6 },
        { definitionId: "antidoto", quantity: 4 },
        { definitionId: "flechas", quantity: null },
        { definitionId: "racion_viaje", quantity: null },
        { definitionId: "escudo_guardian_1", quantity: 1, customCostCopper: 8000 },
        { definitionId: "gafas_noche", quantity: 1, customCostCopper: 6000 },
        { definitionId: "capa_ignea", quantity: 1, customCostCopper: 7500 },
        { definitionId: "daga_sombria_1", quantity: 1, customCostCopper: 6500 },
      ],
    },
  ];
}

function buildInitialChests(): Chest[] {
  return [
    {
      id: "chest-bodega",
      campaignId: "demo-camp",
      sceneId: "scene-tavern",
      title: "Arcón de la Bodega",
      isLocked: true,
      lockDc: 12,
      isOpened: false,
      copper: 4550,
      items: [
        { definitionId: "pocion_curacion", quantity: 1 },
        { definitionId: "relicario_sol", quantity: 1 },
      ],
    },
    {
      id: "chest-carreta",
      campaignId: "demo-camp",
      sceneId: "scene-forest",
      title: "Carreta Saqueada",
      isLocked: false,
      isOpened: false,
      copper: 1500,
      items: [
        { definitionId: "flechas", quantity: 10 },
        { definitionId: "pocion_heroismo", quantity: 1 },
      ],
    },
  ];
}

export interface ActionOutcome {
  ok: boolean;
  message: string;
  sheet?: CharacterSheet;
  damageDealt?: number;
}

export interface EconomyStoreState {
  sheets: CharacterSheet[];
  shops: Shop[];
  chests: Chest[];
  ledger: LedgerEntry[];
  memorialEntries: MemorialEntry[];

  createCharacterSheet: (sheet: CharacterSheet) => void;
  equipCharacterItem: (sheetId: string, instanceId: string, slot: EquipSlot) => ActionOutcome;
  unequipCharacterItem: (sheetId: string, instanceId: string) => ActionOutcome;
  toggleCharacterAttunement: (sheetId: string, instanceId: string) => ActionOutcome;
  activateCharacterItem: (sheetId: string, instanceId: string) => ActionOutcome;
  shortRest: (sheetId: string, hitDiceCount: number) => ActionOutcome;
  longRest: (sheetId: string) => ActionOutcome;
  buyFromShop: (sheetId: string, shopId: string, definitionId: string, quantity?: number) => ActionOutcome;
  sellToShop: (sheetId: string, shopId: string, instanceId: string, quantity?: number) => ActionOutcome;
  tryUnlockChest: (chestId: string, rollTotal: number) => ActionOutcome;
  lootChest: (
    sheetId: string,
    chestId: string,
    options?: { takeCopper?: number; takeItems?: ChestItemEntry[] }
  ) => ActionOutcome;
  recordCharacterFall: (params: {
    sheetId: string;
    sceneId: string;
    causeOfDeath: string;
    sessionNumber?: number;
    policy: MortalityPolicy;
  }) => ActionOutcome;
  clearEconomyState: () => void;
  hydrateEconomy: (payload: {
    sheets?: CharacterSheet[];
    shops?: Shop[];
    chests?: Chest[];
    ledger?: LedgerEntry[];
    memorialEntries?: MemorialEntry[];
  }) => void;
  upsertCharacterSheet: (sheet: CharacterSheet) => void;
  upsertRemoteShop: (shop: Shop) => void;
  upsertRemoteChest: (chest: Chest) => void;
  upsertRemoteMemorial: (entry: MemorialEntry) => void;
  appendLedgerEntry: (entry: LedgerEntry) => void;
  resetEconomyDemo: () => void;
}

export const useEconomyStore = create<EconomyStoreState>((set, get) => ({
  sheets: [],
  shops: [],
  chests: [],
  ledger: [],
  memorialEntries: [],

  createCharacterSheet: (sheet) =>
    set((state) => ({ sheets: [...state.sheets, sheet] })),

  equipCharacterItem: (sheetId, instanceId, slot) => {
    const sheet = get().sheets.find((s) => s.id === sheetId);
    if (!sheet) return { ok: false, message: "Ficha no encontrada." };
    const res = equipItem(sheet, instanceId, slot, SHARED_ITEM_REGISTRY);
    if (!res.ok) return { ok: false, message: res.error };
    set((state) => ({
      sheets: state.sheets.map((s) => (s.id === sheetId ? res.sheet : s)),
    }));
    return { ok: true, message: res.message, sheet: res.sheet };
  },

  unequipCharacterItem: (sheetId, instanceId) => {
    const sheet = get().sheets.find((s) => s.id === sheetId);
    if (!sheet) return { ok: false, message: "Ficha no encontrada." };
    const res = unequipItem(sheet, instanceId);
    if (!res.ok) return { ok: false, message: res.error };
    set((state) => ({
      sheets: state.sheets.map((s) => (s.id === sheetId ? res.sheet : s)),
    }));
    return { ok: true, message: res.message, sheet: res.sheet };
  },

  toggleCharacterAttunement: (sheetId, instanceId) => {
    const sheet = get().sheets.find((s) => s.id === sheetId);
    if (!sheet) return { ok: false, message: "Ficha no encontrada." };
    const res = toggleAttunement(sheet, instanceId, SHARED_ITEM_REGISTRY);
    if (!res.ok) return { ok: false, message: res.error };
    set((state) => ({
      sheets: state.sheets.map((s) => (s.id === sheetId ? res.sheet : s)),
    }));
    return { ok: true, message: res.message, sheet: res.sheet };
  },

  activateCharacterItem: (sheetId, instanceId) => {
    const sheet = get().sheets.find((s) => s.id === sheetId);
    if (!sheet) return { ok: false, message: "Ficha no encontrada." };
    const res = activateItem(sheet, instanceId, SHARED_ITEM_REGISTRY);
    if (!res.ok) return { ok: false, message: res.error };
    set((state) => ({
      sheets: state.sheets.map((s) => (s.id === sheetId ? res.sheet : s)),
    }));
    return {
      ok: true,
      message: res.logs.join(" "),
      sheet: res.sheet,
      damageDealt: res.targetDamage?.total,
    };
  },

  shortRest: (sheetId, hitDiceCount) => {
    const sheet = get().sheets.find((s) => s.id === sheetId);
    if (!sheet) return { ok: false, message: "Ficha no encontrada." };
    const res = applyShortRest(sheet, hitDiceCount);
    set((state) => ({
      sheets: state.sheets.map((s) => (s.id === sheetId ? res.sheet : s)),
    }));
    return { ok: true, message: res.log, sheet: res.sheet };
  },

  longRest: (sheetId) => {
    const sheet = get().sheets.find((s) => s.id === sheetId);
    if (!sheet) return { ok: false, message: "Ficha no encontrada." };
    const res = applyLongRest(sheet);
    set((state) => ({
      sheets: state.sheets.map((s) => (s.id === sheetId ? res.sheet : s)),
    }));
    return { ok: true, message: res.log, sheet: res.sheet };
  },

  buyFromShop: (sheetId, shopId, definitionId, quantity = 1) => {
    const sheet = get().sheets.find((s) => s.id === sheetId);
    const shop = get().shops.find((s) => s.id === shopId);
    if (!sheet || !shop) return { ok: false, message: "Ficha o tienda inválida." };
    const res = executeShopPurchase({
      sheet,
      shop,
      definitionId,
      quantity,
      itemRegistry: SHARED_ITEM_REGISTRY,
    });
    if (!res.ok) return { ok: false, message: res.error };
    set((state) => ({
      sheets: state.sheets.map((s) => (s.id === sheetId ? res.sheet : s)),
      shops: state.shops.map((sh) => (sh.id === shopId ? res.shop : sh)),
      ledger: [res.ledgerEntry, ...state.ledger].slice(0, 50),
    }));
    return { ok: true, message: res.ledgerEntry.summary, sheet: res.sheet };
  },

  sellToShop: (sheetId, shopId, instanceId, quantity = 1) => {
    const sheet = get().sheets.find((s) => s.id === sheetId);
    const shop = get().shops.find((s) => s.id === shopId);
    if (!sheet || !shop) return { ok: false, message: "Ficha o tienda inválida." };
    const res = executeShopSale({
      sheet,
      shop,
      instanceId,
      quantity,
      itemRegistry: SHARED_ITEM_REGISTRY,
    });
    if (!res.ok) return { ok: false, message: res.error };
    set((state) => ({
      sheets: state.sheets.map((s) => (s.id === sheetId ? res.sheet : s)),
      shops: state.shops.map((sh) => (sh.id === shopId ? res.shop : sh)),
      ledger: [res.ledgerEntry, ...state.ledger].slice(0, 50),
    }));
    return { ok: true, message: res.ledgerEntry.summary, sheet: res.sheet };
  },

  tryUnlockChest: (chestId, rollTotal) => {
    const chest = get().chests.find((c) => c.id === chestId);
    if (!chest) return { ok: false, message: "Cofre no encontrado." };
    const res = unlockChest({ chest, rollTotal });
    set((state) => ({
      chests: state.chests.map((c) => (c.id === chestId ? res.chest : c)),
    }));
    return { ok: res.ok, message: res.message };
  },

  lootChest: (sheetId, chestId, options) => {
    const sheet = get().sheets.find((s) => s.id === sheetId);
    const chest = get().chests.find((c) => c.id === chestId);
    if (!sheet || !chest) return { ok: false, message: "Ficha o cofre inválido." };
    const res = executeChestLoot({
      sheet,
      chest,
      itemRegistry: SHARED_ITEM_REGISTRY,
      takeCopper: options?.takeCopper,
      takeItems: options?.takeItems,
    });
    if (!res.ok) return { ok: false, message: res.error };
    set((state) => ({
      sheets: state.sheets.map((s) => (s.id === sheetId ? res.sheet : s)),
      chests: state.chests.map((c) => (c.id === chestId ? res.chest : c)),
      ledger: [res.ledgerEntry, ...state.ledger].slice(0, 50),
    }));
    return { ok: true, message: res.ledgerEntry.summary, sheet: res.sheet };
  },

  recordCharacterFall: ({
    sheetId,
    sceneId,
    causeOfDeath,
    sessionNumber = 1,
    policy,
  }) => {
    const sheet = get().sheets.find((s) => s.id === sheetId);
    if (!sheet) return { ok: false, message: "No hay ficha asociada a este token." };

    const memorial = createMemorialEntry({
      sheet,
      campaignId: sheet.campaignId ?? "demo-camp",
      causeOfDeath,
      sessionNumber,
      policy,
    });
    const spawnCorpse = policy === "permadeath" || policy === "gritty";
    const corpseChest = spawnCorpse
      ? createLootableCorpseChest({
          sheet,
          campaignId: sheet.campaignId ?? "demo-camp",
          sceneId,
        })
      : null;

    const fallenSheet: CharacterSheet = {
      ...sheet,
      currentHp: 0,
      mortalityState: policy === "permadeath" ? "permadead" : "dead",
      sheetLocked: policy === "permadeath",
      wallet: spawnCorpse ? { ...EMPTY_WALLET } : sheet.wallet,
      inventory: spawnCorpse ? [] : sheet.inventory,
    };

    set((state) => ({
      sheets: state.sheets.map((s) => (s.id === sheetId ? fallenSheet : s)),
      chests: corpseChest ? [corpseChest, ...state.chests] : state.chests,
      memorialEntries: [memorial, ...state.memorialEntries],
    }));

    return {
      ok: true,
      message: spawnCorpse
        ? `${sheet.name} cayó (${policy}) y fue registrado en el Salón de los Caídos. Cadáver saqueable creado.`
        : `${sheet.name} cayó y fue registrado en el Salón de los Caídos.`,
      sheet: fallenSheet,
    };
  },

  clearEconomyState: () =>
    set({
      sheets: [],
      shops: [],
      chests: [],
      ledger: [],
      memorialEntries: [],
    }),

  hydrateEconomy: (payload) =>
    set((state) => ({
      sheets: payload.sheets ?? state.sheets,
      shops: payload.shops ?? state.shops,
      chests: payload.chests ?? state.chests,
      ledger: payload.ledger ?? state.ledger,
      memorialEntries: payload.memorialEntries ?? state.memorialEntries,
    })),

  upsertCharacterSheet: (sheet) =>
    set((state) => {
      const exists = state.sheets.some((s) => s.id === sheet.id);
      return {
        sheets: exists
          ? state.sheets.map((s) => (s.id === sheet.id ? sheet : s))
          : [...state.sheets, sheet],
      };
    }),

  upsertRemoteShop: (shop) =>
    set((state) => {
      const exists = state.shops.some((s) => s.id === shop.id);
      return {
        shops: exists
          ? state.shops.map((s) => (s.id === shop.id ? shop : s))
          : [...state.shops, shop],
      };
    }),

  upsertRemoteChest: (chest) =>
    set((state) => {
      const exists = state.chests.some((c) => c.id === chest.id);
      return {
        chests: exists
          ? state.chests.map((c) => (c.id === chest.id ? chest : c))
          : [chest, ...state.chests],
      };
    }),

  upsertRemoteMemorial: (entry) =>
    set((state) => {
      const exists = state.memorialEntries.some((m) => m.id === entry.id);
      return {
        memorialEntries: exists
          ? state.memorialEntries.map((m) => (m.id === entry.id ? entry : m))
          : [entry, ...state.memorialEntries],
      };
    }),

  appendLedgerEntry: (entry) =>
    set((state) => ({
      ledger: state.ledger.some((l) => l.id === entry.id)
        ? state.ledger
        : [entry, ...state.ledger],
    })),

  resetEconomyDemo: () =>
    set({
      sheets: buildInitialSheets(),
      shops: buildInitialShops(),
      chests: buildInitialChests(),
      ledger: [],
      memorialEntries: [],
    }),
}));
