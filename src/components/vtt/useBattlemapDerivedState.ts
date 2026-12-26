"use client";

import { useMemo } from "react";
import {
  calculateLineOfSight,
  calculateReachableCells,
  createDefaultEngineRegistries,
  createDefaultTerrainRegistry,
  createGridGeometry,
  findPath,
  type CellCoord,
  type EffectiveVisionMode,
  type LightSourceOnMap,
} from "@engine";
import type { MapTokenState, SceneState, VttTool } from "@/store/mapStore";

export const VTT_TERRAIN_REGISTRY = createDefaultTerrainRegistry();
export const VTT_ENGINE_REGISTRIES = createDefaultEngineRegistries();

export function useBattlemapDerivedState(params: {
  scene: SceneState;
  sceneTokens: readonly MapTokenState[];
  selectedToken: MapTokenState | null;
  selectedTokenId: string | null;
  perspectiveTokenId: string | null;
  activeTool: VttTool;
  hoveredCell: CellCoord | null;
  inCombat: boolean;
  remainingMovementFeet: number | null;
  aoeShape: "sphere" | "cone" | "cube" | "line";
  aoeSizeFeet: number;
}) {
  const {
    scene,
    sceneTokens,
    selectedToken,
    selectedTokenId,
    perspectiveTokenId,
    activeTool,
    hoveredCell,
    inCombat,
    remainingMovementFeet,
    aoeShape,
    aoeSizeFeet,
  } = params;

  const geometry = useMemo(
    () =>
      createGridGeometry({
        gridType: scene.gridType,
        hexOrientation: scene.hexOrientation,
        squareDiagonalRule: scene.squareDiagonalRule,
      }),
    [scene.gridType, scene.hexOrientation, scene.squareDiagonalRule]
  );

  const allCells = useMemo(
    () => geometry.listAllCells(scene.cols, scene.rows),
    [geometry, scene.cols, scene.rows]
  );

  const bounds = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of allCells) {
      const p = geometry.cellToPixel(c, scene.cellSizePx);
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const pad = scene.cellSizePx * 1.2;
    return {
      minX: minX - pad,
      minY: minY - pad,
      width: maxX - minX + pad * 2,
      height: maxY - minY + pad * 2,
    };
  }, [allCells, geometry, scene.cellSizePx]);

  const weather = VTT_ENGINE_REGISTRIES.weathers.get(scene.weatherId);
  const revealedSet = useMemo(
    () => new Set(scene.revealedKeys),
    [scene.revealedKeys]
  );

  const lightSources = useMemo<LightSourceOnMap[]>(() => {
    const sources: LightSourceOnMap[] = [];
    for (const t of sceneTokens) {
      if (t.lightRadiusFeet && t.lightRadiusFeet > 0 && t.currentHp > 0) {
        sources.push({
          coord: t.coord,
          brightRadiusFeet: t.lightRadiusFeet,
          dimRadiusFeet: 0,
        });
      }
    }
    for (const [k, tileId] of Object.entries(scene.tiles)) {
      if (tileId === "hazard_fire" || tileId === "hazard_brazier") {
        const [qStr, rStr] = k.split(",");
        const q = Number(qStr);
        const r = Number(rStr);
        if (Number.isFinite(q) && Number.isFinite(r)) {
          sources.push({ coord: { q, r }, brightRadiusFeet: 20, dimRadiusFeet: 15 });
        }
      }
    }
    return sources;
  }, [scene.tiles, sceneTokens]);

  const { activeLosSet, visionMode } = useMemo(() => {
    const viewers = perspectiveTokenId
      ? sceneTokens.filter((t) => t.id === perspectiveTokenId)
      : sceneTokens.filter((t) => !t.isHostile && t.entityType === "character");

    const combined = new Set<string>();
    let bestMode: EffectiveVisionMode = "blind";
    const rank: Record<EffectiveVisionMode, number> = {
      blind: 0,
      dim_grayscale: 1,
      special: 2,
      normal: 3,
    };

    for (const v of viewers) {
      const effects = v.activeEffectIds
        .map((id) => VTT_ENGINE_REGISTRIES.statusEffects.get(id))
        .filter((e): e is NonNullable<typeof e> => Boolean(e));
      const res = calculateLineOfSight({
        geometry,
        origin: v.coord,
        cols: scene.cols,
        rows: scene.rows,
        tiles: scene.tiles,
        terrainRegistry: VTT_TERRAIN_REGISTRY,
        baseSenses: v.senses,
        activeEffects: effects,
        environment: { lighting: scene.lighting, weather },
        lightSources,
      });
      for (const k of res.visibleKeys) combined.add(k);
      if (rank[res.vision.visionMode] > rank[bestMode]) {
        bestMode = res.vision.visionMode;
      }
    }
    return { activeLosSet: combined, visionMode: bestMode };
  }, [geometry, lightSources, perspectiveTokenId, scene, sceneTokens, weather]);

  const hostileThreatZones = useMemo(
    () =>
      sceneTokens
        .filter(
          (t) =>
            t.isHostile &&
            t.id !== selectedTokenId &&
            t.currentHp > 0 &&
            t.mortalityState !== "dead" &&
            t.mortalityState !== "permadead"
        )
        .map((t) => ({ tokenId: t.id, coord: t.coord, reachFeet: t.reachFeet })),
    [sceneTokens, selectedTokenId]
  );

  const reachableCosts = useMemo(() => {
    if (!selectedToken || activeTool !== "select") {
      return new Map<string, number>();
    }
    const budget =
      inCombat && remainingMovementFeet !== null
        ? Math.max(0, remainingMovementFeet)
        : selectedToken.speedFeet;
    if (budget <= 0) return new Map<string, number>();
    return calculateReachableCells({
      geometry,
      start: selectedToken.coord,
      maxMovementFeet: budget,
      cols: scene.cols,
      rows: scene.rows,
      tiles: scene.tiles,
      terrainRegistry: VTT_TERRAIN_REGISTRY,
      sizeCells: selectedToken.sizeCells,
      weatherMovementMultiplier: weather?.movementCostMultiplier ?? 1,
    });
  }, [activeTool, geometry, inCombat, remainingMovementFeet, scene, selectedToken, weather]);

  const pathPreview = useMemo(() => {
    if (!selectedToken || !hoveredCell || activeTool !== "select") return null;
    if (!geometry.isWithinBounds(hoveredCell, scene.cols, scene.rows)) {
      return null;
    }
    return findPath({
      geometry,
      start: selectedToken.coord,
      goal: hoveredCell,
      cols: scene.cols,
      rows: scene.rows,
      tiles: scene.tiles,
      terrainRegistry: VTT_TERRAIN_REGISTRY,
      sizeCells: selectedToken.sizeCells,
      weatherMovementMultiplier: weather?.movementCostMultiplier ?? 1,
      hostileThreatZones,
    });
  }, [
    activeTool,
    geometry,
    hostileThreatZones,
    hoveredCell,
    scene,
    selectedToken,
    weather,
  ]);

  const aoeCells = useMemo(() => {
    if (activeTool !== "aoe" || !hoveredCell) return [];
    const origin = selectedToken?.coord ?? hoveredCell;
    return geometry
      .getAoeCells({
        shape: aoeShape,
        origin: aoeShape === "sphere" ? hoveredCell : origin,
        target: hoveredCell,
        sizeFeet: aoeSizeFeet,
      })
      .filter((c) => geometry.isWithinBounds(c, scene.cols, scene.rows));
  }, [
    activeTool,
    aoeShape,
    aoeSizeFeet,
    geometry,
    hoveredCell,
    scene.cols,
    scene.rows,
    selectedToken,
  ]);

  return {
    geometry,
    allCells,
    bounds,
    weather,
    revealedSet,
    activeLosSet,
    visionMode,
    lightSources,
    reachableCosts,
    pathPreview,
    aoeCells,
  };
}
