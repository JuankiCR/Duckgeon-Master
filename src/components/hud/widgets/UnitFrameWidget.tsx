"use client";

import { useMemo } from "react";
import { Eye, Shield, Footprints } from "lucide-react";
import {
  createDefaultEngineRegistries,
  evaluateModifiers,
  resolveEffectiveVision,
} from "@engine";
import { useMapStore } from "@/store/mapStore";
import { getTokenRoleMeta } from "@/ui/hud/roleFrame";

const registries = createDefaultEngineRegistries();

export function UnitFrameWidget() {
  const scenes = useMapStore((s) => s.scenes);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const tokens = useMapStore((s) => s.tokens);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);

  const scene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0] ?? null;
  const token = useMemo(
    () =>
      scene
        ? tokens.find((t) => t.id === selectedTokenId && t.sceneId === scene.id) ??
          tokens.find((t) => t.sceneId === scene.id && !t.isHostile) ??
          null
        : null,
    [scene, selectedTokenId, tokens]
  );

  const derived = useMemo(() => {
    if (!token || !scene) return null;
    const effects = token.activeEffectIds
      .map((id) => registries.statusEffects.get(id))
      .filter((e): e is NonNullable<typeof e> => Boolean(e));
    const weather = registries.weathers.get(scene.weatherId);
    const modifiers = evaluateModifiers(effects, weather);
    const vision = resolveEffectiveVision(token.senses, effects, {
      lighting: scene.lighting,
      weather,
    });
    return { effects, modifiers, vision };
  }, [scene, token]);

  if (!token || !derived) {
    return (
      <div className="p-3 text-xs text-slate-400">
        Selecciona un token en el mapa.
      </div>
    );
  }

  const hpPct = Math.max(0, Math.min(100, (token.currentHp / Math.max(1, token.maxHp)) * 100));
  const roleMeta = getTokenRoleMeta(token.entityType);
  const effectiveAc = token.baseAc + derived.modifiers.statBonuses.ac;
  const effectiveSpeed = Math.round(
    token.speedFeet * derived.modifiers.speedMultiplier
  );

  return (
    <div className="flex h-full flex-col justify-between gap-1.5 p-2.5 text-xs">
      <div className="flex items-center gap-2">
        {token.avatarUrl ? (
          <img
            src={token.avatarUrl}
            alt={token.name}
            className={`h-9 w-9 shrink-0 rounded-full object-cover ${roleMeta.ringClass}`}
          />
        ) : (
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold text-slate-950 ${roleMeta.ringClass}`}
            style={{ backgroundColor: token.color || roleMeta.hexColor }}
          >
            {token.name.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate font-semibold text-white">
              {token.name}
            </span>
            <span className={`shrink-0 rounded border px-1 text-[9px] font-bold ${roleMeta.badgeClass}`}>
              {roleMeta.shortLabel}
            </span>
          </div>
          <div className="relative mt-1 h-3 w-full overflow-hidden rounded bg-slate-800">
            <div
              className={`h-full transition-colors ${
                hpPct > 50
                  ? "bg-emerald-500"
                  : hpPct > 25
                    ? "bg-amber-500"
                    : "bg-rose-500"
              }`}
              style={{ width: `${hpPct}%` }}
            />
            <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-bold text-white drop-shadow">
              {token.currentHp} / {token.maxHp} PG
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
        <span className="inline-flex items-center gap-1">
          <Shield className="h-3 w-3 text-sky-400" /> CA {effectiveAc}
        </span>
        <span className="inline-flex items-center gap-1">
          <Footprints className="h-3 w-3 text-emerald-400" /> {effectiveSpeed} ft
        </span>
        <span className="inline-flex items-center gap-1">
          <Eye className="h-3 w-3 text-amber-400" />{" "}
          {derived.vision.effectiveRangeFeet} ft
        </span>
      </div>
    </div>
  );
}
