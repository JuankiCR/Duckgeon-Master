"use client";

import type { ReactNode } from "react";
import { Lock, RotateCcw } from "lucide-react";
import { createDefaultHudWidgetRegistry } from "@/ui/hud/widgetRegistry";
import { useHudStore, type ViewportSize } from "@/store/hudStore";
import { useMapStore } from "@/store/mapStore";
import { MapEditorPanel } from "@/components/vtt/MapEditorPanel";
import { HudWidgetFrame } from "./HudWidgetFrame";
import { UnitFrameWidget } from "./widgets/UnitFrameWidget";
import { TargetFrameWidget } from "./widgets/TargetFrameWidget";
import { PartyFramesWidget } from "./widgets/PartyFramesWidget";
import { HotbarWidget } from "./widgets/HotbarWidget";
import { ChatLogWidget } from "./widgets/ChatLogWidget";
import { CombatTrackerWidget } from "./widgets/CombatTrackerWidget";
import { QuestTrackerWidget } from "./widgets/QuestTrackerWidget";
import { CharacterSheetWidget } from "./widgets/CharacterSheetWidget";
import { ShopChestWidget } from "./widgets/ShopChestWidget";
import { NpcDialogueWidget } from "./widgets/NpcDialogueWidget";
import type { VttSyncAction } from "@/components/vtt/useCampaignVttSync";

const widgetRegistry = createDefaultHudWidgetRegistry();

function renderWidgetBody(
  id: string,
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>
): ReactNode {
  switch (id) {
    case "unit_frame":
      return <UnitFrameWidget onSyncAction={onSyncAction} />;
    case "target_frame":
      return <TargetFrameWidget onSyncAction={onSyncAction} />;
    case "party_frames":
      return <PartyFramesWidget />;
    case "hotbar":
      return <HotbarWidget onSyncAction={onSyncAction} />;
    case "chat_log":
      return <ChatLogWidget />;
    case "combat_tracker":
      return <CombatTrackerWidget onSyncAction={onSyncAction} />;
    case "quest_tracker":
      return <QuestTrackerWidget />;
    case "dm_editor":
      return <MapEditorPanel onSyncAction={onSyncAction} />;
    case "character_sheet":
      return <CharacterSheetWidget onSyncAction={onSyncAction} />;
    case "shop_chest":
      return <ShopChestWidget />;
    case "npc_dialogue":
      return <NpcDialogueWidget onSyncAction={onSyncAction} />;
    default:
      return null;
  }
}

interface HudOverlayProps {
  viewport: ViewportSize;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function HudOverlay({ viewport, onSyncAction }: HudOverlayProps) {
  const widgets = useHudStore((s) => s.widgets);
  const isEditMode = useHudStore((s) => s.isEditMode);
  const moveWidget = useHudStore((s) => s.moveWidget);
  const resizeWidget = useHudStore((s) => s.resizeWidget);
  const bringToFront = useHudStore((s) => s.bringToFront);
  const toggleWidgetVisibility = useHudStore((s) => s.toggleWidgetVisibility);
  const toggleWidgetMinimized = useHudStore((s) => s.toggleWidgetMinimized);
  const setEditMode = useHudStore((s) => s.setEditMode);
  const resetLayout = useHudStore((s) => s.resetLayout);

  const isDmMode = useMapStore((s) => s.isDmMode);
  const performanceMode = useMapStore((s) => s.performanceMode);

  const descriptors = widgetRegistry
    .list()
    .filter((d) => !d.dmOnly || isDmMode);

  const hiddenDescriptors = descriptors.filter(
    (d) => !widgets[d.id]?.visible
  );

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {descriptors.map((descriptor) => {
        const placement = widgets[descriptor.id];
        if (!placement || !placement.visible) return null;
        return (
          <HudWidgetFrame
            key={descriptor.id}
            descriptor={descriptor}
            placement={placement}
            isEditMode={isEditMode}
            performanceMode={performanceMode}
            viewport={viewport}
            onMove={moveWidget}
            onResize={resizeWidget}
            onFocus={bringToFront}
            onToggleMinimize={toggleWidgetMinimized}
            onToggleVisible={toggleWidgetVisibility}
          >
            {renderWidgetBody(descriptor.id, onSyncAction)}
          </HudWidgetFrame>
        );
      })}

      {isEditMode && (
        <div className="pointer-events-auto absolute top-3 left-1/2 z-[900] flex max-w-[90vw] -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-xl border border-amber-400/60 bg-[#0e141f]/95 px-3 py-1.5 text-[11px] shadow-xl">
          <span className="font-semibold text-amber-300">Editando HUD</span>
          {hiddenDescriptors.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => toggleWidgetVisibility(d.id)}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-200 hover:border-amber-400"
            >
              + {d.title}
            </button>
          ))}
          <button
            type="button"
            onClick={() => resetLayout(viewport, isDmMode)}
            className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-300 hover:border-slate-500"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
          <button
            type="button"
            onClick={() => setEditMode(false)}
            className="flex items-center gap-1 rounded bg-amber-500 px-2 py-0.5 font-semibold text-slate-950 hover:bg-amber-400"
          >
            <Lock className="h-3 w-3" /> Bloquear
          </button>
        </div>
      )}
    </div>
  );
}
