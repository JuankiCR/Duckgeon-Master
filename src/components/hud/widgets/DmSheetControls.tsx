"use client";

import { useState } from "react";
import { Coins, ImagePlus, MapPin, Plus, Sparkles } from "lucide-react";
import { offsetToAxial, type CharacterSheet } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { SHARED_ITEM_REGISTRY } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";
import type { VttSyncAction } from "@/components/vtt/useCampaignVttSync";

interface DmSheetControlsProps {
  sheets: readonly CharacterSheet[];
  activeSheet: CharacterSheet;
  effectiveAc: number;
  onSelectSheetId: (sheetId: string) => void;
  onCommitSheet: (next: CharacterSheet, note: string) => Promise<void>;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function DmSheetControls({
  sheets,
  activeSheet,
  effectiveAc,
  onSelectSheetId,
  onCommitSheet,
  onSyncAction,
}: DmSheetControlsProps) {
  const [itemToGive, setItemToGive] = useState("pocion_curacion");
  const [busy, setBusy] = useState(false);

  const scenes = useMapStore((s) => s.scenes);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const tokens = useMapStore((s) => s.tokens);
  const upsertRemoteToken = useMapStore((s) => s.upsertRemoteToken);
  const selectToken = useMapStore((s) => s.selectToken);

  const scene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0] ?? null;
  const tokenId = `tok-${activeSheet.id}`.slice(0, 36);
  const hasTokenHere = scene
    ? tokens.some((t) => (t.id === tokenId || t.id === activeSheet.id) && t.sceneId === scene.id)
    : false;

  const adjustHp = (delta: number) => {
    const nextHp = Math.max(0, Math.min(activeSheet.maxHp, activeSheet.currentHp + delta));
    void onCommitSheet(
      { ...activeSheet, currentHp: nextHp },
      `PG ajustados a ${nextHp}/${activeSheet.maxHp}.`
    );
  };

  const grantGold = (amount: number) => {
    const wallet = { ...activeSheet.wallet, po: activeSheet.wallet.po + amount };
    void onCommitSheet({ ...activeSheet, wallet }, `+${amount} po otorgados.`);
  };

  const grantLevel = async () => {
    if (activeSheet.level >= 20) return;
    setBusy(true);
    try {
      if (onSyncAction) {
        const res = (await onSyncAction({
          type: "grant_milestone_level",
          characterId: activeSheet.id,
        })) as { sheet?: CharacterSheet };
        if (res?.sheet) {
          await onCommitSheet(res.sheet, `Subida de nivel concedida a ${activeSheet.name}.`);
          return;
        }
      }
      await onCommitSheet(
        {
          ...activeSheet,
          pendingMilestoneLevels: (activeSheet.pendingMilestoneLevels ?? 0) + 1,
        },
        `Subida de nivel concedida a ${activeSheet.name}.`
      );
    } finally {
      setBusy(false);
    }
  };

  const grantItem = () => {
    const def = SHARED_ITEM_REGISTRY.get(itemToGive);
    if (!def) return;
    const existing = activeSheet.inventory.find((i) => i.definitionId === def.id && !i.equippedSlot);
    const inventory = existing
      ? activeSheet.inventory.map((i) =>
          i.instanceId === existing.instanceId ? { ...i, quantity: i.quantity + 1 } : i
        )
      : [
          ...activeSheet.inventory,
          {
            instanceId: `dm-${Date.now().toString(36)}`,
            definitionId: def.id,
            quantity: 1,
            attuned: false,
            chargesRemaining: def.maxCharges,
          },
        ];
    void onCommitSheet({ ...activeSheet, inventory }, `Objeto entregado: ${def.name}.`);
  };

  const placeInScene = async () => {
    if (!scene || !onSyncAction) return;
    setBusy(true);
    const coord =
      scene.gridType === "hex"
        ? offsetToAxial(Math.floor(scene.cols / 2), Math.floor(scene.rows / 2), scene.hexOrientation)
        : { q: Math.floor(scene.cols / 2), r: Math.floor(scene.rows / 2) };
    try {
      const res = (await onSyncAction({
        type: "spawn_token",
        tokenId,
        sceneId: scene.id,
        name: activeSheet.name,
        entityType: "character",
        coord,
        maxHp: activeSheet.maxHp,
        armorClass: effectiveAc,
        speedFeet: activeSheet.baseSpeedFeet,
        avatarUrl: activeSheet.avatarUrl,
      })) as { token?: (typeof tokens)[number] };
      if (res?.token) {
        upsertRemoteToken(res.token);
        selectToken(res.token.id);
      }
    } finally {
      setBusy(false);
    }
  };

  const uploadAvatar = async (file: File | null) => {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await authFetch("/api/media/avatar", { method: "POST", body: form });
      const data = (await res.json()) as { url?: string };
      if (res.ok && data.url) {
        await onCommitSheet({ ...activeSheet, avatarUrl: data.url }, "Retrato actualizado.");
      }
    } finally {
      setBusy(false);
    }
  };

  const catalogItems = SHARED_ITEM_REGISTRY.list();

  return (
    <div className="space-y-1.5 rounded-lg border border-purple-500/35 bg-purple-950/20 p-2">
      <div className="flex items-center gap-1.5">
        <span className="text-[9px] font-bold text-purple-300 uppercase">DM</span>
        <select
          value={activeSheet.id}
          onChange={(e) => onSelectSheetId(e.target.value)}
          className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-100"
        >
          {sheets.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} (Nv.{s.level} {s.characterClass})
            </option>
          ))}
        </select>
        <label className="cursor-pointer rounded border border-sky-500/40 bg-sky-500/10 p-1 text-sky-200 hover:bg-sky-500/20" title="Cambiar retrato">
          <ImagePlus className="h-3 w-3" />
          <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => void uploadAvatar(e.target.files?.[0] ?? null)} />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {[-5, -1, 1, 5].map((d) => (
          <button key={d} type="button" onClick={() => adjustHp(d)} className={`rounded border px-1.5 py-0.5 text-[10px] ${d < 0 ? "border-rose-500/40 bg-rose-500/15 text-rose-200" : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"}`}>
            {d > 0 ? `+${d}` : d}
          </button>
        ))}
        <button type="button" onClick={() => grantGold(10)} className="inline-flex items-center gap-0.5 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-200">
          <Coins className="h-2.5 w-2.5" /> +10po
        </button>
        <button
          type="button"
          disabled={busy || activeSheet.level >= 20}
          onClick={() => void grantLevel()}
          className="inline-flex items-center gap-0.5 rounded border border-purple-400/50 bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-purple-100 hover:bg-purple-500/30 disabled:opacity-40"
          title="Conceder subida de nivel a este personaje"
        >
          <Sparkles className="h-2.5 w-2.5" /> +1 Nivel
        </button>
        {!hasTokenHere && scene && (
          <button type="button" disabled={busy} onClick={() => void placeInScene()} className="ml-auto inline-flex items-center gap-0.5 rounded border border-sky-500/50 bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-200">
            <MapPin className="h-2.5 w-2.5" /> Colocar
          </button>
        )}
      </div>

      <div className="flex items-center gap-1">
        <select value={itemToGive} onChange={(e) => setItemToGive(e.target.value)} className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-200">
          {catalogItems.map((it) => (
            <option key={it.id} value={it.id}>{it.name}</option>
          ))}
        </select>
        <button type="button" onClick={grantItem} className="inline-flex items-center gap-0.5 rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-200">
          <Plus className="h-2.5 w-2.5" /> Dar
        </button>
      </div>
    </div>
  );
}
