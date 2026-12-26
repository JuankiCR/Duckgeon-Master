"use client";

import { Dices } from "lucide-react";
import {
  rollD20,
  type BackgroundDefinition,
  type ComputedSkillBonus,
} from "@engine";

export function CharacterSkillsPanel({
  characterName,
  background,
  backgroundWeightLbs,
  skills,
  onRollSkill,
}: {
  characterName: string;
  background?: BackgroundDefinition;
  backgroundWeightLbs: number;
  skills: readonly ComputedSkillBonus[];
  onRollSkill: (message: string) => void;
}) {
  return (
    <div className="space-y-2.5 text-[11px]">
      {background && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2">
          <p className="font-semibold text-amber-200">
            {background.name} — {background.feature.name}
          </p>
          <p className="mt-0.5 text-[10px] leading-snug text-slate-300">
            {background.feature.description}
          </p>
          {background.startingEquipment.length > 0 && (
            <p className="mt-1 text-[10px] text-slate-400">
              Equipo de trasfondo ({backgroundWeightLbs} lb):{" "}
              {background.startingEquipment.map((i) => i.name).join(", ")}
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-1">
        {skills.map((sk) => (
          <button
            key={sk.id}
            type="button"
            onClick={() => {
              const r = rollD20({ modifier: sk.bonus });
              onRollSkill(
                `${characterName} tira ${sk.name}: ${r.total} (d20=${r.natural}${sk.bonus >= 0 ? `+${sk.bonus}` : sk.bonus})`
              );
            }}
            className={`dm-btn-press flex items-center justify-between rounded border px-1.5 py-1 text-left ${
              sk.proficient
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-100"
                : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600"
            }`}
          >
            <span className="truncate">
              {sk.proficient ? "● " : ""}
              {sk.name}
            </span>
            <span className="ml-1 inline-flex shrink-0 items-center gap-0.5 font-mono tabular-nums">
              {sk.bonus >= 0 ? `+${sk.bonus}` : sk.bonus}
              <Dices className="h-2.5 w-2.5 opacity-60" />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
