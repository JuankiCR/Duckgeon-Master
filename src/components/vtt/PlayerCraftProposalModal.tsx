"use client";

import { useMemo, useState } from "react";
import { Hammer, Send, X } from "lucide-react";
import { formatItemCategoryEs } from "@engine";
import { useAuthStore } from "@/store/authStore";
import { useEconomyStore } from "@/store/economyStore";
import { usePromptsStore } from "@/store/promptsStore";
import type { VttSyncAction } from "./useCampaignVttSync";

interface Props {
  open: boolean;
  onClose: () => void;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

const INPUT_CLS =
  "w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-500";

export function PlayerCraftProposalModal({ open, onClose, onSyncAction }: Props) {
  const user = useAuthStore((s) => s.user);
  const sheets = useEconomyStore((s) => s.sheets);
  const craftProposals = usePromptsStore((s) => s.craftProposals);
  const upsertCraftProposal = usePromptsStore((s) => s.upsertCraftProposal);

  const myChar = useMemo(
    () => sheets.find((s) => s.userId === user?.id) ?? sheets[0] ?? null,
    [sheets, user?.id]
  );

  const myProposals = useMemo(
    () => craftProposals.filter((p) => p.payload.proposerUserId === user?.id),
    [craftProposals, user?.id]
  );

  const [itemName, setItemName] = useState("");
  const [category, setCategory] = useState<"weapon" | "armor" | "consumable" | "magic_item" | "gear" | "quest">("gear");
  const [description, setDescription] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async () => {
    if (!onSyncAction || !myChar || !itemName.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = (await onSyncAction({
        type: "submit_craft_proposal",
        characterId: myChar.id,
        characterName: myChar.name,
        itemName: itemName.trim(),
        category,
        description: description.trim(),
        proposedMechanicsNote: note.trim(),
      })) as { proposal?: Parameters<typeof upsertCraftProposal>[0] };
      if (res?.proposal) upsertCraftProposal(res.proposal);
      setItemName("");
      setDescription("");
      setNote("");
      setMsg("Propuesta enviada al DM. Si aprueba con tirada, te llegará automáticamente.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error enviando propuesta.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[820] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0e1522] text-xs shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <Hammer className="h-4 w-4 text-emerald-400" />
            Proponer Objeto / Crafteo en Sesión
          </h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto p-4">
          {!myChar ? (
            <p className="text-slate-400">Necesitas un personaje asignado a esta campaña.</p>
          ) : (
            <>
              <p className="text-[11px] text-slate-400">
                Propón algo para <strong className="text-amber-300">{myChar.name}</strong>. El DM puede aprobarlo directo, pedir una tirada de habilidad/atributo, o rechazarlo.
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                <input value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Nombre del objeto" className={`${INPUT_CLS} sm:col-span-2`} />
                <select value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className={INPUT_CLS}>
                  {(["gear", "weapon", "armor", "consumable", "magic_item", "quest"] as const).map((c) => (
                    <option key={c} value={c}>{formatItemCategoryEs(c)}</option>
                  ))}
                </select>
              </div>
              <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descripción narrativa y cómo lo creas..." className={INPUT_CLS} />
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Idea mecánica opcional (ej. luz 20 ft, +1 ataque)" className={INPUT_CLS} />
              {msg && <p className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-200">{msg}</p>}
              <button type="button" disabled={busy || !itemName.trim()} onClick={() => void handleSubmit()} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50">
                <Send className="h-3.5 w-3.5" /> Enviar al DM
              </button>
            </>
          )}

          {myProposals.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-800 pt-3">
              <p className="font-semibold text-slate-200">Mis propuestas</p>
              {myProposals.map((p) => (
                <div key={p.id} className="rounded border border-slate-800 bg-slate-950/70 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{p.payload.itemName}</span>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      p.status === "resolved"
                        ? "bg-emerald-500/20 text-emerald-200"
                        : p.status === "cancelled"
                          ? "bg-rose-500/20 text-rose-200"
                          : p.payload.decision === "require_roll"
                            ? "bg-amber-500/20 text-amber-200"
                            : "bg-slate-800 text-slate-300"
                    }`}>
                      {p.status === "resolved"
                        ? "Aprobada"
                        : p.status === "cancelled"
                          ? "Rechazada"
                          : p.payload.decision === "require_roll"
                            ? "Tirada requerida"
                            : "Pendiente"}
                    </span>
                  </div>
                  {p.payload.dmNote && <p className="mt-1 text-[10px] text-slate-400">DM: {p.payload.dmNote}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
