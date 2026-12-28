"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Package, Pencil, Trash2, X } from "lucide-react";
import {
  collectSelectableConditionsForPack,
  createOfficialSrdBasePack,
  SRD_BASE_PACK_ID,
  type HomebrewEntry,
} from "@engine";
import { useAuthStore } from "@/store/authStore";
import { useWorkshopStore, type WorkshopPackRecord } from "@/store/workshopStore";
import { SessionHeader } from "@/components/auth/SessionHeader";
import { WorkshopEntryForm } from "./WorkshopEntryForm";
import { WorkshopPackHeader } from "./WorkshopPackHeader";
import { WorkshopPackSidebar } from "./WorkshopPackSidebar";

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
      return `${entry.data.rarity.replace("_", " ")} · ${entry.data.baseCostCopper} pc · ${entry.data.passiveModifiers.length} mod. pasivos · ${entry.data.useActions.length} acciones${entry.data.requiresAttunement ? " · Sintonización" : ""}`;
    case "status_effect": {
      const triggerCount = entry.data.triggers?.length ?? 0;
      return `${entry.data.category} · ${entry.data.modifiers.length} mod.${triggerCount > 0 ? ` · ${triggerCount} regla(s)` : ""}`;
    }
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
    syncError,
    clearSyncError,
    selectPack,
    togglePack,
    createPack,
    updatePackMeta,
    duplicatePack,
    deletePack,
    addEntryToPack,
    removeEntryFromPack,
    importPackJson,
    exportPackJson,
    loadRemotePacks,
  } = useWorkshopStore();
  const user = useAuthStore((s) => s.user);
  const checkSession = useAuthStore((s) => s.checkSession);

  const [editingEntry, setEditingEntry] = useState<HomebrewEntry | null>(null);
  const [exportedJson, setExportedJson] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const current = await checkSession();
      if (current) await loadRemotePacks();
    })();
  }, [checkSession, loadRemotePacks]);

  useEffect(() => {
    setEditingEntry(null);
  }, [selectedPackId]);

  const srdBasePack = useMemo<WorkshopPackRecord>(
    () => ({
      ...createOfficialSrdBasePack(),
      ownerUserId: "system",
      isPublic: true,
      isOwner: false,
      isStarter: true,
    }),
    []
  );

  const basePackOptions = useMemo(
    () => [
      { id: SRD_BASE_PACK_ID, name: "SRD 5.1 ES Oficial" },
      ...packs
        .filter((p) => p.packType === "base" && p.id !== SRD_BASE_PACK_ID)
        .map((p) => ({ id: p.id, name: p.name })),
    ],
    [packs]
  );

  const selectedPack =
    selectedPackId === SRD_BASE_PACK_ID
      ? srdBasePack
      : (packs.find((p) => p.id === selectedPackId) ?? packs[0] ?? null);

  const conditionGroups = useMemo(
    () =>
      collectSelectableConditionsForPack({
        currentPack: selectedPack,
        allPacks: packs,
      }),
    [selectedPack, packs]
  );

  const canEditPack = Boolean(
    selectedPack &&
      selectedPack.id !== SRD_BASE_PACK_ID &&
      (selectedPack.isOwner || (!user && !selectedPack.isStarter))
  );

  const handleExport = (packId: string) => {
    const serialized = exportPackJson(packId);
    if (!serialized) return;
    setExportedJson(serialized);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(serialized);
    }
  };

  return (
    <div className="min-h-screen bg-[#0c1017]">
      <SessionHeader />
      <main className="dm-page-enter mx-auto max-w-6xl px-6 py-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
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
              Crea, edita, duplica y comparte packs de objetos, estados, climas, idiomas rúnicos y trasfondos validados con Zod.
            </p>
          </div>
        </header>

        {!user && (
          <div className="mb-4 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
            No has iniciado sesión. Los cambios se guardarán solo en este navegador.{" "}
            <Link href="/" className="font-semibold text-amber-300 underline hover:text-amber-200">
              Inicia sesión
            </Link>{" "}
            para sincronizar tus packs en la nube y habilitarlos en campañas.
          </div>
        )}

        {syncError && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            <span>{syncError}</span>
            <button type="button" onClick={clearSyncError} className="text-rose-300 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <WorkshopPackSidebar
            packs={packs}
            basePackOptions={basePackOptions}
            enabledPackIds={enabledPackIds}
            selectedPackId={selectedPack?.id ?? ""}
            isSignedIn={Boolean(user)}
            onSelectPack={selectPack}
            onTogglePack={togglePack}
            onCreatePack={createPack}
            onDuplicatePack={async (id) => {
              await duplicatePack(id);
            }}
            onDeletePack={async (id) => {
              await deletePack(id);
            }}
            onExportPack={handleExport}
            onImportPackJson={importPackJson}
            exportedJson={exportedJson}
          />

          <section className="flex flex-col gap-5">
            {selectedPack ? (
              <>
                <WorkshopPackHeader
                  pack={selectedPack}
                  basePackOptions={basePackOptions}
                  canEdit={canEditPack}
                  onUpdateMeta={async (patch) => {
                    const res = await updatePackMeta(selectedPack.id, patch);
                    return res.ok ? { ok: true } : { ok: false, error: res.error };
                  }}
                  onDuplicate={async () => {
                    await duplicatePack(selectedPack.id);
                  }}
                />

                {canEditPack && (
                  <WorkshopEntryForm
                    editingEntry={editingEntry}
                    conditionGroups={conditionGroups}
                    onCancelEdit={() => setEditingEntry(null)}
                    onSave={(entry, previousId) =>
                      addEntryToPack(selectedPack.id, entry, previousId)
                    }
                  />
                )}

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
                    <p className="text-sm text-slate-500">
                      Este pack aún no tiene entradas.
                      {canEditPack ? " Usa el formulario superior para añadir la primera." : ""}
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-2.5">
                      {selectedPack.entries.map((entry) => {
                        const meta = KIND_LABELS[entry.kind];
                        return (
                          <li
                            key={`${entry.kind}-${entry.data.id}`}
                            className="flex items-start justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3"
                          >
                            <div className="min-w-0">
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
                            {canEditPack && (
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingEntry(entry)}
                                  title="Editar entrada"
                                  className="rounded p-1.5 text-slate-400 hover:bg-sky-500/10 hover:text-sky-300"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void removeEntryFromPack(selectedPack.id, entry.data.id)}
                                  title="Eliminar entrada"
                                  className="rounded p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-[#131a24] p-8 text-center text-sm text-slate-400">
                Crea tu primer pack Homebrew con el botón <strong>+ Nuevo Pack</strong>.
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
