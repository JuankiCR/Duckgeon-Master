"use client";

import { useState } from "react";
import { Coins, Plus, X } from "lucide-react";
import { SHARED_ITEM_REGISTRY } from "@/store/economyStore";
import type { TokenRewardConfig } from "@/store/mapStore";

interface TokenRewardEditorProps {
  value: TokenRewardConfig;
  onChange: (next: TokenRewardConfig) => void;
  title?: string;
}

export function TokenRewardEditor({
  value,
  onChange,
  title = "Recompensa al derrotar (opcional)",
}: TokenRewardEditorProps) {
  const [pickItemId, setPickItemId] = useState("pocion_curacion");
  const catalogItems = SHARED_ITEM_REGISTRY.list();

  const po = Math.floor(value.lootCopper / 100);
  const pp = Math.floor((value.lootCopper % 100) / 10);
  const pc = value.lootCopper % 10;

  const setCoins = (nextPo: number, nextPp: number, nextPc: number) => {
    const safePo = Math.max(0, Math.floor(nextPo || 0));
    const safePp = Math.max(0, Math.floor(nextPp || 0));
    const safePc = Math.max(0, Math.floor(nextPc || 0));
    onChange({
      ...value,
      lootCopper: safePo * 100 + safePp * 10 + safePc,
    });
  };

  const addItem = () => {
    if (!pickItemId) return;
    onChange({
      ...value,
      lootItemIds: [...value.lootItemIds, pickItemId],
    });
  };

  const removeItemAt = (index: number) => {
    onChange({
      ...value,
      lootItemIds: value.lootItemIds.filter((_, idx) => idx !== index),
    });
  };

  return (
    <div className="space-y-1.5 rounded border border-amber-500/30 bg-amber-950/15 p-1.5">
      <p className="flex items-center gap-1 text-[9px] font-semibold text-amber-300 uppercase">
        <Coins className="h-3 w-3" /> {title}
      </p>
      <div className="grid grid-cols-4 gap-1">
        <label className="text-[9px] text-slate-400">
          XP
          <input
            type="number"
            min={0}
            value={value.xpReward}
            onChange={(e) =>
              onChange({ ...value, xpReward: Math.max(0, Math.floor(Number(e.target.value) || 0)) })
            }
            className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-[10px] text-amber-200"
          />
        </label>
        <label className="text-[9px] text-slate-400">
          po
          <input
            type="number"
            min={0}
            value={po}
            onChange={(e) => setCoins(Number(e.target.value), pp, pc)}
            className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-[10px] text-slate-100"
          />
        </label>
        <label className="text-[9px] text-slate-400">
          pp
          <input
            type="number"
            min={0}
            value={pp}
            onChange={(e) => setCoins(po, Number(e.target.value), pc)}
            className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-[10px] text-slate-100"
          />
        </label>
        <label className="text-[9px] text-slate-400">
          pc
          <input
            type="number"
            min={0}
            value={pc}
            onChange={(e) => setCoins(po, pp, Number(e.target.value))}
            className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-[10px] text-slate-100"
          />
        </label>
      </div>
      <div className="flex items-center gap-1">
        <select
          value={pickItemId}
          onChange={(e) => setPickItemId(e.target.value)}
          className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-[10px] text-slate-200"
        >
          {catalogItems.map((it) => (
            <option key={it.id} value={it.id}>
              {it.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={addItem}
          className="inline-flex items-center gap-0.5 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-medium text-amber-200 hover:bg-amber-500/25"
        >
          <Plus className="h-2.5 w-2.5" /> Botín
        </button>
      </div>
      {value.lootItemIds.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {value.lootItemIds.map((id, idx) => {
            const name = SHARED_ITEM_REGISTRY.get(id)?.name ?? id;
            return (
              <span
                key={`${id}-${idx}`}
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[9px] text-slate-200"
              >
                {name}
                <button
                  type="button"
                  onClick={() => removeItemAt(idx)}
                  className="text-slate-400 hover:text-rose-300"
                  title="Quitar objeto"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
