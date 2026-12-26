import { describe, expect, it } from "vitest";
import {
  BUILTIN_TERRAINS,
  createPortalPair,
  findPortalAtCoord,
  ScenePortalSchema,
  TerrainDefinitionSchema,
} from "@engine";

describe("BUILTIN_TERRAINS", () => {
  it("todos los terrenos y objetos cumplen TerrainDefinitionSchema y tienen ID único", () => {
    const ids = new Set<string>();
    for (const t of BUILTIN_TERRAINS) {
      const parsed = TerrainDefinitionSchema.safeParse(t);
      expect(parsed.success, `Terreno inválido: ${t.id}`).toBe(true);
      expect(ids.has(t.id), `ID duplicado: ${t.id}`).toBe(false);
      ids.add(t.id);
    }
    expect(ids.has("cover_bar")).toBe(true);
    expect(ids.has("cover_altar")).toBe(true);
    expect(ids.has("cover_sarcophagus")).toBe(true);
    expect(ids.has("cover_mirror")).toBe(true);
    expect(ids.has("door_iron_closed")).toBe(true);
    expect(ids.has("hazard_brazier")).toBe(true);
    expect(ids.has("floor_stairs_down")).toBe(true);
  });
});

describe("ScenePortal helpers", () => {
  it("valida portales y encuentra portal exacto por coordenada", () => {
    const { sourcePortal } = createPortalPair({
      idPrefix: "p1",
      sourceSceneId: "scene-tavern",
      sourceCoord: { q: 5, r: 10 },
      sourceLabel: "Salida al bosque",
      targetSceneId: "scene-forest",
      targetCoord: { q: 2, r: 1 },
      bidirectional: false,
    });

    expect(ScenePortalSchema.safeParse(sourcePortal).success).toBe(true);
    expect(findPortalAtCoord([sourcePortal], { q: 5, r: 10 })?.id).toBe("p1-a");
    expect(findPortalAtCoord([sourcePortal], { q: 5, r: 9 })).toBeNull();
  });

  it("crea pareja bidireccional coherente entre dos escenas", () => {
    const pair = createPortalPair({
      idPrefix: "door",
      sourceSceneId: "scene-a",
      sourceCoord: { q: 3, r: 4 },
      sourceLabel: "A la Cripta",
      targetSceneId: "scene-b",
      targetCoord: { q: 0, r: 2 },
      targetLabel: "Salir a la Taberna",
      bidirectional: true,
      colorHex: "#22d3ee",
    });

    expect(pair.sourcePortal.targetSceneId).toBe("scene-b");
    expect(pair.sourcePortal.targetCoord).toEqual({ q: 0, r: 2 });
    expect(pair.returnPortal).toBeDefined();
    expect(pair.returnPortal?.coord).toEqual({ q: 0, r: 2 });
    expect(pair.returnPortal?.targetSceneId).toBe("scene-a");
    expect(pair.returnPortal?.targetCoord).toEqual({ q: 3, r: 4 });
  });
});
