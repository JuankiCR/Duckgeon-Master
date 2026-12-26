import type { SquareDiagonalRule } from "../schemas/grid";
import {
  sameCell,
  type AoeTemplate,
  type CellCoord,
  type IGridGeometry,
  type Point2D,
} from "./types";

const SQUARE_DIRECTIONS: readonly CellCoord[] = [
  { q: 0, r: -1 },
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 0 },
  { q: 1, r: -1 },
  { q: 1, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: -1 },
];

export class SquareGridEngine implements IGridGeometry {
  readonly type = "square" as const;

  constructor(
    readonly diagonalRule: SquareDiagonalRule = "5e_standard",
    readonly feetPerCell: number = 5
  ) {}

  getNeighbors(coord: CellCoord): CellCoord[] {
    return SQUARE_DIRECTIONS.map((d) => ({ q: coord.q + d.q, r: coord.r + d.r }));
  }

  distanceCells(a: CellCoord, b: CellCoord): number {
    const dx = Math.abs(a.q - b.q);
    const dy = Math.abs(a.r - b.r);
    if (this.diagonalRule === "5_10_5") {
      const diag = Math.min(dx, dy);
      const straight = Math.max(dx, dy) - diag;
      // Cada par diagonal cuesta 3 celdas (15 pies) -> 5, 10, 5, 10...
      return straight + diag + Math.floor(diag / 2);
    }
    return Math.max(dx, dy);
  }

  distanceFeet(a: CellCoord, b: CellCoord): number {
    return this.distanceCells(a, b) * this.feetPerCell;
  }

  cellToPixel(coord: CellCoord, cellSizePx: number): Point2D {
    return {
      x: (coord.q + 0.5) * cellSizePx,
      y: (coord.r + 0.5) * cellSizePx,
    };
  }

  pixelToCell(point: Point2D, cellSizePx: number): CellCoord {
    const size = cellSizePx || 1;
    return {
      q: Math.floor(point.x / size),
      r: Math.floor(point.y / size),
    };
  }

  getCellPolygon(coord: CellCoord, cellSizePx: number): Point2D[] {
    const x = coord.q * cellSizePx;
    const y = coord.r * cellSizePx;
    return [
      { x, y },
      { x: x + cellSizePx, y },
      { x: x + cellSizePx, y: y + cellSizePx },
      { x, y: y + cellSizePx },
    ];
  }

  getLine(a: CellCoord, b: CellCoord): CellCoord[] {
    const points: CellCoord[] = [];
    let x0 = a.q;
    let y0 = a.r;
    const x1 = b.q;
    const y1 = b.r;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      points.push({ q: x0, r: y0 });
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        y0 += sy;
      }
    }
    return points;
  }

  getRange(center: CellCoord, radiusCells: number): CellCoord[] {
    const rad = Math.max(0, Math.floor(radiusCells));
    const cells: CellCoord[] = [];
    for (let dq = -rad; dq <= rad; dq++) {
      for (let dr = -rad; dr <= rad; dr++) {
        const candidate = { q: center.q + dq, r: center.r + dr };
        if (this.distanceCells(center, candidate) <= rad) {
          cells.push(candidate);
        }
      }
    }
    return cells;
  }

  getFootprint(anchor: CellCoord, sizeCells: number): CellCoord[] {
    const size = Math.max(1, Math.floor(sizeCells));
    const cells: CellCoord[] = [];
    for (let dq = 0; dq < size; dq++) {
      for (let dr = 0; dr < size; dr++) {
        cells.push({ q: anchor.q + dq, r: anchor.r + dr });
      }
    }
    return cells;
  }

  getAoeCells(template: AoeTemplate): CellCoord[] {
    const radiusCells = Math.max(0, template.sizeFeet / this.feetPerCell);

    if (template.shape === "sphere") {
      return this.getRange(template.origin, Math.ceil(radiusCells)).filter(
        (c) => this.distanceFeet(template.origin, c) <= template.sizeFeet
      );
    }

    const target = template.target ?? {
      q: template.origin.q + 1,
      r: template.origin.r,
    };
    let dirX = target.q - template.origin.q;
    let dirY = target.r - template.origin.r;
    const len = Math.hypot(dirX, dirY);
    if (len === 0) {
      dirX = 1;
      dirY = 0;
    } else {
      dirX /= len;
      dirY /= len;
    }

    const searchRad = Math.ceil(radiusCells) + 1;
    const cells: CellCoord[] = [];

    if (template.shape === "cone") {
      const cosHalf = Math.cos((26.565 * Math.PI) / 180); // Cono 5e (~53.1°)
      for (let dq = -searchRad; dq <= searchRad; dq++) {
        for (let dr = -searchRad; dr <= searchRad; dr++) {
          if (dq === 0 && dr === 0) continue;
          const dist = Math.hypot(dq, dr);
          if (dist > radiusCells + 0.25) continue;
          const dot = (dq / dist) * dirX + (dr / dist) * dirY;
          if (dot >= cosHalf - 1e-6) {
            cells.push({ q: template.origin.q + dq, r: template.origin.r + dr });
          }
        }
      }
      return cells;
    }

    if (template.shape === "line") {
      const halfWidth =
        Math.max(this.feetPerCell, template.widthFeet ?? this.feetPerCell) /
        this.feetPerCell /
        2;
      for (let dq = -searchRad; dq <= searchRad; dq++) {
        for (let dr = -searchRad; dr <= searchRad; dr++) {
          const candidate = {
            q: template.origin.q + dq,
            r: template.origin.r + dr,
          };
          if (sameCell(candidate, template.origin)) continue;
          const proj = dq * dirX + dr * dirY;
          const perp = Math.abs(dq * -dirY + dr * dirX);
          if (proj >= 0 && proj <= radiusCells + 0.1 && perp <= halfWidth + 0.05) {
            cells.push(candidate);
          }
        }
      }
      return cells;
    }

    // 'cube': proyectado desde origin en dirección target
    const side = Math.max(1, Math.round(radiusCells));
    const centerX = template.origin.q + dirX * (side / 2);
    const centerY = template.origin.r + dirY * (side / 2);
    for (let q = Math.floor(centerX - side); q <= Math.ceil(centerX + side); q++) {
      for (let r = Math.floor(centerY - side); r <= Math.ceil(centerY + side); r++) {
        if (
          Math.abs(q - centerX) <= side / 2 + 0.01 &&
          Math.abs(r - centerY) <= side / 2 + 0.01
        ) {
          cells.push({ q, r });
        }
      }
    }
    return cells;
  }

  isWithinBounds(coord: CellCoord, cols: number, rows: number): boolean {
    return coord.q >= 0 && coord.q < cols && coord.r >= 0 && coord.r < rows;
  }

  listAllCells(cols: number, rows: number): CellCoord[] {
    const cells: CellCoord[] = [];
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        cells.push({ q, r });
      }
    }
    return cells;
  }
}
