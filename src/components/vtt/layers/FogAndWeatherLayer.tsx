"use client";

import { memo } from "react";
import { Layer, Shape } from "react-konva";
import {
  cellKey,
  type CellCoord,
  type EffectiveVisionMode,
  type IGridGeometry,
  type LightingLevel,
} from "@engine";
import { drawPolygonPath } from "./terrainArt";

interface FogAndWeatherLayerProps {
  geometry: IGridGeometry;
  allCells: readonly CellCoord[];
  cellSizePx: number;
  hasFog: boolean;
  lighting: LightingLevel;
  isDmMode: boolean;
  revealedSet: ReadonlySet<string>;
  activeLosSet: ReadonlySet<string>;
  visionMode: EffectiveVisionMode;
  bounds: { minX: number; minY: number; width: number; height: number };
}

export const FogAndWeatherLayer = memo(function FogAndWeatherLayer({
  geometry,
  allCells,
  cellSizePx,
  hasFog,
  lighting,
  isDmMode,
  revealedSet,
  activeLosSet,
  visionMode,
  bounds,
}: FogAndWeatherLayerProps) {
  if (!hasFog && lighting === "bright") return null;

  return (
    <Layer listening={false}>
      <Shape
        listening={false}
        perfectDrawEnabled={false}
        sceneFunc={(konvaCtx) => {
          const ctx = konvaCtx._context as CanvasRenderingContext2D;
          const { minX, minY, width, height } = bounds;

          if (lighting === "dim") {
            ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
            ctx.fillRect(minX, minY, width, height);
          } else if (lighting === "darkness") {
            ctx.fillStyle = isDmMode
              ? "rgba(2, 6, 23, 0.36)"
              : "rgba(2, 6, 23, 0.56)";
            ctx.fillRect(minX, minY, width, height);
          } else if (lighting === "magical_darkness") {
            ctx.fillStyle = isDmMode
              ? "rgba(24, 9, 48, 0.46)"
              : "rgba(15, 5, 32, 0.68)";
            ctx.fillRect(minX, minY, width, height);
          }

          if (!hasFog) return;
          for (const coord of allCells) {
            const key = cellKey(coord);
            const inActiveLos = activeLosSet.has(key);
            const explored = revealedSet.has(key);
            const poly = geometry.getCellPolygon(coord, cellSizePx);

            if (inActiveLos) {
              if (visionMode === "dim_grayscale") {
                drawPolygonPath(ctx, poly);
                ctx.fillStyle = "rgba(148, 163, 184, 0.16)";
                ctx.fill();
              }
              continue;
            }

            drawPolygonPath(ctx, poly);
            if (explored) {
              ctx.fillStyle = isDmMode
                ? "rgba(15, 23, 42, 0.28)"
                : "rgba(2, 6, 23, 0.58)";
              ctx.fill();
            } else {
              ctx.fillStyle = isDmMode
                ? "rgba(4, 8, 22, 0.72)"
                : "rgba(2, 6, 23, 0.96)";
              ctx.fill();
              if (isDmMode) {
                ctx.strokeStyle = "rgba(99, 102, 241, 0.24)";
                ctx.lineWidth = 1;
                ctx.stroke();
              }
            }
          }
        }}
      />
    </Layer>
  );
});
