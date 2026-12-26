import { describe, expect, it } from "vitest";
import {
  HexGridEngine,
  SquareGridEngine,
  calculateLineOfSight,
  calculateReachableCells,
  cellKey,
  checkLineOfShot,
  createDefaultEngineRegistries,
  createDefaultTerrainRegistry,
  findPath,
} from "@engine";

describe("Pathfinding A* y Reachable Cells", () => {
  const terrains = createDefaultTerrainRegistry();

  it("rodea muros en rejilla hexagonal y detecta terreno difícil x2", () => {
    const hex = new HexGridEngine("pointy", 5);
    const tiles: Record<string, string> = {
      [cellKey({ q: 1, r: 0 })]: "wall_stone",
      [cellKey({ q: 1, r: -1 })]: "difficult_rubble",
    };

    const res = findPath({
      geometry: hex,
      start: { q: 0, r: 0 },
      goal: { q: 2, r: 0 },
      cols: 8,
      rows: 8,
      tiles,
      terrainRegistry: terrains,
    });

    expect(res.reachable).toBe(true);
    expect(res.path.map(cellKey)).not.toContain("1,0");
    // Ruta limpia por (0,1)->(1,1)->(2,0) cuesta 15 pies (evita escombro de 10 pies)
    expect(res.totalCostFeet).toBe(15);
  });

  it("bloquea corte de esquina diagonal en rejilla cuadrada", () => {
    const sq = new SquareGridEngine("5e_standard", 5);
    const tiles: Record<string, string> = {
      "1,0": "wall_stone",
      "0,1": "wall_stone",
    };

    const res = findPath({
      geometry: sq,
      start: { q: 0, r: 0 },
      goal: { q: 1, r: 1 },
      cols: 4,
      rows: 4,
      tiles,
      terrainRegistry: terrains,
    });

    expect(res.reachable).toBe(false);
  });

  it("respeta tamaño de criatura (2x2) y detecta ataques de oportunidad", () => {
    const sq = new SquareGridEngine("5e_standard", 5);
    const res = findPath({
      geometry: sq,
      start: { q: 0, r: 0 },
      goal: { q: 3, r: 0 },
      cols: 6,
      rows: 6,
      tiles: { "2,0": "wall_stone" },
      terrainRegistry: terrains,
      sizeCells: 2,
      hostileThreatZones: [{ tokenId: "goblin-1", coord: { q: 0, r: 2 }, reachFeet: 10 }],
    });

    expect(res.reachable).toBe(true);
    expect(res.opportunityAttackThreats.length).toBeGreaterThan(0);
    expect(res.opportunityAttackThreats[0]!.fromTokenId).toBe("goblin-1");
  });

  it("limita celdas alcanzables considerando multiplicador de clima", () => {
    const sq = new SquareGridEngine("5e_standard", 5);
    const reachable = calculateReachableCells({
      geometry: sq,
      start: { q: 2, r: 2 },
      maxMovementFeet: 20,
      cols: 6,
      rows: 6,
      tiles: {},
      terrainRegistry: terrains,
      weatherMovementMultiplier: 2, // Tormenta de nieve: cada casilla cuesta 10 pies
    });

    expect(reachable.get("4,2")).toBe(20);
    expect(reachable.has("5,2")).toBe(false);
  });
});

