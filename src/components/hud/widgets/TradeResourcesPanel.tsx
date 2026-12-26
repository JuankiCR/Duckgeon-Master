"use client";

import { useState } from "react";
import { ArrowRightLeft, Coins } from "lucide-react";
import {
  formatCopperDisplay,
  transferBetweenCharacters,
  walletToCopper,
  type CharacterSheet,
} from "@engine";
import { SHARED_ITEM_REGISTRY, useEconomyStore } from "@/store/economyStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import type { VttSyncAction } from "@/components/vtt/useCampaignVttSync";

interface TradeResourcesPanelProps {
  activeSheet: CharacterSheet;
  otherSheets: readonly CharacterSheet[];
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
  onFeedback: (msg: string) => void;
}

export function TradeResourcesPanel({
  activeSheet,
  otherSheets,
  onSyncAction,
  onFeedback,
}: TradeResourcesPanelProps) {
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);
  const addMessage = useSessionHudStore((s) => s.addMessage);

  const [targetId, setTargetId] = useState(otherSheets[0]?.id ?? "");
  const [po, setPo] = useState(0);
  const [pp, setPp] = useState(0);
  const [pc, setPc] = useState(0);
  const [itemInstanceId, setItemInstanceId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);

  const unequippedItems = activeSheet.inventory.filter(
    (i) => !i.equippedSlot || i.equippedSlot === "none"
  );
  const selectedItem = unequippedItems.find((i) => i.instanceId === itemInstanceId);
  const effectiveTargetId = otherSheets.some((s) => s.id === targetId)
    ? targetId
    : otherSheets[0]?.id ?? "";

  if (otherSheets.length === 0) {
    return (
      <div className="rounded border border-slate-800 bg-slate-900/60 p-3 text-[11px] text-slate-400">
        No hay otros personajes en la campaña para intercambiar recursos.
      </div>
    );
  }

  const totalCopper = Math.max(0, Math.floor(po || 0) * 100 + Math.floor(pp || 0) * 10 + Math.floor(pc || 0));

  const handleSend = async () => {
    const dest = otherSheets.find((s) => s.id === effectiveTargetId);
    if (!dest) return;
    if (totalCopper === 0 && !itemInstanceId) {
      onFeedback("Indica monedas o elige un objeto para enviar.");
      return;
    }

    setBusy(true);
    try {
      if (onSyncAction) {
        const res = (await onSyncAction({
          type: "transfer_resources",
          fromCharacterId: activeSheet.id,
          toCharacterId: dest.id,
          copper: totalCopper,
          itemInstanceId: itemInstanceId || undefined,
          quantity: itemInstanceId ? Math.max(1, quantity) : undefined,
        })) as { fromSheet?: CharacterSheet; toSheet?: CharacterSheet; summary?: string };
        if (res?.fromSheet) upsertCharacterSheet(res.fromSheet);
        if (res?.toSheet) upsertCharacterSheet(res.toSheet);
        onFeedback(res?.summary ?? "Recursos transferidos.");
      } else {
        const local = transferBetweenCharacters({
          fromSheet: activeSheet,
          toSheet: dest,
          copper: totalCopper,
          itemInstanceId: itemInstanceId || undefined,
          quantity: itemInstanceId ? Math.max(1, quantity) : undefined,
          itemRegistry: SHARED_ITEM_REGISTRY,
        });
        if (!local.ok) {
          onFeedback(local.error);
          return;
        }
        upsertCharacterSheet(local.fromSheet);
        upsertCharacterSheet(local.toSheet);
        addMessage({ sender: activeSheet.name, channel: "general", rawText: local.summary });
        onFeedback(local.summary);
      }
      setPo(0);
      setPp(0);
      setPc(0);
      setItemInstanceId("");
      setQuantity(1);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : "Error transfiriendo recursos.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 overflow-y-auto pr-1 text-[11px]">
      <div className="flex items-center justify-between text-[10px] text-slate-400">
        <span className="inline-flex items-center gap-1 font-semibold text-amber-300 uppercase">
          <ArrowRightLeft className="h-3 w-3" /> Dar a aliado
        </span>
        <span className="text-amber-200">{formatCopperDisplay(walletToCopper(activeSheet.wallet))}</span>
      </div>

      <label className="block space-y-0.5 text-[10px] text-slate-400">
        <span>Destinatario</span>
        <select
          value={effectiveTargetId}
          onChange={(e) => setTargetId(e.target.value)}
          className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100"
        >
          {otherSheets.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} (Nv.{s.level})
            </option>
          ))}
        </select>
      </label>

      <div className="rounded border border-slate-800 bg-slate-900/60 p-2">
        <p className="mb-1 flex items-center gap-1 text-[10px] text-slate-300">
          <Coins className="h-3 w-3 text-amber-300" /> Monedas a entregar
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          <label className="text-[9px] text-slate-400">
            po
            <input type="number" min={0} value={po} onChange={(e) => setPo(Math.max(0, Number(e.target.value) || 0))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-100" />
          </label>
          <label className="text-[9px] text-slate-400">
            pp
            <input type="number" min={0} value={pp} onChange={(e) => setPp(Math.max(0, Number(e.target.value) || 0))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-100" />
          </label>
          <label className="text-[9px] text-slate-400">
            pc
            <input type="number" min={0} value={pc} onChange={(e) => setPc(Math.max(0, Number(e.target.value) || 0))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-100" />
          </label>
        </div>
      </div>

      <div className="space-y-1 rounded border border-slate-800 bg-slate-900/60 p-2">
        <p className="text-[10px] text-slate-300">Objeto no equipado (opcional)</p>
        <select
          value={itemInstanceId}
          onChange={(e) => {
            setItemInstanceId(e.target.value);
            setQuantity(1);
          }}
          className="w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[10px] text-slate-100"
        >
          <option value="">— Ningún objeto —</option>
          {unequippedItems.map((inst) => {
            const def = SHARED_ITEM_REGISTRY.get(inst.definitionId);
            return (
              <option key={inst.instanceId} value={inst.instanceId}>
                {inst.customName ?? def?.name ?? inst.definitionId}
                {inst.quantity > 1 ? ` (×${inst.quantity})` : ""}
              </option>
            );
          })}
        </select>
        {selectedItem && selectedItem.quantity > 1 && (
          <label className="flex items-center justify-between text-[10px] text-slate-400">
            <span>Cantidad (máx. {selectedItem.quantity})</span>
            <input
              type="number"
              min={1}
              max={selectedItem.quantity}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Math.min(selectedItem.quantity, Number(e.target.value) || 1)))}
              className="w-16 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-center text-slate-100"
            />
          </label>
        )}
      </div>

      <button
        type="button"
        disabled={busy || (totalCopper === 0 && !itemInstanceId)}
        onClick={() => void handleSend()}
        className="dm-btn-press w-full rounded-lg bg-amber-500 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
      >
        {busy ? "Enviando..." : "Enviar recursos"}
      </button>
    </div>
  );
}
