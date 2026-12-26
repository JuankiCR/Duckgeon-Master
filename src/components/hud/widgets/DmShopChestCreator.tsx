"use client";

import { useState } from "react";
import { Plus, Store, Box } from "lucide-react";
import type { Chest, Shop } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { SHARED_ITEM_REGISTRY, useEconomyStore } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";

interface DmShopChestCreatorProps {
  onCreatedShop: (shopId: string) => void;
  onFeedback: (msg: string) => void;
}

export function DmShopChestCreator({
  onCreatedShop,
  onFeedback,
}: DmShopChestCreatorProps) {
  const [open, setOpen] = useState<"none" | "shop" | "chest">("none");
  const [busy, setBusy] = useState(false);

  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const upsertRemoteShop = useEconomyStore((s) => s.upsertRemoteShop);
  const upsertRemoteChest = useEconomyStore((s) => s.upsertRemoteChest);

  // Shop fields
  const [shopName, setShopName] = useState("");
  const [buyMult, setBuyMult] = useState(1);
  const [sellMult, setSellMult] = useState(0.5);
  const [shopItemId, setShopItemId] = useState("pocion_curacion");
  const [shopItemQty, setShopItemQty] = useState<string>("3");
  const [shopStock, setShopStock] = useState<Shop["stock"]>([
    { definitionId: "pocion_curacion", quantity: 3 },
  ]);

  // Chest fields
  const [chestTitle, setChestTitle] = useState("");
  const [chestLocked, setChestLocked] = useState(false);
  const [chestDc, setChestDc] = useState(14);
  const [po, setPo] = useState(40);
  const [pp, setPp] = useState(20);
  const [pc, setPc] = useState(0);
  const [chestItemId, setChestItemId] = useState("");
  const [chestItemQty, setChestItemQty] = useState(1);

  const catalog = SHARED_ITEM_REGISTRY.list();

  const addShopItem = () => {
    if (!shopItemId) return;
    const raw = shopItemQty.trim();
    const qty = raw === "" ? null : Math.max(1, Math.floor(Number(raw) || 1));
    setShopStock((prev) => {
      const rest = prev.filter((e) => e.definitionId !== shopItemId);
      return [...rest, { definitionId: shopItemId, quantity: qty }];
    });
  };

  const handleCreateShop = async () => {
    const clean = shopName.trim();
    if (!clean) {
      onFeedback("Escribe el nombre de la tienda.");
      return;
    }
    setBusy(true);
    const shop: Shop = {
      id: `shop-${Date.now().toString(36)}`,
      campaignId: activeCampaignId ?? "local-camp",
      name: clean,
      buyMultiplier: Math.max(0.1, Number(buyMult) || 1),
      sellMultiplier: Math.max(0, Math.min(1, Number(sellMult) || 0.5)),
      stock: shopStock,
    };
    try {
      if (activeCampaignId) {
        const res = await authFetch(`/api/campaigns/${activeCampaignId}/world`, {
          method: "POST",
          body: JSON.stringify({ type: "upsert_shop", shop }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || "No se pudo crear la tienda.");
        }
      }
      upsertRemoteShop(shop);
      onCreatedShop(shop.id);
      setShopName("");
      setOpen("none");
      onFeedback(`Tienda "${clean}" creada.`);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : "Error creando tienda.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateChest = async () => {
    const clean = chestTitle.trim();
    if (!clean) {
      onFeedback("Escribe el nombre del cofre.");
      return;
    }
    setBusy(true);
    const copper = Math.max(0, Math.round(po) * 100 + Math.round(pp) * 10 + Math.round(pc));
    const chest: Chest = {
      id: `chest-${Date.now().toString(36)}`,
      campaignId: activeCampaignId ?? "local-camp",
      sceneId: activeSceneId || "scene-1",
      title: clean,
      isLocked: chestLocked,
      lockDc: chestLocked ? Math.max(5, Math.min(30, Math.round(chestDc) || 12)) : undefined,
      isOpened: !chestLocked,
      copper,
      items: chestItemId
        ? [{ definitionId: chestItemId, quantity: Math.max(1, Math.round(chestItemQty) || 1) }]
        : [],
    };
    try {
      if (activeCampaignId) {
        const res = await authFetch(`/api/campaigns/${activeCampaignId}/world`, {
          method: "POST",
          body: JSON.stringify({ type: "upsert_chest", chest }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || "No se pudo crear el cofre.");
        }
      }
      upsertRemoteChest(chest);
      setChestTitle("");
      setChestItemId("");
      setOpen("none");
      onFeedback(`Cofre "${clean}" creado.`);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : "Error creando cofre.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5 border-b border-slate-800 pb-2">
      <div className="flex gap-1">
        <button
          type="button"
          onClick={() => setOpen((v) => (v === "shop" ? "none" : "shop"))}
          className={`inline-flex flex-1 items-center justify-center gap-1 rounded border px-1.5 py-1 text-[10px] font-medium ${open === "shop" ? "border-amber-400 bg-amber-500/20 text-amber-200" : "border-slate-700 bg-slate-900 text-slate-300"}`}
        >
          <Store className="h-3 w-3" /> + Tienda
        </button>
        <button
          type="button"
          onClick={() => setOpen((v) => (v === "chest" ? "none" : "chest"))}
          className={`inline-flex flex-1 items-center justify-center gap-1 rounded border px-1.5 py-1 text-[10px] font-medium ${open === "chest" ? "border-emerald-400 bg-emerald-500/20 text-emerald-200" : "border-slate-700 bg-slate-900 text-slate-300"}`}
        >
          <Box className="h-3 w-3" /> + Cofre
        </button>
      </div>

      {open === "shop" && (
        <div className="space-y-1.5 rounded border border-amber-500/30 bg-slate-950/80 p-2 text-[10px]">
          <input value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="Nombre (ej. El Ancla Rota)" className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100" />
          <div className="grid grid-cols-2 gap-1">
            <label className="text-slate-400">Compra x<input type="number" step="0.1" min="0.1" value={buyMult} onChange={(e) => setBuyMult(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-100" /></label>
            <label className="text-slate-400">Venta x<input type="number" step="0.1" min="0" max="1" value={sellMult} onChange={(e) => setSellMult(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-100" /></label>
          </div>
          <div className="flex gap-1">
            <select value={shopItemId} onChange={(e) => setShopItemId(e.target.value)} className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100">
              {catalog.map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
            </select>
            <input value={shopItemQty} onChange={(e) => setShopItemQty(e.target.value)} placeholder="∞" className="w-10 rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-center text-slate-100" title="Stock (vacío = ∞)" />
            <button type="button" onClick={addShopItem} className="rounded border border-amber-500/40 px-1.5 text-amber-200"><Plus className="h-3 w-3" /></button>
          </div>
          <div className="flex flex-wrap gap-1">
            {shopStock.map((s) => (
              <button key={s.definitionId} type="button" onClick={() => setShopStock((prev) => prev.filter((x) => x.definitionId !== s.definitionId))} className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-rose-900/50">
                {SHARED_ITEM_REGISTRY.get(s.definitionId)?.name ?? s.definitionId} ({s.quantity === null ? "∞" : s.quantity}) ×
              </button>
            ))}
          </div>
          <button type="button" disabled={busy} onClick={() => void handleCreateShop()} className="w-full rounded bg-amber-500 py-1 font-semibold text-slate-950 disabled:opacity-50">Crear tienda</button>
        </div>
      )}

      {open === "chest" && (
        <div className="space-y-1.5 rounded border border-emerald-500/30 bg-slate-950/80 p-2 text-[10px]">
          <input value={chestTitle} onChange={(e) => setChestTitle(e.target.value)} placeholder="Nombre del cofre" className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100" />
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1 text-slate-300"><input type="checkbox" checked={chestLocked} onChange={(e) => setChestLocked(e.target.checked)} /> Cerrado</label>
            {chestLocked && <label className="flex items-center gap-1 text-slate-400">CD <input type="number" min={5} max={30} value={chestDc} onChange={(e) => setChestDc(Number(e.target.value))} className="w-12 rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100" /></label>}
          </div>
          <div className="grid grid-cols-3 gap-1">
            <label className="text-slate-400">po<input type="number" min={0} value={po} onChange={(e) => setPo(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100" /></label>
            <label className="text-slate-400">pp<input type="number" min={0} value={pp} onChange={(e) => setPp(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100" /></label>
            <label className="text-slate-400">pc<input type="number" min={0} value={pc} onChange={(e) => setPc(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100" /></label>
          </div>
          <div className="flex gap-1">
            <select value={chestItemId} onChange={(e) => setChestItemId(e.target.value)} className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100">
              <option value="">Sin objeto</option>
              {catalog.map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
            </select>
            <input type="number" min={1} value={chestItemQty} onChange={(e) => setChestItemQty(Number(e.target.value))} className="w-12 rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-center text-slate-100" />
          </div>
          <button type="button" disabled={busy} onClick={() => void handleCreateChest()} className="w-full rounded bg-emerald-500 py-1 font-semibold text-slate-950 disabled:opacity-50">Crear cofre</button>
        </div>
      )}
    </div>
  );
}
