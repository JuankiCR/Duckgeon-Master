"use client";

import { useState } from "react";
import {
  calculateShopBuyPrice,
  calculateShopSellPrice,
  formatCopperDisplay,
  rollD20,
  walletToCopper,
} from "@engine";
import { SHARED_ITEM_REGISTRY, useEconomyStore } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";
import { useSessionHudStore } from "@/store/sessionHudStore";

export function ShopChestWidget() {
  const [tab, setTab] = useState<"shop" | "chests" | "ledger">("shop");
  const [feedback, setFeedback] = useState<string | null>(null);

  const sheets = useEconomyStore((s) => s.sheets);
  const shops = useEconomyStore((s) => s.shops);
  const chests = useEconomyStore((s) => s.chests);
  const ledger = useEconomyStore((s) => s.ledger);
  const buyFromShop = useEconomyStore((s) => s.buyFromShop);
  const sellToShop = useEconomyStore((s) => s.sellToShop);
  const tryUnlockChest = useEconomyStore((s) => s.tryUnlockChest);
  const lootChest = useEconomyStore((s) => s.lootChest);

  const selectedTokenId = useMapStore((s) => s.selectedTokenId);
  const addMessage = useSessionHudStore((s) => s.addMessage);

  const activeSheet =
    sheets.find((s) => s.id === selectedTokenId) ?? sheets[0] ?? null;
  const activeShop = shops[0];

  if (!activeSheet || !activeShop) {
    return (
      <div className="p-3 text-xs text-slate-400">
        No hay tienda ni personaje activo.
      </div>
    );
  }

  const report = (res: { ok: boolean; message: string }) => {
    setFeedback(res.message);
    addMessage({
      sender: activeSheet.name,
      channel: "general",
      rawText: res.message,
    });
  };

  return (
    <div className="flex h-full flex-col gap-2 p-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-white">{activeSheet.name}</p>
          <p className="text-[10px] text-amber-300">
            {formatCopperDisplay(walletToCopper(activeSheet.wallet))}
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
              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                tab === id
                  ? "bg-amber-500/25 text-amber-200"
                  : "text-slate-400 hover:bg-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="rounded border border-slate-700 bg-slate-900/90 px-2 py-1 text-[10px] text-slate-200">
          {feedback}
        </div>
      )}

      {tab === "shop" && (
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          <p className="text-[10px] font-medium text-slate-400">
            {activeShop.name}
          </p>
          {activeShop.stock.map((entry) => {
            const def = SHARED_ITEM_REGISTRY.get(entry.definitionId);
            if (!def) return null;
            const buyPrice = calculateShopBuyPrice(
              entry.customCostCopper ?? def.baseCostCopper,
              activeShop.buyMultiplier
            );
            const soldOut = entry.quantity !== null && entry.quantity <= 0;
            return (
              <div
                key={entry.definitionId}
                className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/75 px-2 py-1.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-100">
                    {def.name}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {formatCopperDisplay(buyPrice)} · Stock:{" "}
                    {entry.quantity === null ? "∞" : entry.quantity}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={soldOut}
                  onClick={() =>
                    report(buyFromShop(activeSheet.id, activeShop.id, entry.definitionId, 1))
                  }
                  className="shrink-0 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-200 disabled:opacity-35"
                >
                  Comprar
                </button>
              </div>
            );
          })}

          <div className="border-t border-slate-800 pt-2">
            <p className="mb-1 text-[10px] font-medium text-slate-400">
              Vender de tu mochila (50%)
            </p>
            {activeSheet.inventory.slice(0, 6).map((inst) => {
              const def = SHARED_ITEM_REGISTRY.get(inst.definitionId);
              if (!def || def.category === "quest") return null;
              const sellPay = calculateShopSellPrice(
                def.baseCostCopper,
                activeShop.sellMultiplier
              );
              return (
                <div
                  key={inst.instanceId}
                  className="mb-1 flex items-center justify-between gap-2 text-[11px]"
                >
                  <span className="truncate text-slate-300">
                    {def.name} ×{inst.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      report(sellToShop(activeSheet.id, activeShop.id, inst.instanceId, 1))
                    }
                    className="shrink-0 rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-emerald-300 hover:border-emerald-500/40"
                  >
                    +{formatCopperDisplay(sellPay)}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "chests" && (
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {chests.map((chest) => {
            const empty = chest.copper === 0 && chest.items.length === 0;
            return (
              <div
                key={chest.id}
                className="space-y-1.5 rounded border border-slate-800 bg-slate-900/75 p-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{chest.title}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] uppercase ${
                      chest.isLocked
                        ? "bg-rose-500/20 text-rose-200"
                        : empty
                          ? "bg-slate-800 text-slate-400"
                          : "bg-emerald-500/20 text-emerald-200"
                    }`}
                  >
                    {chest.isLocked
                      ? `Cerrado CD ${chest.lockDc ?? 10}`
                      : empty
                        ? "Vacío"
                        : "Abierto"}
                  </span>
                </div>
                {!empty && (
                  <p className="text-[10px] text-slate-300">
                    {chest.copper > 0 ? formatCopperDisplay(chest.copper) : ""}
                    {chest.items.length > 0 &&
                      ` · ${chest.items
                        .map((i) => {
                          const d = SHARED_ITEM_REGISTRY.get(i.definitionId);
                          return `${i.quantity}x ${d?.name ?? i.definitionId}`;
                        })
                        .join(", ")}`}
                  </p>
                )}
                <div className="flex gap-1.5">
                  {chest.isLocked ? (
                    <button
                      type="button"
                      onClick={() => {
                        const r = rollD20({ modifier: 4 });
                        report(tryUnlockChest(chest.id, r.total));
                      }}
                      className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-200"
                    >
                      Forzar (1d20+4)
                    </button>
                  ) : (
                    !empty && (
                      <button
                        type="button"
                        onClick={() => report(lootChest(activeSheet.id, chest.id))}
                        className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-200"
                      >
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
          {ledger.length === 0 && (
            <p className="text-slate-400">Aún no hay transacciones registradas.</p>
          )}
          {ledger.map((entry) => (
            <div
              key={entry.id}
              className="rounded border border-slate-800 bg-slate-900/70 px-2 py-1 text-slate-300"
            >
              <span
                className={
                  entry.copperDelta >= 0 ? "text-emerald-300" : "text-rose-300"
                }
              >
                {entry.copperDelta >= 0 ? "+" : ""}
                {formatCopperDisplay(Math.abs(entry.copperDelta))}
              </span>{" "}
              — {entry.summary}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
