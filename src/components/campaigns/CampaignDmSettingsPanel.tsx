"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, RefreshCw, Save, Trash2 } from "lucide-react";
import type { CharacterSheet, HomebrewEntry, HomebrewPack } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useWorkshopStore, type WorkshopPackRecord } from "@/store/workshopStore";
import type { CampaignSummary } from "@/server/campaigns/serializers";
import { CampaignPacksManager } from "./CampaignPacksManager";

interface Props {
  campaign: CampaignSummary;
  availablePacks: readonly WorkshopPackRecord[];
  campaignCharacters?: readonly CharacterSheet[];
  onUpdated: (next: CampaignSummary) => void;
}

const SESSION_STATES = [
  ["lobby", "Lobby"],
  ["activa", "Activa"],
  ["pausada", "Pausada"],
  ["finalizada", "Finalizada"],
  ["archivada", "Archivada"],
] as const;

export function CampaignDmSettingsPanel({
  campaign,
  availablePacks,
  campaignCharacters = [],
  onUpdated,
}: Props) {
  const router = useRouter();
  const [name, setName] = useState(campaign.name);
  const [description, setDescription] = useState(campaign.description);
  const [status, setStatus] = useState(campaign.sessionStatus);
  const [mortalityPolicy, setMortalityPolicy] = useState(campaign.mortalityPolicy);
  const [enabledPackIds, setEnabledPackIds] = useState<string[]>(campaign.enabledPackIds);
  const [allowAutoLevelUp, setAllowAutoLevelUp] = useState<boolean>(campaign.allowAutoLevelUp ?? true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const patchCampaign = async (body: Record<string, unknown>, successText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await authFetch(`/api/campaigns/${campaign.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { campaign?: CampaignSummary; error?: string };
      if (!res.ok || !json.campaign) throw new Error(json.error || "Error actualizando campaña.");
      onUpdated(json.campaign);
      setStatus(json.campaign.sessionStatus);
      setMortalityPolicy(json.campaign.mortalityPolicy);
      setEnabledPackIds(json.campaign.enabledPackIds);
      if (typeof json.campaign.allowAutoLevelUp === "boolean") {
        setAllowAutoLevelUp(json.campaign.allowAutoLevelUp);
      }
      setMsg({ ok: true, text: successText });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Error de red." });
    } finally {
      setBusy(false);
    }
  };

  const upsertPackRecord = useWorkshopStore((s) => s.upsertPackRecord);

  const handleCreateSessionEntry = async (
    entry: HomebrewEntry,
    deliverToCharacterId?: string
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      const res = await authFetch("/api/vtt/actions", {
        method: "POST",
        body: JSON.stringify({
          campaignId: campaign.id,
          action: {
            type: "upsert_session_pack_entry",
            entry,
            ...(deliverToCharacterId ? { deliverToCharacterId } : {}),
          },
        }),
      });
      const json = (await res.json()) as {
        sessionPack?: HomebrewPack;
        enabledPackIds?: string[];
        error?: string;
      };
      if (!res.ok || !json.sessionPack) {
        return { ok: false, error: json.error || "Error guardando en Pack de Sesión." };
      }
      upsertPackRecord({
        ...json.sessionPack,
        isPublic: false,
        isOwner: true,
        isStarter: false,
      });
      if (json.enabledPackIds) setEnabledPackIds(json.enabledPackIds);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Error de red." };
    }
  };

  const handlePromoteSessionEntry = async (
    entry: HomebrewEntry,
    targetPackId: string
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      const res = await authFetch("/api/vtt/actions", {
        method: "POST",
        body: JSON.stringify({
          campaignId: campaign.id,
          action: {
            type: "promote_session_entry",
            entryKind: entry.kind,
            entryId: entry.data.id,
            targetPackId,
          },
        }),
      });
      const json = (await res.json()) as { targetPack?: HomebrewPack; error?: string };
      if (!res.ok || !json.targetPack) {
        return { ok: false, error: json.error || "Error promoviendo entrada." };
      }
      upsertPackRecord({
        ...json.targetPack,
        isOwner: true,
        isStarter: false,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Error de red." };
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`¿Eliminar permanentemente "${campaign.name}" y todos sus mapas, tokens y mensajes?`)) {
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch(`/api/campaigns/${campaign.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || "No se pudo eliminar.");
      }
      router.replace("/");
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Error eliminando campaña." });
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-[#131a24] p-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-white">Gestión de Campaña (DM)</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void patchCampaign({ regenerateJoinCode: true }, "Código de invitación regenerado.")}
            className="dm-btn-press inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 font-semibold text-amber-200 hover:bg-amber-500/20"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Regenerar código
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void patchCampaign({ sessionStatus: "archivada" }, "Campaña archivada.")}
            className="dm-btn-press inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-300 hover:border-amber-500/40"
          >
            <Archive className="h-3.5 w-3.5" /> Archivar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDelete()}
            className="dm-btn-press inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 font-semibold text-rose-200 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" /> Eliminar
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 sm:col-span-2">
          <span className="text-slate-400">Nombre</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
        </label>
        <label className="space-y-1">
          <span className="text-slate-400">Estado de sesión</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
            {SESSION_STATES.map(([val, label]) => (
              <option key={val} value={val}>{label}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 sm:col-span-3">
          <span className="text-slate-400">Descripción</span>
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
        </label>
        <label className="space-y-1 sm:col-span-3">
          <span className="text-slate-400">Política de mortalidad</span>
          <select value={mortalityPolicy} onChange={(e) => setMortalityPolicy(e.target.value as typeof mortalityPolicy)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
            <option value="standard">Estándar 5e</option>
            <option value="gritty">Gritty (cadáver saqueable + Salón de los Caídos)</option>
            <option value="permadeath">Permamuerte (ficha bloqueada + cadáver saqueable + Salón de los Caídos)</option>
          </select>
        </label>
        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-slate-300 sm:col-span-3">
          <input
            type="checkbox"
            checked={allowAutoLevelUp}
            onChange={(e) => setAllowAutoLevelUp(e.target.checked)}
          />
          Permitir subida automática de nivel al alcanzar XP (también puedes subir niveles manualmente desde la ficha del DM)
        </label>
      </div>

      <div className="border-t border-slate-800 pt-3">
        <CampaignPacksManager
          campaignId={campaign.id}
          enabledPackIds={enabledPackIds}
          availablePacks={availablePacks}
          campaignCharacters={campaignCharacters}
          onChangeEnabledPackIds={setEnabledPackIds}
          onCreateSessionEntry={handleCreateSessionEntry}
          onPromoteSessionEntry={handlePromoteSessionEntry}
        />
      </div>

      {msg && (
        <p className={`rounded-lg border px-3 py-2 ${msg.ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "dm-error-shake border-rose-500/40 bg-rose-500/10 text-rose-200"}`}>
          {msg.text}
        </p>
      )}

      <button
        type="button"
        disabled={busy}
        onClick={() =>
          void patchCampaign(
            {
              name: name.trim(),
              description: description.trim(),
              sessionStatus: status,
              mortalityPolicy,
              enabledPackIds,
              allowAutoLevelUp,
            },
            "Cambios de campaña guardados."
          )
        }
        className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
      >
        <Save className="h-3.5 w-3.5" /> Guardar configuración
      </button>
    </section>
  );
}
