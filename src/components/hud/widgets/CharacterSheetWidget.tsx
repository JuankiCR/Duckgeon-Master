"use client";

import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import {
  canCharacterLevelUp,
  deriveEffectiveCharacterStats,
  formatCopperDisplay,
  getXpProgress,
  MAX_ATTUNEMENT_SLOTS,
  walletToCopper,
  type CharacterSheet,
} from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { SHARED_ITEM_REGISTRY, useEconomyStore } from "@/store/economyStore";
import { SHARED_BACKGROUND_REGISTRY } from "@/store/workshopStore";
import { useMapStore } from "@/store/mapStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { getTokenRoleMeta } from "@/ui/hud/roleFrame";
import { VTT_ENGINE_REGISTRIES } from "@/components/vtt/useBattlemapDerivedState";
import type { VttSyncAction } from "@/components/vtt/useCampaignVttSync";
import { CharacterSkillsPanel } from "./CharacterSkillsPanel";
import { DmSheetControls } from "./DmSheetControls";
import { LevelUpModal } from "./LevelUpModal";
import { TradeResourcesPanel } from "./TradeResourcesPanel";

interface CharacterSheetWidgetProps {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function CharacterSheetWidget({ onSyncAction }: CharacterSheetWidgetProps) {
  const [tab, setTab] = useState<"summary" | "skills" | "inventory" | "trade" | "rest">("summary");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [dmSheetId, setDmSheetId] = useState<string | null>(null);
  const [levelUpOpen, setLevelUpOpen] = useState(false);

  const sheets = useEconomyStore((s) => s.sheets);
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);
  const equipCharacterItem = useEconomyStore((s) => s.equipCharacterItem);
  const unequipCharacterItem = useEconomyStore((s) => s.unequipCharacterItem);
  const toggleCharacterAttunement = useEconomyStore((s) => s.toggleCharacterAttunement);
  const activateCharacterItem = useEconomyStore((s) => s.activateCharacterItem);
  const shortRest = useEconomyStore((s) => s.shortRest);
  const longRest = useEconomyStore((s) => s.longRest);

