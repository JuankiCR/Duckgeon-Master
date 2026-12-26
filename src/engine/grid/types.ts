import type { GridType } from "../schemas/grid";

/**
 * Coordenada lógica unificada de celda:
 * - En modo Hexagonal: axial (q, r) con s = -q - r implícito.
 * - En modo Cuadrado: cartesiana (x = q, y = r).
 */
export interface CellCoord {
  q: number;
  r: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export type AoeShape = "sphere" | "cone" | "cube" | "line";

export interface AoeTemplate {
  shape: AoeShape;
  origin: CellCoord;
  target?: CellCoord;
  sizeFeet: number;
  widthFeet?: number;
}

export function cellKey(coord: CellCoord): string {
  return `${coord.q},${coord.r}`;
}

export function parseCellKey(key: string): CellCoord {
  const parts = key.split(",");
  const q = Number(parts[0]);
  const r = Number(parts[1]);
  if (!Number.isFinite(q) || !Number.isFinite(r)) {
    throw new Error(`Clave de celda inválida: "${key}"`);
  }
  return { q: Math.trunc(q), r: Math.trunc(r) };
}

export function sameCell(a: CellCoord, b: CellCoord): boolean {
  return a.q === b.q && a.r === b.r;
}

/**
 * Interfaz agnóstica de geometría de rejilla.
 * Todo el motor táctico (A*, LoS, AoE, distancias) depende solo de este contrato.
 */
export interface IGridGeometry {
  readonly type: GridType;
  readonly feetPerCell: number;

  getNeighbors(coord: CellCoord): CellCoord[];
  distanceCells(a: CellCoord, b: CellCoord): number;
  distanceFeet(a: CellCoord, b: CellCoord): number;

  cellToPixel(coord: CellCoord, cellSizePx: number): Point2D;
  pixelToCell(point: Point2D, cellSizePx: number): CellCoord;
  getCellPolygon(coord: CellCoord, cellSizePx: number): Point2D[];

  getLine(a: CellCoord, b: CellCoord): CellCoord[];
  getRange(center: CellCoord, radiusCells: number): CellCoord[];
  getFootprint(anchor: CellCoord, sizeCells: number): CellCoord[];
  getAoeCells(template: AoeTemplate): CellCoord[];

  isWithinBounds(coord: CellCoord, cols: number, rows: number): boolean;
  listAllCells(cols: number, rows: number): CellCoord[];
}
