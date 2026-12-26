"use client";

import { projectQuestForViewer, type CampaignQuest } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useMapStore } from "@/store/mapStore";
import { useNarrativeStore } from "@/store/narrativeStore";
import { DmQuestCreator } from "./DmQuestCreator";

export function QuestTrackerWidget() {
  const quests = useNarrativeStore((s) => s.quests);
  const toggleQuestObjective = useNarrativeStore((s) => s.toggleQuestObjective);
  const setQuestStatus = useNarrativeStore((s) => s.setQuestStatus);
  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const tokens = useMapStore((s) => s.tokens);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);

  const viewer = tokens.find((t) => t.id === selectedTokenId);
  const knownLanguages = viewer?.knownLanguages ?? ["Común"];
  const viewerRole = isDmMode ? "dm" : "player";

  const persistQuest = (updated: CampaignQuest) => {
    if (!activeCampaignId || !isDmMode) return;
    void authFetch(`/api/campaigns/${activeCampaignId}/world`, {
      method: "POST",
      body: JSON.stringify({ type: "upsert_quest", quest: updated }),
    }).catch(() => undefined);
  };

  const handleToggleObjective = (questId: string, objectiveId: string) => {
    toggleQuestObjective(questId, objectiveId);
    const updated = useNarrativeStore.getState().quests.find((q) => q.id === questId);
    if (updated) persistQuest(updated);
  };

  const handleCycleStatus = (quest: CampaignQuest) => {
    const next: CampaignQuest["status"] =
      quest.status === "hidden"
        ? "active"
        : quest.status === "active"
          ? "completed"
          : "active";
    setQuestStatus(quest.id, next);
    persistQuest({ ...quest, status: next });
  };

  const visibleQuests = quests
    .map((q) => projectQuestForViewer({ quest: q, viewerRole, knownLanguages }))
    .filter((q): q is NonNullable<typeof q> => q !== null);

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-y-auto p-2.5 text-xs">
      {isDmMode && <DmQuestCreator />}

      {visibleQuests.length === 0 && (
        <p className="text-[11px] text-slate-400">No hay misiones activas.</p>
      )}

      {visibleQuests.map((quest) => {
        const rawQuest = quests.find((q) => q.id === quest.id);
        return (
          <div key={quest.id} className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <h3 className="truncate font-semibold text-amber-200">
                {quest.title}
              </h3>
              {isDmMode && rawQuest ? (
                <button
                  type="button"
                  onClick={() => handleCycleStatus(rawQuest)}
                  className="shrink-0 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[9px] text-slate-300 uppercase hover:border-amber-400"
                  title="Cambiar estado (oculta / activa / completada)"
                >
                  {quest.status === "hidden"
                    ? "oculta"
                    : quest.status === "completed"
                      ? "hecha"
                      : quest.category}
                </button>
              ) : (
                <span className="text-[9px] text-slate-500 uppercase">
                  {quest.status === "completed" ? "hecha" : quest.category}
                </span>
              )}
            </div>
            <ul className="space-y-1">
              {quest.objectives.map((obj) => (
                <li key={obj.id}>
                  <label className="flex cursor-pointer items-start gap-1.5 text-[11px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={obj.done}
                      onChange={() => handleToggleObjective(quest.id, obj.id)}
                      className="mt-0.5"
                    />
                    <span className={obj.done ? "text-slate-500 line-through" : ""}>
                      {obj.text}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {quest.clues.map((clue) => (
              <div
                key={clue.id}
                className="rounded border border-purple-500/25 bg-purple-500/10 px-2 py-1 text-[10px]"
              >
                <span className="font-semibold text-purple-200">
                  {clue.title}
                  {clue.message.language && ` (${clue.message.language})`}:
                </span>{" "}
                <span
                  className={
                    clue.message.understands
                      ? "text-slate-200"
                      : "font-serif tracking-wider text-purple-100"
                  }
                >
                  {clue.message.renderedText}
                </span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