  const scenes = useMapStore((s) => s.scenes);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);
  const targetTokenId = useMapStore((s) => s.targetTokenId);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const adjustTokenHp = useMapStore((s) => s.adjustTokenHp);
  const addMessage = useSessionHudStore((s) => s.addMessage);
  const allowAutoLevelUp = useSessionHudStore((s) => s.allowAutoLevelUp);

  const scene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0] ?? null;
  const activeSheet =
    (isDmMode && dmSheetId ? sheets.find((s) => s.id === dmSheetId) : undefined) ??
    sheets.find((s) => s.id === selectedTokenId || `tok-${s.id}`.slice(0, 36) === selectedTokenId) ??
    sheets[0] ??
    null;

  const derived = useMemo(() => {
    if (!activeSheet || !scene) return null;
    return deriveEffectiveCharacterStats(
      activeSheet,
      SHARED_ITEM_REGISTRY,
      VTT_ENGINE_REGISTRIES,
      { lighting: scene.lighting, weather: VTT_ENGINE_REGISTRIES.weathers.get(scene.weatherId) },
      SHARED_BACKGROUND_REGISTRY
    );
  }, [activeSheet, scene]);

  if (!activeSheet || !derived || !scene) {
    return <div className="p-3 text-xs text-slate-400">No hay fichas de personaje disponibles.</div>;
  }

  const roleMeta = getTokenRoleMeta("character");
  const tokenMatchId = `tok-${activeSheet.id}`.slice(0, 36);
  const xpProgress = getXpProgress(activeSheet.level, activeSheet.xp);
  const levelUpReady = canCharacterLevelUp(activeSheet, allowAutoLevelUp);
  const otherSheets = sheets.filter((s) => s.id !== activeSheet.id);

  const syncTokenAndPersist = async (sheet: CharacterSheet) => {
    const d = deriveEffectiveCharacterStats(
      sheet,
      SHARED_ITEM_REGISTRY,
      VTT_ENGINE_REGISTRIES,
      { lighting: scene.lighting, weather: VTT_ENGINE_REGISTRIES.weathers.get(scene.weatherId) },
      SHARED_BACKGROUND_REGISTRY
    );
    useMapStore.setState((state) => ({
      tokens: state.tokens.map((t) =>
        t.id === sheet.id || t.id === tokenMatchId
          ? {
              ...t,
              avatarUrl: sheet.avatarUrl,
              currentHp: sheet.currentHp,
              maxHp: sheet.maxHp,
              baseAc: d.effectiveAc,
              speedFeet: d.effectiveSpeedFeet,
              activeEffectIds: sheet.activeEffectIds,
              senses: d.effectiveVision.activeSenses,
              ...(d.evaluatedModifiers.lightRadiusFeet > 0
                ? { lightRadiusFeet: d.evaluatedModifiers.lightRadiusFeet }
                : {}),
            }
          : t
      ),
    }));
    await authFetch(`/api/characters/${sheet.id}`, {
      method: "PATCH",
      body: JSON.stringify({ sheet }),
    }).catch(() => undefined);
  };

  const applyOutcome = (
    res: { ok: boolean; message: string; sheet?: CharacterSheet; damageDealt?: number },
    logChannel: "general" | "combat" = "combat"
  ) => {
    setFeedback(res.message);
    if (!res.ok) return;
    addMessage({ sender: activeSheet.name, channel: logChannel, rawText: res.message });
    if (res.sheet) void syncTokenAndPersist(res.sheet);
    if (res.damageDealt && targetTokenId) adjustTokenHp(targetTokenId, -res.damageDealt);
  };

  const handleCommitDmSheet = async (next: CharacterSheet, note: string) => {
    upsertCharacterSheet(next);
    setFeedback(note);
    await syncTokenAndPersist(next);
  };

  return (
    <div className="flex h-full flex-col gap-2 p-2.5 text-xs">
      {isDmMode && (
        <DmSheetControls
          sheets={sheets}
          activeSheet={activeSheet}
          effectiveAc={derived.effectiveAc}
          onSelectSheetId={(id) => setDmSheetId(id)}
          onCommitSheet={handleCommitDmSheet}
          onSyncAction={onSyncAction}
        />
      )}

      <div className="flex items-center gap-2">
        {activeSheet.avatarUrl ? (
          <img src={activeSheet.avatarUrl} alt={activeSheet.name} className={`h-11 w-11 shrink-0 rounded-full object-cover ${roleMeta.ringClass}`} />
        ) : (
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-500/25 text-xs font-bold text-sky-100 ${roleMeta.ringClass}`}>
            {activeSheet.name.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate font-semibold text-white">{activeSheet.name}</p>
            <span className={`shrink-0 rounded border px-1 text-[9px] font-bold ${roleMeta.badgeClass}`}>{roleMeta.shortLabel}</span>
          </div>
          <p className="truncate text-[10px] text-slate-400">
            Nv.{activeSheet.level} {activeSheet.race} · {activeSheet.characterClass}
          </p>
          <p className="text-[10px] text-amber-300">
            {formatCopperDisplay(walletToCopper(activeSheet.wallet))}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-1">
        {(
          [
            ["summary", "Res."],
            ["skills", "Hab"],
            ["inventory", "Eqp"],
            ["trade", "Dar"],
            ["rest", "Desc"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded py-1 text-[10px] font-medium ${tab === id ? "bg-amber-500/25 text-amber-200" : "bg-slate-900/70 text-slate-400 hover:bg-slate-800"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded border border-slate-700 bg-slate-900/90 px-2 py-1 text-[10px] text-slate-200">{feedback}</div>
      )}

      {levelUpReady && (
        <button
          type="button"
          onClick={() => setLevelUpOpen(true)}
          className="dm-btn-press flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/70 bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30"
        >
          <Sparkles className="h-3.5 w-3.5" /> ¡Subir a Nivel {Math.min(20, activeSheet.level + 1)}!
        </button>
      )}

      {tab === "summary" && (
        <div className="space-y-2 overflow-y-auto pr-1">
          <div className="space-y-1 rounded border border-slate-800 bg-slate-900/70 px-2 py-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-400">Experiencia (XP)</span>
              <span className="font-mono text-amber-200">
                {activeSheet.xp}
                {xpProgress.nextThreshold !== null ? ` / ${xpProgress.nextThreshold}` : " (MÁX)"}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-950">
              <div className="h-full rounded-full bg-amber-400" style={{ width: `${xpProgress.percent}%` }} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded border border-slate-800 bg-slate-900/80 p-1.5">
              <div className="text-[9px] text-slate-400">CA EFEC.</div>
              <div className="text-sm font-bold text-sky-300">{derived.effectiveAc}</div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-900/80 p-1.5">
              <div className="text-[9px] text-slate-400">VELOC.</div>
              <div className="text-sm font-bold text-emerald-300">{derived.effectiveSpeedFeet} ft</div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-900/80 p-1.5">
              <div className="text-[9px] text-slate-400">VISIÓN</div>
              <div className="text-sm font-bold text-amber-300">{derived.effectiveVision.effectiveRangeFeet} ft</div>
            </div>
          </div>
          <div className="rounded border border-slate-800 bg-slate-900/70 p-2 text-[11px] text-slate-300">
            <p>
              PG: <strong>{activeSheet.currentHp}/{activeSheet.maxHp}</strong>
              {activeSheet.tempHp > 0 && <span className="text-sky-300"> (+{activeSheet.tempHp} temp)</span>}
            </p>
            <p>Carga: {derived.carriedWeightLbs} / {derived.encumbrance.maxCapacityLbs} lb ({derived.encumbrance.status})</p>
            <p>Sintonización: {derived.attunedCount} / {MAX_ATTUNEMENT_SLOTS}</p>
            <p className="text-[10px] text-slate-400">Idiomas: {activeSheet.knownLanguages.join(", ")}</p>
          </div>
        </div>
      )}

      {tab === "skills" && (
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <CharacterSkillsPanel
            characterName={activeSheet.name}
            background={derived.resolvedBackground}
            backgroundWeightLbs={derived.backgroundEquipmentWeightLbs}
            skills={derived.skillBonuses}
            onRollSkill={(msg) => {
              setFeedback(msg);
              addMessage({ sender: activeSheet.name, channel: "general", rawText: msg });
            }}
          />
        </div>
      )}

      {tab === "inventory" && (
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
          {activeSheet.inventory.map((inst) => {
            const def = SHARED_ITEM_REGISTRY.get(inst.definitionId);
            if (!def) return null;
            return (
              <div key={inst.instanceId} className="rounded border border-slate-800 bg-slate-900/75 p-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate font-medium text-slate-100">
                    {def.name}
                    {inst.quantity > 1 && ` ×${inst.quantity}`}
                    {def.maxCharges !== undefined && ` (${inst.chargesRemaining ?? def.maxCharges}/${def.maxCharges})`}
                  </span>
                  {inst.equippedSlot && <span className="rounded bg-sky-500/20 px-1 text-[9px] text-sky-200">eq</span>}
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {def.equipSlot !== "none" && (
                    <button type="button" onClick={() => applyOutcome(inst.equippedSlot ? unequipCharacterItem(activeSheet.id, inst.instanceId) : equipCharacterItem(activeSheet.id, inst.instanceId, def.equipSlot), "general")} className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-200 hover:border-sky-400">
                      {inst.equippedSlot ? "Quitar" : "Equipar"}
                    </button>
                  )}
                  {def.requiresAttunement && (
                    <button type="button" onClick={() => applyOutcome(toggleCharacterAttunement(activeSheet.id, inst.instanceId), "general")} className={`rounded border px-1.5 py-0.5 text-[10px] ${inst.attuned ? "border-purple-400 bg-purple-500/20 text-purple-100" : "border-slate-700 text-slate-300"}`}>
                      {inst.attuned ? "Desint." : "Sintonizar"}
                    </button>
                  )}
                  {def.useActions.length > 0 && (
                    <button type="button" onClick={() => applyOutcome(activateCharacterItem(activeSheet.id, inst.instanceId))} className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-200 hover:bg-emerald-500/25">
                      Usar
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "trade" && (
        <TradeResourcesPanel
          activeSheet={activeSheet}
          otherSheets={otherSheets}
          onSyncAction={onSyncAction}
          onFeedback={setFeedback}
        />
      )}

      {tab === "rest" && (
        <div className="space-y-2 text-[11px] text-slate-300">
          <p>
            Dados de golpe disponibles:{" "}
            <strong>{activeSheet.hitDice.available}/{activeSheet.hitDice.total} (d{activeSheet.hitDice.face})</strong>
          </p>
          <div className="flex gap-1.5">
            <button type="button" disabled={activeSheet.hitDice.available <= 0} onClick={() => applyOutcome(shortRest(activeSheet.id, 1), "general")} className="flex-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-1.5 font-medium text-amber-200 disabled:opacity-40">
              Descanso corto (1 DG)
            </button>
            <button type="button" onClick={() => applyOutcome(longRest(activeSheet.id), "general")} className="flex-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1.5 font-medium text-emerald-200">
              Descanso largo
            </button>
          </div>
        </div>
      )}

      <LevelUpModal
        open={levelUpOpen}
        sheet={activeSheet}
        onClose={() => setLevelUpOpen(false)}
        onConfirm={async (nextSheet, summary) => {
          upsertCharacterSheet(nextSheet);
          await syncTokenAndPersist(nextSheet);
          setFeedback(summary);
          if (onSyncAction) {
            void onSyncAction({
              type: "send_message",
              rawText: summary,
              channel: "general",
              senderName: nextSheet.name,
            }).catch(() => addMessage({ sender: nextSheet.name, channel: "general", rawText: summary }));
          } else {
            addMessage({ sender: nextSheet.name, channel: "general", rawText: summary });
          }
        }}
      />
    </div>
  );
}
