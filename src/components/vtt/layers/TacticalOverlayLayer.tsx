"use client";

import { memo, useMemo } from "react";
import { Layer, Shape } from "react-konva";
import {
  cellKey,
  checkLineOfShot,
  type CellCoord,
  type FindPathResult,
  type IGridGeometry,
  type TerrainRegistry,
} from "@engine";
import type { VttTool } from "@/store/mapStore";

export interface ArmedOverlayData {
  origin: CellCoord;
  rangeNormalFeet: number;
  rangeMaxFeet?: number;
  color: string;
  hoveredTargetInfo?: {
    coord: CellCoord;
    label: string;
    valid: boolean;
  } | null;
}

interface TacticalOverlayLayerProps {
  geometry: IGridGeometry;
  allCells: readonly CellCoord[];
  cellSizePx: number;
  activeTool: VttTool;
  hoveredCell: CellCoord | null;
  brushRadius: 0 | 1;
  inCombat: boolean;
  reachableCosts: ReadonlyMap<string, number>;
  pathPreview: FindPathResult | null;
  tokenSpeedFeet: number;
  armedOverlay?: ArmedOverlayData | null;
  tiles?: Readonly<Record<string, string>>;
  terrainRegistry?: TerrainRegistry;
  aoeCells: readonly CellCoord[];
  measureOrigin: CellCoord | null;
}

function tracePoly(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<{ x: number; y: number }>
) {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i]!.x, points[i]!.y);
  }
  ctx.closePath();
}

