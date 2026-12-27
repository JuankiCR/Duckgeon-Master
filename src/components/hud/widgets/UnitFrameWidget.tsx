"use client";

import { useMemo, useState } from "react";
import { Eye, Footprints, Shield, Sparkles, Sun, X } from "lucide-react";
import { evaluateModifiers, resolveEffectiveVision } from "@engine";
import { useAuthStore } from "@/store/authStore";
import { useEconomyStore } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";
import { useWorkshopStore } from "@/store/workshopStore";
import { getTokenRoleMeta } from "@/ui/hud/roleFrame";
import { VTT_ENGINE_REGISTRIES } from "@/components/vtt/useBattlemapDerivedState";
import { runTokenEffectTriggers } from "@/components/vtt/triggerRuntime";
import type { VttSyncAction } from "@/components/vtt/useCampaignVttSync";

interface UnitFrameWidgetProps {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function UnitFrameWidget({ onSyncAction }: UnitFrameWidgetProps) {
  const [editingConc, setEditingConc] = useState(false);
  const [concDraft, setConcDraft] = useState("");

  const user = useAuthStore((s) => s.user);
  const sheets = useEconomyStore((s) => s.sheets);
  const scenes = useMapStore((s) => s.scenes);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const tokens = useMapStore((s) => s.tokens);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const setTokenConcentration = useMapStore((s) => s.setTokenConcentration);
  const setTokenLight = useMapStore((s) => s.setTokenLight);
  const enabledPackIds = useWorkshopStore((s) => s.enabledPackIds);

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
      .map((id) => VTT_ENGINE_REGISTRIES.statusEffects.get(id))
      .filter((e): e is NonNullable<typeof e> => Boolean(e));
    const weather = VTT_ENGINE_REGISTRIES.weathers.get(scene.weatherId);
    const modifiers = evaluateModifiers(effects, weather);
    const vision = resolveEffectiveVision(token.senses, effects, {
      lighting: scene.lighting,
      weather,
    });
    return { effects, modifiers, vision };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, token, enabledPackIds]);

  if (!token || !derived) {
    return (
      <div className="p-3 text-xs text-slate-400">
        Selecciona un token en el mapa.
      </div>
    );
  }

  const ownerSheet = sheets.find(
    (s) => s.id === token.id || `tok-${s.id}`.slice(0, 36) === token.id
  );
  const canEditConcentration =
    isDmMode || Boolean(user && ownerSheet?.userId === user.id);

  const applyConcentration = (spellName: string | null) => {
    const clean = spellName?.trim() || null;
    setTokenConcentration(token.id, clean);
    setEditingConc(false);
    setConcDraft("");
    if (onSyncAction) {
      void onSyncAction({
        type: "set_concentration",
        tokenId: token.id,
        spellName: clean,
      }).catch(() => undefined);
    }
    if (clean) {
      runTokenEffectTriggers({
        event: "on_concentration_start",
        tokenId: token.id,
        onSyncAction,
      });
    }
  };

  const cycleLight = () => {
    const cur = token.lightRadiusFeet ?? 0;
    const next = cur === 0 ? 20 : cur === 20 ? 40 : cur === 40 ? 60 : 0;
    setTokenLight(token.id, next);
    if (onSyncAction) {
      void onSyncAction({
        type: "set_token_light",
        tokenId: token.id,
        lightRadiusFeet: next,
      }).catch(() => undefined);
    }
  };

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
            <span className="truncate font-semibold text-white">{token.name}</span>
            <span className={`shrink-0 rounded border px-1 text-[9px] font-bold ${roleMeta.badgeClass}`}>
              {roleMeta.shortLabel}
            </span>
          </div>
          <div className="relative mt-1 h-3 w-full overflow-hidden rounded bg-slate-800">
            <div
              className={`h-full transition-colors ${hpPct > 50 ? "bg-emerald-500" : hpPct > 25 ? "bg-amber-500" : "bg-rose-500"}`}
              style={{ width: `${hpPct}%` }}
            />
            <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-bold text-white drop-shadow">
              {token.currentHp} / {token.maxHp} PG
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-300">
        <span className="inline-flex items-center gap-1">
          <Shield className="h-3 w-3 text-sky-400" /> CA {effectiveAc}
        </span>
        <span className="inline-flex items-center gap-1">
          <Footprints className="h-3 w-3 text-emerald-400" /> {effectiveSpeed} ft
        </span>
        <span className="inline-flex items-center gap-1">
          <Eye className="h-3 w-3 text-amber-400" /> {derived.vision.effectiveRangeFeet} ft
        </span>
      </div>

      {(token.concentratingOn || canEditConcentration) && (
        <div className="flex items-center gap-1 text-[10px]">
          {token.concentratingOn ? (
            <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-purple-400/60 bg-purple-500/20 px-2 py-0.5 text-purple-100">
              <Sparkles className="h-2.5 w-2.5 shrink-0 text-purple-300" />
              <span className="truncate">Conc: {token.concentratingOn}</span>
              {canEditConcentration && (
                <button
                  type="button"
                  onClick={() => applyConcentration(null)}
                  className="ml-0.5 text-purple-200 hover:text-white"
                  title="Terminar concentración"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              )}
            </span>
          ) : editingConc ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                applyConcentration(concDraft);
              }}
              className="flex w-full items-center gap-1"
            >
              <input
                autoFocus
                value={concDraft}
                onChange={(e) => setConcDraft(e.target.value)}
                placeholder="Ej. Bendición"
                className="min-w-0 flex-1 rounded border border-purple-400/60 bg-slate-950 px-1.5 py-0.5 text-[10px] text-white outline-none"
              />
              <button
                type="submit"
                className="rounded bg-purple-500 px-1.5 py-0.5 text-[10px] font-semibold text-white"
              >
                OK
              </button>
              <button
                type="button"
                onClick={() => setEditingConc(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setEditingConc(true)}
                className="inline-flex items-center gap-0.5 rounded border border-purple-500/35 bg-purple-500/10 px-1.5 py-0.5 text-[9px] text-purple-200 hover:bg-purple-500/20"
              >
                <Sparkles className="h-2.5 w-2.5" /> + Conc.
              </button>
              <button
                type="button"
                onClick={cycleLight}
                className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[9px] ${
                  (token.lightRadiusFeet ?? 0) > 0
                    ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                    : "border-slate-700 bg-slate-900 text-slate-400 hover:border-amber-500/40"
                }`}
                title="Alternar fuente de luz del token (0 / 20 / 40 / 60 ft)"
              >
                <Sun className="h-2.5 w-2.5" />
                {(token.lightRadiusFeet ?? 0) > 0 ? `${token.lightRadiusFeet} ft` : "Luz"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
