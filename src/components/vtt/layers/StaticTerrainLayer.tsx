"use client";

import { memo } from "react";
import { Layer, Shape } from "react-konva";
import {
  cellKey,
  type CellCoord,
  type IGridGeometry,
  type ScenePortal,
  type TerrainRegistry,
} from "@engine";
import { drawPolygonPath, drawPortals, drawTerrainDetail } from "./terrainArt";

interface StaticTerrainLayerProps {
  geometry: IGridGeometry;
  allCells: readonly CellCoord[];
  cols: number;
  rows: number;
  cellSizePx: number;
  tiles: Record<string, string>;
  terrainRegistry: TerrainRegistry;
  portals?: readonly ScenePortal[];
  sceneNames?: ReadonlyMap<string, string>;
  isDmMode: boolean;
  showCoordinates: boolean;
  zoom: number;
}

export const StaticTerrainLayer = memo(function StaticTerrainLayer({
  geometry,
  allCells,
  cellSizePx,
  tiles,
  terrainRegistry,
  portals,
  sceneNames,
  isDmMode,
  showCoordinates,
  zoom,
}: StaticTerrainLayerProps) {
  const renderCoords = showCoordinates && cellSizePx * zoom >= 26;

  return (
    <Layer listening={false}>
      <Shape
        listening={false}
        perfectDrawEnabled={false}
        sceneFunc={(konvaCtx) => {
          const ctx = konvaCtx._context as CanvasRenderingContext2D;

          for (const coord of allCells) {
            const key = cellKey(coord);
            const tileId = tiles[key];
            const def = tileId ? terrainRegistry.get(tileId) : undefined;
            const poly = geometry.getCellPolygon(coord, cellSizePx);
            const center = geometry.cellToPixel(coord, cellSizePx);

            drawPolygonPath(ctx, poly);
            ctx.fillStyle = def?.colorHex ?? "#111827";
            ctx.fill();

            drawTerrainDetail(ctx, def, center, cellSizePx, poly, isDmMode);

            if (renderCoords) {
              ctx.fillStyle = "rgba(226, 232, 240, 0.58)";
              ctx.font = "9px monospace";
              ctx.textAlign = "center";
              ctx.textBaseline = "bottom";
              ctx.fillText(
                `${coord.q},${coord.r}`,
                center.x,
                center.y + cellSizePx * 0.44
              );
            }
          }

          drawPortals(ctx, geometry, portals, cellSizePx, sceneNames);
        }}
      />
    </Layer>
  );
});
