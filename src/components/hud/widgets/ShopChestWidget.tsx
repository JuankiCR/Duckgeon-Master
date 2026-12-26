"use client";

import { useState } from "react";
import {
  calculateShopBuyPrice,
  calculateShopSellPrice,
  formatCopperDisplay,
  rollD20,
  walletToCopper,
  type CharacterSheet,
  type Chest,
  type LedgerEntry,
  type Shop,
} from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { SHARED_ITEM_REGISTRY, useEconomyStore } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { DmShopChestCreator } from "./DmShopChestCreator";

export function ShopChestWidget() {
  const [tab, setTab] = useState<"shop" | "chests" | "ledger">("shop");
  const [selectedShopId, setSelectedShopId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const sheets = useEconomyStore((s) => s.sheets);
  const shops = useEconomyStore((s) => s.shops);
  const chests = useEconomyStore((s) => s.chests);
  const ledger = useEconomyStore((s) => s.ledger);
  const buyFromShop = useEconomyStore((s) => s.buyFromShop);
  const sellToShop = useEconomyStore((s) => s.sellToShop);
  const tryUnlockChest = useEconomyStore((s) => s.tryUnlockChest);
  const lootChest = useEconomyStore((s) => s.lootChest);
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);
  const upsertRemoteShop = useEconomyStore((s) => s.upsertRemoteShop);
  const upsertRemoteChest = useEconomyStore((s) => s.upsertRemoteChest);
  const appendLedgerEntry = useEconomyStore((s) => s.appendLedgerEntry);

  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);
  const addMessage = useSessionHudStore((s) => s.addMessage);

  const activeSheet =
    sheets.find((s) => s.id === selectedTokenId || `tok-${s.id}`.slice(0, 36) === selectedTokenId) ??
    sheets[0] ??
    null;
  const activeShop = shops.find((s) => s.id === selectedShopId) ?? shops[0] ?? null;

  const report = (message: string) => {
    setFeedback(message);
    addMessage({
      sender: activeSheet?.name ?? "Sistema",
      channel: "general",
      rawText: message,
    });
  };

  const handleShopTrade = async (
    mode: "buy" | "sell",
    target: { definitionId?: string; instanceId?: string }
  ) => {
    if (!activeSheet || !activeShop) return;
    if (!activeCampaignId) {
      const res =
        mode === "buy"
          ? buyFromShop(activeSheet.id, activeShop.id, target.definitionId ?? "", 1)
          : sellToShop(activeSheet.id, activeShop.id, target.instanceId ?? "", 1);
      report(res.message);
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch("/api/economy/shop-trade", {
        method: "POST",
        body: JSON.stringify({
          mode,
          sheet: activeSheet,
          shop: activeShop,
          definitionId: target.definitionId,
          instanceId: target.instanceId,
          quantity: 1,
          persistToAppwrite: true,
          characterRowId: activeSheet.id,
          shopRowId: activeShop.id,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        sheet?: CharacterSheet;
        shop?: Shop;
        ledgerEntry?: LedgerEntry;
      };
      if (!res.ok || !json.ok) {
        report(json.error || "No se pudo completar la transacción.");
        return;
      }
      if (json.sheet) upsertCharacterSheet(json.sheet);
      if (json.shop) upsertRemoteShop(json.shop);
      if (json.ledgerEntry) appendLedgerEntry(json.ledgerEntry);
      report(json.ledgerEntry?.summary || (mode === "buy" ? "Compra realizada." : "Venta realizada."));
    } catch (err) {
      report(err instanceof Error ? err.message : "Error de red en tienda.");
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockChest = async (chest: Chest) => {
    const r = rollD20({ modifier: 4 });
    if (!activeCampaignId) {
      report(tryUnlockChest(chest.id, r.total).message);
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch("/api/economy/chest-loot", {
        method: "POST",
        body: JSON.stringify({
          action: "unlock",
          rollTotal: r.total,
          chest,
          persistToAppwrite: true,
          chestRowId: chest.id,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; error?: string; chest?: Chest };
      if (json.chest) upsertRemoteChest(json.chest);
      report(json.message || json.error || `Tirada ${r.total}.`);
    } catch (err) {
      report(err instanceof Error ? err.message : "Error intentando abrir el cofre.");
    } finally {
      setBusy(false);
    }
  };

  const handleLootChest = async (chest: Chest) => {
    if (!activeSheet) return;
    if (!activeCampaignId) {
      report(lootChest(activeSheet.id, chest.id).message);
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch("/api/economy/chest-loot", {
        method: "POST",
        body: JSON.stringify({
          action: "loot",
          sheet: activeSheet,
          chest,
          persistToAppwrite: true,
          characterRowId: activeSheet.id,
          chestRowId: chest.id,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        sheet?: CharacterSheet;
        chest?: Chest;
        ledgerEntry?: LedgerEntry;
      };
      if (!res.ok || !json.ok) {
        report(json.error || "No se pudo saquear el cofre.");
        return;
      }
      if (json.sheet) upsertCharacterSheet(json.sheet);
      if (json.chest) upsertRemoteChest(json.chest);
      if (json.ledgerEntry) appendLedgerEntry(json.ledgerEntry);
      report(json.ledgerEntry?.summary || `Botín recogido de ${chest.title}.`);
    } catch (err) {
      report(err instanceof Error ? err.message : "Error saqueando cofre.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-2 p-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-white">{activeSheet?.name ?? "Sin PJ"}</p>
          <p className="text-[10px] text-amber-300">
            {activeSheet ? formatCopperDisplay(walletToCopper(activeSheet.wallet)) : "—"}
          </p>
        </div>
        <div className="flex gap-1">
          {(
            [
              ["shop", "Tienda"],
              ["chests", "Cofres"],
              ["ledger", "Libro"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${tab === id ? "bg-amber-500/25 text-amber-200" : "text-slate-400 hover:bg-slate-800"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {isDmMode && (
        <DmShopChestCreator
          onCreatedShop={(id) => {
            setSelectedShopId(id);
            setTab("shop");
          }}
          onFeedback={setFeedback}
        />
      )}

      {feedback && (
        <div className="rounded border border-slate-700 bg-slate-900/90 px-2 py-1 text-[10px] text-slate-200">
          {feedback}
        </div>
      )}

      {tab === "shop" && (
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {!activeShop ? (
            <p className="text-[11px] text-slate-400">Aún no hay tiendas en esta campaña.</p>
          ) : (
            <>
              {shops.length > 1 ? (
                <select
                  value={activeShop.id}
                  onChange={(e) => setSelectedShopId(e.target.value)}
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] text-slate-200"
                >
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              ) : (
                <p className="text-[10px] font-medium text-slate-400">{activeShop.name}</p>
              )}

              {activeShop.stock.map((entry) => {
                const def = SHARED_ITEM_REGISTRY.get(entry.definitionId);
                if (!def) return null;
                const buyPrice = calculateShopBuyPrice(
                  entry.customCostCopper ?? def.baseCostCopper,
                  activeShop.buyMultiplier
                );
                const soldOut = entry.quantity !== null && entry.quantity <= 0;
                return (
                  <div key={entry.definitionId} className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/75 px-2 py-1.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-100">{def.name}</p>
                      <p className="text-[10px] text-slate-400">
                        {formatCopperDisplay(buyPrice)} · Stock: {entry.quantity === null ? "∞" : entry.quantity}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={soldOut || busy || !activeSheet}
                      onClick={() => void handleShopTrade("buy", { definitionId: entry.definitionId })}
                      className="shrink-0 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-200 disabled:opacity-35"
                    >
                      Comprar
                    </button>
                  </div>
                );
              })}

              {activeSheet && (
                <div className="border-t border-slate-800 pt-2">
                  <p className="mb-1 text-[10px] font-medium text-slate-400">
                    Vender de tu mochila ({Math.round(activeShop.sellMultiplier * 100)}%)
                  </p>
                  {activeSheet.inventory.slice(0, 6).map((inst) => {
                    const def = SHARED_ITEM_REGISTRY.get(inst.definitionId);
                    if (!def || def.category === "quest") return null;
                    const sellPay = calculateShopSellPrice(def.baseCostCopper, activeShop.sellMultiplier);
                    return (
                      <div key={inst.instanceId} className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-slate-300">{def.name} ×{inst.quantity}</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleShopTrade("sell", { instanceId: inst.instanceId })}
                          className="shrink-0 rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-emerald-300 hover:border-emerald-500/40 disabled:opacity-40"
                        >
                          +{formatCopperDisplay(sellPay)}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === "chests" && (
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {chests.length === 0 && <p className="text-[11px] text-slate-400">No hay cofres registrados.</p>}
          {chests.map((chest) => {
            const empty = chest.copper === 0 && chest.items.length === 0;
            return (
              <div key={chest.id} className="space-y-1.5 rounded border border-slate-800 bg-slate-900/75 p-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{chest.title}</span>
                  <span className={`rounded px-1.5 py-0.5 text-[9px] uppercase ${chest.isLocked ? "bg-rose-500/20 text-rose-200" : empty ? "bg-slate-800 text-slate-400" : "bg-emerald-500/20 text-emerald-200"}`}>
                    {chest.isLocked ? `Cerrado CD ${chest.lockDc ?? 10}` : empty ? "Vacío" : "Abierto"}
                  </span>
                </div>
                {!empty && (
                  <p className="text-[10px] text-slate-300">
                    {chest.copper > 0 ? formatCopperDisplay(chest.copper) : ""}
                    {chest.items.length > 0 && ` · ${chest.items.map((i) => `${i.quantity}x ${SHARED_ITEM_REGISTRY.get(i.definitionId)?.name ?? i.definitionId}`).join(", ")}`}
                  </p>
                )}
                <div className="flex gap-1.5">
                  {chest.isLocked ? (
                    <button type="button" disabled={busy} onClick={() => void handleUnlockChest(chest)} className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-200 disabled:opacity-40">
                      Forzar (1d20+4)
                    </button>
                  ) : (
                    !empty && (
                      <button type="button" disabled={busy || !activeSheet} onClick={() => void handleLootChest(chest)} className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-200 disabled:opacity-40">
                        Saquear todo
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "ledger" && (
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1 text-[10px]">
          {ledger.length === 0 && <p className="text-slate-400">Aún no hay transacciones registradas.</p>}
          {ledger.map((entry) => (
            <div key={entry.id} className="rounded border border-slate-800 bg-slate-900/70 px-2 py-1 text-slate-300">
              <span className={entry.copperDelta >= 0 ? "text-emerald-300" : "text-rose-300"}>
                {entry.copperDelta >= 0 ? "+" : ""}{formatCopperDisplay(Math.abs(entry.copperDelta))}
              </span>{" "}— {entry.summary}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
