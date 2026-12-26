"use client";

import { memo } from "react";
import { Layer, Shape } from "react-konva";
import {
  cellKey,
  type CellCoord,
  type EffectiveVisionMode,
  type IGridGeometry,
  type LightingLevel,
  type LightSourceOnMap,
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
  lightSources?: readonly LightSourceOnMap[];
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
  lightSources = [],
  bounds,
}: FogAndWeatherLayerProps) {
  if (!hasFog && lighting === "bright" && lightSources.length === 0) return null;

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

          // Halos suaves de luz dinámica (antorchas, linternas, hogueras)
          if (lightSources.length > 0 && lighting !== "bright") {
            ctx.save();
            ctx.globalCompositeOperation = "screen";
            for (const src of lightSources) {
              const radiusFeet = src.brightRadiusFeet + (src.dimRadiusFeet ?? 0);
              if (radiusFeet <= 0) continue;
              const center = geometry.cellToPixel(src.coord, cellSizePx);
              const pxRadius = (radiusFeet / geometry.feetPerCell) * cellSizePx * 1.45;
              const grad = ctx.createRadialGradient(
                center.x,
                center.y,
                cellSizePx * 0.2,
                center.x,
                center.y,
                pxRadius
              );
              grad.addColorStop(0, "rgba(253, 224, 71, 0.28)");
              grad.addColorStop(0.5, "rgba(245, 158, 11, 0.12)");
              grad.addColorStop(1, "rgba(245, 158, 11, 0)");
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(center.x, center.y, pxRadius, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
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
