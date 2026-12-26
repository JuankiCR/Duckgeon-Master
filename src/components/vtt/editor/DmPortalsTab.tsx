"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, DoorOpen, Plus, Trash2, Users } from "lucide-react";
import { cellKey, createPortalPair } from "@engine";
import { useMapStore, type SceneState } from "@/store/mapStore";
import type { VttSyncAction } from "../useCampaignVttSync";

interface DmPortalsTabProps {
  scene: SceneState;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

const PLAIN_FLOOR_IDS = new Set([
  "floor_stone",
  "floor_wood",
  "floor_grass",
  "floor_carpet",
  "floor_sand",
  "floor_snow",
  "floor_bones",
]);

function parseKey(k: string): { q: number; r: number } | null {
  const [qs, rs] = k.split(",");
  const q = Number(qs);
  const r = Number(rs);
  return Number.isFinite(q) && Number.isFinite(r) ? { q, r } : null;
}

export function DmPortalsTab({ scene, onSyncAction }: DmPortalsTabProps) {
  const scenes = useMapStore((s) => s.scenes);
  const portalDraftCoord = useMapStore((s) => s.portalDraftCoord);
  const upsertPortal = useMapStore((s) => s.upsertPortal);
  const removePortal = useMapStore((s) => s.removePortal);
  const setTool = useMapStore((s) => s.setTool);
  const setActiveScene = useMapStore((s) => s.setActiveScene);

  const otherScenes = scenes.filter((s) => s.id !== scene.id);
  const [label, setLabel] = useState("Puerta");
  const [srcQ, setSrcQ] = useState(portalDraftCoord?.q ?? 1);
  const [srcR, setSrcR] = useState(portalDraftCoord?.r ?? 1);
  const [targetSceneId, setTargetSceneId] = useState(otherScenes[0]?.id ?? scene.id);
  const [dstQ, setDstQ] = useState(2);
  const [dstR, setDstR] = useState(2);
  const [bidirectional, setBidirectional] = useState(true);
  const [colorHex, setColorHex] = useState("#38bdf8");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (portalDraftCoord) {
      setSrcQ(portalDraftCoord.q);
      setSrcR(portalDraftCoord.r);
      const tileId = scene.tiles[cellKey(portalDraftCoord)];
      if (tileId === "floor_stairs_up") setLabel("Escaleras arriba");
      else if (tileId === "floor_stairs_down") setLabel("Escaleras abajo");
    }
  }, [portalDraftCoord, scene.tiles]);

  useEffect(() => {
    if (!scenes.some((s) => s.id === targetSceneId)) {
      setTargetSceneId(otherScenes[0]?.id ?? scene.id);
    }
  }, [otherScenes, scene.id, scenes, targetSceneId]);

  const unlinkedStairs = useMemo(() => {
    const portalKeys = new Set((scene.portals ?? []).map((p) => cellKey(p.coord)));
    const found: Array<{ key: string; coord: { q: number; r: number }; tileId: "floor_stairs_up" | "floor_stairs_down" }> = [];
    for (const [k, tileId] of Object.entries(scene.tiles)) {
      if (tileId !== "floor_stairs_up" && tileId !== "floor_stairs_down") continue;
      if (portalKeys.has(k)) continue;
      const coord = parseKey(k);
      if (coord) found.push({ key: k, coord, tileId });
    }
    return found;
  }, [scene.portals, scene.tiles]);

  const handleCreate = async () => {
    const dest = scenes.find((s) => s.id === targetSceneId);
    if (!dest) return;
    const srcTile = scene.tiles[cellKey({ q: srcQ, r: srcR })];
    const isUp = srcTile === "floor_stairs_up";
    const isDown = srcTile === "floor_stairs_down";

    const { sourcePortal, returnPortal } = createPortalPair({
      sourceSceneId: scene.id,
      sourceCoord: { q: srcQ, r: srcR },
      sourceLabel: label.trim() || `Hacia ${dest.name}`,
      targetSceneId: dest.id,
      targetCoord: { q: dstQ, r: dstR },
      targetLabel: isUp ? "Escaleras abajo" : isDown ? "Escaleras arriba" : `Hacia ${scene.name}`,
      colorHex: isUp || isDown ? "#f59e0b" : colorHex,
      bidirectional: bidirectional && dest.id !== scene.id,
    });

    upsertPortal(scene.id, sourcePortal);
    const nextSrcPortals = [...(scene.portals ?? []), sourcePortal];
    if (onSyncAction) {
      await onSyncAction({ type: "update_scene", sceneId: scene.id, patch: { portals: nextSrcPortals } }).catch(() => undefined);
    }

    let autoStairNote = "";
    if (returnPortal) {
      upsertPortal(dest.id, returnPortal);
      const nextDstPortals = [...(dest.portals ?? []), returnPortal];
      const dstKey = cellKey({ q: dstQ, r: dstR });
      const dstCurrentTile = dest.tiles[dstKey];
      const dstPatch: { portals: typeof nextDstPortals; tiles?: Record<string, string> } = {
        portals: nextDstPortals,
      };
      if ((isUp || isDown) && (!dstCurrentTile || PLAIN_FLOOR_IDS.has(dstCurrentTile))) {
        const reverseStair = isUp ? "floor_stairs_down" : "floor_stairs_up";
        const nextTiles = { ...dest.tiles, [dstKey]: reverseStair };
        dstPatch.tiles = nextTiles;
        useMapStore.setState((st) => ({
          scenes: st.scenes.map((sc) => (sc.id === dest.id ? { ...sc, tiles: nextTiles } : sc)),
        }));
        autoStairNote = " + escalera inversa colocada";
      }
      if (onSyncAction) {
        await onSyncAction({ type: "update_scene", sceneId: dest.id, patch: dstPatch }).catch(() => undefined);
      }
    }

    setMsg(
      returnPortal
        ? `Portal creado ↔ con regreso en ${dest.name}${autoStairNote}.`
        : `Portal creado hacia ${dest.name}.`
    );
  };

  const handleDelete = async (portalId: string) => {
    const next = (scene.portals ?? []).filter((p) => p.id !== portalId);
    removePortal(scene.id, portalId);
    if (onSyncAction) {
      await onSyncAction({ type: "update_scene", sceneId: scene.id, patch: { portals: next } }).catch(() => undefined);
    }
  };

  const handleMoveParty = async (portalId: string, destId: string) => {
    if (!onSyncAction) {
      setActiveScene(destId);
      return;
    }
    try {
      await onSyncAction({ type: "trigger_portal", sourceSceneId: scene.id, portalId, moveAllParty: true });
      setActiveScene(destId);
      setMsg("Grupo teletransportado a la escena destino.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error usando portal.");
    }
  };

  const portals = scene.portals ?? [];

  return (
    <div className="flex flex-col gap-3">
      {msg && <p className="rounded border border-sky-500/40 bg-sky-500/10 px-2 py-1 text-[10px] text-sky-200">{msg}</p>}

      {unlinkedStairs.length > 0 && (
        <section className="space-y-1 rounded-lg border border-amber-500/40 bg-amber-950/20 p-2">
          <p className="text-[10px] font-semibold text-amber-200 uppercase">
            Escaleras sin vincular ({unlinkedStairs.length})
          </p>
          {unlinkedStairs.map((st) => (
            <div key={st.key} className="flex items-center justify-between gap-1 text-[10px]">
              <span className="flex items-center gap-1 text-amber-100">
                {st.tileId === "floor_stairs_up" ? <ArrowUp className="h-3 w-3 text-amber-300" /> : <ArrowDown className="h-3 w-3 text-sky-300" />}
                ({st.coord.q},{st.coord.r}) {st.tileId === "floor_stairs_up" ? "Arriba" : "Abajo"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSrcQ(st.coord.q);
                  setSrcR(st.coord.r);
                  setLabel(st.tileId === "floor_stairs_up" ? "Escaleras arriba" : "Escaleras abajo");
                  setColorHex("#f59e0b");
                }}
                className="rounded border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-200 hover:bg-amber-500/30"
              >
                Vincular
              </button>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-900/60 p-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold text-slate-200 uppercase">Crear portal / escalera</span>
          <button type="button" onClick={() => setTool("portal")} className="text-[10px] text-sky-300 hover:underline">
            Elegir celda en mapa
          </button>
        </div>

        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ej: Entrada a la Taberna" className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100" />
        <div className="grid grid-cols-2 gap-1.5">
          <label className="text-[10px] text-slate-400">Origen q<input type="number" value={srcQ} onChange={(e) => setSrcQ(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-slate-100" /></label>
          <label className="text-[10px] text-slate-400">Origen r<input type="number" value={srcR} onChange={(e) => setSrcR(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-slate-100" /></label>
        </div>
        <label className="block text-[10px] text-slate-400">
          Escena destino
          <select value={targetSceneId} onChange={(e) => setTargetSceneId(e.target.value)} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100">
            {scenes.map((s) => (
              <option key={s.id} value={s.id}>{s.name}{s.id === scene.id ? " (misma)" : ""}</option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          <label className="text-[10px] text-slate-400">Llegada q<input type="number" value={dstQ} onChange={(e) => setDstQ(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-slate-100" /></label>
          <label className="text-[10px] text-slate-400">Llegada r<input type="number" value={dstR} onChange={(e) => setDstR(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-slate-100" /></label>
        </div>
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-[10px] text-slate-300">
            <input type="checkbox" checked={bidirectional} onChange={(e) => setBidirectional(e.target.checked)} />
            Regreso automático
          </label>
          <input type="color" value={colorHex} onChange={(e) => setColorHex(e.target.value)} className="h-5 w-7 cursor-pointer rounded border border-slate-700 bg-transparent" title="Color del marcador" />
        </div>
        <button type="button" onClick={() => void handleCreate()} className="dm-btn-press flex w-full items-center justify-center gap-1 rounded bg-sky-500 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-sky-400">
          <Plus className="h-3.5 w-3.5" /> Crear vínculo
        </button>
      </section>

      <section className="space-y-1.5">
        <h3 className="text-[10px] font-semibold text-slate-300 uppercase">Portales en {scene.name} ({portals.length})</h3>
        {portals.length === 0 && <p className="text-[10px] text-slate-500">Sin portales aún. Usa la herramienta Portal o vincula una escalera.</p>}
        {portals.map((p) => {
          const destName = scenes.find((s) => s.id === p.targetSceneId)?.name ?? "Desconocida";
          return (
            <div key={p.id} className="space-y-1 rounded border border-slate-800 bg-slate-900/70 p-2 text-[10px]">
              <div className="flex items-center justify-between gap-1">
                <span className="flex items-center gap-1 font-semibold text-slate-100">
                  <DoorOpen className="h-3 w-3" style={{ color: p.colorHex }} /> {p.label}
                </span>
                <button type="button" onClick={() => void handleDelete(p.id)} className="text-slate-500 hover:text-rose-400" title="Eliminar portal">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
              <p className="text-slate-400">({p.coord.q},{p.coord.r}) → {destName} ({p.targetCoord.q},{p.targetCoord.r})</p>
              <button type="button" onClick={() => void handleMoveParty(p.id, p.targetSceneId)} className="flex w-full items-center justify-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 py-1 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/25">
                <Users className="h-3 w-3" /> Mover grupo a {destName}
              </button>
            </div>
          );
        })}
      </section>
    </div>
  );
}
