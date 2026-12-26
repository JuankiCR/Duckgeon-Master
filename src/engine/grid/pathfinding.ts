import type { TerrainRegistry } from "./terrain";
import { cellKey, sameCell, type CellCoord, type IGridGeometry } from "./types";

export interface ThreatZone {
  tokenId: string;
  coord: CellCoord;
  reachFeet: number;
}

export interface OpportunityAttackThreat {
  atStepIndex: number;
  fromTokenId: string;
  leavingCoord: CellCoord;
}

export interface PathfindingBaseOptions {
  geometry: IGridGeometry;
  cols: number;
  rows: number;
  tiles: Record<string, string>;
  terrainRegistry: TerrainRegistry;
  sizeCells?: number;
  weatherMovementMultiplier?: number;
  blockedCellKeys?: ReadonlySet<string>;
  difficultCellKeys?: ReadonlySet<string>;
}

export interface FindPathOptions extends PathfindingBaseOptions {
  start: CellCoord;
  goal: CellCoord;
  maxCostFeet?: number;
  hostileThreatZones?: readonly ThreatZone[];
}

export interface FindPathResult {
  reachable: boolean;
  totalCostFeet: number;
  path: CellCoord[];
  opportunityAttackThreats: OpportunityAttackThreat[];
}

export interface ReachableCellsOptions extends PathfindingBaseOptions {
  start: CellCoord;
  maxMovementFeet: number;
}

function isFootprintPassable(
  geometry: IGridGeometry,
  anchor: CellCoord,
  sizeCells: number,
  cols: number,
  rows: number,
  tiles: Record<string, string>,
  terrainRegistry: TerrainRegistry,
  blockedCellKeys?: ReadonlySet<string>
): boolean {
  const footprint = geometry.getFootprint(anchor, sizeCells);
  for (const c of footprint) {
    if (!geometry.isWithinBounds(c, cols, rows)) return false;
    const key = cellKey(c);
    if (blockedCellKeys?.has(key)) return false;
    const tileId = tiles[key];
    if (tileId) {
      const def = terrainRegistry.get(tileId);
      if (def?.blocksMovement) return false;
    }
  }
  return true;
}

function isDiagonalCornerCutBlocked(
  from: CellCoord,
  to: CellCoord,
  tiles: Record<string, string>,
  terrainRegistry: TerrainRegistry,
  blockedCellKeys?: ReadonlySet<string>
): boolean {
  const dq = to.q - from.q;
  const dr = to.r - from.r;
  if (Math.abs(dq) !== 1 || Math.abs(dr) !== 1) return false;

  const isCellBlocked = (c: CellCoord) => {
    const key = cellKey(c);
    if (blockedCellKeys?.has(key)) return true;
    const tileId = tiles[key];
    return Boolean(tileId && terrainRegistry.get(tileId)?.blocksMovement);
  };

  return (
    isCellBlocked({ q: from.q + dq, r: from.r }) &&
    isCellBlocked({ q: from.q, r: from.r + dr })
  );
}

function computeStepCostFeet(
  geometry: IGridGeometry,
  to: CellCoord,
  sizeCells: number,
  tiles: Record<string, string>,
  terrainRegistry: TerrainRegistry,
  weatherMovementMultiplier: number,
  difficultCellKeys?: ReadonlySet<string>
): number {
  let maxTerrainMultiplier = 1;
  const footprint = geometry.getFootprint(to, sizeCells);
  for (const c of footprint) {
    const key = cellKey(c);
    if (difficultCellKeys?.has(key)) {
      maxTerrainMultiplier = Math.max(maxTerrainMultiplier, 2);
    }
    const tileId = tiles[key];
    if (tileId) {
      const def = terrainRegistry.get(tileId);
      if (def && def.movementCostMultiplier > maxTerrainMultiplier) {
        maxTerrainMultiplier = def.movementCostMultiplier;
      }
    }
  }

  return (
    geometry.feetPerCell *
    Math.max(maxTerrainMultiplier, weatherMovementMultiplier)
  );
}

/**
 * Detecta si algún paso del camino abandona el alcance de una criatura hostil.
 */
function detectOpportunityAttacks(
  geometry: IGridGeometry,
  path: readonly CellCoord[],
  threats: readonly ThreatZone[]
): OpportunityAttackThreat[] {
  const triggers: OpportunityAttackThreat[] = [];
  if (threats.length === 0 || path.length < 2) return triggers;

  for (let i = 1; i < path.length; i++) {
    const prev = path[i - 1]!;
    const curr = path[i]!;
    for (const threat of threats) {
      const wasInReach = geometry.distanceFeet(prev, threat.coord) <= threat.reachFeet;
      const nowInReach = geometry.distanceFeet(curr, threat.coord) <= threat.reachFeet;
      if (wasInReach && !nowInReach) {
        triggers.push({
          atStepIndex: i,
          fromTokenId: threat.tokenId,
          leavingCoord: prev,
        });
      }
    }
  }
  return triggers;
}

/**
 * Pathfinding A* agnóstico a la rejilla (Hexagonal o Cuadrada), con soporte para:
 * - terreno difícil y multiplicador de clima
 * - tamaño de criatura (1, 2, 3+ celdas)
 * - regla anti-corte de esquina diagonal en rejilla cuadrada
 * - detección de posibles ataques de oportunidad
 */
