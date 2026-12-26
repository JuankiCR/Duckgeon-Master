"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Package, Trash2, Upload } from "lucide-react";
import type { HomebrewEntry } from "@engine";
import { useAuthStore } from "@/store/authStore";
import { useWorkshopStore } from "@/store/workshopStore";
import { WorkshopEntryForm } from "./WorkshopEntryForm";

const KIND_LABELS: Record<HomebrewEntry["kind"], { label: string; badge: string }> = {
  item: { label: "Objeto", badge: "border-amber-500/40 bg-amber-500/10 text-amber-300" },
  status_effect: { label: "Estado", badge: "border-rose-500/40 bg-rose-500/10 text-rose-300" },
  weather: { label: "Clima", badge: "border-sky-500/40 bg-sky-500/10 text-sky-300" },
  language: { label: "Idioma", badge: "border-purple-500/40 bg-purple-500/10 text-purple-300" },
  background: { label: "Trasfondo", badge: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" },
};

function summarizeEntry(entry: HomebrewEntry): string {
  switch (entry.kind) {
    case "item":
      return `${entry.data.baseCostCopper} pc · ${entry.data.passiveModifiers.length} mod. pasivos · ${entry.data.useActions.length} acciones`;
    case "status_effect":
      return `${entry.data.category} · ${entry.data.modifiers.length} modificadores`;
    case "weather":
      return `Mov. x${entry.data.movementCostMultiplier}${entry.data.visionCapFeet !== undefined ? ` · Visión máx. ${entry.data.visionCapFeet} pies` : ""}`;
    case "language":
      return `Alfabeto ${entry.data.script} · Tipo ${entry.data.type}`;
    case "background":
      return `${entry.data.skillProficiencies.join(", ")} · ${entry.data.startingGold} po · +${entry.data.bonusLanguagesCount} idioma(s)`;
  }
}

export function WorkshopClient() {
  const {
    packs,
    enabledPackIds,
    selectedPackId,
    selectPack,
    togglePack,
    addEntryToPack,
    removeEntryFromPack,
    importPackJson,
    exportPackJson,
    loadRemotePacks,
  } = useWorkshopStore();
  const checkSession = useAuthStore((s) => s.checkSession);

  useEffect(() => {
    void (async () => {
      const user = await checkSession();
      if (user) await loadRemotePacks();
    })();
  }, [checkSession, loadRemotePacks]);

  const [jsonInput, setJsonInput] = useState("");
  const [jsonStatus, setJsonStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [exportedJson, setExportedJson] = useState<string | null>(null);

  const selectedPack = packs.find((p) => p.id === selectedPackId) ?? packs[0];

  const handleImport = () => {
    const res = importPackJson(jsonInput);
    if (res.ok) {
      setJsonStatus({ ok: true, text: res.message });
      setJsonInput("");
    } else {
      setJsonStatus({ ok: false, text: res.error });
    }
  };

  const handleExport = (packId: string) => {
    const serialized = exportPackJson(packId);
    if (!serialized) return;
    setExportedJson(serialized);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(serialized);
    }
    setJsonStatus({ ok: true, text: "JSON generado (y copiado al portapapeles si el navegador lo permite)." });
  };

  return (
    <main className="dm-page-enter mx-auto min-h-screen max-w-6xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="mb-2 flex items-center gap-3 text-xs text-slate-400">
            <Link href="/" className="inline-flex items-center gap-1 hover:text-amber-300">
              <ArrowLeft className="h-3.5 w-3.5" /> Inicio
            </Link>
            <span>·</span>
            <Link href="/vtt" className="hover:text-amber-300">
              Abrir VTT
            </Link>
          </div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-white sm:text-3xl">
            <Package className="h-6 w-6 text-amber-400" />
            Taller Homebrew Tipado
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Crea e inyecta objetos, estados con modificadores de visión, climas e idiomas rúnicos validados con Zod.
          </p>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <section className="flex flex-col gap-4">
          <div className="rounded-xl border border-slate-800 bg-[#131a24] p-4">
            <h2 className="mb-3 text-sm font-semibold text-white">Packs registrados ({packs.length})</h2>
            <div className="flex flex-col gap-2.5">
              {packs.map((pack) => {
                const enabled = enabledPackIds.includes(pack.id);
                const active = selectedPack?.id === pack.id;
                return (
                  <div
                    key={pack.id}
                    onClick={() => selectPack(pack.id)}
                    className={`dm-card-interactive cursor-pointer rounded-lg border p-3 ${
                      active
                        ? "border-amber-500/60 bg-amber-500/5"
                        : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-white">{pack.name}</p>
                        <p className="text-xs text-slate-400">
                          v{pack.version} · {pack.entries.length} entradas
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePack(pack.id);
                        }}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          enabled
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {enabled ? "Activo" : "Inactivo"}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleExport(pack.id);
                      }}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 hover:text-amber-200"
                    >
                      <Download className="h-3 w-3" /> Exportar JSON
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#131a24] p-4">
            <h2 className="mb-2 text-sm font-semibold text-white">Importar Pack JSON</h2>
            <textarea
              rows={6}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder='{"id":"mi-pack","name":"Mi Pack","entries":[]}'
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs text-slate-200 outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={handleImport}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
            >
              <Upload className="h-3.5 w-3.5" /> Validar e Importar
            </button>
            {jsonStatus && (
              <p className={`mt-2 text-xs ${jsonStatus.ok ? "text-emerald-300" : "text-rose-300"}`}>
                {jsonStatus.text}
              </p>
            )}
            {exportedJson && (
              <pre className="mt-3 max-h-40 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-2 text-[10px] text-slate-300">
                {exportedJson}
              </pre>
            )}
          </div>
        </section>

        <section className="flex flex-col gap-5">
          {selectedPack && (
            <>
              <WorkshopEntryForm
                onAdd={(entry) => addEntryToPack(selectedPack.id, entry)}
              />

              <div className="rounded-xl border border-slate-800 bg-[#131a24] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">
                    Contenido de {selectedPack.name}
                  </h2>
                  <span className="text-xs text-slate-400">
                    {selectedPack.entries.length} entradas
                  </span>
                </div>
                {selectedPack.entries.length === 0 ? (
                  <p className="text-sm text-slate-500">Este pack aún no tiene entradas.</p>
                ) : (
                  <ul className="flex flex-col gap-2.5">
                    {selectedPack.entries.map((entry) => {
                      const meta = KIND_LABELS[entry.kind];
                      return (
                        <li
                          key={`${entry.kind}-${entry.data.id}`}
                          className="flex items-start justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${meta.badge}`}>
                                {meta.label}
                              </span>
                              <span className="text-sm font-semibold text-white">{entry.data.name}</span>
                              <code className="text-[11px] text-slate-500">{entry.data.id}</code>
                            </div>
                            <p className="mt-1 text-xs text-slate-400">{entry.data.description}</p>
                            <p className="mt-1 text-[11px] text-amber-300/90">{summarizeEntry(entry)}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeEntryFromPack(selectedPack.id, entry.data.id)}
                            title="Eliminar entrada"
                            className="rounded p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
