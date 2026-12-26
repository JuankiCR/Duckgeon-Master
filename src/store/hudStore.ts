import { create } from "zustand";
import { createDefaultHudWidgetRegistry } from "@/ui/hud/widgetRegistry";

export type HudPresetId = "exploration" | "combat" | "roleplay" | "builder";

export interface ViewportSize {
  width: number;
  height: number;
}

export interface WidgetPlacement {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  minimized: boolean;
  zIndex: number;
}

const STORAGE_KEY = "duckgeon_v2_hud_layout_v1";
const SNAP_GRID_PX = 12;
const EDGE_MAGNET_PX = 14;
const PADDING = 12;

const widgetRegistry = createDefaultHudWidgetRegistry();

function snap(value: number): number {
  return Math.round(value / SNAP_GRID_PX) * SNAP_GRID_PX;
}

function clampPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  viewport: ViewportSize
): { x: number; y: number } {
  const maxX = Math.max(PADDING, viewport.width - width - PADDING);
  const maxY = Math.max(PADDING, viewport.height - height - PADDING);
  let nx = snap(x);
  let ny = snap(y);
  if (nx < EDGE_MAGNET_PX) nx = PADDING;
  if (ny < EDGE_MAGNET_PX) ny = PADDING;
  if (Math.abs(nx - maxX) < EDGE_MAGNET_PX) nx = maxX;
  if (Math.abs(ny - maxY) < EDGE_MAGNET_PX) ny = maxY;
  return {
    x: Math.max(0, Math.min(maxX, nx)),
    y: Math.max(0, Math.min(maxY, ny)),
  };
}

export function buildPresetLayout(
  preset: HudPresetId,
  viewport: ViewportSize,
  isDm: boolean
): Record<string, WidgetPlacement> {
  const vw = Math.max(760, viewport.width);
  const vh = Math.max(480, viewport.height);
  const hotbarW = 468;
  const hotbarH = 84;
  const hotbarX = Math.max(PADDING, Math.round((vw - hotbarW) / 2));
  const hotbarY = vh - hotbarH - PADDING;

  const base: Record<string, WidgetPlacement> = {
    unit_frame: {
      id: "unit_frame",
      x: PADDING,
      y: PADDING,
      width: 248,
      height: 122,
      visible: true,
      minimized: false,
      zIndex: 10,
    },
    target_frame: {
      id: "target_frame",
      x: 272,
      y: PADDING,
      width: 236,
      height: 118,
      visible: preset === "combat",
      minimized: false,
      zIndex: 11,
    },
    party_frames: {
      id: "party_frames",
      x: preset === "roleplay" ? vw - 228 - PADDING : PADDING,
      y: preset === "roleplay" ? 212 : 146,
      width: preset === "roleplay" ? 228 : 216,
      height: 148,
      visible: preset !== "builder",
      minimized: false,
      zIndex: 12,
    },
    hotbar: {
      id: "hotbar",
      x: hotbarX,
      y: hotbarY,
      width: hotbarW,
      height: hotbarH,
      visible: preset !== "roleplay",
      minimized: false,
      zIndex: 15,
    },
    chat_log: {
      id: "chat_log",
      x: PADDING,
      y: vh - (preset === "roleplay" ? 310 : 238) - PADDING,
      width: preset === "roleplay" ? 380 : 324,
      height: preset === "roleplay" ? 310 : 238,
      visible: preset !== "builder",
      minimized: false,
      zIndex: 13,
    },
    combat_tracker: {
      id: "combat_tracker",
      x: vw - 252 - PADDING,
      y: PADDING,
      width: 252,
      height: 224,
      visible: preset === "combat",
      minimized: false,
      zIndex: 14,
    },
    quest_tracker: {
      id: "quest_tracker",
      x: vw - 244 - PADDING,
      y: PADDING,
      width: 244,
      height: 186,
      visible: preset === "exploration" || preset === "roleplay",
      minimized: false,
      zIndex: 14,
    },
    dm_editor: {
      id: "dm_editor",
      x: vw - 284 - PADDING,
      y: PADDING,
      width: 284,
      height: Math.max(300, vh - PADDING * 2),
      visible: preset === "builder" && isDm,
      minimized: false,
      zIndex: 16,
    },
    character_sheet: {
      id: "character_sheet",
      x: Math.max(PADDING, Math.round(vw / 2 - 170)),
      y: 48,
      width: 340,
      height: Math.min(460, vh - 140),
      visible: false,
      minimized: false,
      zIndex: 20,
    },
    shop_chest: {
      id: "shop_chest",
      x: Math.max(PADDING, vw - 356 - PADDING),
      y: 60,
      width: 356,
      height: Math.min(460, vh - 140),
      visible: false,
      minimized: false,
      zIndex: 21,
    },
    npc_dialogue: {
      id: "npc_dialogue",
      x: Math.max(PADDING, Math.round(vw / 2 - 180)),
      y: 48,
      width: 360,
      height: Math.min(340, vh - 140),
      visible: preset === "roleplay",
      minimized: false,
      zIndex: 22,
    },
  };

  if (preset === "combat" && hotbarX < 348) {
    base.chat_log!.height = 176;
    base.chat_log!.y = vh - 176 - PADDING - hotbarH - 8;
  }

  return base;
}

