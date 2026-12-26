import type { HexOrientation } from "../schemas/grid";
import {
  cellKey,
  sameCell,
  type AoeTemplate,
  type CellCoord,
  type IGridGeometry,
  type Point2D,
} from "./types";

const SQRT3 = Math.sqrt(3);

const HEX_DIRECTIONS: readonly CellCoord[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function cubeRound(qf: number, rf: number, sf: number): CellCoord {
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);

  const qDiff = Math.abs(q - qf);
  const rDiff = Math.abs(r - rf);
  const sDiff = Math.abs(s - sf);

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s;
  } else if (rDiff > sDiff) {
    r = -q - s;
  }
  return { q: q === 0 ? 0 : q, r: r === 0 ? 0 : r };
}

/**
 * Convierte axial (q, r) a offset rectangular (col, row):
 * - pointy-top -> odd-r
 * - flat-top   -> odd-q
 */
export function axialToOffset(
  coord: CellCoord,
  orientation: HexOrientation
): { col: number; row: number } {
  if (orientation === "pointy") {
    const col = coord.q + ((coord.r - (coord.r & 1)) >> 1);
    return { col, row: coord.r };
  }
  const row = coord.r + ((coord.q - (coord.q & 1)) >> 1);
  return { col: coord.q, row };
}

export function offsetToAxial(
  col: number,
  row: number,
  orientation: HexOrientation
): CellCoord {
  if (orientation === "pointy") {
    const q = col - ((row - (row & 1)) >> 1);
    return { q, r: row };
  }
  const r = row - ((col - (col & 1)) >> 1);
  return { q: col, r };
}

function pointToSegmentDistance(
  p: Point2D,
  a: Point2D,
  b: Point2D
): { dist: number; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return { dist: Math.hypot(p.x - a.x, p.y - a.y), t: 0 };
  }
  const rawT = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  const t = Math.max(0, Math.min(1, rawT));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return { dist: Math.hypot(p.x - projX, p.y - projY), t: rawT };
}

export class HexGridEngine implements IGridGeometry {
  readonly type = "hex" as const;

  constructor(
    readonly orientation: HexOrientation = "pointy",
    readonly feetPerCell: number = 5
  ) {}

  getNeighbors(coord: CellCoord): CellCoord[] {
    return HEX_DIRECTIONS.map((d) => ({ q: coord.q + d.q, r: coord.r + d.r }));
  }

  distanceCells(a: CellCoord, b: CellCoord): number {
    const dq = a.q - b.q;
    const dr = a.r - b.r;
    const ds = -a.q - a.r - (-b.q - b.r);
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2;
  }

  distanceFeet(a: CellCoord, b: CellCoord): number {
    return this.distanceCells(a, b) * this.feetPerCell;
  }

  cellToPixel(coord: CellCoord, cellSizePx: number): Point2D {
    if (this.orientation === "pointy") {
      return {
        x: cellSizePx * (SQRT3 * coord.q + (SQRT3 / 2) * coord.r),
        y: cellSizePx * (1.5 * coord.r),
      };
    }
    return {
      x: cellSizePx * (1.5 * coord.q),
      y: cellSizePx * ((SQRT3 / 2) * coord.q + SQRT3 * coord.r),
    };
  }

  pixelToCell(point: Point2D, cellSizePx: number): CellCoord {
    const size = cellSizePx || 1;
    let qf: number;
    let rf: number;
    if (this.orientation === "pointy") {
      qf = ((SQRT3 / 3) * point.x - (1 / 3) * point.y) / size;
      rf = ((2 / 3) * point.y) / size;
    } else {
      qf = ((2 / 3) * point.x) / size;
      rf = (-(1 / 3) * point.x + (SQRT3 / 3) * point.y) / size;
    }
    return cubeRound(qf, rf, -qf - rf);
  }

  getCellPolygon(coord: CellCoord, cellSizePx: number): Point2D[] {
    const center = this.cellToPixel(coord, cellSizePx);
    const angleOffsetDeg = this.orientation === "pointy" ? -30 : 0;
    const vertices: Point2D[] = [];
    for (let i = 0; i < 6; i++) {
      const rad = ((60 * i + angleOffsetDeg) * Math.PI) / 180;
      vertices.push({
        x: center.x + cellSizePx * Math.cos(rad),
        y: center.y + cellSizePx * Math.sin(rad),
      });
    }
    return vertices;
  }

