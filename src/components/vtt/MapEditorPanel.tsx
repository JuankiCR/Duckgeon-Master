"use client";

import { useEffect, useState } from "react";
import { DoorOpen, Map as MapIcon, Users } from "lucide-react";
import { useMapStore } from "@/store/mapStore";
import { DmTerrainTab } from "./editor/DmTerrainTab";
import { DmTokensTab } from "./editor/DmTokensTab";
import { DmPortalsTab } from "./editor/DmPortalsTab";
import type { VttSyncAction } from "./useCampaignVttSync";

type EditorTab = "terrain" | "tokens" | "portals";

interface MapEditorPanelProps {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function MapEditorPanel({ onSyncAction }: MapEditorPanelProps) {
  const [tab, setTab] = useState<EditorTab>("terrain");
  const scenes = useMapStore((s) => s.scenes);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const activeTool = useMapStore((s) => s.activeTool);
  const isDmMode = useMapStore((s) => s.isDmMode);

  const scene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0] ?? null;

  useEffect(() => {
    if (activeTool === "portal") setTab("portals");
    else if (
      activeTool === "paint" ||
      activeTool === "erase" ||
      activeTool === "fog_reveal" ||
      activeTool === "fog_hide"
    ) {
      setTab("terrain");
    }
  }, [activeTool]);

  if (!scene) {
    return (
      <aside className="p-3 text-xs text-slate-400">
        No hay escena activa en esta campaña.
      </aside>
    );
  }

  return (
    <aside className="flex h-full w-full flex-col gap-2.5 overflow-hidden p-2.5 text-xs">
      <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-slate-950/70 p-1">
        {(
          [
            { id: "terrain", label: "Mapa", icon: MapIcon },
            { id: "tokens", label: "Tokens", icon: Users },
            { id: "portals", label: "Portales", icon: DoorOpen },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center justify-center gap-1 rounded-md py-1 text-[10px] font-semibold transition-colors ${
                active
                  ? "bg-amber-500/20 text-amber-200"
                  : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              <Icon className="h-3 w-3" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {tab === "terrain" && (
          <DmTerrainTab scene={scene} onSyncAction={onSyncAction} />
        )}
        {tab === "tokens" && isDmMode && (
          <DmTokensTab scene={scene} onSyncAction={onSyncAction} />
        )}
        {tab === "portals" && isDmMode && (
          <DmPortalsTab scene={scene} onSyncAction={onSyncAction} />
        )}
      </div>
    </aside>
  );
}
