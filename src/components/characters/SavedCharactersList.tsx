"use client";

import { Pencil, Trash2 } from "lucide-react";
import type { CharacterSheet } from "@engine";

export function SavedCharactersList({
  sheets,
  onEdit,
  onDelete,
}: {
  sheets: readonly CharacterSheet[];
  onEdit: (sheet: CharacterSheet) => void;
  onDelete: (sheet: CharacterSheet) => void;
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold text-slate-200">
        Mis personajes ({sheets.length})
      </h2>
      {sheets.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">
          Todavía no tienes personajes creados.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sheets.map((s) => (
            <div
              key={s.id}
              className="dm-card-interactive flex flex-col justify-between gap-2 rounded-xl border border-slate-800 bg-[#131a24] p-4 text-xs"
            >
              <div className="flex items-start gap-3">
                {s.avatarUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={s.avatarUrl}
                    alt={s.name}
                    className="h-10 w-10 rounded-full object-cover ring-1 ring-white/10"
                  />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{s.name}</p>
                  <p className="text-slate-400">
                    {s.race} · {s.characterClass} Nv.{s.level} · PG {s.currentHp}/{s.maxHp}
                  </p>
                  <p className="text-[11px] text-amber-300/90">
                    {s.background} · {s.alignment || "Neutral Bueno"}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onEdit(s)}
                  className="dm-btn-press inline-flex flex-1 items-center justify-center gap-1 rounded border border-slate-700 bg-slate-900 py-1 text-slate-200 hover:border-amber-500/50"
                >
                  <Pencil className="h-3 w-3" /> Editar
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(s)}
                  className="dm-btn-press inline-flex items-center justify-center rounded border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
