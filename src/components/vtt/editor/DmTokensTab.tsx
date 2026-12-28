"use client";

import { useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useMapStore, type SceneState } from "@/store/mapStore";
import { useEconomyStore } from "@/store/economyStore";
import { useWorkshopStore } from "@/store/workshopStore";
import { getTokenRoleMeta } from "@/ui/hud/roleFrame";
import { VTT_ENGINE_REGISTRIES } from "../useBattlemapDerivedState";
import type { VttSyncAction } from "../useCampaignVttSync";
import { DmMonsterSpawner } from "./DmMonsterSpawner";
import { DmNpcCreator } from "./DmNpcCreator";
import { DmPlayerSpawner } from "./DmPlayerSpawner";
import { TokenRewardEditor } from "./TokenRewardEditor";
import { uploadTokenAvatarFile } from "./uploadTokenAvatar";

type TokensSubTab = "scene" | "players" | "enemies" | "npcs";

interface DmTokensTabProps {
  scene: SceneState;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function DmTokensTab({ scene, onSyncAction }: DmTokensTabProps) {
  const [subTab, setSubTab] = useState<TokensSubTab>("enemies");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const tokens = useMapStore((s) => s.tokens);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);
  const selectToken = useMapStore((s) => s.selectToken);
  const adjustTokenHp = useMapStore((s) => s.adjustTokenHp);
  const toggleTokenEffect = useMapStore((s) => s.toggleTokenEffect);
  const updateTokenMeta = useMapStore((s) => s.updateTokenMeta);
  const setTokenReward = useMapStore((s) => s.setTokenReward);
  const removeToken = useMapStore((s) => s.removeToken);
  const removeTokens = useMapStore((s) => s.removeTokens);
  const setTool = useMapStore((s) => s.setTool);

