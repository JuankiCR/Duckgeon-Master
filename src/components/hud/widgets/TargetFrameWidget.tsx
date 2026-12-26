"use client";

import { Crosshair, Heart, Minus, Plus, Sparkles, X } from "lucide-react";
import { createGridGeometry } from "@engine";
import { useMapStore } from "@/store/mapStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { getTokenRoleMeta } from "@/ui/hud/roleFrame";
import type { VttSyncAction } from "@/components/vtt/useCampaignVttSync";

interface TargetFrameWidgetProps {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function TargetFrameWidget({ onSyncAction }: TargetFrameWidgetProps) {
  const scenes = useMapStore((s) => s.scenes);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const tokens = useMapStore((s) => s.tokens);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);
  const targetTokenId = useMapStore((s) => s.targetTokenId);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const showEnemyAc = useSessionHudStore((s) => s.showEnemyAc);
  const setTargetToken = useMapStore((s) => s.setTargetToken);
  const adjustTokenHp = useMapStore((s) => s.adjustTokenHp);

  const scene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0] ?? null;
  const target = scene
    ? tokens.find((t) => t.id === targetTokenId && t.sceneId === scene.id)
    : undefined;
  const actor = scene
    ? tokens.find((t) => t.id === selectedTokenId && t.sceneId === scene.id)
    : undefined;

  if (!scene || !target) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1.5 p-3 text-center text-xs text-slate-400">
        <Crosshair className="h-4 w-4 text-slate-500" />
        <span>Sin objetivo fijado</span>
        {actor && (
          <button
            type="button"
            onClick={() => setTargetToken(actor.id)}
            className="rounded border border-slate-700 px-2 py-0.5 text-[11px] text-slate-200 hover:border-amber-400"
          >
            Fijar {actor.name}
          </button>
        )}
      </div>
    );
  }

  const geometry = createGridGeometry({
    gridType: scene.gridType,
    hexOrientation: scene.hexOrientation,
    squareDiagonalRule: scene.squareDiagonalRule,
  });
  const distFeet = actor ? geometry.distanceFeet(actor.coord, target.coord) : null;
  const hpPct = Math.max(0, Math.min(100, (target.currentHp / Math.max(1, target.maxHp)) * 100));
  const roleMeta = getTokenRoleMeta(target.entityType);

  const handleHpDelta = (delta: number) => {
    const nextHp = Math.max(0, Math.min(target.maxHp, target.currentHp + delta));
    adjustTokenHp(target.id, delta);
    if (onSyncAction) {
      void onSyncAction({
        type: "update_token",
        tokenId: target.id,
        currentHp: nextHp,
      }).catch(() => undefined);
    }
  };

  return (
    <div className="flex h-full flex-col justify-between gap-1.5 p-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {target.avatarUrl ? (
            <img
              src={target.avatarUrl}
              alt={target.name}
              className={`h-8 w-8 shrink-0 rounded-full object-cover ${roleMeta.ringClass}`}
            />
          ) : (
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-slate-950 ${roleMeta.ringClass}`}
              style={{ backgroundColor: target.color || roleMeta.hexColor }}
            >
              {target.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate font-semibold text-white">{target.name}</p>
            <span className={`inline-block rounded border px-1 text-[9px] font-bold ${roleMeta.badgeClass}`}>
              {roleMeta.shortLabel}
            </span>
            {target.concentratingOn && (
              <span className="ml-1 inline-flex items-center gap-0.5 rounded-full border border-purple-400/50 bg-purple-500/20 px-1.5 py-0.5 text-[9px] text-purple-100">
                <Sparkles className="h-2 w-2" />
                Conc: {target.concentratingOn}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setTargetToken(null)}
          className="text-slate-400 hover:text-white"
          title="Limpiar objetivo"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="relative h-3 w-full overflow-hidden rounded bg-slate-800">
        <div
          className="h-full bg-rose-500 transition-colors"
          style={{ width: `${hpPct}%` }}
        />
        <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-bold text-white">
          {target.currentHp}/{target.maxHp} PG
        </span>
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span>
          {distFeet !== null
            ? `Dist: ${distFeet} ft`
            : isDmMode || showEnemyAc || target.entityType === "character"
              ? `CA ${target.baseAc}`
              : "CA ?"}
        </span>
        {isDmMode && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleHpDelta(-5)}
              className="flex items-center gap-0.5 rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-200 hover:bg-rose-500/25"
            >
              <Minus className="h-2.5 w-2.5" />5
            </button>
            <button
              type="button"
              onClick={() => handleHpDelta(5)}
              className="flex items-center gap-0.5 rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-200 hover:bg-emerald-500/25"
            >
              <Plus className="h-2.5 w-2.5" />
              <Heart className="h-2.5 w-2.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
