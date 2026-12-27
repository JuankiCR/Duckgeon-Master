"use client";

import { useEffect, useState } from "react";
import { Copy, Globe, Lock, Pencil, Save, X } from "lucide-react";
import type { WorkshopPackRecord } from "@/store/workshopStore";

interface WorkshopPackHeaderProps {
  pack: WorkshopPackRecord;
  canEdit: boolean;
  onUpdateMeta: (patch: {
    name: string;
    version: string;
    description: string;
    isPublic: boolean;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  onDuplicate: () => Promise<void>;
}

export function WorkshopPackHeader({
  pack,
  canEdit,
  onUpdateMeta,
  onDuplicate,
}: WorkshopPackHeaderProps) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(pack.name);
  const [version, setVersion] = useState(pack.version);
  const [description, setDescription] = useState(pack.description);
  const [isPublic, setIsPublic] = useState(Boolean(pack.isPublic));
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setEditing(false);
    setName(pack.name);
    setVersion(pack.version);
    setDescription(pack.description);
    setIsPublic(Boolean(pack.isPublic));
    setErr(null);
  }, [pack.id, pack.name, pack.version, pack.description, pack.isPublic]);

  const handleSave = async () => {
    if (name.trim().length < 2) {
      setErr("El nombre debe tener al menos 2 caracteres.");
      return;
    }
    setBusy(true);
    setErr(null);
    const res = await onUpdateMeta({
      name: name.trim(),
      version: version.trim() || "1.0.0",
      description: description.trim(),
      isPublic,
    });
    setBusy(false);
    if (!res.ok) {
      setErr(res.error);
      return;
    }
    setEditing(false);
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#131a24] p-4">
      {!editing ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-white">{pack.name}</h2>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                  v{pack.version}
                </span>
                <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300">
                  {pack.isPublic ? <Globe className="h-3 w-3 text-emerald-400" /> : <Lock className="h-3 w-3 text-amber-400" />}
                  {pack.isPublic ? "Público" : "Privado"}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {pack.description || "Sin descripción."} · Autor: {pack.author || "DM"}
              </p>
            </div>

            {canEdit ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
              >
                <Pencil className="h-3.5 w-3.5" /> Editar pack
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onDuplicate()}
                className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                <Copy className="h-3.5 w-3.5" /> Duplicar como mío
              </button>
            )}
          </div>

          {!canEdit && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              {pack.isStarter
                ? "Este es el pack oficial de ejemplo (solo lectura). Duplícalo para personalizarlo."
                : "Este pack pertenece a otro creador (solo lectura). Duplícalo para crear tu propia copia editable."}
            </p>
          )}
          <p className="text-[11px] text-slate-400">
            Para usarlo con tus jugadores en mesa, habilítalo en la configuración de tu campaña (<code className="text-slate-300">/campaigns/[id]</code>).
          </p>
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-amber-300">Editar datos del pack</h3>
            <button type="button" onClick={() => setEditing(false)} className="text-slate-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-slate-400">Nombre</span>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Versión</span>
              <input value={version} onChange={(e) => setVersion(e.target.value)} className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white" />
            </label>
            <label className="space-y-1 sm:col-span-3">
              <span className="text-slate-400">Descripción</span>
              <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white" />
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-slate-300">
            <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="accent-emerald-500" />
            Público (otros DMs pueden verlo y clonarlo; privado solo lo ven tú y tus jugadores de campañas donde esté habilitado)
          </label>
          {err && <p className="text-rose-300">{err}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)} className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-300">
              Cancelar
            </button>
            <button type="button" disabled={busy} onClick={() => void handleSave()} className="dm-btn-press inline-flex items-center gap-1 rounded bg-emerald-500 px-3.5 py-1.5 font-semibold text-slate-950 disabled:opacity-50">
              <Save className="h-3.5 w-3.5" /> {busy ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
