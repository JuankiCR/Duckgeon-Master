import {
  resolveEffectiveVision,
  type ResolvedVision,
  type SceneVisionEnvironment,
  type StatusEffectDefinition,
  type VisionSense,
} from "../extensibility/modifiers";
import type { TerrainRegistry } from "./terrain";
import { cellKey, sameCell, type CellCoord, type IGridGeometry } from "./types";

export interface LineOfSightOptions {
  geometry: IGridGeometry;
  origin: CellCoord;
  cols: number;
  rows: number;
  tiles: Record<string, string>;
  terrainRegistry: TerrainRegistry;
  baseSenses: readonly VisionSense[];
  activeEffects?: readonly StatusEffectDefinition[];
  environment: SceneVisionEnvironment;
}

export interface LineOfSightResult {
  visibleKeys: Set<string>;
  vision: ResolvedVision;
}

/**
 * Calcula las casillas visibles desde `origin` integrando:
 * - el pipeline extensible `resolveEffectiveVision` (sentidos, Darkvision, Cegado, climas, luz)
 * - la geometría activa (Hexagonal o Cuadrada)
 * - la propiedad `blocksVision` del `TerrainRegistry`
 */
export function calculateLineOfSight(
  options: LineOfSightOptions
): LineOfSightResult {
  const {
    geometry,
    origin,
    cols,
    rows,
    tiles,
    terrainRegistry,
    baseSenses,
    activeEffects = [],
    environment,
  } = options;

  const vision = resolveEffectiveVision(baseSenses, activeEffects, environment);
  const visibleKeys = new Set<string>();

  if (geometry.isWithinBounds(origin, cols, rows)) {
    visibleKeys.add(cellKey(origin));
  }

  const radiusCells = Math.floor(vision.effectiveRangeFeet / geometry.feetPerCell);
  if (radiusCells <= 0) {
    return { visibleKeys, vision };
  }

  const candidates = geometry.getRange(origin, radiusCells);
  for (const target of candidates) {
    if (!geometry.isWithinBounds(target, cols, rows)) continue;
    const key = cellKey(target);
    if (visibleKeys.has(key)) continue;

    const ray = geometry.getLine(origin, target);
    for (const step of ray) {
      if (!geometry.isWithinBounds(step, cols, rows)) break;
      visibleKeys.add(cellKey(step));

      if (!sameCell(step, origin)) {
        const tileId = tiles[cellKey(step)];
        if (tileId && terrainRegistry.get(tileId)?.blocksVision) {
          break; // Se ve la pared/puerta, pero no lo que hay detrás
        }
      }
    }
  }

  return { visibleKeys, vision };
}

export interface LineOfShotOptions {
  geometry: IGridGeometry;
  origin: CellCoord;
  target: CellCoord;
  tiles: Record<string, string>;
  terrainRegistry: TerrainRegistry;
  intermediateTokenKeys?: ReadonlySet<string>;
}

export interface LineOfShotResult {
  isBlocked: boolean;
  blockingCoord?: CellCoord;
  blockingReason?: string;
  coverBonusAc: 0 | 2 | 5;
  coverReason?: string;
}

/**
 * Evalúa la línea de tiro entre `origin` y `target` (muros, puertas cerradas, cobertura de terreno y criaturas).
 */
export function checkLineOfShot(options: LineOfShotOptions): LineOfShotResult {
  const {
    geometry,
    origin,
    target,
    tiles,
    terrainRegistry,
    intermediateTokenKeys,
  } = options;

  if (sameCell(origin, target)) {
    return { isBlocked: false, coverBonusAc: 0 };
  }

  const ray = geometry.getLine(origin, target);
  let bestCover: 0 | 2 | 5 = 0;
  let coverReason: string | undefined;

  for (const step of ray) {
    if (sameCell(step, origin) || sameCell(step, target)) continue;
    const key = cellKey(step);
    const tileId = tiles[key];
    const def = tileId ? terrainRegistry.get(tileId) : undefined;

    if (def?.blocksVision || def?.category === "wall") {
      return {
        isBlocked: true,
        blockingCoord: step,
        blockingReason: `${def.name} bloquea la línea de tiro`,
        coverBonusAc: 5,
        coverReason: "Cobertura total",
      };
    }

    if (def && def.coverBonusAc > bestCover) {
      bestCover = def.coverBonusAc;
      coverReason = `${def.name} (+${def.coverBonusAc} CA)`;
    }

    if (intermediateTokenKeys?.has(key) && bestCover < 2) {
      bestCover = 2;
      coverReason = "Criatura intermedia (+2 CA)";
    }
  }

  return {
    isBlocked: false,
    coverBonusAc: bestCover,
    coverReason,
  };
}