export const TacticalOverlayLayer = memo(function TacticalOverlayLayer({
  geometry,
  allCells,
  cellSizePx,
  activeTool,
  hoveredCell,
  brushRadius,
  inCombat,
  reachableCosts,
  pathPreview,
  tokenSpeedFeet,
  armedOverlay,
  tiles,
  terrainRegistry,
  aoeCells,
  measureOrigin,
}: TacticalOverlayLayerProps) {
  const armedRangeCells = useMemo(() => {
    if (!armedOverlay) return null;
    const originKey = cellKey(armedOverlay.origin);
    const normal: CellCoord[] = [];
    const long: CellCoord[] = [];
    const maxR = armedOverlay.rangeMaxFeet ?? armedOverlay.rangeNormalFeet;

    for (const cell of allCells) {
      if (cellKey(cell) === originKey) continue;
      const dist = geometry.distanceFeet(armedOverlay.origin, cell);
      if (dist > maxR) continue;
      if (tiles && terrainRegistry) {
        const los = checkLineOfShot({
          geometry,
          origin: armedOverlay.origin,
          target: cell,
          tiles: tiles as Record<string, string>,
          terrainRegistry,
        });
        if (los.isBlocked) continue;
      }
      if (dist <= armedOverlay.rangeNormalFeet) normal.push(cell);
      else long.push(cell);
    }
    return { normal, long };
  }, [
    allCells,
    armedOverlay?.origin.q,
    armedOverlay?.origin.r,
    armedOverlay?.rangeNormalFeet,
    armedOverlay?.rangeMaxFeet,
    armedOverlay,
    geometry,
    tiles,
    terrainRegistry,
  ]);

  return (
    <Layer listening={false}>
      <Shape
        listening={false}
        perfectDrawEnabled={false}
        sceneFunc={(konvaCtx) => {
          const ctx = konvaCtx._context as CanvasRenderingContext2D;

          // Rango de ataque/conjuro fiel a la cuadrícula (hexagonal o cuadrada)
          if (armedOverlay && armedRangeCells) {
            ctx.save();
            for (const cell of armedRangeCells.long) {
              tracePoly(ctx, geometry.getCellPolygon(cell, cellSizePx));
              ctx.fillStyle = "rgba(250, 204, 21, 0.08)";
              ctx.fill();
              ctx.strokeStyle = "rgba(250, 204, 21, 0.3)";
              ctx.lineWidth = 1;
              ctx.stroke();
            }

            const normalFill =
              armedOverlay.color === "#38bdf8"
                ? "rgba(56, 189, 248, 0.16)"
                : armedOverlay.color === "#34d399"
                  ? "rgba(52, 211, 153, 0.16)"
                  : armedOverlay.color === "#c084fc"
                    ? "rgba(192, 132, 252, 0.16)"
                    : "rgba(245, 158, 11, 0.18)";

            for (const cell of armedRangeCells.normal) {
              tracePoly(ctx, geometry.getCellPolygon(cell, cellSizePx));
              ctx.fillStyle = normalFill;
              ctx.fill();
              ctx.strokeStyle = armedOverlay.color;
              ctx.globalAlpha = 0.65;
              ctx.lineWidth = 1.4;
              ctx.stroke();
              ctx.globalAlpha = 1;
            }

            const h = armedOverlay.hoveredTargetInfo;
            if (h) {
              const tPt = geometry.cellToPixel(h.coord, cellSizePx);
              tracePoly(ctx, geometry.getCellPolygon(h.coord, cellSizePx));
              ctx.strokeStyle = h.valid ? "#22c55e" : "#ef4444";
              ctx.lineWidth = 2.6;
              ctx.stroke();

              ctx.font = "bold 10px sans-serif";
              const w = Math.max(66, ctx.measureText(h.label).width + 12);
              ctx.fillStyle = "rgba(2, 6, 23, 0.92)";
              ctx.fillRect(tPt.x - w / 2, tPt.y - cellSizePx * 0.92, w, 17);
              ctx.strokeStyle = h.valid ? "#22c55e" : "#ef4444";
              ctx.lineWidth = 1;
              ctx.strokeRect(tPt.x - w / 2, tPt.y - cellSizePx * 0.92, w, 17);
              ctx.fillStyle = h.valid ? "#86efac" : "#fca5a5";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(h.label, tPt.x, tPt.y - cellSizePx * 0.92 + 8.5);
            }
            ctx.restore();
          }

          // Casillas alcanzables por Dijkstra (exploración y combate)
          if (!armedOverlay && activeTool === "select" && reachableCosts.size > 0) {
            for (const key of reachableCosts.keys()) {
              const [qStr, rStr] = key.split(",");
              const coord = { q: Number(qStr), r: Number(rStr) };
              tracePoly(ctx, geometry.getCellPolygon(coord, cellSizePx));
              ctx.fillStyle = "rgba(56, 189, 248, 0.16)";
              ctx.fill();
            }
          }

          // Plantilla AoE
          if (activeTool === "aoe" && aoeCells.length > 0) {
            for (const coord of aoeCells) {
              tracePoly(ctx, geometry.getCellPolygon(coord, cellSizePx));
              ctx.fillStyle = "rgba(249, 115, 22, 0.30)";
              ctx.fill();
              ctx.strokeStyle = "rgba(251, 146, 60, 0.85)";
              ctx.lineWidth = 1.5;
              ctx.stroke();
            }
          }

          // Ruta A* + coste en pies + alertas de ataque de oportunidad
          if (!armedOverlay && activeTool === "select" && pathPreview?.reachable && pathPreview.path.length > 1) {
            const withinSpeed = pathPreview.totalCostFeet <= tokenSpeedFeet;
            ctx.strokeStyle = withinSpeed ? "#22c55e" : "#ef4444";
            ctx.lineWidth = 3;
            ctx.beginPath();
            pathPreview.path.forEach((step, idx) => {
              const pt = geometry.cellToPixel(step, cellSizePx);
              if (idx === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            });
            ctx.stroke();

            ctx.fillStyle = withinSpeed ? "#86efac" : "#fca5a5";
            for (let i = 1; i < pathPreview.path.length; i++) {
              const pt = geometry.cellToPixel(pathPreview.path[i]!, cellSizePx);
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
              ctx.fill();
            }

            if (inCombat) {
              for (const threat of pathPreview.opportunityAttackThreats) {
                const pt = geometry.cellToPixel(threat.leavingCoord, cellSizePx);
                ctx.fillStyle = "#dc2626";
                ctx.beginPath();
                ctx.arc(pt.x + cellSizePx * 0.28, pt.y - cellSizePx * 0.28, 8, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#fff";
                ctx.font = "bold 11px sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText("!", pt.x + cellSizePx * 0.28, pt.y - cellSizePx * 0.28);
              }
            }

            const end = pathPreview.path[pathPreview.path.length - 1]!;
            const endPt = geometry.cellToPixel(end, cellSizePx);
            ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
            ctx.fillRect(endPt.x - 24, endPt.y - cellSizePx * 0.85, 48, 18);
            ctx.fillStyle = withinSpeed ? "#86efac" : "#fca5a5";
            ctx.font = "bold 11px monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(`${pathPreview.totalCostFeet} ft`, endPt.x, endPt.y - cellSizePx * 0.85 + 9);
          }

          // Regla de medición
          if (activeTool === "measure" && measureOrigin && hoveredCell) {
            const p0 = geometry.cellToPixel(measureOrigin, cellSizePx);
            const p1 = geometry.cellToPixel(hoveredCell, cellSizePx);
            const dist = geometry.distanceFeet(measureOrigin, hoveredCell);
            ctx.strokeStyle = "#facc15";
            ctx.lineWidth = 2.5;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
            ctx.setLineDash([]);

            const midX = (p0.x + p1.x) / 2;
            const midY = (p0.y + p1.y) / 2;
            ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
            ctx.fillRect(midX - 28, midY - 11, 56, 20);
            ctx.fillStyle = "#fde047";
            ctx.font = "bold 11px monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(`${dist} ft`, midX, midY - 1);
          }

          // Resaltado de celda/brocha bajo cursor
          if (hoveredCell) {
            const cells =
              (activeTool === "paint" ||
                activeTool === "erase" ||
                activeTool === "fog_reveal" ||
                activeTool === "fog_hide") &&
              brushRadius > 0
                ? geometry.getRange(hoveredCell, brushRadius)
                : [hoveredCell];
            const seen = new Set<string>();
            for (const c of cells) {
              const k = cellKey(c);
              if (seen.has(k)) continue;
              seen.add(k);
              tracePoly(ctx, geometry.getCellPolygon(c, cellSizePx));
              ctx.strokeStyle = "rgba(251, 191, 36, 0.9)";
              ctx.lineWidth = 2;
              ctx.stroke();
            }
          }
        }}
      />
    </Layer>
  );
});
