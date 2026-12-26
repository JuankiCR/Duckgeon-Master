import { z } from "zod";
import type { CharacterSheet } from "../character/sheet";
import type { ItemRegistry } from "../items/catalog";
import type { ItemInstance } from "../items/types";
import {
  addCopperToWallet,
  calculateShopBuyPrice,
  calculateShopSellPrice,
  deductCopperFromWallet,
  formatCopperDisplay,
} from "./currency";

export const ShopStockEntrySchema = z.object({
  definitionId: z.string().min(1),
  /** null = stock infinito */
  quantity: z.number().int().min(0).nullable(),
  customCostCopper: z.number().int().min(0).optional(),
});
export type ShopStockEntry = z.infer<typeof ShopStockEntrySchema>;

export const ShopSchema = z.object({
  id: z.string().min(1),
  campaignId: z.string().min(1),
  name: z.string().min(1),
  buyMultiplier: z.number().min(0).default(1),
  sellMultiplier: z.number().min(0).default(0.5),
  stock: z.array(ShopStockEntrySchema).default([]),
});
export type Shop = z.infer<typeof ShopSchema>;

export const ChestItemEntrySchema = z.object({
  definitionId: z.string().min(1),
  quantity: z.number().int().min(1),
});
export type ChestItemEntry = z.infer<typeof ChestItemEntrySchema>;

export const ChestSchema = z.object({
  id: z.string().min(1),
  campaignId: z.string().min(1),
  sceneId: z.string().min(1),
  title: z.string().min(1),
  isLocked: z.boolean().default(false),
  lockDc: z.number().int().min(1).optional(),
  isOpened: z.boolean().default(false),
  copper: z.number().int().min(0).default(0),
  items: z.array(ChestItemEntrySchema).default([]),
});
export type Chest = z.infer<typeof ChestSchema>;

export const LedgerEntrySchema = z.object({
  id: z.string().min(1),
  campaignId: z.string().min(1),
  actorId: z.string().min(1),
  txType: z.enum(["shop_buy", "shop_sell", "chest_loot", "reward", "manual"]),
  copperDelta: z.number().int(),
  summary: z.string().min(1),
  createdAt: z.string().min(1),
});
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>;

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function addItemToInventory(
  inventory: readonly ItemInstance[],
  definitionId: string,
  quantity: number,
  itemRegistry: ItemRegistry
): ItemInstance[] {
  const def = itemRegistry.get(definitionId);
  if (def?.stackable) {
    const existing = inventory.find((i) => i.definitionId === definitionId);
    if (existing) {
      return inventory.map((i) =>
        i.instanceId === existing.instanceId
          ? { ...i, quantity: i.quantity + quantity }
          : i
      );
    }
  }
  return [
    ...inventory,
    {
      instanceId: makeId("inst"),
      definitionId,
      quantity,
      attuned: false,
      chargesRemaining: def?.maxCharges,
    },
  ];
}

export type ShopTradeResult =
  | {
      ok: true;
      sheet: CharacterSheet;
      shop: Shop;
      ledgerEntry: LedgerEntry;
      totalCopper: number;
    }
  | { ok: false; error: string };

