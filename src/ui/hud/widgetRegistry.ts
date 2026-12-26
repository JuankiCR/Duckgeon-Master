import { ModuleRegistry } from "@engine";

export interface HudWidgetDescriptor {
  id: string;
  title: string;
  minWidth: number;
  minHeight: number;
  resizable: boolean;
  dmOnly?: boolean;
}

export const BUILTIN_HUD_WIDGETS: readonly HudWidgetDescriptor[] = [
  {
    id: "unit_frame",
    title: "Unidad",
    minWidth: 210,
    minHeight: 112,
    resizable: false,
  },
  {
    id: "target_frame",
    title: "Objetivo",
    minWidth: 210,
    minHeight: 108,
    resizable: false,
  },
  {
    id: "party_frames",
    title: "Grupo",
    minWidth: 196,
    minHeight: 110,
    resizable: true,
  },
  {
    id: "hotbar",
    title: "Barra de Acción (1–9)",
    minWidth: 420,
    minHeight: 82,
    resizable: false,
  },
  {
    id: "chat_log",
    title: "Registro y Polyglot 2.0",
    minWidth: 270,
    minHeight: 180,
    resizable: true,
  },
  {
    id: "combat_tracker",
    title: "Combate e Iniciativa",
    minWidth: 220,
    minHeight: 160,
    resizable: true,
  },
  {
    id: "quest_tracker",
    title: "Misiones",
    minWidth: 220,
    minHeight: 120,
    resizable: true,
  },
  {
    id: "dm_editor",
    title: "Constructor DM",
    minWidth: 256,
    minHeight: 240,
    resizable: true,
    dmOnly: true,
  },
  {
    id: "character_sheet",
    title: "Ficha e Inventario",
    minWidth: 280,
    minHeight: 240,
    resizable: true,
  },
  {
    id: "shop_chest",
    title: "Tienda y Cofres",
    minWidth: 280,
    minHeight: 240,
    resizable: true,
  },
  {
    id: "npc_dialogue",
    title: "PNJs y Diálogos",
    minWidth: 280,
    minHeight: 220,
    resizable: true,
  },
];

export type HudWidgetRegistry = ModuleRegistry<string, HudWidgetDescriptor>;

export function createDefaultHudWidgetRegistry(): HudWidgetRegistry {
  return new ModuleRegistry<string, HudWidgetDescriptor>(BUILTIN_HUD_WIDGETS);
}
