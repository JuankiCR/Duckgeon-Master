"use client";

import Link from "next/link";
import { ArrowLeft, Skull, UserPlus } from "lucide-react";
import { useEconomyStore } from "@/store/economyStore";

export function MemorialHallClient() {
  const memorialEntries = useEconomyStore((s) => s.memorialEntries);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/"
            className="mb-2 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-amber-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Inicio
          </Link>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <Skull className="h-6 w-6 text-rose-400" />
            Salón de los Caídos
          </h1>
          <p className="text-sm text-slate-400">
            Registro histórico de héroes caídos bajo reglas de mortalidad y permamuerte.
          </p>
        </div>

        <div className="flex gap-2">
          <Link
            href="/characters"
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <UserPlus className="h-3.5 w-3.5" /> Crear Sucesor
          </Link>
          <Link
            href="/vtt"
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-500/50"
          >
            Volver al VTT
          </Link>
        </div>
      </div>

      {memorialEntries.length === 0 ? (
        <section className="rounded-xl border border-slate-800 bg-[#131a24] p-10 text-center">
          <Skull className="mx-auto mb-3 h-10 w-10 text-slate-600" />
          <p className="text-sm font-medium text-slate-200">
            Aún no hay héroes caídos en esta campaña.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Cuando un personaje muera en modo Gritty o Permamuerte, quedará registrado aquí
            junto con un cadáver saqueable en el mapa.
          </p>
        </section>
      ) : (
        <section className="grid gap-3 sm:grid-cols-2">
          {memorialEntries.map((entry) => (
            <article
              key={entry.id}
              className="rounded-xl border border-rose-500/25 bg-[#131a24] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-white">
                  {entry.characterName}
                </h2>
                <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-200 uppercase">
                  {entry.policy}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {entry.race} · {entry.characterClass} Nv.{entry.level} · Sesión{" "}
                {entry.sessionNumber}
              </p>
              <p className="mt-2 text-xs text-slate-200">
                Causa: {entry.causeOfDeath}
              </p>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
