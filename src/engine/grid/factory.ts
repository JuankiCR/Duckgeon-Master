import type {
  GridType,
  HexOrientation,
  SquareDiagonalRule,
} from "../schemas/grid";
import { HexGridEngine } from "./hexGrid";
import { SquareGridEngine } from "./squareGrid";
import type { IGridGeometry } from "./types";

export interface GridGeometryOptions {
  gridType: GridType;
  hexOrientation?: HexOrientation;
  squareDiagonalRule?: SquareDiagonalRule;
  feetPerCell?: number;
}

export function createGridGeometry(options: GridGeometryOptions): IGridGeometry {
  const feetPerCell = options.feetPerCell ?? 5;
  if (options.gridType === "square") {
    return new SquareGridEngine(
      options.squareDiagonalRule ?? "5e_standard",
      feetPerCell
    );
  }
  return new HexGridEngine(options.hexOrientation ?? "pointy", feetPerCell);
}
