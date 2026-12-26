"use client";

import { useState } from "react";
import { MessageSquarePlus, Plus } from "lucide-react";
import type { DialogueConsequence, DialogueTree } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useMapStore } from "@/store/mapStore";
import { useNarrativeStore } from "@/store/narrativeStore";
import { SHARED_LANGUAGE_REGISTRY } from "@/store/workshopStore";

const SKILLS = [
  "Persuasión",
  "Investigación",
  "Perspicacia",
  "Intimidación",
  "Engaño",
] as const;

export function DmDialogueCreator() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const identities = useNarrativeStore((s) => s.identities);
  const quests = useNarrativeStore((s) => s.quests);
  const upsertDialogue = useNarrativeStore((s) => s.upsertDialogue);
  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const languages = SHARED_LANGUAGE_REGISTRY.list();

  const [npcId, setNpcId] = useState("");
  const [greeting, setGreeting] = useState("");
  const [language, setLanguage] = useState("");
  const [choiceLabel, setChoiceLabel] = useState("¿Qué sabes sobre este lugar?");
  const [skill, setSkill] = useState<string>("Persuasión");
  const [dc, setDc] = useState(12);
  const [okReply, setOkReply] = useState("");
  const [failReply, setFailReply] = useState("No puedo decirte más por ahora.");
  const [consequenceKind, setConsequenceKind] = useState<
    "none" | "reveal_player" | "reveal_all" | "unlock_quest" | "open_shop"
  >("none");
  const [questId, setQuestId] = useState("");

  const resolvedNpcId = npcId || identities[0]?.entityId || "";

  const handleSave = async () => {
    if (!resolvedNpcId || !greeting.trim()) {
      setFeedback("Elige un PNJ y escribe el saludo inicial.");
      return;
    }
    setBusy(true);
    setFeedback(null);
    const consequences: DialogueConsequence[] = [];
    if (consequenceKind === "reveal_player") {
      consequences.push({ kind: "reveal_identity", entityId: resolvedNpcId, scope: "player" });
    } else if (consequenceKind === "reveal_all") {
      consequences.push({ kind: "reveal_identity", entityId: resolvedNpcId, scope: "all" });
    } else if (consequenceKind === "unlock_quest" && (questId || quests[0]?.id)) {
      consequences.push({ kind: "unlock_quest", questId: questId || quests[0]!.id });
    } else if (consequenceKind === "open_shop") {
      consequences.push({ kind: "open_shop", shopId: "default" });
    }

    const dialogue: DialogueTree = {
      id: `dlg-${resolvedNpcId}-${Date.now().toString(36)}`,
      npcEntityId: resolvedNpcId,
      title: `Diálogo con ${identities.find((i) => i.entityId === resolvedNpcId)?.publicProfile.displayName ?? "PNJ"}`,
      startNodeId: "start",
      nodes: {
        start: {
          id: "start",
          speakerEntityId: resolvedNpcId,
          rawText: greeting.trim(),
          language: language || undefined,
          choices: [
            {
              id: "c-check",
              label: `${choiceLabel.trim() || "Investigar"} (${skill} CD ${dc})`,
              nextNodeId: "ok",
              skillCheck: { skill, dc: Math.max(1, Math.min(30, Math.round(dc) || 12)), failureNodeId: "fail" },
              consequences,
            },
            { id: "c-bye", label: "Despedirse", nextNodeId: null, consequences: [] },
          ],
        },
        ok: {
          id: "ok",
          speakerEntityId: resolvedNpcId,
          rawText: okReply.trim() || "Te contaré la verdad...",
          choices: [{ id: "c-end", label: "Entendido", nextNodeId: null, consequences: [] }],
        },
        fail: {
          id: "fail",
          speakerEntityId: resolvedNpcId,
          rawText: failReply.trim() || "No confío en ti lo suficiente.",
          choices: [{ id: "c-end2", label: "Volver luego", nextNodeId: null, consequences: [] }],
        },
      },
    };

    try {
      if (activeCampaignId) {
        const res = await authFetch(`/api/campaigns/${activeCampaignId}/world`, {
          method: "POST",
          body: JSON.stringify({ type: "upsert_dialogue", dialogue }),
        });
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(d.error || "No se pudo guardar el diálogo.");
        }
      }
      upsertDialogue(dialogue);
      setGreeting("");
      setOkReply("");
      setOpen(false);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Error guardando diálogo.");
    } finally {
      setBusy(false);
    }
  };

  if (identities.length === 0) return null;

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
        <MessageSquarePlus className="h-3 w-3" /> {open ? "Cerrar editor" : "+ Crear diálogo"}
      </button>

      {open && (
        <div className="space-y-1.5 rounded border border-amber-500/30 bg-slate-950/80 p-2 text-[10px]">
          <div className="grid grid-cols-2 gap-1">
            <select value={resolvedNpcId} onChange={(e) => setNpcId(e.target.value)} className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100">
              {identities.map((i) => (
                <option key={i.entityId} value={i.entityId}>{i.publicProfile.displayName}</option>
              ))}
            </select>
            <select value={language} onChange={(e) => setLanguage(e.target.value)} className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100">
              <option value="">Común</option>
              {languages.map((l) => <option key={l.id} value={l.name}>{l.name}</option>)}
            </select>
          </div>
          <textarea rows={2} value={greeting} onChange={(e) => setGreeting(e.target.value)} placeholder="Saludo inicial del PNJ" className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100" />
          <input value={choiceLabel} onChange={(e) => setChoiceLabel(e.target.value)} placeholder="Opción de prueba" className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100" />
          <div className="grid grid-cols-3 gap-1">
            <select value={skill} onChange={(e) => setSkill(e.target.value)} className="col-span-2 rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100">
              {SKILLS.map((sk) => <option key={sk} value={sk}>{sk}</option>)}
            </select>
            <input type="number" min={1} max={30} value={dc} onChange={(e) => setDc(Number(e.target.value))} className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-100" title="CD" />
          </div>
          <input value={okReply} onChange={(e) => setOkReply(e.target.value)} placeholder="Respuesta si tiene éxito" className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100" />
          <input value={failReply} onChange={(e) => setFailReply(e.target.value)} placeholder="Respuesta si falla" className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100" />
          <select value={consequenceKind} onChange={(e) => setConsequenceKind(e.target.value as typeof consequenceKind)} className="w-full rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100">
            <option value="none">Sin consecuencia extra</option>
            <option value="reveal_player">Éxito: Revelar identidad al PJ</option>
            <option value="reveal_all">Éxito: Revelar identidad a todos</option>
            <option value="unlock_quest">Éxito: Desbloquear misión</option>
            <option value="open_shop">Éxito: Abrir tienda</option>
          </select>
          {consequenceKind === "unlock_quest" && quests.length > 0 && (
            <select value={questId || quests[0]?.id || ""} onChange={(e) => setQuestId(e.target.value)} className="w-full rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100">
              {quests.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
            </select>
          )}
          {feedback && <p className="text-rose-300">{feedback}</p>}
          <button type="button" disabled={busy} onClick={() => void handleSave()} className="inline-flex w-full items-center justify-center gap-1 rounded bg-amber-500 py-1 font-semibold text-slate-950 disabled:opacity-50">
            <Plus className="h-3 w-3" /> Guardar diálogo
          </button>
        </div>
      )}
    </div>
  );
}
