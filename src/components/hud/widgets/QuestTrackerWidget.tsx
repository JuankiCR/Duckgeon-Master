"use client";

import { projectQuestForViewer } from "@engine";
import { useMapStore } from "@/store/mapStore";
import { useNarrativeStore } from "@/store/narrativeStore";

export function QuestTrackerWidget() {
  const quests = useNarrativeStore((s) => s.quests);
  const toggleQuestObjective = useNarrativeStore((s) => s.toggleQuestObjective);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const tokens = useMapStore((s) => s.tokens);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);

  const viewer = tokens.find((t) => t.id === selectedTokenId);
  const knownLanguages = viewer?.knownLanguages ?? ["Común"];
  const viewerRole = isDmMode ? "dm" : "player";

  const visibleQuests = quests
    .map((q) => projectQuestForViewer({ quest: q, viewerRole, knownLanguages }))
    .filter((q): q is NonNullable<typeof q> => q !== null);

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-y-auto p-2.5 text-xs">
      {visibleQuests.map((quest) => (
        <div key={quest.id} className="space-y-1">
          <div className="flex items-center justify-between gap-1">
            <h3 className="truncate font-semibold text-amber-200">
              {quest.title}
            </h3>
            <span className="text-[9px] text-slate-500 uppercase">
              {quest.status === "hidden" ? "oculta (DM)" : quest.category}
            </span>
          </div>
          <ul className="space-y-1">
            {quest.objectives.map((obj) => (
              <li key={obj.id}>
                <label className="flex cursor-pointer items-start gap-1.5 text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={obj.done}
                    onChange={() => toggleQuestObjective(quest.id, obj.id)}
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
      ))}
    </div>
  );
}
