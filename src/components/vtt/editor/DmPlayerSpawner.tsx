"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Crosshair,
  MapPin,
  Plus,
  RefreshCw,
  ScrollText,
  Trash2,
  Users,
} from "lucide-react";
import {
  createDefaultEngineRegistries,
  deriveEffectiveCharacterStats,
  offsetToAxial,
  type CharacterSheet,
} from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { SHARED_ITEM_REGISTRY, useEconomyStore } from "@/store/economyStore";
import { SHARED_BACKGROUND_REGISTRY } from "@/store/workshopStore";
import { useMapStore, type SceneState } from "@/store/mapStore";
import { useHudStore } from "@/store/hudStore";
import { getTokenRoleMeta } from "@/ui/hud/roleFrame";
import type { VttSyncAction } from "../useCampaignVttSync";

const engineRegistries = createDefaultEngineRegistries();

const SPAWN_OFFSETS = [
  { dq: 0, dr: 0 },
  { dq: 1, dr: 0 },
  { dq: -1, dr: 0 },
  { dq: 0, dr: 1 },
  { dq: 0, dr: -1 },
  { dq: 1, dr: -1 },
];

interface DmPlayerSpawnerProps {
  scene: SceneState;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
  onFeedback: (msg: string) => void;
}

export function DmPlayerSpawner({
  scene,
  onSyncAction,
  onFeedback,
}: DmPlayerSpawnerProps) {
  const [busy, setBusy] = useState(false);

  const sheets = useEconomyStore((s) => s.sheets);
  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const scenes = useMapStore((s) => s.scenes);
  const tokens = useMapStore((s) => s.tokens);
  const upsertRemoteToken = useMapStore((s) => s.upsertRemoteToken);
  const removeToken = useMapStore((s) => s.removeToken);
  const selectToken = useMapStore((s) => s.selectToken);
  const setTool = useMapStore((s) => s.setTool);
  const setWidgetVisibility = useHudStore((s) => s.setWidgetVisibility);

  const roleMeta = getTokenRoleMeta("character");

  const getBaseCoord = () =>
    scene.gridType === "hex"
      ? offsetToAxial(
          Math.floor(scene.cols / 2),
          Math.floor(scene.rows / 2),
          scene.hexOrientation
        )
      : { q: Math.floor(scene.cols / 2), r: Math.floor(scene.rows / 2) };

  const getEffectiveAc = (sheet: CharacterSheet): number => {
    const derived = deriveEffectiveCharacterStats(
      sheet,
      SHARED_ITEM_REGISTRY,
      engineRegistries,
      {
        lighting: scene.lighting,
        weather: engineRegistries.weathers.get(scene.weatherId),
      },
      SHARED_BACKGROUND_REGISTRY
    );
    return derived.effectiveAc;
  };

  const handleRefresh = async () => {
    if (!activeCampaignId) return;
    setBusy(true);
    try {
      const res = await authFetch(`/api/campaigns/${activeCampaignId}`);
      const data = (await res.json()) as {
        characters?: CharacterSheet[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "No se pudieron recargar los PJs.");
      if (Array.isArray(data.characters)) {
        useEconomyStore.setState({ sheets: data.characters });
        onFeedback(`Lista actualizada: ${data.characters.length} ficha(s).`);
      }
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : "Error recargando PJs.");
    } finally {
      setBusy(false);
    }
  };

  const placeSingle = async (
    sheet: CharacterSheet,
    offsetIndex = 0
  ): Promise<boolean> => {
    if (!onSyncAction) return false;
    const tokenId = `tok-${sheet.id}`.slice(0, 36);
    const base = getBaseCoord();
    const off = SPAWN_OFFSETS[offsetIndex % SPAWN_OFFSETS.length]!;
    const res = (await onSyncAction({
      type: "spawn_token",
      tokenId,
      sceneId: scene.id,
      name: sheet.name,
      entityType: "character",
      coord: { q: base.q + off.dq, r: base.r + off.dr },
      maxHp: Math.max(1, sheet.maxHp),
      armorClass: getEffectiveAc(sheet),
      speedFeet: sheet.baseSpeedFeet,
      avatarUrl: sheet.avatarUrl,
    })) as { token?: Parameters<typeof upsertRemoteToken>[0] };
    if (res?.token) {
      upsertRemoteToken(res.token);
      selectToken(res.token.id);
      return true;
    }
    return false;
  };

  const handlePlaceOne = async (sheet: CharacterSheet) => {
    setBusy(true);
    try {
      const ok = await placeSingle(sheet, 0);
      if (ok) {
        setTool("select");
        onFeedback(`${sheet.name} colocado en ${scene.name}. Arrástralo en modo Sel.`);
      }
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : "No se pudo colocar el PJ.");
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceAll = async () => {
    if (sheets.length === 0) return;
    setBusy(true);
    try {
      let placed = 0;
      for (let i = 0; i < sheets.length; i++) {
        const ok = await placeSingle(sheets[i]!, i);
        if (ok) placed++;
      }
      setTool("select");
      onFeedback(`${placed} personaje(s) colocados en ${scene.name}.`);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : "Error colocando el grupo.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveFromMap = async (tokenId: string, name: string) => {
    removeToken(tokenId);
    if (onSyncAction) {
      await onSyncAction({ type: "delete_token", tokenId }).catch((e) =>
        onFeedback(e instanceof Error ? e.message : "Error quitando PJ.")
      );
    }
    onFeedback(`${name} retirado del mapa (su ficha sigue intacta).`);
  };

  const openSheet = (sheet: CharacterSheet, tokenId?: string) => {
    if (tokenId) selectToken(tokenId);
    setWidgetVisibility("character_sheet", true);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-1">
        <h3 className="text-[10px] font-semibold text-sky-300 uppercase">
          Personajes Jugadores ({sheets.length})
        </h3>
        <button
          type="button"
          disabled={busy || !activeCampaignId}
          onClick={() => void handleRefresh()}
          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[9px] text-slate-300 hover:border-sky-400 disabled:opacity-50"
          title="Recargar fichas desde la campaña"
        >
          <RefreshCw className={`h-2.5 w-2.5 ${busy ? "animate-spin" : ""}`} />
          Actualizar
        </button>
      </div>

      {sheets.length > 0 && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handlePlaceAll()}
          className="dm-btn-press flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-500 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
        >
          <Users className="h-3.5 w-3.5" /> Colocar a todo el grupo
        </button>
      )}

      {sheets.length === 0 && (
        <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950/60 p-3 text-center text-[10px] text-slate-400">
          Aún no hay personajes vinculados a esta campaña.
        </div>
      )}

      <div className="space-y-1.5">
        {sheets.map((sheet) => {
          const tokenId = `tok-${sheet.id}`.slice(0, 36);
          const tok = tokens.find((t) => t.id === tokenId || t.id === sheet.id);
          const isHere = tok?.sceneId === scene.id;
          const otherSceneName =
            tok && !isHere
              ? scenes.find((s) => s.id === tok.sceneId)?.name ?? "otra escena"
              : null;
          const ac = getEffectiveAc(sheet);

          return (
            <div
              key={sheet.id}
              className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-900/75 p-2 text-[10px]"
            >
              <div className="flex items-center gap-2">
                {sheet.avatarUrl ? (
                  <img
                    src={sheet.avatarUrl}
                    alt={sheet.name}
                    className={`h-8 w-8 shrink-0 rounded-full object-cover ${roleMeta.ringClass}`}
                  />
                ) : (
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-500/25 text-[10px] font-bold text-sky-100 ${roleMeta.ringClass}`}
                  >
                    {sheet.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-white">{sheet.name}</p>
                  <p className="truncate text-[9px] text-slate-400">
                    Nv.{sheet.level} {sheet.race} · {sheet.characterClass} · PG {sheet.currentHp}/{sheet.maxHp} · CA {ac}
                  </p>
                  <p
                    className={`text-[9px] font-medium ${
                      isHere
                        ? "text-emerald-300"
                        : otherSceneName
                          ? "text-amber-300"
                          : "text-slate-500"
                    }`}
                  >
                    {isHere
                      ? "En esta escena"
                      : otherSceneName
                        ? `En: ${otherSceneName}`
                        : "Sin colocar en el mapa"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {isHere && tok ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        selectToken(tok.id);
                        setTool("select");
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 py-1 text-[9px] font-medium text-sky-200 hover:bg-sky-500/25"
                    >
                      <Crosshair className="h-2.5 w-2.5" /> Seleccionar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRemoveFromMap(tok.id, sheet.name)}
                      className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-1 text-[9px] text-rose-200 hover:bg-rose-500/25"
                      title="Quitar token del mapa"
                    >
                      <Trash2 className="h-2.5 w-2.5" /> Quitar
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handlePlaceOne(sheet)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-sky-500/50 bg-sky-500/20 py-1 text-[9px] font-semibold text-sky-100 hover:bg-sky-500/30 disabled:opacity-50"
                  >
                    <MapPin className="h-2.5 w-2.5" />{" "}
                    {otherSceneName ? "Traer aquí" : "Colocar aquí"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openSheet(sheet, tok?.id)}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[9px] text-slate-200 hover:border-amber-400"
                  title="Abrir ficha completa"
                >
                  <ScrollText className="h-2.5 w-2.5" /> Ficha
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <Link
        href={
          activeCampaignId
            ? `/characters/new?campaignId=${activeCampaignId}`
            : "/characters/new"
        }
        className="flex w-full items-center justify-center gap-1 rounded border border-slate-700 bg-slate-900 py-1.5 text-[10px] font-medium text-sky-200 hover:border-sky-400"
      >
        <Plus className="h-3 w-3" /> Crear / asignar personaje
      </Link>
    </div>
  );
}