  getLine(a: CellCoord, b: CellCoord): CellCoord[] {
    const n = this.distanceCells(a, b);
    if (n === 0) return [{ q: a.q, r: a.r }];

    const results: CellCoord[] = [];
    // Nudge determinista para evitar empates ambiguos en aristas de hexágono
    const aq = a.q + 1e-6;
    const ar = a.r + 2e-6;
    const as = -aq - ar;
    const bq = b.q + 1e-6;
    const br = b.r + 2e-6;
    const bs = -bq - br;

    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const qf = aq + (bq - aq) * t;
      const rf = ar + (br - ar) * t;
      const sf = as + (bs - as) * t;
      results.push(cubeRound(qf, rf, sf));
    }
    return results;
  }

  getRange(center: CellCoord, radiusCells: number): CellCoord[] {
    const rad = Math.max(0, Math.floor(radiusCells));
    const cells: CellCoord[] = [];
    for (let dq = -rad; dq <= rad; dq++) {
      const rMin = Math.max(-rad, -dq - rad);
      const rMax = Math.min(rad, -dq + rad);
      for (let dr = rMin; dr <= rMax; dr++) {
        cells.push({ q: center.q + dq, r: center.r + dr });
      }
    }
    return cells;
  }

  getFootprint(anchor: CellCoord, sizeCells: number): CellCoord[] {
    if (sizeCells <= 1) return [{ q: anchor.q, r: anchor.r }];
    if (sizeCells === 2) {
      // Bloque triangular compacto de 3 hexágonos para criaturas Grandes
      return [
        { q: anchor.q, r: anchor.r },
        { q: anchor.q + 1, r: anchor.r },
        { q: anchor.q, r: anchor.r + 1 },
      ];
    }
    // Anillo de radio 1 (7 hexágonos) para criaturas Enormes+
    return this.getRange(anchor, 1);
  }

  getAoeCells(template: AoeTemplate): CellCoord[] {
    const radiusCells = Math.max(0, template.sizeFeet / this.feetPerCell);
    const scale = 1;

    if (template.shape === "sphere") {
      return this.getRange(template.origin, Math.ceil(radiusCells)).filter(
        (c) => this.distanceFeet(template.origin, c) <= template.sizeFeet
      );
    }

    const originPx = this.cellToPixel(template.origin, scale);
    const targetCell = template.target ?? {
      q: template.origin.q + 1,
      r: template.origin.r,
    };
    const rawTargetPx = this.cellToPixel(targetCell, scale);
    let dirX = rawTargetPx.x - originPx.x;
    let dirY = rawTargetPx.y - originPx.y;
    const dirLen = Math.hypot(dirX, dirY);
    if (dirLen === 0) {
      dirX = 1;
      dirY = 0;
    } else {
      dirX /= dirLen;
      dirY /= dirLen;
    }

    // Espacio píxel aproximado: distancia entre centros adyacentes = sqrt(3) * scale
    const cellCenterSpacing = SQRT3 * scale;
    const maxWorldDist = radiusCells * cellCenterSpacing;
    const candidates = this.getRange(template.origin, Math.ceil(radiusCells) + 1);

    if (template.shape === "cone") {
      const halfAngleRad = (30 * Math.PI) / 180; // Cono ~60° (alineado a abanico hex)
      const cosThreshold = Math.cos(halfAngleRad);
      return candidates.filter((c) => {
        if (sameCell(c, template.origin)) return false;
        const p = this.cellToPixel(c, scale);
        const vx = p.x - originPx.x;
        const vy = p.y - originPx.y;
        const dist = Math.hypot(vx, vy);
        if (dist === 0 || dist > maxWorldDist + cellCenterSpacing * 0.25) {
          return false;
        }
        const dot = (vx / dist) * dirX + (vy / dist) * dirY;
        return dot >= cosThreshold - 1e-6;
      });
    }

    if (template.shape === "line") {
      const widthCells = (template.widthFeet ?? this.feetPerCell) / this.feetPerCell;
      const halfWidth = (widthCells * cellCenterSpacing) / 2;
      const endPx: Point2D = {
        x: originPx.x + dirX * maxWorldDist,
        y: originPx.y + dirY * maxWorldDist,
      };
      return candidates.filter((c) => {
        if (sameCell(c, template.origin)) return false;
        const p = this.cellToPixel(c, scale);
        const { dist, t } = pointToSegmentDistance(p, originPx, endPx);
        return t >= -0.05 && t <= 1.05 && dist <= halfWidth + 0.05;
      });
    }

    // 'cube': proyectado hacia target con lado = sizeFeet
    const sideWorld = maxWorldDist;
    const perpX = -dirY;
    const perpY = dirX;
    const centerPx: Point2D = {
      x: originPx.x + dirX * (sideWorld / 2),
      y: originPx.y + dirY * (sideWorld / 2),
    };
    const result: CellCoord[] = [];
    const seen = new Set<string>();
    const searchCenter = this.pixelToCell(centerPx, scale);
    for (const c of this.getRange(searchCenter, Math.ceil(radiusCells) + 1)) {
      const p = this.cellToPixel(c, scale);
      const rx = p.x - centerPx.x;
      const ry = p.y - centerPx.y;
      const along = Math.abs(rx * dirX + ry * dirY);
      const across = Math.abs(rx * perpX + ry * perpY);
      if (along <= sideWorld / 2 + 0.05 && across <= sideWorld / 2 + 0.05) {
        const k = cellKey(c);
        if (!seen.has(k)) {
          seen.add(k);
          result.push(c);
        }
      }
    }
    return result;
  }

  isWithinBounds(coord: CellCoord, cols: number, rows: number): boolean {
    const { col, row } = axialToOffset(coord, this.orientation);
    return col >= 0 && col < cols && row >= 0 && row < rows;
  }

  listAllCells(cols: number, rows: number): CellCoord[] {
    const cells: CellCoord[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        cells.push(offsetToAxial(col, row, this.orientation));
      }
    }
    return cells;
  }
}