describe("Line of Sight y Line of Shot", () => {
  const terrains = createDefaultTerrainRegistry();
  const registries = createDefaultEngineRegistries();

  it("integra sentidos, Cegado, Niebla densa y Vista del Diablo con muros", () => {
    const hex = new HexGridEngine("pointy", 5);
    const tiles: Record<string, string> = {
      "2,0": "wall_stone",
    };

    const normalBright = calculateLineOfSight({
      geometry: hex,
      origin: { q: 0, r: 0 },
      cols: 10,
      rows: 10,
      tiles,
      terrainRegistry: terrains,
      baseSenses: [{ type: "normal", rangeFeet: 30 }],
      environment: { lighting: "bright" },
    });
    expect(normalBright.visibleKeys.has("2,0")).toBe(true); // Se ve el muro
    expect(normalBright.visibleKeys.has("3,0")).toBe(false); // No detrás del muro

    const blinded = calculateLineOfSight({
      geometry: hex,
      origin: { q: 0, r: 0 },
      cols: 10,
      rows: 10,
      tiles,
      terrainRegistry: terrains,
      baseSenses: [{ type: "normal", rangeFeet: 60 }],
      activeEffects: [registries.statusEffects.getOrThrow("cegado")],
      environment: { lighting: "bright" },
    });
    expect(blinded.vision.effectiveRangeFeet).toBe(0);
    expect(blinded.visibleKeys.size).toBe(1);

    const foggy = calculateLineOfSight({
      geometry: hex,
      origin: { q: 0, r: 0 },
      cols: 10,
      rows: 10,
      tiles: {},
      terrainRegistry: terrains,
      baseSenses: [{ type: "normal", rangeFeet: 60 }],
      environment: {
        lighting: "bright",
        weather: registries.weathers.getOrThrow("niebla_densa"),
      },
    });
    expect(foggy.vision.effectiveRangeFeet).toBe(15);
    expect(foggy.visibleKeys.has("3,0")).toBe(true);
    expect(foggy.visibleKeys.has("4,0")).toBe(false);
  });

  it("evalúa bloqueo y cobertura (+2/+5 CA) en checkLineOfShot", () => {
    const sq = new SquareGridEngine("5e_standard", 5);
    const blocked = checkLineOfShot({
      geometry: sq,
      origin: { q: 0, r: 0 },
      target: { q: 4, r: 0 },
      tiles: { "2,0": "wall_stone" },
      terrainRegistry: terrains,
    });
    expect(blocked.isBlocked).toBe(true);
    expect(blocked.coverBonusAc).toBe(5);

    const halfCover = checkLineOfShot({
      geometry: sq,
      origin: { q: 0, r: 0 },
      target: { q: 4, r: 0 },
      tiles: { "2,0": "cover_table" },
      terrainRegistry: terrains,
    });
    expect(halfCover.isBlocked).toBe(false);
    expect(halfCover.coverBonusAc).toBe(2);

    const creatureCover = checkLineOfShot({
      geometry: sq,
      origin: { q: 0, r: 0 },
      target: { q: 4, r: 0 },
      tiles: {},
      terrainRegistry: terrains,
      intermediateTokenKeys: new Set(["2,0"]),
    });
    expect(creatureCover.coverBonusAc).toBe(2);
  });

  it("bloquea darkvision en celdas de oscuridad mágica y permite truesight", () => {
    const sq = new SquareGridEngine("5e_standard", 5);
    const tiles = { "2,0": "hazard_magical_darkness" };

    const darkRes = calculateLineOfSight({
      geometry: sq,
      origin: { q: 0, r: 0 },
      cols: 8,
      rows: 8,
      tiles,
      terrainRegistry: terrains,
      baseSenses: [{ type: "normal", rangeFeet: 60 }],
      activeEffects: [registries.statusEffects.getOrThrow("vision_en_la_oscuridad_60")],
      environment: { lighting: "darkness" },
    });
    expect(darkRes.visibleKeys.has("1,0")).toBe(true);
    expect(darkRes.visibleKeys.has("2,0")).toBe(false);
    expect(darkRes.visibleKeys.has("3,0")).toBe(false);

    const trueRes = calculateLineOfSight({
      geometry: sq,
      origin: { q: 0, r: 0 },
      cols: 8,
      rows: 8,
      tiles,
      terrainRegistry: terrains,
      baseSenses: [{ type: "truesight", rangeFeet: 60 }],
      environment: { lighting: "darkness" },
    });
    expect(trueRes.visibleKeys.has("2,0")).toBe(true);
    expect(trueRes.visibleKeys.has("3,0")).toBe(true);
  });

  it("ilumina casillas en oscuridad normal mediante fuentes de luz dinámicas", () => {
    const sq = new SquareGridEngine("5e_standard", 5);
    const res = calculateLineOfSight({
      geometry: sq,
      origin: { q: 0, r: 0 },
      cols: 10,
      rows: 4,
      tiles: {},
      terrainRegistry: terrains,
      baseSenses: [{ type: "normal", rangeFeet: 60 }],
      environment: { lighting: "darkness" },
      lightSources: [{ coord: { q: 5, r: 0 }, brightRadiusFeet: 10, dimRadiusFeet: 0 }],
    });
    expect(res.visibleKeys.has("0,0")).toBe(true);
    expect(res.visibleKeys.has("2,0")).toBe(false);
    expect(res.visibleKeys.has("5,0")).toBe(true);
    expect(res.visibleKeys.has("6,0")).toBe(true);
  });
});
