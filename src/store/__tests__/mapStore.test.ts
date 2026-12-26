import { beforeEach, describe, expect, it } from "vitest";
import { useMapStore } from "../mapStore";

describe("useMapStore", () => {
  beforeEach(() => {
    useMapStore.getState().resetDemoState();
  });

  it("permite pintar terreno y revertir/rehacer con Undo/Redo", () => {
    const store = useMapStore.getState();
    const key = "3,3";
    const original = store.scenes[0]!.tiles[key];

    store.pushHistorySnapshot();
    store.applyTerrainStroke([key], "hazard_fire");
    expect(useMapStore.getState().scenes[0]!.tiles[key]).toBe("hazard_fire");

    useMapStore.getState().undo();
    expect(useMapStore.getState().scenes[0]!.tiles[key]).toBe(original);

    useMapStore.getState().redo();
    expect(useMapStore.getState().scenes[0]!.tiles[key]).toBe("hazard_fire");
  });

  it("cambia en vivo entre rejilla hexagonal y cuadrada, iluminación y clima", () => {
    useMapStore.getState().updateActiveScene({
      gridType: "square",
      squareDiagonalRule: "5_10_5",
      lighting: "darkness",
      weatherId: "niebla_densa",
    });

    const scene = useMapStore.getState().scenes[0]!;
    expect(scene.gridType).toBe("square");
    expect(scene.squareDiagonalRule).toBe("5_10_5");
    expect(scene.lighting).toBe("darkness");
    expect(scene.weatherId).toBe("niebla_densa");
  });

  it("mueve tokens, alterna estados de efecto y edita niebla de guerra", () => {
    useMapStore.getState().moveToken("tok-elara", { q: 2, r: 4 });
    expect(
      useMapStore.getState().tokens.find((t) => t.id === "tok-elara")?.coord
    ).toEqual({ q: 2, r: 4 });

    useMapStore.getState().toggleTokenEffect("tok-elara", "cegado");
    expect(
      useMapStore.getState().tokens.find((t) => t.id === "tok-elara")?.activeEffectIds
    ).toContain("cegado");

    useMapStore.getState().toggleTokenEffect("tok-elara", "cegado");
    expect(
      useMapStore.getState().tokens.find((t) => t.id === "tok-elara")?.activeEffectIds
    ).not.toContain("cegado");

    useMapStore.getState().applyFogStroke(["1,1", "2,1"], "reveal");
    expect(useMapStore.getState().scenes[0]!.revealedKeys).toEqual(
      expect.arrayContaining(["1,1", "2,1"])
    );
    useMapStore.getState().applyFogStroke(["1,1"], "hide");
    expect(useMapStore.getState().scenes[0]!.revealedKeys).not.toContain("1,1");
  });
});
