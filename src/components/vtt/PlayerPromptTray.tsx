"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Dices, Hammer, ShieldAlert, Skull, Sparkles } from "lucide-react";
import {
  computePromptRollBonus,
  deriveEffectiveCharacterStats,
  type CharacterSheet,
  type HomebrewPack,
  type PlayerPromptKind,
  type PlayerPromptRecord,
} from "@engine";
import { useAuthStore } from "@/store/authStore";
import { SHARED_ITEM_REGISTRY, useEconomyStore } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";
import { usePromptsStore } from "@/store/promptsStore";
import { SHARED_BACKGROUND_REGISTRY, useWorkshopStore } from "@/store/workshopStore";
import { PolyDieFace } from "./PolyDieFace";
import { VTT_ENGINE_REGISTRIES } from "./useBattlemapDerivedState";
import type { VttSyncAction } from "./useCampaignVttSync";

function promptIcon(kind: PlayerPromptKind) {
  switch (kind) {
    case "death_save":
      return <Skull className="h-4 w-4 text-rose-400" />;
    case "trap_save":
      return <AlertTriangle className="h-4 w-4 text-amber-400" />;
    case "concentration_save":
      return <Sparkles className="h-4 w-4 text-sky-400" />;
    case "aoe_save":
    case "effect_trigger_save":
      return <ShieldAlert className="h-4 w-4 text-purple-400" />;
    case "craft_proposal":
      return <Hammer className="h-4 w-4 text-emerald-400" />;
    default:
      return <Dices className="h-4 w-4 text-amber-300" />;
  }
}

