import { z } from "zod";
import { cellKey, type CellCoord } from "./types";

export const ScenePortalSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1).max(80),
  coord: z.object({ q: z.number().int(), r: z.number().int() }),
  targetSceneId: z.string().min(1),
  targetCoord: z.object({ q: z.number().int(), r: z.number().int() }),
  colorHex: z.string().min(4).max(16).default("#38bdf8"),
});

export type ScenePortal = z.infer<typeof ScenePortalSchema>;

export function findPortalAtCoord(
  portals: readonly ScenePortal[] | undefined,
  coord: CellCoord
): ScenePortal | null {
  if (!portals || portals.length === 0) return null;
  const targetKey = cellKey(coord);
  return portals.find((p) => cellKey(p.coord) === targetKey) ?? null;
}

export interface CreatePortalPairInput {
  idPrefix?: string;
  sourceSceneId: string;
  sourceCoord: CellCoord;
  sourceLabel: string;
  targetSceneId: string;
  targetCoord: CellCoord;
  targetLabel?: string;
  colorHex?: string;
  bidirectional: boolean;
}

export function createPortalPair(input: CreatePortalPairInput): {
  sourcePortal: ScenePortal;
  returnPortal?: ScenePortal;
} {
  const prefix = input.idPrefix ?? `portal-${Date.now().toString(36)}`;
  const colorHex = input.colorHex ?? "#38bdf8";

  const sourcePortal: ScenePortal = {
    id: `${prefix}-a`,
    label: input.sourceLabel.trim() || "Portal",
    coord: { q: Math.round(input.sourceCoord.q), r: Math.round(input.sourceCoord.r) },
    targetSceneId: input.targetSceneId,
    targetCoord: { q: Math.round(input.targetCoord.q), r: Math.round(input.targetCoord.r) },
    colorHex,
  };

  if (!input.bidirectional) {
    return { sourcePortal };
  }

  const returnPortal: ScenePortal = {
    id: `${prefix}-b`,
    label: input.targetLabel?.trim() || `Regreso: ${sourcePortal.label}`,
    coord: { q: Math.round(input.targetCoord.q), r: Math.round(input.targetCoord.r) },
    targetSceneId: input.sourceSceneId,
    targetCoord: { q: Math.round(input.sourceCoord.q), r: Math.round(input.sourceCoord.r) },
    colorHex,
  };

  return { sourcePortal, returnPortal };
}