export function findPath(options: FindPathOptions): FindPathResult {
  const {
    geometry,
    start,
    goal,
    cols,
    rows,
    tiles,
    terrainRegistry,
    sizeCells = 1,
    weatherMovementMultiplier = 1,
    blockedCellKeys,
    difficultCellKeys,
    maxCostFeet = Number.POSITIVE_INFINITY,
    hostileThreatZones = [],
  } = options;

  if (sameCell(start, goal)) {
    return {
      reachable: true,
      totalCostFeet: 0,
      path: [{ q: start.q, r: start.r }],
      opportunityAttackThreats: [],
    };
  }

  if (
    !isFootprintPassable(
      geometry,
      goal,
      sizeCells,
      cols,
      rows,
      tiles,
      terrainRegistry,
      blockedCellKeys
    )
  ) {
    return {
      reachable: false,
      totalCostFeet: Number.POSITIVE_INFINITY,
      path: [],
      opportunityAttackThreats: [],
    };
  }

  const startKey = cellKey(start);
  const goalKey = cellKey(goal);

  const openSet = new Map<string, { coord: CellCoord; f: number }>();
  const cameFrom = new Map<string, CellCoord>();
  const gScore = new Map<string, number>();
  const closed = new Set<string>();

  gScore.set(startKey, 0);
  openSet.set(startKey, {
    coord: { q: start.q, r: start.r },
    f: geometry.distanceFeet(start, goal),
  });

  while (openSet.size > 0) {
    // Seleccionar nodo con menor f
    let currentKey: string | null = null;
    let currentEntry: { coord: CellCoord; f: number } | null = null;
    for (const [k, entry] of openSet) {
      if (!currentEntry || entry.f < currentEntry.f) {
        currentKey = k;
        currentEntry = entry;
      }
    }
    if (!currentKey || !currentEntry) break;

    if (currentKey === goalKey) {
      const path: CellCoord[] = [];
      let cursor: CellCoord | undefined = currentEntry.coord;
      while (cursor) {
        path.unshift(cursor);
        cursor = cameFrom.get(cellKey(cursor));
      }
      const totalCostFeet = gScore.get(goalKey) ?? 0;
      return {
        reachable: true,
        totalCostFeet,
        path,
        opportunityAttackThreats: detectOpportunityAttacks(
          geometry,
          path,
          hostileThreatZones
        ),
      };
    }

    openSet.delete(currentKey);
    closed.add(currentKey);
    const currentG = gScore.get(currentKey) ?? Number.POSITIVE_INFINITY;

    for (const neighbor of geometry.getNeighbors(currentEntry.coord)) {
      const nKey = cellKey(neighbor);
      if (closed.has(nKey)) continue;

      if (
        !isFootprintPassable(
          geometry,
          neighbor,
          sizeCells,
          cols,
          rows,
          tiles,
          terrainRegistry,
          blockedCellKeys
        )
      ) {
        continue;
      }

      if (
        geometry.type === "square" &&
        isDiagonalCornerCutBlocked(
          currentEntry.coord,
          neighbor,
          tiles,
          terrainRegistry,
          blockedCellKeys
        )
      ) {
        continue;
      }

      const stepCost = computeStepCostFeet(
        geometry,
        neighbor,
        sizeCells,
        tiles,
        terrainRegistry,
        weatherMovementMultiplier,
        difficultCellKeys
      );
      const tentativeG = currentG + stepCost;
      if (tentativeG > maxCostFeet) continue;

      const knownG = gScore.get(nKey) ?? Number.POSITIVE_INFINITY;
      if (tentativeG < knownG) {
        cameFrom.set(nKey, currentEntry.coord);
        gScore.set(nKey, tentativeG);
        openSet.set(nKey, {
          coord: neighbor,
          f: tentativeG + geometry.distanceFeet(neighbor, goal),
        });
      }
    }
  }

  return {
    reachable: false,
    totalCostFeet: Number.POSITIVE_INFINITY,
    path: [],
    opportunityAttackThreats: [],
  };
}

/**
 * Calcula con Dijkstra todas las casillas alcanzables y su coste en pies
 * respetando terreno difícil, clima, obstáculos y tamaño de criatura.
 */
export function calculateReachableCells(
  options: ReachableCellsOptions
): Map<string, number> {
  const {
    geometry,
    start,
    maxMovementFeet,
    cols,
    rows,
    tiles,
    terrainRegistry,
    sizeCells = 1,
    weatherMovementMultiplier = 1,
    blockedCellKeys,
    difficultCellKeys,
  } = options;

  const costs = new Map<string, number>();
  const queue: Array<{ coord: CellCoord; cost: number }> = [
    { coord: { q: start.q, r: start.r }, cost: 0 },
  ];
  costs.set(cellKey(start), 0);

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!;
    const currentKey = cellKey(current.coord);
    const bestRecorded = costs.get(currentKey) ?? Number.POSITIVE_INFINITY;
    if (current.cost > bestRecorded) continue;

    for (const neighbor of geometry.getNeighbors(current.coord)) {
      if (
        !isFootprintPassable(
          geometry,
          neighbor,
          sizeCells,
          cols,
          rows,
          tiles,
          terrainRegistry,
          blockedCellKeys
        )
      ) {
        continue;
      }

      if (
        geometry.type === "square" &&
        isDiagonalCornerCutBlocked(
          current.coord,
          neighbor,
          tiles,
          terrainRegistry,
          blockedCellKeys
        )
      ) {
        continue;
      }

      const stepCost = computeStepCostFeet(
        geometry,
        neighbor,
        sizeCells,
        tiles,
        terrainRegistry,
        weatherMovementMultiplier,
        difficultCellKeys
      );
      const nextCost = current.cost + stepCost;
      if (nextCost > maxMovementFeet) continue;

      const nKey = cellKey(neighbor);
      if (nextCost < (costs.get(nKey) ?? Number.POSITIVE_INFINITY)) {
        costs.set(nKey, nextCost);
        queue.push({ coord: neighbor, cost: nextCost });
      }
    }
  }

  return costs;
}
