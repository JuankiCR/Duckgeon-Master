"use client";

import { useMemo } from "react";
import { createDefaultTerrainRegistry, type TerrainDefinition } from "@engine";
import { useMapStore } from "@/store/mapStore";

const terrainRegistry = createDefaultTerrainRegistry();

const TERRAIN_GROUPS: ReadonlyArray<{
  label: string;
  categories: ReadonlyArray<TerrainDefinition["category"]>;
}> = [
  { label: "Suelos y detalles", categories: ["floor", "difficult"] },
  { label: "Muros y puertas", categories: ["wall", "door"] },
  { label: "Objetos y muebles", categories: ["cover"] },
  { label: "Agua, peligros y vacío", categories: ["water", "hazard", "void"] },
];

export function DmTerrainPalette() {
  const selectedTerrainId = useMapStore((s) => s.selectedTerrainId);
  const brushRadius = useMapStore((s) => s.brushRadius);
  const activeTool = useMapStore((s) => s.activeTool);
  const setSelectedTerrain = useMapStore((s) => s.setSelectedTerrain);
  const setBrushRadius = useMapStore((s) => s.setBrushRadius);
  const setTool = useMapStore((s) => s.setTool);

  const terrains = useMemo(() => terrainRegistry.list(), []);

  return (
    <section className="space-y-2 border-t border-slate-800 pt-2">
      <div className="flex items-center justify-between">
        <h3 className="text-[10px] font-semibold text-slate-200 uppercase">
          Terrenos y Objetos
        </h3>
        <div className="flex gap-1">
          {([0, 1] as const).map((rad) => (
            <button
              key={rad}
              type="button"
              onClick={() => setBrushRadius(rad)}
              className={`rounded border px-1.5 py-0.5 text-[10px] ${
                brushRadius === rad
                  ? "border-amber-400 bg-amber-500/20 text-amber-200"
                  : "border-slate-700 text-slate-400"
              }`}
            >
              {rad === 0 ? "1 cel" : "Área"}
            </button>
          ))}
        </div>
      </div>

      {TERRAIN_GROUPS.map((group) => {
        const items = terrains.filter((t) => group.categories.includes(t.category));
        if (items.length === 0) return null;
        return (
          <div key={group.label} className="space-y-1">
            <p className="text-[10px] text-slate-400">{group.label}</p>
            <div className="grid grid-cols-2 gap-1">
              {items.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedTerrain(t.id);
                    setTool("paint");
                  }}
                  className={`flex items-center gap-1.5 truncate rounded border px-1.5 py-1 text-left text-[10px] transition-colors ${
                    selectedTerrainId === t.id && activeTool === "paint"
                      ? "border-amber-400 bg-amber-500/15 text-amber-100"
                      : "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-600"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/25"
                    style={{ backgroundColor: t.colorHex }}
                  />
                  <span className="truncate">{t.name}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