export function executeShopPurchase(params: {
  sheet: CharacterSheet;
  shop: Shop;
  definitionId: string;
  quantity: number;
  itemRegistry: ItemRegistry;
}): ShopTradeResult {
  const { sheet, shop, definitionId, itemRegistry } = params;
  const qty = Math.max(1, Math.floor(params.quantity));

  if (sheet.sheetLocked || sheet.mortalityState === "permadead") {
    return { ok: false, error: "Ficha bloqueada por muerte permanente." };
  }

  const stockEntry = shop.stock.find((s) => s.definitionId === definitionId);
  if (!stockEntry) {
    return { ok: false, error: "La tienda no vende este objeto." };
  }
  if (stockEntry.quantity !== null && stockEntry.quantity < qty) {
    return { ok: false, error: "Stock insuficiente en la tienda." };
  }

  const def = itemRegistry.get(definitionId);
  if (!def) {
    return { ok: false, error: "Definición de objeto no encontrada." };
  }

  const unitCost = calculateShopBuyPrice(
    stockEntry.customCostCopper ?? def.baseCostCopper,
    shop.buyMultiplier
  );
  const totalCopper = unitCost * qty;
  const debit = deductCopperFromWallet(sheet.wallet, totalCopper);
  if (!debit.ok) {
    return {
      ok: false,
      error: `Fondos insuficientes (faltan ${formatCopperDisplay(debit.missingCopper)}).`,
    };
  }

  const nextStock = shop.stock.map((s) =>
    s.definitionId === definitionId && s.quantity !== null
      ? { ...s, quantity: s.quantity - qty }
      : s
  );

  const ledgerEntry: LedgerEntry = {
    id: makeId("led"),
    campaignId: shop.campaignId,
    actorId: sheet.id,
    txType: "shop_buy",
    copperDelta: -totalCopper,
    summary: `${sheet.name} compró ${qty}x ${def.name} por ${formatCopperDisplay(totalCopper)}.`,
    createdAt: new Date().toISOString(),
  };

  return {
    ok: true,
    sheet: {
      ...sheet,
      wallet: debit.wallet,
      inventory: addItemToInventory(
        sheet.inventory,
        definitionId,
        qty,
        itemRegistry
      ),
    },
    shop: { ...shop, stock: nextStock },
    ledgerEntry,
    totalCopper,
  };
}

export function executeShopSale(params: {
  sheet: CharacterSheet;
  shop: Shop;
  instanceId: string;
  quantity: number;
  itemRegistry: ItemRegistry;
}): ShopTradeResult {
  const { sheet, shop, instanceId, itemRegistry } = params;
  const qty = Math.max(1, Math.floor(params.quantity));

  if (sheet.sheetLocked || sheet.mortalityState === "permadead") {
    return { ok: false, error: "Ficha bloqueada por muerte permanente." };
  }

  const inst = sheet.inventory.find((i) => i.instanceId === instanceId);
  if (!inst || inst.quantity < qty) {
    return { ok: false, error: "No posees la cantidad indicada." };
  }

  const def = itemRegistry.get(inst.definitionId);
  if (!def) return { ok: false, error: "Definición de objeto no encontrada." };

  const unitPay = calculateShopSellPrice(
    def.baseCostCopper,
    shop.sellMultiplier
  );
  const totalCopper = unitPay * qty;

  const nextInventory =
    inst.quantity === qty
      ? sheet.inventory.filter((i) => i.instanceId !== instanceId)
      : sheet.inventory.map((i) =>
          i.instanceId === instanceId ? { ...i, quantity: i.quantity - qty } : i
        );

  const existingStock = shop.stock.find(
    (s) => s.definitionId === inst.definitionId
  );
  const nextStock = existingStock
    ? shop.stock.map((s) =>
        s.definitionId === inst.definitionId && s.quantity !== null
          ? { ...s, quantity: s.quantity + qty }
          : s
      )
    : [...shop.stock, { definitionId: inst.definitionId, quantity: qty }];

  const ledgerEntry: LedgerEntry = {
    id: makeId("led"),
    campaignId: shop.campaignId,
    actorId: sheet.id,
    txType: "shop_sell",
    copperDelta: totalCopper,
    summary: `${sheet.name} vendió ${qty}x ${def.name} por ${formatCopperDisplay(totalCopper)}.`,
    createdAt: new Date().toISOString(),
  };

  return {
    ok: true,
    sheet: {
      ...sheet,
      wallet: addCopperToWallet(sheet.wallet, totalCopper),
      inventory: nextInventory,
    },
    shop: { ...shop, stock: nextStock },
    ledgerEntry,
    totalCopper,
  };
}

