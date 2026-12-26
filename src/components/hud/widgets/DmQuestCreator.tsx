"use client";

import { useState } from "react";
import { Plus, ScrollText } from "lucide-react";
import type { CampaignQuest } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useMapStore } from "@/store/mapStore";
import { useNarrativeStore } from "@/store/narrativeStore";
import { SHARED_LANGUAGE_REGISTRY } from "@/store/workshopStore";

export function DmQuestCreator() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<CampaignQuest["category"]>("principal");
  const [status, setStatus] = useState<CampaignQuest["status"]>("active");
  const [summary, setSummary] = useState("");
  const [objectivesRaw, setObjectivesRaw] = useState("");
  const [clueTitle, setClueTitle] = useState("");
  const [clueText, setClueText] = useState("");
  const [clueLang, setClueLang] = useState("");
  const [rewardPo, setRewardPo] = useState(50);

  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const upsertQuest = useNarrativeStore((s) => s.upsertQuest);
  const languages = SHARED_LANGUAGE_REGISTRY.list();

  const handleSave = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFeedback("Escribe el título de la misión.");
      return;
    }
    setBusy(true);
    setFeedback(null);
    const lines = objectivesRaw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const quest: CampaignQuest = {
      id: `q-${Date.now().toString(36)}`,
      campaignId: activeCampaignId ?? "local-camp",
      title: cleanTitle,
      category,
      status,
      summary: summary.trim() || cleanTitle,
      objectives:
        lines.length > 0
          ? lines.map((text, idx) => ({
              id: `o-${idx + 1}`,
              text,
              done: false,
              secretUntilUnlocked: false,
            }))
          : [{ id: "o-1", text: "Completar encargo", done: false, secretUntilUnlocked: false }],
      clues:
        clueText.trim().length > 0
          ? [
              {
                id: `clue-${Date.now().toString(36)}`,
                title: clueTitle.trim() || "Pista",
                rawText: clueText.trim(),
                language: clueLang || undefined,
                unlocked: true,
              },
            ]
          : [],
      rewardCopper: Math.max(0, Math.round(rewardPo) * 100),
    };

    try {
      if (activeCampaignId) {
        const res = await authFetch(`/api/campaigns/${activeCampaignId}/world`, {
          method: "POST",
          body: JSON.stringify({ type: "upsert_quest", quest }),
        });
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(d.error || "No se pudo guardar la misión.");
        }
      }
      upsertQuest(quest);
      setTitle("");
      setSummary("");
      setObjectivesRaw("");
      setClueTitle("");
      setClueText("");
      setClueLang("");
      setOpen(false);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Error creando misión.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5 border-b border-slate-800 pb-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex w-full items-center justify-center gap-1 rounded border px-2 py-1 text-[10px] font-medium ${
          open
            ? "border-amber-400 bg-amber-500/20 text-amber-200"
            : "border-slate-700 bg-slate-900 text-slate-300"
        }`}
      >
        <ScrollText className="h-3 w-3" /> {open ? "Cerrar creador" : "+ Nueva misión"}
      </button>

      {open && (
        <div className="space-y-1.5 rounded border border-amber-500/30 bg-slate-950/80 p-2 text-[10px]">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título de la misión" className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100" />
          <div className="grid grid-cols-3 gap-1">
            <select value={category} onChange={(e) => setCategory(e.target.value as CampaignQuest["category"])} className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100">
              <option value="principal">Principal</option>
              <option value="secundaria">Secundaria</option>
              <option value="secreta">Secreta</option>
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value as CampaignQuest["status"])} className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100">
              <option value="active">Activa</option>
              <option value="hidden">Oculta</option>
            </select>
            <input type="number" min={0} value={rewardPo} onChange={(e) => setRewardPo(Number(e.target.value))} placeholder="po" className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100" title="Recompensa en po" />
          </div>
          <input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Resumen breve" className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100" />
          <textarea rows={2} value={objectivesRaw} onChange={(e) => setObjectivesRaw(e.target.value)} placeholder="Objetivos (uno por línea)" className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100" />
          <div className="grid grid-cols-2 gap-1">
            <input value={clueTitle} onChange={(e) => setClueTitle(e.target.value)} placeholder="Pista opcional (título)" className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-100" />
            <select value={clueLang} onChange={(e) => setClueLang(e.target.value)} className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100">
              <option value="">Común</option>
              {languages.map((l) => <option key={l.id} value={l.name}>{l.name}</option>)}
            </select>
          </div>
          <input value={clueText} onChange={(e) => setClueText(e.target.value)} placeholder="Texto de la pista (se cifra si lleva idioma)" className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100" />
          {feedback && <p className="text-rose-300">{feedback}</p>}
          <button type="button" disabled={busy} onClick={() => void handleSave()} className="inline-flex w-full items-center justify-center gap-1 rounded bg-amber-500 py-1 font-semibold text-slate-950 disabled:opacity-50">
            <Plus className="h-3 w-3" /> Guardar misión
          </button>
        </div>
      )}
    </div>
  );
}
