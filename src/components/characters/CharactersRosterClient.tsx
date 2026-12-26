"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Pencil, Play, Plus, Trash2, Users } from "lucide-react";
import type { CharacterSheet } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useAuthStore } from "@/store/authStore";
import { useEconomyStore } from "@/store/economyStore";
import type { CampaignSummary } from "@/server/campaigns/serializers";
import { AuthForm } from "@/components/auth/AuthForm";
import { SessionHeader } from "@/components/auth/SessionHeader";

export function CharactersRosterClient() {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const checkSession = useAuthStore((s) => s.checkSession);

  const sheets = useEconomyStore((s) => s.sheets);
  const hydrateEconomy = useEconomyStore((s) => s.hydrateEconomy);

  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      setLoading(true);
      try {
        const [chRes, cpRes] = await Promise.all([
          authFetch("/api/characters"),
          authFetch("/api/campaigns"),
        ]);
        if (chRes.ok) {
          const data = (await chRes.json()) as { sheets?: CharacterSheet[] };
          hydrateEconomy({ sheets: data.sheets ?? [] });
        }
        if (cpRes.ok) {
          const data = (await cpRes.json()) as { campaigns?: CampaignSummary[] };
          setCampaigns(data.campaigns ?? []);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [user, hydrateEconomy]);

  const handleDelete = async (ch: CharacterSheet) => {
    if (!window.confirm(`¿Eliminar permanentemente a ${ch.name}?`)) return;
    const res = await authFetch(`/api/characters/${ch.id}`, { method: "DELETE" });
    if (res.ok) {
      hydrateEconomy({ sheets: sheets.filter((s) => s.id !== ch.id) });
    }
  };

  if (!initialized) {
    return (
      <main className="flex min-h-screen items-center justify-center text-sm text-slate-400">
        Verificando sesión...
      </main>
    );
  }
  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6 py-12">
        <AuthForm />
      </main>
    );
  }

  const campaignMap = new Map(campaigns.map((c) => [c.id, c]));

  return (
    <div className="min-h-screen bg-[#0c1017]">
      <SessionHeader />
      <main className="dm-page-enter mx-auto max-w-6xl space-y-6 px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/" className="mb-1 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-amber-300">
              <ArrowLeft className="h-3.5 w-3.5" /> Mis campañas
            </Link>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">Mis Personajes</h1>
            <p className="text-sm text-slate-400">
              Administra tus héroes, consulta a qué campaña pertenecen o crea uno nuevo.
            </p>
          </div>
          <Link
            href="/characters/new"
            className="dm-btn-press inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" /> Crear nuevo personaje
          </Link>
        </div>

        {loading ? (
          <p className="text-sm text-slate-400">Cargando personajes...</p>
        ) : sheets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-700 bg-[#101620] p-10 text-center">
            <p className="text-sm text-slate-300">Aún no tienes personajes creados.</p>
            <Link
              href="/characters/new"
              className="dm-btn-press mt-4 inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" /> Crear mi primer personaje
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sheets.map((s) => {
              const camp = s.campaignId ? campaignMap.get(s.campaignId) : undefined;
              return (
                <article
                  key={s.id}
                  className="dm-card-interactive flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-[#131a24] p-4 text-xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-3">
                      {s.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={s.avatarUrl}
                          alt={s.name}
                          className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-sm font-bold text-amber-300">
                          {s.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-bold text-white">{s.name}</h2>
                        <p className="text-slate-300">
                          {s.race} · {s.characterClass} Nv.{s.level}
                        </p>
                        <p className="text-[11px] text-amber-300/90">
                          {s.background} · {s.alignment || "Neutral Bueno"}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded bg-slate-950 px-2 py-0.5 tabular-nums text-emerald-300">
                        PG {s.currentHp}/{s.maxHp}
                      </span>
                      {camp ? (
                        <Link
                          href={`/campaigns/${camp.id}`}
                          className="inline-flex items-center gap-1 rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-sky-200 hover:border-sky-400"
                        >
                          <Users className="h-3 w-3" /> {camp.name}
                        </Link>
                      ) : (
                        <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-400">
                          Personaje libre
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500">
                      Idiomas: {s.knownLanguages.join(", ")}
                    </p>
                  </div>

                  <div className="flex gap-2 border-t border-slate-800/80 pt-3">
                    {camp && (
                      <Link
                        href={`/vtt?campaignId=${camp.id}`}
                        className="dm-btn-press inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 font-semibold text-emerald-200 hover:bg-emerald-500/20"
                        title="Ir a la campaña"
                      >
                        <Play className="h-3 w-3" /> VTT
                      </Link>
                    )}
                    <Link
                      href={`/characters/new?editId=${s.id}`}
                      className="dm-btn-press inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 py-1.5 font-semibold text-slate-200 hover:border-amber-500/50"
                    >
                      <Pencil className="h-3 w-3" /> Editar
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleDelete(s)}
                      className="dm-btn-press inline-flex items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
