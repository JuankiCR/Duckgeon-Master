"use client";

import { useState } from "react";
import { ImagePlus, MapPin, Plus } from "lucide-react";
import { offsetToAxial, type ActorIdentityRecord, type Disposition } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useMapStore, type SceneState } from "@/store/mapStore";
import { useNarrativeStore } from "@/store/narrativeStore";
import { getTokenRoleMeta } from "@/ui/hud/roleFrame";
import type { VttSyncAction } from "../useCampaignVttSync";
import { uploadTokenAvatarFile } from "./uploadTokenAvatar";

interface DmNpcCreatorProps {
  scene: SceneState;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
  onFeedback: (msg: string) => void;
}

const DISPOSITION_LABELS: Record<Disposition, string> = {
  friendly: "Amistoso",
  neutral: "Neutral",
  mysterious: "Misterioso",
  hostile: "Hostil",
};

export function DmNpcCreator({ scene, onSyncAction, onFeedback }: DmNpcCreatorProps) {
  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const upsertRemoteToken = useMapStore((s) => s.upsertRemoteToken);
  const selectToken = useMapStore((s) => s.selectToken);
  const setTool = useMapStore((s) => s.setTool);

  const identities = useNarrativeStore((s) => s.identities);
  const upsertIdentity = useNarrativeStore((s) => s.upsertIdentity);

  const [publicName, setPublicName] = useState("");
  const [roleTitle, setRoleTitle] = useState("Comerciante");
  const [disposition, setDisposition] = useState<Disposition>("friendly");
  const [hasSecret, setHasSecret] = useState(false);
  const [trueName, setTrueName] = useState("");
  const [secretNotes, setSecretNotes] = useState("");
  const [hp, setHp] = useState(14);
  const [ac, setAc] = useState(11);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [placeNow, setPlaceNow] = useState(true);
  const [busy, setBusy] = useState(false);

  const npcMeta = getTokenRoleMeta("npc");

  const centerCoord = () =>
    scene.gridType === "hex"
      ? offsetToAxial(Math.floor(scene.cols / 2), Math.floor(scene.rows / 2), scene.hexOrientation)
      : { q: Math.floor(scene.cols / 2), r: Math.floor(scene.rows / 2) };

  const spawnNpcToken = async (opts: { name: string; hp: number; ac: number; avatar?: string }) => {
    if (!onSyncAction) return;
    const res = (await onSyncAction({
      type: "spawn_token",
      sceneId: scene.id,
      name: opts.name,
      entityType: "npc",
      coord: centerCoord(),
      maxHp: Math.max(1, opts.hp),
      armorClass: Math.max(1, opts.ac),
      avatarUrl: opts.avatar || undefined,
    })) as { token?: Parameters<typeof upsertRemoteToken>[0] };
    if (res?.token) {
      upsertRemoteToken(res.token);
      selectToken(res.token.id);
      setTool("select");
    }
  };

  const handleUploadAvatar = async (file: File | null) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadTokenAvatarFile(file);
      setAvatarUrl(url);
      onFeedback("Retrato del PNJ listo.");
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : "Error subiendo imagen.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateNpc = async () => {
    const cleanName = publicName.trim();
    if (!cleanName) {
      onFeedback("Escribe el nombre del PNJ.");
      return;
    }
    setBusy(true);
    const entityId = `npc-${Date.now().toString(36)}`;
    const record: ActorIdentityRecord = {
      entityId,
      campaignId: activeCampaignId ?? "local",
      publicProfile: {
        displayName: cleanName,
        title: roleTitle.trim() || "PNJ",
        disposition,
        avatarUrl: avatarUrl || undefined,
      },
      trueProfile: {
        trueName: (hasSecret && trueName.trim()) || cleanName,
        role: roleTitle.trim() || "PNJ",
        disposition,
        secretNotes: hasSecret ? secretNotes.trim() : "",
      },
      revealedToAll: !hasSecret,
      revealedToUserIds: [],
    };

    try {
      upsertIdentity(record);
      if (activeCampaignId) {
        const res = await authFetch(`/api/campaigns/${activeCampaignId}/world`, {
          method: "POST",
          body: JSON.stringify({ type: "upsert_npc_identity", identity: record }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || "No se pudo guardar el PNJ en la campaña.");
        }
      }
      if (placeNow) {
        await spawnNpcToken({ name: cleanName, hp, ac, avatar: avatarUrl });
      }
      setPublicName("");
      setTrueName("");
      setSecretNotes("");
      setAvatarUrl("");
      setHasSecret(false);
      onFeedback(placeNow ? `PNJ ${cleanName} guardado y colocado en el mapa.` : `PNJ ${cleanName} guardado en la campaña.`);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : "Error creando PNJ.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <section className="space-y-1">
        <h3 className="text-[10px] font-semibold text-emerald-300 uppercase">
          PNJs de la campaña ({identities.length})
        </h3>
        {identities.length === 0 && (
          <p className="text-[10px] text-slate-500">Aún no hay PNJs guardados.</p>
        )}
        <div className="max-h-32 space-y-1 overflow-y-auto pr-0.5">
          {identities.map((npc) => (
            <div key={npc.entityId} className="flex items-center gap-1.5 rounded border border-slate-800 bg-slate-900/70 p-1.5 text-[10px]">
              {npc.publicProfile.avatarUrl ? (
                <img src={npc.publicProfile.avatarUrl} alt={npc.publicProfile.displayName} className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-emerald-400" />
              ) : (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[9px] font-bold text-emerald-200 ring-1 ring-emerald-400">
                  {npc.publicProfile.displayName.slice(0, 2).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-slate-100">{npc.publicProfile.displayName}</p>
                <p className="truncate text-[9px] text-slate-400">
                  {npc.publicProfile.title} · {DISPOSITION_LABELS[npc.publicProfile.disposition]}
                  {!npc.revealedToAll && npc.trueProfile.trueName !== npc.publicProfile.displayName
                    ? ` (${npc.trueProfile.trueName})`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void spawnNpcToken({
                    name: npc.publicProfile.displayName,
                    hp: 14,
                    ac: 11,
                    avatar: npc.publicProfile.avatarUrl,
                  }).then(() => onFeedback(`${npc.publicProfile.displayName} colocado en el mapa.`))
                }
                className="shrink-0 rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                title="Colocar en escena actual"
              >
                <MapPin className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-1.5 rounded-lg border border-emerald-500/35 bg-emerald-950/15 p-2">
        <h3 className="text-[10px] font-semibold text-emerald-200 uppercase">Crear nuevo PNJ</h3>
        <div className="flex items-center gap-2">
          {avatarUrl ? (
            <img src={avatarUrl} alt={publicName || "PNJ"} className={`h-10 w-10 shrink-0 rounded-full object-cover ${npcMeta.ringClass}`} />
          ) : (
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/25 text-xs font-bold text-emerald-100 ${npcMeta.ringClass}`}>
              {(publicName || "PN").slice(0, 2).toUpperCase()}
            </div>
          )}
          <label className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded border border-sky-500/40 bg-sky-500/10 py-1.5 text-[10px] font-medium text-sky-200 hover:bg-sky-500/20">
            <ImagePlus className="h-3.5 w-3.5" /> {avatarUrl ? "Cambiar retrato" : "Subir retrato"}
            <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => void handleUploadAvatar(e.target.files?.[0] ?? null)} />
          </label>
        </div>

        <input value={publicName} onChange={(e) => setPublicName(e.target.value)} placeholder="Nombre público (ej. Grom)" className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100" />
        <div className="grid grid-cols-2 gap-1">
          <input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} placeholder="Rol / título" className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] text-slate-100" />
          <select value={disposition} onChange={(e) => setDisposition(e.target.value as Disposition)} className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[10px] text-slate-100">
            {Object.entries(DISPOSITION_LABELS).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <label className="text-[10px] text-slate-400">PG<input type="number" min={1} value={hp} onChange={(e) => setHp(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-slate-100" /></label>
          <label className="text-[10px] text-slate-400">CA<input type="number" min={1} value={ac} onChange={(e) => setAc(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-slate-100" /></label>
        </div>

        <label className="flex items-center gap-1.5 text-[10px] text-slate-300">
          <input type="checkbox" checked={hasSecret} onChange={(e) => setHasSecret(e.target.checked)} />
          Tiene identidad secreta (solo DM)
        </label>
        {hasSecret && (
          <div className="space-y-1">
            <input value={trueName} onChange={(e) => setTrueName(e.target.value)} placeholder="Nombre verdadero..." className="w-full rounded border border-purple-500/40 bg-slate-950 px-2 py-1 text-[10px] text-slate-100" />
            <textarea rows={2} value={secretNotes} onChange={(e) => setSecretNotes(e.target.value)} placeholder="Notas secretas del DM..." className="w-full rounded border border-purple-500/40 bg-slate-950 px-2 py-1 text-[10px] text-slate-100" />
          </div>
        )}

        <label className="flex items-center gap-1.5 text-[10px] text-slate-300">
          <input type="checkbox" checked={placeNow} onChange={(e) => setPlaceNow(e.target.checked)} />
          Colocar también en esta escena
        </label>
        <button type="button" disabled={busy} onClick={() => void handleCreateNpc()} className="dm-btn-press flex w-full items-center justify-center gap-1 rounded bg-emerald-500 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50">
          <Plus className="h-3.5 w-3.5" /> Guardar PNJ
        </button>
      </section>
    </div>
  );
}
