"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Crown, KeyRound, Plus, Users } from "lucide-react";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useAuthStore } from "@/store/authStore";
import { AuthForm } from "@/components/auth/AuthForm";
import { SessionHeader } from "@/components/auth/SessionHeader";
import type { CampaignSummary } from "@/server/campaigns/serializers";

export function PortalHomeClient() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const checkSession = useAuthStore((s) => s.checkSession);

  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newGrid, setNewGrid] = useState<"hex" | "square">("hex");
  const [newPolicy, setNewPolicy] = useState<"standard" | "gritty" | "permadeath">("standard");
  const [allowAutoLevelUp, setAllowAutoLevelUp] = useState(true);
  const [creating, setCreating] = useState(false);

  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadCampaigns = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const res = await authFetch("/api/campaigns");
      const data = (await res.json()) as { campaigns?: CampaignSummary[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Error cargando campañas.");
      setCampaigns(data.campaigns ?? []);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "No se pudieron cargar tus campañas.");
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  useEffect(() => {
    if (user) {
      void loadCampaigns();
    } else {
      setCampaigns([]);
    }
  }, [user, loadCampaigns]);

  const handleCreateCampaign = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setActionError(null);
    try {
      const res = await authFetch("/api/campaigns", {
        method: "POST",
        body: JSON.stringify({
          name: newName.trim(),
          description: newDesc.trim(),
          defaultGridType: newGrid,
          mortalityPolicy: newPolicy,
          allowAutoLevelUp,
        }),
      });
      const data = (await res.json()) as { campaign?: CampaignSummary; error?: string };
      if (!res.ok || !data.campaign) {
        throw new Error(data.error || "No se pudo crear la campaña.");
      }
      router.push(`/campaigns/${data.campaign.id}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Error creando campaña.");
      setCreating(false);
    }
  };

  const handleJoinByCode = async (e: FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    setJoining(true);
    setActionError(null);
    try {
      const res = await authFetch("/api/campaigns/join", {
        method: "POST",
        body: JSON.stringify({ joinCode: code }),
      });
      const data = (await res.json()) as { campaign?: CampaignSummary; error?: string };
      if (!res.ok || !data.campaign) {
        throw new Error(data.error || "Código inválido.");
      }
      router.push(`/campaigns/${data.campaign.id}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Error uniéndose a campaña.");
      setJoining(false);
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
      <main className="flex min-h-screen flex-col items-center justify-center px-6 py-12">
        <AuthForm />
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#0c1017]">
      <SessionHeader />
      <main className="dm-page-enter mx-auto max-w-6xl space-y-8 px-6 py-8">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Hola, <span className="text-amber-400">{user.name}</span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Crea una nueva campaña como Dungeon Master o únete a una partida con código de invitación.
          </p>
        </div>

        {actionError && (
          <p
            key={actionError}
            className="dm-error-shake rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200"
          >
            {actionError}
          </p>
        )}

        <section className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleCreateCampaign} className="space-y-3 rounded-2xl border border-slate-800 bg-[#131a24] p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Crown className="h-4 w-4 text-amber-400" /> Crear nueva campaña (DM)
            </h2>
            <input
              type="text"
              required
              minLength={2}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ej. La Cripta del Ojo Carmesí"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
            />
            <textarea
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Descripción breve (opcional)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
            />
            <div className="grid grid-cols-2 gap-3 text-xs text-slate-300">
              <label className="space-y-1">
                <span>Rejilla inicial</span>
                <select value={newGrid} onChange={(e) => setNewGrid(e.target.value as "hex" | "square")} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white">
                  <option value="hex">Hexagonal (Panal)</option>
                  <option value="square">Cuadrada</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>Mortalidad</span>
                <select value={newPolicy} onChange={(e) => setNewPolicy(e.target.value as "standard" | "gritty" | "permadeath")} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white">
                  <option value="standard">Estándar 5e</option>
                  <option value="gritty">Realista</option>
                  <option value="permadeath">Permamuerte</option>
                </select>
              </label>
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={allowAutoLevelUp}
                onChange={(e) => setAllowAutoLevelUp(e.target.checked)}
              />
              Permitir subida automática de nivel al alcanzar XP (modificable después)
            </label>
            <button type="submit" disabled={creating} className="dm-btn-press inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60">
              <Plus className="h-4 w-4" /> {creating ? "Creando..." : "Crear campaña y generar código"}
            </button>
          </form>

          <form onSubmit={handleJoinByCode} className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-[#131a24] p-5">
            <div className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                <KeyRound className="h-4 w-4 text-sky-400" /> Unirme a una campaña (Jugador)
              </h2>
              <p className="text-sm text-slate-400">
                Pide el código de 6 caracteres o el enlace de invitación a tu DM para entrar al lobby y crear tu personaje.
              </p>
              <input
                type="text"
                required
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Ej. ABC123"
                maxLength={12}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-center font-mono text-lg tracking-widest text-white uppercase outline-none focus:border-sky-500"
              />
            </div>
            <button type="submit" disabled={joining} className="dm-btn-press inline-flex w-full items-center justify-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/15 py-2.5 text-sm font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-60">
              <ArrowRight className="h-4 w-4" /> {joining ? "Buscando..." : "Unirme con código"}
            </button>
          </form>
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-white">Mis campañas</h2>
          {loadingList ? (
            <p className="text-sm text-slate-400">Cargando campañas...</p>
          ) : listError ? (
            <p className="text-sm text-rose-300">{listError}</p>
          ) : campaigns.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 bg-[#101620] p-8 text-center text-sm text-slate-400">
              Aún no tienes campañas. Crea tu primera campaña como DM o únete con un código de invitación.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {campaigns.map((camp) => (
                <article key={camp.id} className="dm-card-interactive flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-[#131a24] p-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${camp.role === "dm" ? "bg-amber-500/20 text-amber-300" : "bg-sky-500/20 text-sky-300"}`}>
                        {camp.role === "dm" ? "DM" : "Jugador"}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <Users className="h-3.5 w-3.5" /> {camp.memberCount}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-white">{camp.name}</h3>
                    <p className="line-clamp-2 text-xs text-slate-400">{camp.description || `DM: ${camp.dmName}`}</p>
                    {camp.role === "dm" && (
                      <p className="text-xs text-amber-300">
                        Código: <code className="rounded bg-slate-950 px-1.5 py-0.5 font-mono">{camp.joinCode}</code>
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Link href={`/campaigns/${camp.id}`} className="flex-1 rounded-lg border border-slate-700 bg-slate-900 py-1.5 text-center text-xs font-semibold text-slate-200 hover:border-amber-500/50">
                      Lobby
                    </Link>
                    <Link href={`/vtt?campaignId=${camp.id}`} className="flex-1 rounded-lg bg-amber-500 py-1.5 text-center text-xs font-semibold text-slate-950 hover:bg-amber-400">
                      Abrir VTT
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
