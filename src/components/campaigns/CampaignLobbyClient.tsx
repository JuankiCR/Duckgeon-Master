"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Channel } from "appwrite";
import { ArrowLeft, BookOpen, Check, Clock, Copy, Crown, Play, Plus, UserMinus, Users } from "lucide-react";
import type { CharacterSheet, HomebrewPack } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { getBrowserAppwrite } from "@/infrastructure/appwrite/client";
import { CampaignRealtimeManager } from "@/infrastructure/appwrite/realtime";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import { useAuthStore } from "@/store/authStore";
import { useWorkshopStore } from "@/store/workshopStore";
import { AuthForm } from "@/components/auth/AuthForm";
import { SessionHeader } from "@/components/auth/SessionHeader";
import { CampaignDmSettingsPanel } from "./CampaignDmSettingsPanel";
import type { CampaignSummary } from "@/server/campaigns/serializers";

interface LobbyMember {
  id: string;
  name: string;
  avatarUrl?: string;
  role: "dm" | "player";
}

interface LobbyPayload {
  campaign: CampaignSummary;
  viewerRole: "dm" | "player";
  members: LobbyMember[];
  characters: CharacterSheet[];
  enabledPacks?: HomebrewPack[];
}

export function CampaignLobbyClient({ campaignId }: { campaignId: string }) {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const checkSession = useAuthStore((s) => s.checkSession);
  const packs = useWorkshopStore((s) => s.packs);
  const loadRemotePacks = useWorkshopStore((s) => s.loadRemotePacks);

  const [data, setData] = useState<LobbyPayload | null>(null);
  const [myCharacters, setMyCharacters] = useState<CharacterSheet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [homebrewWarnings, setHomebrewWarnings] = useState<string[]>([]);

  const loadLobby = useCallback(async () => {
    setError(null);
    try {
      const [campRes, charsRes] = await Promise.all([
        authFetch(`/api/campaigns/${campaignId}`),
        authFetch("/api/characters"),
      ]);
      const campJson = (await campRes.json()) as LobbyPayload & { error?: string };
      if (!campRes.ok) throw new Error(campJson.error || "No se pudo cargar el lobby.");
      setData(campJson);
      useWorkshopStore
        .getState()
        .syncCampaignPacks(campJson.campaign.enabledPackIds, campJson.enabledPacks);
      if (charsRes.ok) {
        const charsJson = (await charsRes.json()) as { sheets?: CharacterSheet[] };
        setMyCharacters(charsJson.sheets ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cargando lobby.");
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  useEffect(() => {
    if (!user) return;
    void loadLobby();
    void loadRemotePacks(campaignId);

    const { realtime, databaseId } = getBrowserAppwrite();
    const manager = new CampaignRealtimeManager(realtime);
    const cleanups: Array<() => Promise<void>> = [];

    void (async () => {
      try {
        const campSub = await realtime.subscribe<{ sessionStatus?: string; name?: string }>(
          Channel.tablesdb(databaseId).table(TABLE_IDS.campaigns).row(campaignId),
          () => void loadLobby()
        );
        cleanups.push(() => campSub.unsubscribe());
        cleanups.push(await manager.subscribeCampaignTable({ databaseId, tableId: TABLE_IDS.characters, campaignId, onEvent: () => void loadLobby() }));
        cleanups.push(await manager.subscribeCampaignTable({ databaseId, tableId: TABLE_IDS.tokensPublic, campaignId, onEvent: () => void loadLobby() }));
      } catch {
        // Fallback silencioso
      }
    })();

    return () => {
      for (const fn of cleanups) void fn();
    };
  }, [user, campaignId, loadLobby, loadRemotePacks]);

  const copyText = (kind: "code" | "link") => {
    if (!data) return;
    const text = kind === "code" ? data.campaign.joinCode : `${window.location.origin}/join?code=${data.campaign.joinCode}`;
    void navigator.clipboard?.writeText(text);
    setCopied(kind);
    window.setTimeout(() => setCopied(null), 1800);
  };

  const assignCharacter = async (characterId: string) => {
    setAssigningId(characterId);
    setError(null);
    try {
      const res = await authFetch("/api/characters", { method: "PATCH", body: JSON.stringify({ characterId, campaignId }) });
      const json = (await res.json()) as { error?: string; homebrewWarnings?: string[] };
      if (!res.ok) throw new Error(json.error || "No se pudo asignar el personaje.");
      setHomebrewWarnings(json.homebrewWarnings ?? []);
      await loadLobby();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error asignando personaje.");
    } finally {
      setAssigningId(null);
    }
  };

  const kickPlayer = async (member: LobbyMember) => {
    if (!window.confirm(`¿Expulsar a ${member.name} de la campaña?`)) return;
    const res = await authFetch(`/api/campaigns/${campaignId}`, { method: "PATCH", body: JSON.stringify({ kickUserId: member.id }) });
    if (res.ok) await loadLobby();
  };

  const toggleSessionActive = async () => {
    if (!data) return;
    const nextStatus = data.campaign.sessionStatus === "activa" ? "lobby" : "activa";
    const res = await authFetch(`/api/campaigns/${campaignId}`, {
      method: "PATCH",
      body: JSON.stringify({ sessionStatus: nextStatus }),
    });
    if (res.ok) await loadLobby();
  };

  if (!initialized) return <main className="flex min-h-screen items-center justify-center text-sm text-slate-400">Verificando sesión...</main>;
  if (!user) return <main className="flex min-h-screen items-center justify-center px-6 py-12"><AuthForm /></main>;

  const campaign = data?.campaign;
  const isDm = data?.viewerRole === "dm";
  const myCampaignChar = data?.characters.find((c) => c.userId === user.id) ?? null;
  const unassignedChars = myCharacters.filter((c) => !c.campaignId);

  return (
    <div className="min-h-screen bg-[#0c1017]">
      <SessionHeader />
      <main className="dm-page-enter mx-auto max-w-5xl space-y-6 px-6 py-8">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-amber-300">
          <ArrowLeft className="h-3.5 w-3.5" /> Volver a mis campañas
        </Link>

        {loading ? (
          <p className="text-sm text-slate-400">Cargando lobby...</p>
        ) : error && !campaign ? (
          <p className="dm-error-shake rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">{error}</p>
        ) : campaign ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-800 bg-[#131a24] p-6">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${isDm ? "bg-amber-500/20 text-amber-300" : "bg-sky-500/20 text-sky-300"}`}>
                    {isDm ? <Crown className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                    {isDm ? "Dungeon Master" : "Jugador"}
                  </span>
                  <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300 uppercase">
                    Estado: {campaign.sessionStatus}
                  </span>
                </div>
                <h1 className="text-2xl font-bold text-white sm:text-3xl">{campaign.name}</h1>
                <p className="text-sm text-slate-400">
                  {campaign.description || `Dirigida por ${campaign.dmName}`} · Rejilla {campaign.defaultGridType === "hex" ? "Hexagonal" : "Cuadrada"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/story?campaignId=${campaign.id}`} className="dm-btn-press inline-flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/10 px-4 py-3 text-xs font-semibold text-purple-200 hover:bg-purple-500/20">
                  <BookOpen className="h-4 w-4" /> Historia / PNJs
                </Link>
                {isDm ? (
                  <>
                    <button type="button" onClick={() => void toggleSessionActive()} className={`dm-btn-press inline-flex items-center gap-1.5 rounded-xl border px-4 py-3 text-xs font-semibold ${campaign.sessionStatus === "activa" ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200" : "border-amber-500/50 bg-amber-500/15 text-amber-200"}`}>
                      <Play className="h-4 w-4" /> {campaign.sessionStatus === "activa" ? "Pausar en Lobby" : "Iniciar Sesión"}
                    </button>
                    <Link href={`/vtt?campaignId=${campaign.id}`} className="dm-btn-press inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400">
                      <Play className="h-4 w-4" /> {campaign.sessionStatus === "activa" ? "Abrir Mesa VTT" : "Preparar en VTT"}
                    </Link>
                  </>
                ) : campaign.sessionStatus === "activa" ? (
                  <Link href={`/vtt?campaignId=${campaign.id}`} className="dm-btn-press inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400">
                    <Play className="h-4 w-4" /> Entrar a la Mesa VTT
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-xs font-medium text-slate-400">
                    <Clock className="h-4 w-4 text-amber-400" /> Esperando a que el DM inicie
                  </span>
                )}
              </div>
            </div>

            {error && <p className="dm-error-shake rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">{error}</p>}

            {homebrewWarnings.length > 0 && (
              <div className="space-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-100">
                <p className="font-semibold text-amber-300">Compatibilidad Homebrew</p>
                <ul className="list-disc space-y-0.5 pl-4 text-amber-100/90">
                  {homebrewWarnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {data.enabledPacks && data.enabledPacks.length > 0 && (
              <section className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3 text-xs">
                <span className="font-semibold text-emerald-300">Packs Homebrew activos en esta campaña:</span>
                {data.enabledPacks.map((pk) => (
                  <span key={pk.id} className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] text-emerald-100">
                    {pk.name} ({pk.entries.length})
                  </span>
                ))}
              </section>
            )}

            {isDm && (
              <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
                <h2 className="text-sm font-semibold text-amber-200">Invitar jugadores</h2>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <code className="rounded-lg border border-amber-500/40 bg-slate-950 px-4 py-2 font-mono text-xl tracking-widest text-amber-300">{campaign.joinCode}</code>
                  <button type="button" onClick={() => copyText("code")} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-500/50">
                    <span className="dm-icon-swap text-sm">
                      <span data-active={copied === "code" ? "true" : "false"}><Check className="h-3.5 w-3.5 text-emerald-400" /></span>
                      <span data-active={copied === "code" ? "false" : "true"}><Copy className="h-3.5 w-3.5" /></span>
                    </span>
                    {copied === "code" ? "Copiado" : "Copiar código"}
                  </button>
                  <button type="button" onClick={() => copyText("link")} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/20">
                    <span className="dm-icon-swap text-sm">
                      <span data-active={copied === "link" ? "true" : "false"}><Check className="h-3.5 w-3.5 text-emerald-400" /></span>
                      <span data-active={copied === "link" ? "false" : "true"}><Copy className="h-3.5 w-3.5" /></span>
                    </span>
                    {copied === "link" ? "Enlace copiado" : "Copiar enlace"}
                  </button>
                </div>
              </section>
            )}

            {!isDm && !myCampaignChar && (
              <section className="space-y-3 rounded-2xl border border-sky-500/30 bg-sky-500/5 p-5">
                <h2 className="text-base font-semibold text-sky-200">Crea tu personaje para esta partida</h2>
                <div className="flex flex-wrap gap-3">
                  <Link href={`/characters/new?campaignId=${campaign.id}`} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400">
                    <Plus className="h-3.5 w-3.5" /> Crear mi primer personaje
                  </Link>
                  {unassignedChars.map((ch) => (
                    <button key={ch.id} type="button" disabled={assigningId === ch.id} onClick={() => void assignCharacter(ch.id)} className="dm-btn-press rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200 hover:border-sky-400">
                      Usar {ch.name} ({ch.race} {ch.characterClass})
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="rounded-2xl border border-slate-800 bg-[#131a24] p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                <Users className="h-4 w-4 text-amber-400" /> Miembros ({data.members.length})
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {data.members.map((m) => {
                  const char = data.characters.find((c) => c.userId === m.id);
                  return (
                    <div key={m.id} className="dm-card-interactive flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {m.avatarUrl && <img src={m.avatarUrl} alt={m.name} className="h-8 w-8 rounded-full object-cover ring-1 ring-white/10" />}
                        <div className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-white">{m.name}</span>
                          <p className="truncate text-xs text-slate-400">
                            {m.role === "dm" ? "DM · Anfitrión" : char ? `${char.name} (${char.race} ${char.characterClass})` : "Pendiente de personaje"}
                          </p>
                        </div>
                      </div>
                      {isDm && m.role === "player" && (
                        <button type="button" onClick={() => void kickPlayer(m)} title="Expulsar jugador" className="dm-btn-press rounded border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20">
                          <UserMinus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {isDm && (
              <CampaignDmSettingsPanel
                campaign={campaign}
                availablePacks={packs}
                campaignCharacters={data.characters}
                onUpdated={(next) => setData((prev) => (prev ? { ...prev, campaign: next } : prev))}
              />
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}
