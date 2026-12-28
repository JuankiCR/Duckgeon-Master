"use client";

import { useState } from "react";
import { BookOpen, Copy, Download, Globe, Lock, Plus, Trash2, Upload } from "lucide-react";
import { SRD_BASE_PACK_ID, type PackType } from "@engine";
import type { WorkshopPackRecord } from "@/store/workshopStore";

type PackFilter = "all" | "mine" | "community";

interface WorkshopPackSidebarProps {
  packs: readonly WorkshopPackRecord[];
  basePackOptions: ReadonlyArray<{ id: string; name: string }>;
  enabledPackIds: readonly string[];
  selectedPackId: string;
  isSignedIn: boolean;
  onSelectPack: (packId: string) => void;
  onTogglePack: (packId: string) => void;
  onCreatePack: (input: {
    name: string;
    version: string;
    description: string;
    isPublic: boolean;
    packType: PackType;
    basePackId: string | null;
  }) => Promise<{ ok: true; pack: WorkshopPackRecord } | { ok: false; error: string }>;
  onDuplicatePack: (packId: string) => Promise<void>;
  onDeletePack: (packId: string) => Promise<void>;
  onExportPack: (packId: string) => void;
  onImportPackJson: (
    rawJson: string
  ) => Promise<{ ok: true; message: string } | { ok: false; error: string }>;
  exportedJson: string | null;
}