export function PlayerPromptTray(props: {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}) {
  const user = useAuthStore((s) => s.user);
  const prompts = usePromptsStore((s) => s.prompts);
  const upsertPrompt = usePromptsStore((s) => s.upsertPrompt);
  const sheets = useEconomyStore((s) => s.sheets);
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);
  const upsertPackRecord = useWorkshopStore((s) => s.upsertPackRecord);
  const scenes = useMapStore((s) => s.scenes);
  const activeSceneId = useMapStore((s) => s.activeSceneId);

  const [rollingId, setRollingId] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{ title: string; summary: string; ok: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const myPending = useMemo(
    () =>
      prompts.filter(
        (p) => p.status === "pending" && Boolean(user?.id) && p.targetUserId === user?.id
      ),
    [prompts, user?.id]
  );

  const current = myPending[0] ?? null;

  const bonusInfo = useMemo(() => {
    if (!current) return { bonus: 0, breakdown: [] as string[] };
    const sheet = current.payload.targetCharacterId
      ? sheets.find((s) => s.id === current.payload.targetCharacterId)
      : undefined;
    const scene = scenes.find((s) => s.id === activeSceneId);
    const derived =
      sheet && scene
        ? deriveEffectiveCharacterStats(
            sheet,
            SHARED_ITEM_REGISTRY,
            VTT_ENGINE_REGISTRIES,
            {
              lighting: scene.lighting,
              weather: VTT_ENGINE_REGISTRIES.weathers.get(scene.weatherId),
            },
            SHARED_BACKGROUND_REGISTRY
          )
        : undefined;

    return computePromptRollBonus({
      kind: current.promptType,
      abilities: sheet?.abilities,
      level: sheet?.level,
      skillProficiencies: sheet?.skillProficiencies,
      evaluatedModifiers: derived?.evaluatedModifiers,
      ability: current.payload.ability,
      skillId: current.payload.skillId,
      againstCondition: current.payload.againstCondition,
    });
  }, [current, sheets, scenes, activeSceneId]);

  if (!current && !lastResult) return null;

  const handleRoll = async (prompt: PlayerPromptRecord) => {
    if (!props.onSyncAction) return;
    setRollingId(prompt.id);
    setErr(null);
    try {
      const raw = (await props.onSyncAction({
        type: "resolve_player_prompt",
        promptId: prompt.id,
      })) as {
        prompt?: PlayerPromptRecord;
        resolution?: { summary: string; succeeded: boolean };
        updatedSheet?: CharacterSheet | null;
        sessionPack?: HomebrewPack | null;
        chainedPrompt?: PlayerPromptRecord | null;
      };
      if (raw?.prompt) upsertPrompt(raw.prompt);
      if (raw?.updatedSheet) upsertCharacterSheet(raw.updatedSheet);
      if (raw?.sessionPack) {
        upsertPackRecord({
          ...raw.sessionPack,
          isPublic: false,
          isOwner: false,
          isStarter: false,
        });
      }
      if (raw?.chainedPrompt) upsertPrompt(raw.chainedPrompt);
      if (raw?.resolution) {
        setLastResult({
          title: prompt.payload.title,
          summary: raw.resolution.summary,
          ok: raw.resolution.succeeded,
        });
        window.setTimeout(() => setLastResult(null), 4500);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "No se pudo lanzar la tirada.");
    } finally {
      setRollingId(null);
    }
  };

  return (
    <div className="pointer-events-auto absolute top-16 right-4 z-[715] flex w-[320px] max-w-[92vw] flex-col gap-2">
      {current && (
        <div className="dm-card-enter rounded-xl border border-amber-400/70 bg-[#0b1322]/96 p-3.5 text-xs shadow-2xl backdrop-blur">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              {promptIcon(current.promptType)}
              <div>
                <p className="font-bold text-white">{current.payload.title}</p>
                <p className="text-[10px] text-amber-300">
                  {current.payload.targetName}
                  {myPending.length > 1 ? ` · +${myPending.length - 1} pendiente(s)` : ""}
                </p>
              </div>
            </div>
            {current.payload.dc !== undefined && !current.payload.hideDc ? (
              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200">
                CD {current.payload.dc}
              </span>
            ) : current.payload.hideDc ? (
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                CD secreta
              </span>
            ) : null}
          </div>

          {current.payload.reason && (
            <p className="mt-2 text-[11px] text-slate-300">{current.payload.reason}</p>
          )}

          <div className="mt-2.5 flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-2">
            <PolyDieFace
              sides={20}
              value={rollingId === current.id ? 20 : 1}
              rolling={rollingId === current.id}
              fumble={current.promptType === "death_save"}
              size="sm"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap gap-1">
                {bonusInfo.breakdown.map((b, i) => (
                  <span
                    key={i}
                    className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-200"
                  >
                    {b}
                  </span>
                ))}
                {current.payload.rollMode !== "normal" && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      current.payload.rollMode === "advantage"
                        ? "bg-emerald-500/20 text-emerald-200"
                        : "bg-rose-500/20 text-rose-200"
                    }`}
                  >
                    {current.payload.rollMode === "advantage" ? "Ventaja" : "Desventaja"}
                  </span>
                )}
              </div>
              {current.payload.onFailDamageFormula && (
                <p className="text-[10px] text-rose-300">
                  Si falla: {current.payload.onFailDamageFormula} {current.payload.onFailDamageType ?? ""}
                  {current.payload.halfDamageOnSave ? " (mitad al salvar)" : ""}
                </p>
              )}
            </div>
          </div>

          {err && <p className="mt-2 text-[11px] text-rose-300">{err}</p>}

          <button
            type="button"
            disabled={rollingId === current.id}
            onClick={() => void handleRoll(current)}
            className="dm-btn-press mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
          >
            <Dices className="h-3.5 w-3.5" />
            {rollingId === current.id ? "Tirando..." : "Lanzar tirada"}
          </button>
        </div>
      )}

      {lastResult && (
        <div
          className={`rounded-lg border px-3 py-2 text-[11px] shadow-xl ${
            lastResult.ok
              ? "border-emerald-500/50 bg-emerald-950/95 text-emerald-100"
              : "border-rose-500/50 bg-rose-950/95 text-rose-100"
          }`}
        >
          <p className="font-semibold">{lastResult.title}</p>
          <p className="mt-0.5 text-[10px] opacity-90">{lastResult.summary}</p>
        </div>
      )}
    </div>
  );
}
