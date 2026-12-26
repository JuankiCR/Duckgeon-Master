import { ModuleRegistry } from "@engine";

export interface CanvasLayerDescriptor {
  id: string;
  label: string;
  zIndex: number;
  interactive: boolean;
  defaultVisible: boolean;
}

export const BUILTIN_CANVAS_LAYERS: readonly CanvasLayerDescriptor[] = [
  {
    id: "static_terrain",
    label: "Terreno y Rejilla",
    zIndex: 10,
    interactive: false,
    defaultVisible: true,
  },
  {
    id: "fog_weather",
    label: "Niebla de Guerra y Clima",
    zIndex: 20,
    interactive: false,
    defaultVisible: true,
  },
  {
    id: "tactical_overlay",
    label: "Rutas A*, AoE y Pings",
    zIndex: 30,
    interactive: false,
    defaultVisible: true,
  },
  {
    id: "tokens",
    label: "Tokens y Criaturas",
    zIndex: 40,
    interactive: true,
    defaultVisible: true,
  },
];

export type CanvasLayerRegistry = ModuleRegistry<string, CanvasLayerDescriptor>;

export function createDefaultCanvasLayerRegistry(): CanvasLayerRegistry {
  return new ModuleRegistry<string, CanvasLayerDescriptor>(BUILTIN_CANVAS_LAYERS);
}