function saveToStorage(preset: HudPresetId, widgets: Record<string, WidgetPlacement>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ preset, widgets }));
  } catch {
    // ignorar si localStorage no está disponible
  }
}

export interface HudStoreState {
  activePreset: HudPresetId;
  isEditMode: boolean;
  widgets: Record<string, WidgetPlacement>;
  hydrated: boolean;
  hasCustomLayout: boolean;

  hydrateFromStorage: (viewport: ViewportSize, isDm: boolean) => void;
  reconcileViewport: (viewport: ViewportSize, isDm: boolean) => void;
  applyPreset: (preset: HudPresetId, viewport: ViewportSize, isDm: boolean) => void;
  setEditMode: (editMode: boolean) => void;
  moveWidget: (id: string, x: number, y: number, viewport: ViewportSize) => void;
  resizeWidget: (id: string, width: number, height: number, viewport: ViewportSize) => void;
  bringToFront: (id: string) => void;
  toggleWidgetVisibility: (id: string) => void;
  setWidgetVisibility: (id: string, visible: boolean) => void;
  toggleWidgetMinimized: (id: string) => void;
  resetLayout: (viewport: ViewportSize, isDm: boolean) => void;
}

export const useHudStore = create<HudStoreState>((set, get) => ({
  activePreset: "exploration",
  isEditMode: false,
  widgets: buildPresetLayout("exploration", { width: 1280, height: 720 }, false),
  hydrated: false,
  hasCustomLayout: false,

  hydrateFromStorage: (viewport, isDm) => {
    if (get().hydrated) return;
    if (typeof window === "undefined") {
      set({ hydrated: true });
      return;
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          preset?: HudPresetId;
          widgets?: Record<string, WidgetPlacement>;
        };
        if (parsed.preset && parsed.widgets && parsed.widgets.unit_frame) {
          set({
            activePreset: parsed.preset,
            widgets: parsed.widgets,
            hydrated: true,
            hasCustomLayout: true,
          });
          return;
        }
      }
    } catch {
      // usar preset por defecto si el JSON guardado está corrupto
    }
    set({
      widgets: buildPresetLayout("exploration", viewport, isDm),
      hydrated: true,
      hasCustomLayout: false,
    });
  },

  reconcileViewport: (viewport, isDm) => {
    const state = get();
    if (!state.hasCustomLayout) {
      set({ widgets: buildPresetLayout(state.activePreset, viewport, isDm) });
      return;
    }
    const next: Record<string, WidgetPlacement> = {};
    for (const [id, w] of Object.entries(state.widgets)) {
      const pos = clampPosition(w.x, w.y, w.width, w.height, viewport);
      next[id] = { ...w, x: pos.x, y: pos.y };
    }
    set({ widgets: next });
  },

  applyPreset: (preset, viewport, isDm) => {
    const nextWidgets = buildPresetLayout(preset, viewport, isDm);
    saveToStorage(preset, nextWidgets);
    set({ activePreset: preset, widgets: nextWidgets, hasCustomLayout: false });
  },

  setEditMode: (isEditMode) => set({ isEditMode }),

  moveWidget: (id, x, y, viewport) =>
    set((state) => {
      const current = state.widgets[id];
      if (!current) return state;
      const pos = clampPosition(x, y, current.width, current.height, viewport);
      const nextWidgets = {
        ...state.widgets,
        [id]: { ...current, x: pos.x, y: pos.y },
      };
      saveToStorage(state.activePreset, nextWidgets);
      return { widgets: nextWidgets, hasCustomLayout: true };
    }),

  resizeWidget: (id, width, height, viewport) =>
    set((state) => {
      const current = state.widgets[id];
      const descriptor = widgetRegistry.get(id);
      if (!current || !descriptor || !descriptor.resizable) return state;
      const maxW = Math.max(descriptor.minWidth, viewport.width - current.x - PADDING);
      const maxH = Math.max(descriptor.minHeight, viewport.height - current.y - PADDING);
      const nextW = Math.max(descriptor.minWidth, Math.min(maxW, snap(width)));
      const nextH = Math.max(descriptor.minHeight, Math.min(maxH, snap(height)));
      const nextWidgets = {
        ...state.widgets,
        [id]: { ...current, width: nextW, height: nextH },
      };
      saveToStorage(state.activePreset, nextWidgets);
      return { widgets: nextWidgets };
    }),

  bringToFront: (id) =>
    set((state) => {
      const current = state.widgets[id];
      if (!current) return state;
      const maxZ = Math.max(
        10,
        ...Object.values(state.widgets).map((w) => w.zIndex)
      );
      if (current.zIndex === maxZ) return state;
      return {
        widgets: {
          ...state.widgets,
          [id]: { ...current, zIndex: maxZ + 1 },
        },
      };
    }),

  toggleWidgetVisibility: (id) =>
    set((state) => {
      const current = state.widgets[id];
      if (!current) return state;
      const nextWidgets = {
        ...state.widgets,
        [id]: { ...current, visible: !current.visible },
      };
      saveToStorage(state.activePreset, nextWidgets);
      return { widgets: nextWidgets };
    }),

  setWidgetVisibility: (id, visible) =>
    set((state) => {
      const current = state.widgets[id];
      if (!current) return state;
      const maxZ = Math.max(
        10,
        ...Object.values(state.widgets).map((w) => w.zIndex)
      );
      const nextWidgets = {
        ...state.widgets,
        [id]: {
          ...current,
          visible,
          minimized: visible ? false : current.minimized,
          zIndex: visible ? maxZ + 1 : current.zIndex,
        },
      };
      saveToStorage(state.activePreset, nextWidgets);
      return { widgets: nextWidgets };
    }),

  toggleWidgetMinimized: (id) =>
    set((state) => {
      const current = state.widgets[id];
      if (!current) return state;
      const nextWidgets = {
        ...state.widgets,
        [id]: { ...current, minimized: !current.minimized },
      };
      saveToStorage(state.activePreset, nextWidgets);
      return { widgets: nextWidgets };
    }),

  resetLayout: (viewport, isDm) => {
    const preset = get().activePreset;
    const nextWidgets = buildPresetLayout(preset, viewport, isDm);
    saveToStorage(preset, nextWidgets);
    set({ widgets: nextWidgets, hasCustomLayout: false });
  },
}));
