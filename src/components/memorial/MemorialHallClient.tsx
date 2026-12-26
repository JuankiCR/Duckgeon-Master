"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Skull, UserPlus } from "lucide-react";
import type { MemorialEntry } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useAuthStore } from "@/store/authStore";
import { useEconomyStore } from "@/store/economyStore";

export function MemorialHallClient() {
  const params = useSearchParams();
  const campaignId = params.get("campaignId")?.trim() || null;

  const user = useAuthStore((s) => s.user);
  const checkSession = useAuthStore((s) => s.checkSession);
  const localEntries = useEconomyStore((s) => s.memorialEntries);

  const [remoteEntries, setRemoteEntries] = useState<MemorialEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const current = user ?? (await checkSession());
        if (!current) return;
        const url = campaignId
          ? `/api/memorial?campaignId=${encodeURIComponent(campaignId)}`
          : "/api/memorial";
        const res = await authFetch(url);
        if (!res.ok) return;
        const json = (await res.json()) as { memorialEntries?: MemorialEntry[] };
        if (!cancelled && Array.isArray(json.memorialEntries)) {
          setRemoteEntries(json.memorialEntries);
        }
      } catch {
        // Silencioso en modo offline
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [campaignId, user, checkSession]);

  const memorialEntries = useMemo(() => {
    const map = new Map<string, MemorialEntry>();
    for (const entry of remoteEntries) map.set(entry.id, entry);
    for (const entry of localEntries) {
      if (!campaignId || entry.campaignId === campaignId) {
        map.set(entry.id, entry);
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      b.diedAt.localeCompare(a.diedAt)
    );
  }, [remoteEntries, localEntries, campaignId]);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={campaignId ? `/campaigns/${campaignId}` : "/"}
            className="mb-2 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-amber-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {campaignId ? "Volver al Lobby" : "Inicio"}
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
            href={campaignId ? `/characters/new?campaignId=${campaignId}` : "/characters"}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <UserPlus className="h-3.5 w-3.5" /> Crear Sucesor
          </Link>
          <Link
            href={campaignId ? `/vtt?campaignId=${campaignId}` : "/vtt"}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-500/50"
          >
            Volver al VTT
          </Link>
        </div>
      </div>

      {loading && memorialEntries.length === 0 ? (
        <section className="rounded-xl border border-slate-800 bg-[#131a24] p-10 text-center text-xs text-slate-400">
          Cargando Salón de los Caídos...
        </section>
      ) : memorialEntries.length === 0 ? (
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