export function unlockChest(params: {
  chest: Chest;
  rollTotal: number;
}): { ok: boolean; chest: Chest; message: string } {
  const { chest, rollTotal } = params;
  if (!chest.isLocked) {
    return { ok: true, chest, message: `${chest.title} ya está desbloqueado.` };
  }
  const dc = chest.lockDc ?? 10;
  if (rollTotal >= dc) {
    return {
      ok: true,
      chest: { ...chest, isLocked: false },
      message: `Cerradura forzada (${rollTotal} vs CD ${dc}).`,
    };
  }
  return {
    ok: false,
    chest,
    message: `No lograste abrir ${chest.title} (${rollTotal} vs CD ${dc}).`,
  };
}

export type ChestLootResult =
  | {
      ok: true;
      sheet: CharacterSheet;
      chest: Chest;
      ledgerEntry: LedgerEntry;
    }
  | { ok: false; error: string };

/**
 * Saqueo atómico puro (soporta saqueo parcial o total y evita duplicación).
 */
export function executeChestLoot(params: {
  sheet: CharacterSheet;
  chest: Chest;
  itemRegistry: ItemRegistry;
  takeCopper?: number;
  takeItems?: readonly ChestItemEntry[];
}): ChestLootResult {
  const { sheet, chest, itemRegistry } = params;

  if (sheet.sheetLocked || sheet.mortalityState === "permadead") {
    return { ok: false, error: "Ficha bloqueada por muerte permanente." };
  }
  if (chest.isLocked) {
    return { ok: false, error: `${chest.title} está cerrado con llave.` };
  }

  const requestedCopper =
    params.takeCopper === undefined
      ? chest.copper
      : Math.max(0, Math.floor(params.takeCopper));

  if (requestedCopper > chest.copper) {
    return { ok: false, error: "No hay suficientes monedas en el cofre." };
  }

  const requestedItems =
    params.takeItems === undefined ? chest.items : params.takeItems;

  if (requestedCopper === 0 && requestedItems.length === 0) {
    return { ok: false, error: "El cofre no tiene botín para reclamar." };
  }

  const nextChestItems = chest.items.map((i) => ({ ...i }));
  let nextInventory = [...sheet.inventory];
  const lootLabels: string[] = [];

  for (const req of requestedItems) {
    const idx = nextChestItems.findIndex(
      (i) => i.definitionId === req.definitionId
    );
    if (idx === -1 || nextChestItems[idx]!.quantity < req.quantity) {
      return {
        ok: false,
        error: `El objeto "${req.definitionId}" no está disponible en esa cantidad.`,
      };
    }
    const def = itemRegistry.get(req.definitionId);
    lootLabels.push(`${req.quantity}x ${def?.name ?? req.definitionId}`);
    nextChestItems[idx]!.quantity -= req.quantity;
    nextInventory = addItemToInventory(
      nextInventory,
      req.definitionId,
      req.quantity,
      itemRegistry
    );
  }

  const cleanedChestItems = nextChestItems.filter((i) => i.quantity > 0);
  const remainingCopper = chest.copper - requestedCopper;
  const isNowEmpty = remainingCopper === 0 && cleanedChestItems.length === 0;

  if (requestedCopper > 0) {
    lootLabels.unshift(formatCopperDisplay(requestedCopper));
  }

  const ledgerEntry: LedgerEntry = {
    id: makeId("led"),
    campaignId: chest.campaignId,
    actorId: sheet.id,
    txType: "chest_loot",
    copperDelta: requestedCopper,
    summary: `${sheet.name} saqueó de ${chest.title}: ${lootLabels.join(", ")}.`,
    createdAt: new Date().toISOString(),
  };

  return {
    ok: true,
    sheet: {
      ...sheet,
      wallet: addCopperToWallet(sheet.wallet, requestedCopper),
      inventory: nextInventory,
    },
    chest: {
      ...chest,
      copper: remainingCopper,
      items: cleanedChestItems,
      isOpened: chest.isOpened || isNowEmpty || true,
    },
    ledgerEntry,
  };
}

export type TransferResourcesResult =
  | {
      ok: true;
      fromSheet: CharacterSheet;
      toSheet: CharacterSheet;
      copperTransferred: number;
      itemLabel?: string;
      summary: string;
    }
  | { ok: false; error: string };

