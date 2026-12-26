import { describe, expect, it } from "vitest";
import {
  HexGridEngine,
  SquareGridEngine,
  axialToOffset,
  cellKey,
  createGridGeometry,
  offsetToAxial,
} from "@engine";

describe("HexGridEngine", () => {
  it("convierte axial <-> offset <-> pixel de forma reversible", () => {
    for (const orientation of ["pointy", "flat"] as const) {
      const hex = new HexGridEngine(orientation, 5);
      for (const row of [0, 1, 2, 5]) {
        for (const col of [0, 1, 3, 6]) {
          const axial = offsetToAxial(col, row, orientation);
          expect(axialToOffset(axial, orientation)).toEqual({ col, row });

          const px = hex.cellToPixel(axial, 40);
          expect(hex.pixelToCell(px, 40)).toEqual(axial);
          expect(hex.getCellPolygon(axial, 40)).toHaveLength(6);
        }
      }
    }
  });

  it("mide distancia hexagonal exacta (sin sesgo diagonal) y genera 6 vecinos", () => {
    const hex = new HexGridEngine("pointy", 5);
    expect(hex.getNeighbors({ q: 0, r: 0 })).toHaveLength(6);
    expect(hex.distanceCells({ q: 0, r: 0 }, { q: 2, r: -1 })).toBe(2);
    expect(hex.distanceFeet({ q: 0, r: 0 }, { q: 3, r: -3 })).toBe(15);
    expect(hex.getRange({ q: 0, r: 0 }, 1)).toHaveLength(7);
    expect(hex.getRange({ q: 0, r: 0 }, 2)).toHaveLength(19);
  });

  it("calcula footprints (1, 2, 3+) y plantillas AoE (sphere, cone, line, cube)", () => {
    const hex = new HexGridEngine("pointy", 5);
    expect(hex.getFootprint({ q: 0, r: 0 }, 1)).toHaveLength(1);
    expect(hex.getFootprint({ q: 0, r: 0 }, 2)).toHaveLength(3);
    expect(hex.getFootprint({ q: 0, r: 0 }, 3)).toHaveLength(7);

    const sphere = hex.getAoeCells({
      shape: "sphere",
      origin: { q: 0, r: 0 },
      sizeFeet: 10,
    });
    expect(sphere).toHaveLength(19);

    const cone = hex.getAoeCells({
      shape: "cone",
      origin: { q: 0, r: 0 },
      target: { q: 2, r: 0 },
      sizeFeet: 15,
    });
    expect(cone.length).toBeGreaterThan(2);
    expect(cone.some((c) => c.q === 1 && c.r === 0)).toBe(true);
    expect(cone.some((c) => c.q === 0 && c.r === 0)).toBe(false);

    const line = hex.getAoeCells({
      shape: "line",
      origin: { q: 0, r: 0 },
      target: { q: 4, r: 0 },
      sizeFeet: 20,
      widthFeet: 5,
    });
    expect(line.map(cellKey)).toEqual(
      expect.arrayContaining(["1,0", "2,0", "3,0", "4,0"])
    );
  });

  it("genera bounds rectangulares exactos con listAllCells", () => {
    const hex = new HexGridEngine("pointy", 5);
    const cells = hex.listAllCells(6, 4);
    expect(cells).toHaveLength(24);
    expect(cells.every((c) => hex.isWithinBounds(c, 6, 4))).toBe(true);
  });
});

describe("SquareGridEngine y createGridGeometry", () => {
  it("soporta reglas de distancia 5e_standard y 5_10_5", () => {
    const std = new SquareGridEngine("5e_standard", 5);
    const alt = new SquareGridEngine("5_10_5", 5);

    expect(std.distanceCells({ q: 0, r: 0 }, { q: 2, r: 2 })).toBe(2);
    expect(std.distanceFeet({ q: 0, r: 0 }, { q: 2, r: 2 })).toBe(10);

    // 2 diagonales en 5-10-5: 5 + 10 = 15 pies (3 celdas)
    expect(alt.distanceCells({ q: 0, r: 0 }, { q: 2, r: 2 })).toBe(3);
    expect(alt.distanceFeet({ q: 0, r: 0 }, { q: 2, r: 2 })).toBe(15);
    // 3 diagonales: 5 + 10 + 5 = 20 pies (4 celdas)
    expect(alt.distanceCells({ q: 0, r: 0 }, { q: 3, r: 3 })).toBe(4);
  });

  it("crea geometrías mediante factory y calcula footprints NxN", () => {
    const hex = createGridGeometry({ gridType: "hex" });
    const sq = createGridGeometry({ gridType: "square", squareDiagonalRule: "5_10_5" });

    expect(hex.type).toBe("hex");
    expect(sq.type).toBe("square");
    expect(sq.getFootprint({ q: 1, r: 1 }, 2)).toHaveLength(4);
    expect(sq.getCellPolygon({ q: 1, r: 1 }, 40)).toHaveLength(4);
  });
});
