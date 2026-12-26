"use client";

import { useEffect, useMemo, useState } from "react";
import {
  cellKey,
  offsetToAxial,
  type AoeShape,
  type LightingLevel,
} from "@engine";
import { useMapStore, type SceneState } from "@/store/mapStore";
import { useWorkshopStore } from "@/store/workshopStore";
import { VTT_ENGINE_REGISTRIES } from "../useBattlemapDerivedState";
import type { VttSyncAction } from "../useCampaignVttSync";
import { DmTerrainPalette } from "./DmTerrainPalette";

const LIGHTING_OPTIONS: ReadonlyArray<{ id: LightingLevel; label: string }> = [
  { id: "bright", label: "Luz brillante" },
  { id: "dim", label: "Luz tenue" },
  { id: "darkness", label: "Oscuridad" },
  { id: "magical_darkness", label: "Oscuridad mágica" },
];

interface DmTerrainTabProps {
  scene: SceneState;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function DmTerrainTab({ scene, onSyncAction }: DmTerrainTabProps) {
  const [colsDraft, setColsDraft] = useState(scene.cols);
  const [rowsDraft, setRowsDraft] = useState(scene.rows);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setColsDraft(scene.cols);
    setRowsDraft(scene.rows);
  }, [scene.id, scene.cols, scene.rows]);

  const activeTool = useMapStore((s) => s.activeTool);
  const aoeShape = useMapStore((s) => s.aoeShape);
  const aoeSizeFeet = useMapStore((s) => s.aoeSizeFeet);
  const showCoordinates = useMapStore((s) => s.showCoordinates);
  const updateActiveScene = useMapStore((s) => s.updateActiveScene);
  const resizeActiveScene = useMapStore((s) => s.resizeActiveScene);
  const setAoeShape = useMapStore((s) => s.setAoeShape);
  const setAoeSizeFeet = useMapStore((s) => s.setAoeSizeFeet);
  const setShowCoordinates = useMapStore((s) => s.setShowCoordinates);

  const enabledPackIds = useWorkshopStore((s) => s.enabledPackIds);
  const packs = useWorkshopStore((s) => s.packs);
  const weathers = useMemo(
    () => VTT_ENGINE_REGISTRIES.weathers.list(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabledPackIds, packs]
  );

  const syncPatch = (patch: Parameters<typeof updateActiveScene>[0] & { tiles?: Record<string, string>; revealedKeys?: string[] }) => {
    updateActiveScene(patch);
    if (onSyncAction) {
      void onSyncAction({ type: "update_scene", sceneId: scene.id, patch }).catch(() => undefined);
    }
  };

  const handleApplySize = () => {
    const updated = resizeActiveScene(colsDraft, rowsDraft);
    if (!updated) return;
    setColsDraft(updated.cols);
    setRowsDraft(updated.rows);
    setStatusMsg(`Tamaño actualizado a ${updated.cols}×${updated.rows}`);
    if (onSyncAction) {
      void onSyncAction({
        type: "update_scene",
        sceneId: updated.id,
        patch: { cols: updated.cols, rows: updated.rows, tiles: updated.tiles, revealedKeys: updated.revealedKeys, portals: updated.portals },
      }).catch(() => undefined);
    }
  };

  const setFogAll = (reveal: boolean) => {
    const revealedKeys: string[] = [];
    if (reveal) {
      for (let r = 0; r < scene.rows; r++) {
        for (let c = 0; c < scene.cols; c++) {
          const coord = scene.gridType === "hex" ? offsetToAxial(c, r, scene.hexOrientation) : { q: c, r };
          revealedKeys.push(cellKey(coord));
        }
      }
    }
    useMapStore.setState((s) => ({
      scenes: s.scenes.map((sc) =>
        sc.id === scene.id ? { ...sc, hasFog: true, revealedKeys } : sc
      ),
    }));
    if (onSyncAction) {
      void onSyncAction({ type: "update_scene", sceneId: scene.id, patch: { hasFog: true, revealedKeys } }).catch(() => undefined);
    }
    setStatusMsg(reveal ? "Toda la escena fue revelada." : "Niebla activada y mapa ocultado.");
  };

  return (
    <div className="flex flex-col gap-3">
      {statusMsg && (
        <p className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-200">{statusMsg}</p>
      )}

      <section className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-900/60 p-2">
        <span className="text-[10px] font-semibold text-slate-300 uppercase">Tamaño del mapa</span>
        <div className="grid grid-cols-2 gap-1.5">
          <label className="text-[10px] text-slate-400">Cols (6–40)<input type="number" min={6} max={40} value={colsDraft} onChange={(e) => setColsDraft(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100" /></label>
          <label className="text-[10px] text-slate-400">Filas (6–32)<input type="number" min={6} max={32} value={rowsDraft} onChange={(e) => setRowsDraft(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100" /></label>
        </div>
        <button type="button" onClick={handleApplySize} className="dm-btn-press w-full rounded border border-amber-500/50 bg-amber-500/15 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25">
          Aplicar tamaño ({colsDraft}×{rowsDraft})
        </button>
      </section>

      <section className="space-y-2">
        <div className="grid grid-cols-2 gap-1.5">
          <label className="flex items-center gap-1.5 rounded border border-slate-800 bg-slate-900 px-2 py-1.5 text-slate-200">
            <input type="checkbox" checked={scene.hasFog} onChange={(e) => syncPatch({ hasFog: e.target.checked })} />
            Niebla
          </label>
          <label className="flex items-center gap-1.5 rounded border border-slate-800 bg-slate-900 px-2 py-1.5 text-slate-200">
            <input type="checkbox" checked={showCoordinates} onChange={(e) => setShowCoordinates(e.target.checked)} />
            Coords
          </label>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" onClick={() => setFogAll(true)} className="rounded border border-sky-500/40 bg-sky-500/10 py-1 text-[10px] font-medium text-sky-200 hover:bg-sky-500/20">Revelar todo</button>
          <button type="button" onClick={() => setFogAll(false)} className="rounded border border-indigo-500/40 bg-indigo-500/10 py-1 text-[10px] font-medium text-indigo-200 hover:bg-indigo-500/20">Ocultar todo</button>
        </div>

        <label className="block space-y-0.5 text-[10px] text-slate-400">
          Iluminación
          <select value={scene.lighting} onChange={(e) => syncPatch({ lighting: e.target.value as LightingLevel })} className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100">
            {LIGHTING_OPTIONS.map((opt) => <option key={opt.id} value={opt.id}>{opt.label}</option>)}
          </select>
        </label>

        <label className="block space-y-0.5 text-[10px] text-slate-400">
          Clima
          <select value={scene.weatherId} onChange={(e) => syncPatch({ weatherId: e.target.value })} className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100">
            {weathers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>

        {scene.gridType === "hex" ? (
          <div className="flex gap-1.5">
            {(["pointy", "flat"] as const).map((ori) => (
              <button key={ori} type="button" onClick={() => syncPatch({ hexOrientation: ori })} className={`flex-1 rounded border px-2 py-1 text-[10px] ${scene.hexOrientation === ori ? "border-amber-400 bg-amber-500/20 text-amber-200" : "border-slate-700 bg-slate-900 text-slate-400"}`}>
                {ori === "pointy" ? "Punta arriba" : "Plano arriba"}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex gap-1.5">
            {(["5e_standard", "5_10_5"] as const).map((rule) => (
              <button key={rule} type="button" onClick={() => syncPatch({ squareDiagonalRule: rule })} className={`flex-1 rounded border px-2 py-1 text-[10px] ${scene.squareDiagonalRule === rule ? "border-amber-400 bg-amber-500/20 text-amber-200" : "border-slate-700 bg-slate-900 text-slate-400"}`}>
                {rule === "5e_standard" ? "5-5-5" : "5-10-5"}
              </button>
            ))}
          </div>
        )}
      </section>

      {activeTool === "aoe" && (
        <section className="space-y-1.5 border-t border-slate-800 pt-2">
          <h3 className="text-[10px] font-semibold text-orange-300 uppercase">Plantilla AoE</h3>
          <div className="grid grid-cols-2 gap-1">
            {(["sphere", "cone", "cube", "line"] as AoeShape[]).map((s) => (
              <button key={s} type="button" onClick={() => setAoeShape(s)} className={`rounded border px-2 py-1 text-[10px] capitalize ${aoeShape === s ? "border-orange-400 bg-orange-500/20 text-orange-200" : "border-slate-700 bg-slate-900 text-slate-300"}`}>{s}</button>
            ))}
          </div>
          <select value={aoeSizeFeet} onChange={(e) => setAoeSizeFeet(Number(e.target.value))} className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px]">
            {[10, 15, 20, 30, 40].map((ft) => <option key={ft} value={ft}>{ft} pies</option>)}
          </select>
        </section>
      )}

      <DmTerrainPalette />
    </div>
  );
}
