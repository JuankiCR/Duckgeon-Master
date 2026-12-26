"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, BookOpen, Compass, Plus } from "lucide-react";
import {
  formatCopperDisplay,
  projectActorIdentityForViewer,
  projectQuestForViewer,
  projectTimelineEntryForViewer,
  type ActorIdentityRecord,
  type CampaignQuest,
  type QuestStatus,
  type StoryTimelineEntry,
} from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useAuthStore } from "@/store/authStore";
import { useNarrativeStore } from "@/store/narrativeStore";

export function CampaignStoryClient() {
  const params = useSearchParams();
  const campaignId = params.get("campaignId")?.trim() || null;
  const user = useAuthStore((s) => s.user);
  const checkSession = useAuthStore((s) => s.checkSession);
  const hydrateNarrative = useNarrativeStore((s) => s.hydrateNarrative);

  const [tab, setTab] = useState<"timeline" | "quests" | "npcs">("timeline");
  const [loadingCampaign, setLoadingCampaign] = useState(Boolean(campaignId));
  const [isRealDm, setIsRealDm] = useState(!campaignId);
  const [asDm, setAsDm] = useState(false);
  const [title, setTitle] = useState("");
  const [publicSummary, setPublicSummary] = useState("");
  const [secretSummary, setSecretSummary] = useState("");

  useEffect(() => {
    if (!campaignId) {
      setLoadingCampaign(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const current = user ?? (await checkSession());
        if (!current) return;
        const res = await authFetch(`/api/campaigns/${campaignId}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          viewerRole?: "dm" | "player";
          identities?: ActorIdentityRecord[];
          quests?: CampaignQuest[];
          timeline?: StoryTimelineEntry[];
        };
        if (cancelled) return;
        const dmFlag = data.viewerRole === "dm";
        setIsRealDm(dmFlag);
        setAsDm(dmFlag);
        hydrateNarrative({
          identities: data.identities ?? [],
          quests: data.quests ?? [],
          timeline: data.timeline ?? [],
        });
      } finally {
        if (!cancelled) setLoadingCampaign(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [campaignId, user, checkSession, hydrateNarrative]);

  const timeline = useNarrativeStore((s) => s.timeline);
  const quests = useNarrativeStore((s) => s.quests);
  const identities = useNarrativeStore((s) => s.identities);
  const addTimelineEntry = useNarrativeStore((s) => s.addTimelineEntry);
  const setQuestStatus = useNarrativeStore((s) => s.setQuestStatus);
  const revealToAll = useNarrativeStore((s) => s.revealToAll);
  const hideActorIdentity = useNarrativeStore((s) => s.hideActorIdentity);

  const viewerRole = asDm ? "dm" : "player";

  const handleAddSession = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !publicSummary.trim()) return;
    const entry: Omit<StoryTimelineEntry, "id"> = {
      campaignId: campaignId ?? "local-camp",
      actNumber: 1,
      sessionNumber: timeline.length + 1,
      title: title.trim(),
      publicSummary: publicSummary.trim(),
      dmSecretSummary: secretSummary.trim(),
      keyDecisions: [],
    };
    addTimelineEntry(entry);
    if (campaignId && asDm) {
      void authFetch(`/api/campaigns/${campaignId}/world`, {
        method: "POST",
        body: JSON.stringify({
          type: "add_timeline_entry",
          entry: { ...entry, id: `tl-${Date.now().toString(36)}` },
        }),
      }).catch(() => undefined);
    }
    setTitle("");
    setPublicSummary("");
    setSecretSummary("");
  };

  if (loadingCampaign) {
    return (
      <main className="flex min-h-screen items-center justify-center text-sm text-slate-400">
        Cargando crónica de campaña...
      </main>
    );
  }

  return (
    <main className="dm-page-enter mx-auto max-w-5xl space-y-6 px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={campaignId ? `/campaigns/${campaignId}` : "/"}
            className="mb-2 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-amber-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {campaignId ? "Volver al Lobby" : "Inicio"}
          </Link>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <BookOpen className="h-6 w-6 text-amber-400" />
            Crónica de Campaña
          </h1>
          <p className="text-sm text-slate-400">
            Línea temporal, misiones y PNJs con proyección Zero-Leak.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isRealDm && (
            <button
              type="button"
              onClick={() => setAsDm((prev) => !prev)}
              className={`dm-btn-press inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
                asDm
                  ? "border-purple-500/40 bg-purple-500/15 text-purple-200"
                  : "border-sky-500/40 bg-sky-500/15 text-sky-200"
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              Vista: {asDm ? "DM" : "Jugador (Zero-Leak)"}
            </button>
          )}
          <Link
            href={campaignId ? `/vtt?campaignId=${campaignId}` : "/vtt"}
            className="dm-btn-press rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            Abrir VTT
          </Link>
        </div>
      </div>

      <div className="flex gap-2 text-xs">
        {(
          [
            ["timeline", "Línea Temporal"],
            ["quests", "Misiones"],
            ["npcs", "PNJs e Identidades"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg border px-3 py-1.5 font-medium ${
              tab === id
                ? "border-amber-400 bg-amber-500/20 text-amber-200"
                : "border-slate-700 text-slate-400"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "timeline" && (
        <section className="space-y-4">
          {timeline.map((raw) => {
            const entry = projectTimelineEntryForViewer({
              entry: raw,
              viewerRole,
            });
            return (
              <article
                key={entry.id}
                className="rounded-xl border border-slate-800 bg-[#131a24] p-4"
              >
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>
                    Acto {entry.actNumber} · Sesión {entry.sessionNumber}
                  </span>
                </div>
                <h2 className="mt-1 text-base font-semibold text-white">
                  {entry.title}
                </h2>
                <p className="mt-1 text-sm text-slate-300">
                  {entry.publicSummary}
                </p>
                {"dmSecretSummary" in entry && entry.dmSecretSummary && (
                  <p className="mt-2 rounded border border-purple-500/30 bg-purple-500/10 px-2.5 py-1.5 text-xs text-purple-200">
                    Secreto DM: {entry.dmSecretSummary}
                  </p>
                )}
              </article>
            );
          })}

          {asDm && (
            <form
              onSubmit={handleAddSession}
              className="space-y-2 rounded-xl border border-slate-800 bg-[#101620] p-4 text-xs"
            >
              <h3 className="font-semibold text-slate-200">Añadir Sesión</h3>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título de la sesión"
                className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-100"
              />
              <textarea
                value={publicSummary}
                onChange={(e) => setPublicSummary(e.target.value)}
                placeholder="Resumen público"
                className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-100"
                rows={2}
              />
              <input
                type="text"
                value={secretSummary}
                onChange={(e) => setSecretSummary(e.target.value)}
                placeholder="Nota secreta solo DM (opcional)"
                className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950"
              >
                <Plus className="h-3.5 w-3.5" /> Guardar
              </button>
            </form>
          )}
        </section>
      )}

      {tab === "quests" && (
        <section className="grid gap-3 sm:grid-cols-2">
          {quests
            .map((q) =>
              projectQuestForViewer({
                quest: q,
                viewerRole,
                knownLanguages: ["Común", "Élfico"],
              })
            )
            .filter((q): q is NonNullable<typeof q> => q !== null)
            .map((quest) => (
              <article
                key={quest.id}
                className="space-y-2 rounded-xl border border-slate-800 bg-[#131a24] p-4 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-amber-200">
                    {quest.title}
                  </h2>
                  {asDm ? (
                    <select
                      value={quest.status}
                      onChange={(e) =>
                        setQuestStatus(quest.id, e.target.value as QuestStatus)
                      }
                      className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px]"
                    >
                      <option value="hidden">Oculta</option>
                      <option value="active">Activa</option>
                      <option value="completed">Completada</option>
                      <option value="failed">Fallida</option>
                    </select>
                  ) : (
                    <span className="text-[10px] text-slate-400 uppercase">
                      {quest.status}
                    </span>
                  )}
                </div>
                <p className="text-slate-300">{quest.summary}</p>
                <p className="text-[11px] text-emerald-300">
                  Recompensa: {formatCopperDisplay(quest.rewardCopper)}
                </p>
              </article>
            ))}
        </section>
      )}

      {tab === "npcs" && (
        <section className="grid gap-3 sm:grid-cols-2">
          {identities.map((record) => {
            const view = projectActorIdentityForViewer({
              record,
              viewerRole,
              viewerUserId: "tok-elara",
            });
            return (
              <article
                key={record.entityId}
                className="space-y-2 rounded-xl border border-slate-800 bg-[#131a24] p-4 text-xs"
              >
                <h2 className="text-sm font-semibold text-white">
                  {view.displayName}
                </h2>
                <p className="text-slate-400">
                  {view.roleLabel}
                  {view.faction && ` · ${view.faction}`}
                </p>
                {asDm && view.trueName && (
                  <p className="text-purple-200">Real: {view.trueName}</p>
                )}
                {asDm && view.secretNotes && (
                  <p className="rounded border border-purple-500/30 bg-purple-500/10 p-2 text-purple-100">
                    {view.secretNotes}
                  </p>
                )}
                {asDm && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => revealToAll(record.entityId)}
                      className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-emerald-200"
                    >
                      Revelar a todos
                    </button>
                    <button
                      type="button"
                      onClick={() => hideActorIdentity(record.entityId)}
                      className="rounded border border-slate-700 px-2 py-1 text-slate-300"
                    >
                      Ocultar
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