/**
 * Transferencia atómica pura de monedas y/o un objeto no equipado entre dos PJs.
 */
export function transferBetweenCharacters(params: {
  fromSheet: CharacterSheet;
  toSheet: CharacterSheet;
  copper?: number;
  itemInstanceId?: string;
  quantity?: number;
  itemRegistry: ItemRegistry;
}): TransferResourcesResult {
  const { fromSheet, toSheet, itemRegistry } = params;

  if (fromSheet.id === toSheet.id) {
    return { ok: false, error: "No puedes transferir recursos al mismo personaje." };
  }
  if (fromSheet.sheetLocked || fromSheet.mortalityState === "permadead") {
    return { ok: false, error: "La ficha de origen está bloqueada." };
  }
  if (toSheet.sheetLocked || toSheet.mortalityState === "permadead") {
    return { ok: false, error: "La ficha de destino está bloqueada." };
  }

  const copper = Math.max(0, Math.floor(params.copper ?? 0));
  const itemInstanceId = params.itemInstanceId?.trim() || undefined;

  if (copper === 0 && !itemInstanceId) {
    return { ok: false, error: "Indica monedas o un objeto para enviar." };
  }

  let nextFromWallet = fromSheet.wallet;
  let nextToWallet = toSheet.wallet;
  const parts: string[] = [];

  if (copper > 0) {
    const debit = deductCopperFromWallet(fromSheet.wallet, copper);
    if (!debit.ok) {
      return {
        ok: false,
        error: `Fondos insuficientes (faltan ${formatCopperDisplay(debit.missingCopper)}).`,
      };
    }
    nextFromWallet = debit.wallet;
    nextToWallet = addCopperToWallet(toSheet.wallet, copper);
    parts.push(formatCopperDisplay(copper));
  }

  let nextFromInventory = [...fromSheet.inventory];
  let nextToInventory = [...toSheet.inventory];
  let itemLabel: string | undefined;

  if (itemInstanceId) {
    const inst = fromSheet.inventory.find((i) => i.instanceId === itemInstanceId);
    if (!inst) {
      return { ok: false, error: "El objeto seleccionado ya no está en el inventario." };
    }
    if (inst.equippedSlot && inst.equippedSlot !== "none") {
      return { ok: false, error: "Debes desequipar el objeto antes de entregarlo." };
    }
    const qty = Math.max(1, Math.floor(params.quantity ?? 1));
    if (qty > inst.quantity) {
      return { ok: false, error: `Solo posees ${inst.quantity} unidad(es) de este objeto.` };
    }

    const def = itemRegistry.get(inst.definitionId);
    const labelName = inst.customName ?? def?.name ?? inst.definitionId;
    itemLabel = `${qty}x ${labelName}`;
    parts.push(itemLabel);

    nextFromInventory =
      inst.quantity === qty
        ? fromSheet.inventory.filter((i) => i.instanceId !== itemInstanceId)
        : fromSheet.inventory.map((i) =>
            i.instanceId === itemInstanceId ? { ...i, quantity: i.quantity - qty } : i
          );

    if (def?.stackable) {
      nextToInventory = addItemToInventory(
        toSheet.inventory,
        inst.definitionId,
        qty,
        itemRegistry
      );
    } else {
      nextToInventory = [
        ...toSheet.inventory,
        {
          ...inst,
          instanceId: makeId("inst"),
          quantity: qty,
          equippedSlot: undefined,
          attuned: false,
        },
      ];
    }
  }

  return {
    ok: true,
    fromSheet: { ...fromSheet, wallet: nextFromWallet, inventory: nextFromInventory },
    toSheet: { ...toSheet, wallet: nextToWallet, inventory: nextToInventory },
    copperTransferred: copper,
    itemLabel,
    summary: `${fromSheet.name} entregó a ${toSheet.name}: ${parts.join(" y ")}.`,
  };
}