export function WorkshopPackSidebar(p: WorkshopPackSidebarProps) {
  const [filter, setFilter] = useState<PackFilter>("all");
  const [creating, setCreating] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [newName, setNewName] = useState("");
  const [newVersion, setNewVersion] = useState("1.0.0");
  const [newDesc, setNewDesc] = useState("");
  const [newPublic, setNewPublic] = useState(true);
  const [newType, setNewType] = useState<PackType>("expansion");
  const [newBaseId, setNewBaseId] = useState<string>(SRD_BASE_PACK_ID);
  const [createErr, setCreateErr] = useState<string | null>(null);

  const [jsonInput, setJsonInput] = useState("");
  const [jsonStatus, setJsonStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const filteredPacks = p.packs.filter((pk) => {
    if (filter === "mine") return Boolean(pk.isOwner);
    if (filter === "community") return !pk.isOwner;
    return true;
  });

  const handleCreate = async () => {
    if (newName.trim().length < 2) {
      setCreateErr("Escribe un nombre de al menos 2 caracteres.");
      return;
    }
    setBusy(true);
    setCreateErr(null);
    const res = await p.onCreatePack({
      name: newName,
      version: newVersion,
      description: newDesc,
      isPublic: newPublic,
      packType: newType,
      basePackId: newType === "base" ? null : newBaseId,
    });
    setBusy(false);
    if (!res.ok) {
      setCreateErr(res.error);
      return;
    }
    setNewName("");
    setNewVersion("1.0.0");
    setNewDesc("");
    setNewPublic(true);
    setNewType("expansion");
    setNewBaseId(SRD_BASE_PACK_ID);
    setCreating(false);
  };

  const handleImport = async () => {
    setBusy(true);
    const res = await p.onImportPackJson(jsonInput);
    setBusy(false);
    if (res.ok) {
      setJsonStatus({ ok: true, text: res.message });
      setJsonInput("");
    } else {
      setJsonStatus({ ok: false, text: res.error });
    }
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="rounded-xl border border-slate-800 bg-[#131a24] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">Packs ({p.packs.length})</h2>
          <button
            type="button"
            onClick={() => {
              setCreating((v) => !v);
              setCreateErr(null);
            }}
            className="dm-btn-press inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" /> {creating ? "Cerrar" : "Nuevo Pack"}
          </button>
        </div>

        {creating && (
          <div className="mb-3 space-y-2 rounded-lg border border-amber-500/35 bg-slate-950/80 p-3 text-xs">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ej. Reliquias de Puerto Cobre"
              className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white outline-none focus:border-amber-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={newVersion}
                onChange={(e) => setNewVersion(e.target.value)}
                placeholder="1.0.0"
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white outline-none focus:border-amber-500"
              />
              <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={newPublic}
                  onChange={(e) => setNewPublic(e.target.checked)}
                  className="accent-emerald-500"
                />
                Público
              </label>
            </div>
            <textarea
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Descripción breve del pack..."
              className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white outline-none focus:border-amber-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as PackType)}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white outline-none focus:border-amber-500"
              >
                <option value="expansion">Expansión</option>
                <option value="base">Base (raíz)</option>
              </select>
              {newType === "expansion" ? (
                <select
                  value={newBaseId}
                  onChange={(e) => setNewBaseId(e.target.value)}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white outline-none focus:border-amber-500"
                >
                  {p.basePackOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="flex items-center text-[10px] text-sky-300">
                  Pack raíz independiente
                </span>
              )}
            </div>
            {!p.isSignedIn && (
              <p className="text-[10px] text-amber-300">
                Sin sesión: se guardará solo localmente en este navegador.
              </p>
            )}
            {createErr && <p className="text-[11px] text-rose-300">{createErr}</p>}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCreate()}
              className="dm-btn-press w-full rounded bg-emerald-500 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? "Creando..." : "Crear Pack"}
            </button>
          </div>
        )}

        <div className="mb-3 flex gap-1 text-[10px]">
          {(
            [
              ["all", "Todos"],
              ["mine", "Mis Packs"],
              ["community", "Comunidad"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`flex-1 rounded px-2 py-1 font-medium ${
                filter === id
                  ? "bg-amber-500/20 text-amber-200 border border-amber-500/40"
                  : "border border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => p.onSelectPack(SRD_BASE_PACK_ID)}
          className={`mb-2.5 flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
            p.selectedPackId === SRD_BASE_PACK_ID
              ? "border-sky-400/70 bg-sky-500/15 text-sky-100"
              : "border-slate-800 bg-slate-950/60 text-sky-300 hover:border-sky-500/40"
          }`}
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0">
            <p className="truncate font-semibold">Catálogo Base SRD 5.1 ES</p>
            <p className="text-[10px] text-slate-400">15 condiciones, visión, climas e idiomas</p>
          </div>
        </button>

        <div className="flex flex-col gap-2.5">
          {filteredPacks.length === 0 && (
            <p className="py-3 text-center text-xs text-slate-500">
              No hay packs en esta categoría.
            </p>
          )}
          {filteredPacks.map((pack) => {
            const enabled = p.enabledPackIds.includes(pack.id);
            const active = p.selectedPackId === pack.id;
            const canDelete = Boolean(pack.isOwner || (!p.isSignedIn && !pack.isStarter));
            const kindLabel =
              pack.packType === "base"
                ? "Base"
                : pack.packType === "session"
                  ? "Sesión"
                  : "Expansión";
            const kindCls =
              pack.packType === "base"
                ? "bg-sky-500/15 text-sky-200 border border-sky-500/30"
                : pack.packType === "session"
                  ? "bg-purple-500/15 text-purple-200 border border-purple-500/30"
                  : "bg-slate-800 text-slate-300";
            return (
              <div
                key={pack.id}
                onClick={() => p.onSelectPack(pack.id)}
                className={`dm-card-interactive cursor-pointer rounded-lg border p-3 ${
                  active
                    ? "border-amber-500/60 bg-amber-500/5"
                    : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{pack.name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                      <span
                        className={`rounded px-1.5 py-0.5 font-semibold ${
                          pack.isStarter
                            ? "bg-sky-500/20 text-sky-300"
                            : pack.isOwner
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-purple-500/20 text-purple-300"
                        }`}
                      >
                        {pack.isStarter ? "Oficial" : pack.isOwner ? "Mío" : "Comunidad"}
                      </span>
                      <span className={`rounded px-1.5 py-0.5 font-medium ${kindCls}`}>
                        {kindLabel}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-slate-400">
                        {pack.isPublic ? <Globe className="h-2.5 w-2.5" /> : <Lock className="h-2.5 w-2.5" />}
                        {pack.isPublic ? "Público" : "Privado"}
                      </span>
                      <span className="text-slate-500">· {pack.entries.length} ent.</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      p.onTogglePack(pack.id);
                    }}
                    title="Activar/desactivar para prueba local en este navegador"
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      enabled
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {enabled ? "Activo" : "Off"}
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void p.onDuplicatePack(pack.id);
                    }}
                    className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200"
                  >
                    <Copy className="h-3 w-3" /> Duplicar
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      p.onExportPack(pack.id);
                    }}
                    className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200"
                  >
                    <Download className="h-3 w-3" /> JSON
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm(`¿Eliminar permanentemente "${pack.name}"?`)) {
                          void p.onDeletePack(pack.id);
                        }
                      }}
                      className="ml-auto inline-flex items-center gap-1 text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#131a24] p-4">
        <button
          type="button"
          onClick={() => setImportOpen((v) => !v)}
          className="flex w-full items-center justify-between text-sm font-semibold text-white"
        >
          <span>Importar Pack JSON</span>
          <Upload className="h-3.5 w-3.5 text-amber-300" />
        </button>
        {importOpen && (
          <div className="mt-3 space-y-2">
            <textarea
              rows={6}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder='{"id":"mi-pack","name":"Mi Pack","entries":[]}'
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs text-slate-200 outline-none focus:border-amber-500"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleImport()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" /> Validar e Importar
            </button>
          </div>
        )}
        {jsonStatus && (
          <p className={`mt-2 text-xs ${jsonStatus.ok ? "text-emerald-300" : "text-rose-300"}`}>
            {jsonStatus.text}
          </p>
        )}
        {p.exportedJson && (
          <pre className="mt-3 max-h-40 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-2 text-[10px] text-slate-300">
            {p.exportedJson}
          </pre>
        )}
      </div>
    </section>
  );
}