  const sheets = useEconomyStore((s) => s.sheets);
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);
  useWorkshopStore((s) => s.enabledPackIds);
  const allEffects = VTT_ENGINE_REGISTRIES.statusEffects.list();
  const conditionEffects = allEffects.filter((e) => e.category === "condition");
  const otherEffects = allEffects.filter((e) => e.category !== "condition");

  const sceneTokens = tokens.filter((t) => t.sceneId === scene.id);
  const selected = sceneTokens.find((t) => t.id === selectedTokenId) ?? null;
  const deadMonsters = sceneTokens.filter(
    (t) =>
      t.entityType === "monster" &&
      (t.currentHp <= 0 || t.mortalityState === "dead" || t.mortalityState === "permadead")
  );

  const handleCleanupCorpses = async () => {
    if (deadMonsters.length === 0) return;
    const ids = deadMonsters.map((m) => m.id);
    removeTokens(ids);
    if (onSyncAction) {
      await onSyncAction({ type: "cleanup_corpses", sceneId: scene.id }).catch((e) =>
        setMsg(e instanceof Error ? e.message : "Error limpiando cadáveres.")
      );
    }
    setMsg(`Se limpiaron ${ids.length} cadáver(es).`);
  };

  const handleUploadSelectedAvatar = async (file: File | null) => {
    if (!file || !selected) return;
    setBusy(true);
    setMsg(null);
    try {
      const url = await uploadTokenAvatarFile(file);
      updateTokenMeta(selected.id, { avatarUrl: url });
      if (onSyncAction) {
        await onSyncAction({ type: "update_token", tokenId: selected.id, avatarUrl: url });
      }
      if (selected.entityType === "character") {
        const charId = selected.id.replace(/^tok-/, "");
        const sheet = sheets.find((s) => s.id === charId);
        if (sheet) {
          const next = { ...sheet, avatarUrl: url };
          upsertCharacterSheet(next);
          void authFetch(`/api/characters/${charId}`, {
            method: "PATCH",
            body: JSON.stringify({ sheet: next }),
          });
        }
      }
      setMsg("Imagen asignada al token.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "No se pudo subir la imagen.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteToken = async (tokenId: string) => {
    removeToken(tokenId);
    if (onSyncAction) {
      await onSyncAction({ type: "delete_token", tokenId }).catch((e) =>
        setMsg(e instanceof Error ? e.message : "Error quitando token.")
      );
    }
    setMsg("Token quitado del mapa.");
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-4 gap-1 rounded border border-slate-800 bg-slate-950/70 p-0.5">
        {(
          [
            ["scene", `Escena`],
            ["players", `PJs (${sheets.length})`],
            ["enemies", "Enemigos"],
            ["npcs", "PNJs"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`rounded py-1 text-[9px] font-medium transition-colors ${
              subTab === id
                ? id === "enemies"
                  ? "bg-rose-500/20 text-rose-200"
                  : id === "npcs"
                    ? "bg-emerald-500/20 text-emerald-200"
                    : id === "players"
                      ? "bg-sky-500/20 text-sky-200"
                      : "bg-amber-500/20 text-amber-200"
                : "text-slate-400 hover:bg-slate-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && (
        <p className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] text-amber-200">{msg}</p>
      )}

      {subTab === "scene" && (
        <div className="space-y-2.5">
          {selected && (() => {
            const meta = getTokenRoleMeta(selected.entityType);
            return (
              <section className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/70 p-2">
                <div className="flex items-center gap-2">
                  {selected.avatarUrl ? (
                    <img src={selected.avatarUrl} alt={selected.name} className={`h-10 w-10 rounded-full object-cover ${meta.ringClass}`} />
                  ) : (
                    <div className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold text-slate-950 ${meta.ringClass}`} style={{ backgroundColor: selected.color || meta.hexColor }}>
                      {selected.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-white">{selected.name}</p>
                    <span className={`inline-block rounded border px-1.5 text-[9px] font-semibold ${meta.badgeClass}`}>{meta.label}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {[-5, -1, 1, 5].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        const nextHp = Math.max(0, Math.min(selected.maxHp, selected.currentHp + d));
                        adjustTokenHp(selected.id, d);
                        if (onSyncAction) void onSyncAction({ type: "update_token", tokenId: selected.id, currentHp: nextHp }).catch(() => undefined);
                      }}
                      className={`rounded border px-1.5 py-0.5 text-[10px] ${d < 0 ? "border-rose-500/40 bg-rose-500/15 text-rose-200" : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"}`}
                    >
                      {d > 0 ? `+${d}` : d} PG
                    </button>
                  ))}
                  <span className="ml-auto font-mono text-[10px] text-slate-300">{selected.currentHp}/{selected.maxHp} · CA {selected.baseAc}</span>
                </div>
                <div className="flex gap-1.5">
                  <label className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded border border-sky-500/40 bg-sky-500/10 py-1 text-[10px] text-sky-200 hover:bg-sky-500/20">
                    <ImagePlus className="h-3 w-3" /> {busy ? "Subiendo..." : "Imagen"}
                    <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => void handleUploadSelectedAvatar(e.target.files?.[0] ?? null)} />
                  </label>
                  <button type="button" onClick={() => void handleDeleteToken(selected.id)} className="flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[10px] text-rose-200 hover:bg-rose-500/25">
                    <Trash2 className="h-3 w-3" /> Quitar
                  </button>
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1">
                    {selected.activeEffectIds.map((id) => {
                      const def = VTT_ENGINE_REGISTRIES.statusEffects.get(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          title={def?.description ?? "Quitar efecto"}
                          onClick={() => {
                            const next = selected.activeEffectIds.filter((x) => x !== id);
                            toggleTokenEffect(selected.id, id);
                            if (onSyncAction) void onSyncAction({ type: "update_token", tokenId: selected.id, activeEffectIds: next }).catch(() => undefined);
                          }}
                          className="rounded border border-purple-400 bg-purple-500/25 px-1.5 py-0.5 text-[9px] text-purple-100 hover:bg-rose-500/30"
                        >
                          {def?.name ?? id} ×
                        </button>
                      );
                    })}
                  </div>
                  <select
                    value=""
                    onChange={(e) => {
                      const id = e.target.value;
                      if (!id || selected.activeEffectIds.includes(id)) return;
                      const next = [...selected.activeEffectIds, id];
                      toggleTokenEffect(selected.id, id);
                      if (onSyncAction) void onSyncAction({ type: "update_token", tokenId: selected.id, activeEffectIds: next }).catch(() => undefined);
                    }}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] text-slate-200"
                  >
                    <option value="">+ Aplicar condición o estado...</option>
                    <optgroup label="Condiciones SRD 5.1">
                      {conditionEffects.map((eff) => (
                        <option key={eff.id} value={eff.id} title={eff.description}>
                          {eff.name}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Sentidos / Estados de Pack">
                      {otherEffects.map((eff) => (
                        <option key={eff.id} value={eff.id} title={eff.description}>
                          {eff.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
                {selected.entityType === "monster" && (
                  <TokenRewardEditor
                    title="Botín y XP"
                    value={
                      scene.tokenRewards?.[selected.id] ?? {
                        xpReward: 0,
                        lootCopper: 0,
                        lootItemIds: [],
                      }
                    }
                    onChange={(nextReward) => {
                      setTokenReward(scene.id, selected.id, nextReward);
                      if (onSyncAction) {
                        void onSyncAction({
                          type: "update_token",
                          tokenId: selected.id,
                          reward: nextReward,
                        }).catch(() => undefined);
                      }
                    }}
                  />
                )}
              </section>
            );
          })()}

          <section className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <h3 className="text-[10px] font-semibold text-slate-300 uppercase">Tokens en escena</h3>
              <div className="flex items-center gap-2">
                {deadMonsters.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleCleanupCorpses()}
                    className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[9px] text-rose-200 hover:bg-rose-500/25"
                  >
                    Limpiar cadáveres ({deadMonsters.length})
                  </button>
                )}
                <button type="button" onClick={() => setTool("select")} className="text-[10px] text-amber-300 hover:underline">Modo mover</button>
              </div>
            </div>
            {sceneTokens.length === 0 && <p className="text-[10px] text-slate-500">No hay tokens en esta escena.</p>}
            <div className="space-y-1">
              {sceneTokens.map((t) => {
                const meta = getTokenRoleMeta(t.entityType);
                return (
                  <div key={t.id} onClick={() => selectToken(t.id)} className={`flex cursor-pointer items-center justify-between rounded border px-1.5 py-1 text-[10px] ${selectedTokenId === t.id ? "border-amber-400 bg-amber-500/15" : "border-slate-800 bg-slate-900/60"}`}>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: meta.hexColor }} />
                      <span className="truncate text-slate-100">{t.name}</span>
                      <span className="text-[9px] text-slate-500">{meta.shortLabel}</span>
                    </span>
                    <button type="button" onClick={(e) => { e.stopPropagation(); void handleDeleteToken(t.id); }} className="text-slate-500 hover:text-rose-400" title="Quitar del mapa">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {subTab === "players" && (
        <DmPlayerSpawner scene={scene} onSyncAction={onSyncAction} onFeedback={setMsg} />
      )}
      {subTab === "enemies" && (
        <DmMonsterSpawner scene={scene} onSyncAction={onSyncAction} onFeedback={setMsg} />
      )}
      {subTab === "npcs" && (
        <DmNpcCreator scene={scene} onSyncAction={onSyncAction} onFeedback={setMsg} />
      )}
    </div>
  );
}
