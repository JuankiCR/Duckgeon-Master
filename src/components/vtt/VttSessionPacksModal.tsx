"use client";

import { useEffect, useState } from "react";
import { Hammer, Package, X } from "lucide-react";
import type { CharacterSheet, HomebrewEntry, HomebrewPack } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useEconomyStore } from "@/store/economyStore";
import { usePromptsStore } from "@/store/promptsStore";
import { useWorkshopStore } from "@/store/workshopStore";
import { CampaignPacksManager } from "@/components/campaigns/CampaignPacksManager";
import { DmCraftProposalsSection } from "./DmCraftProposalsSection";
import type { VttSyncAction } from "./useCampaignVttSync";

interface Props {
  open: boolean;
  campaignId: string;
  enabledPackIds: readonly string[];
  onClose: () => void;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function VttSessionPacksModal({
  open,
  campaignId,
  enabledPackIds,
  onClose,
  onSyncAction,
}: Props) {
  const [tab, setTab] = useState<"packs" | "proposals">("packs");
  const packs = useWorkshopStore((s) => s.packs);
  const loadRemotePacks = useWorkshopStore((s) => s.loadRemotePacks);
  const upsertPackRecord = useWorkshopStore((s) => s.upsertPackRecord);
  const syncCampaignPacks = useWorkshopStore((s) => s.syncCampaignPacks);
  const sheets = useEconomyStore((s) => s.sheets);
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);
  const pendingProposalsCount = usePromptsStore(
    (s) => s.craftProposals.filter((p) => p.status === "pending").length
  );

  const [localEnabledIds, setLocalEnabledIds] = useState<string[]>([...enabledPackIds]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setLocalEnabledIds([...enabledPackIds]);
  }, [enabledPackIds]);

  useEffect(() => {
    if (open) void loadRemotePacks(campaignId);
  }, [open, campaignId, loadRemotePacks]);

  if (!open) return null;

  const handleChangeEnabledIds = async (nextIds: string[]) => {
    setLocalEnabledIds(nextIds);
    syncCampaignPacks(nextIds);
    setStatusMsg(null);
    const res = await authFetch(`/api/campaigns/${campaignId}`, {
      method: "PATCH",
      body: JSON.stringify({ enabledPackIds: nextIds }),
    });
    setStatusMsg(res.ok ? "Packs de la partida actualizados." : "No se pudieron guardar los packs.");
  };

  const handleCreateSessionEntry = async (
    entry: HomebrewEntry,
    deliverToCharacterId?: string
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (!onSyncAction) return { ok: false, error: "Sin conexión con campaña." };
    try {
      const res = (await onSyncAction({
        type: "upsert_session_pack_entry",
        entry,
        deliverToCharacterId,
      })) as {
        sessionPack?: HomebrewPack;
        updatedSheet?: CharacterSheet | null;
        enabledPackIds?: string[];
      };
      if (res?.sessionPack) {
        upsertPackRecord({
          ...res.sessionPack,
          isPublic: false,
          isOwner: true,
          isStarter: false,
        });
      }
      if (res?.updatedSheet) upsertCharacterSheet(res.updatedSheet);
      if (res?.enabledPackIds) setLocalEnabledIds(res.enabledPackIds);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Error creando entrada." };
    }
  };

  const handlePromoteSessionEntry = async (
    entry: HomebrewEntry,
    targetPackId: string
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (!onSyncAction) return { ok: false, error: "Sin conexión con campaña." };
    try {
      const res = (await onSyncAction({
        type: "promote_session_entry",
        entryKind: entry.kind,
        entryId: entry.data.id,
        targetPackId,
      })) as { targetPack?: HomebrewPack };
      if (res?.targetPack) {
        upsertPackRecord({
          ...res.targetPack,
          isOwner: true,
          isStarter: false,
        });
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Error promoviendo entrada." };
    }
  };

  return (
    <div className="fixed inset-0 z-[820] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0e1522] text-xs shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("packs")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === "packs"
                  ? "bg-amber-500/20 text-amber-200 border border-amber-500/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Package className="h-3.5 w-3.5" /> Packs de Partida
            </button>
            <button
              type="button"
              onClick={() => setTab("proposals")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === "proposals"
                  ? "bg-purple-500/20 text-purple-200 border border-purple-500/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Hammer className="h-3.5 w-3.5" /> Propuestas de Jugadores
              {pendingProposalsCount > 0 && (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] text-white">
                  {pendingProposalsCount}
                </span>
              )}
            </button>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4">
          {statusMsg && (
            <p className="mb-3 rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-200">
              {statusMsg}
            </p>
          )}
          {tab === "packs" ? (
            <CampaignPacksManager
              campaignId={campaignId}
              enabledPackIds={localEnabledIds}
              availablePacks={packs}
              campaignCharacters={sheets}
              onChangeEnabledPackIds={(next) => void handleChangeEnabledIds(next)}
              onCreateSessionEntry={handleCreateSessionEntry}
              onPromoteSessionEntry={handlePromoteSessionEntry}
              compact
            />
          ) : (
            <DmCraftProposalsSection onSyncAction={onSyncAction} />
          )}
        </div>
      </div>
    </div>
  );
}
