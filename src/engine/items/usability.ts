import {
  MAX_ATTUNEMENT_SLOTS,
  type CharacterSheet,
} from "../character/sheet";
import { rollDiceFormula, type RngFn } from "../rules/dice";
import type { ItemRegistry } from "./catalog";
import type { EquipSlot } from "./types";

export interface ItemOpFailure {
  ok: false;
  error: string;
}

export type ItemSheetResult =
  | { ok: true; sheet: CharacterSheet; message: string }
  | ItemOpFailure;

export function equipItem(
  sheet: CharacterSheet,
  instanceId: string,
  targetSlot: EquipSlot,
  itemRegistry: ItemRegistry
): ItemSheetResult {
  if (sheet.sheetLocked || sheet.mortalityState === "permadead") {
    return { ok: false, error: "Ficha bloqueada por muerte permanente." };
  }
  const inst = sheet.inventory.find((i) => i.instanceId === instanceId);
  if (!inst) return { ok: false, error: "Objeto no encontrado en el inventario." };

  const def = itemRegistry.get(inst.definitionId);
  if (!def) return { ok: false, error: "Definición de objeto no registrada." };

  if (def.equipSlot === "none" || targetSlot === "none") {
    return { ok: false, error: `${def.name} no es equipable.` };
  }

  const isRing = def.equipSlot === "ring_1" || def.equipSlot === "ring_2";
  const slotMatches =
    def.equipSlot === targetSlot ||
    (isRing && (targetSlot === "ring_1" || targetSlot === "ring_2"));
  if (!slotMatches) {
    return {
      ok: false,
      error: `${def.name} solo puede equiparse en ${def.equipSlot}.`,
    };
  }

  // Si es anillo y la ranura pedida está ocupada, usar automáticamente la otra ranura de anillo si está libre
  let effectiveSlot: EquipSlot = targetSlot;
  if (isRing) {
    const requestedOccupied = sheet.inventory.some(
      (i) => i.instanceId !== instanceId && i.equippedSlot === targetSlot
    );
    const otherRing: EquipSlot = targetSlot === "ring_1" ? "ring_2" : "ring_1";
    const otherOccupied = sheet.inventory.some(
      (i) => i.instanceId !== instanceId && i.equippedSlot === otherRing
    );
    if (requestedOccupied && !otherOccupied) {
      effectiveSlot = otherRing;
    }
  }

  // Excluir armas a dos manos con escudos u objetos en mano secundaria
  if (effectiveSlot === "main_hand" && def.weaponSpec?.twoHanded) {
    const offHand = sheet.inventory.find((i) => i.equippedSlot === "off_hand");
    if (offHand) {
      const offDef = itemRegistry.get(offHand.definitionId);
      return {
        ok: false,
        error: `No puedes equipar ${def.name} (dos manos) mientras llevas ${offDef?.name ?? "un objeto"} en la mano secundaria. Quítalo primero.`,
      };
    }
  }
  if (effectiveSlot === "off_hand") {
    const mainHand = sheet.inventory.find((i) => i.equippedSlot === "main_hand");
    if (mainHand) {
      const mainDef = itemRegistry.get(mainHand.definitionId);
      if (mainDef?.weaponSpec?.twoHanded) {
        return {
          ok: false,
          error: `No puedes usar ${def.name} mientras empuñas un arma a dos manos (${mainDef.name}).`,
        };
      }
    }
  }

  const nextInventory = sheet.inventory.map((item) => {
    if (item.instanceId === instanceId) {
      return { ...item, equippedSlot: effectiveSlot };
    }
    if (item.equippedSlot === effectiveSlot) {
      return { ...item, equippedSlot: undefined };
    }
    return item;
  });

  return {
    ok: true,
    sheet: { ...sheet, inventory: nextInventory },
    message: `${def.name} equipado en ${effectiveSlot}.`,
  };
}

export function unequipItem(
  sheet: CharacterSheet,
  instanceId: string
): ItemSheetResult {
  if (sheet.sheetLocked || sheet.mortalityState === "permadead") {
    return { ok: false, error: "Ficha bloqueada por muerte permanente." };
  }
  const exists = sheet.inventory.some((i) => i.instanceId === instanceId);
  if (!exists) return { ok: false, error: "Objeto no encontrado." };

  return {
    ok: true,
    sheet: {
      ...sheet,
      inventory: sheet.inventory.map((item) =>
        item.instanceId === instanceId
          ? { ...item, equippedSlot: undefined }
          : item
      ),
    },
    message: "Objeto desequipado.",
  };
}

export function toggleAttunement(
  sheet: CharacterSheet,
  instanceId: string,
  itemRegistry: ItemRegistry
): ItemSheetResult {
  if (sheet.sheetLocked || sheet.mortalityState === "permadead") {
    return { ok: false, error: "Ficha bloqueada por muerte permanente." };
  }
  const inst = sheet.inventory.find((i) => i.instanceId === instanceId);
  if (!inst) return { ok: false, error: "Objeto no encontrado." };

  const def = itemRegistry.get(inst.definitionId);
  if (!def) return { ok: false, error: "Definición no registrada." };
  if (!def.requiresAttunement) {
    return { ok: false, error: `${def.name} no requiere sintonización.` };
  }

  if (!inst.attuned) {
    const currentCount = sheet.inventory.filter((i) => i.attuned).length;
    if (currentCount >= MAX_ATTUNEMENT_SLOTS) {
      return {
        ok: false,
        error: `Límite máximo de ${MAX_ATTUNEMENT_SLOTS} objetos sintonizados alcanzado.`,
      };
    }
  }

  const nextAttuned = !inst.attuned;
  return {
    ok: true,
    sheet: {
      ...sheet,
      inventory: sheet.inventory.map((i) =>
        i.instanceId === instanceId ? { ...i, attuned: nextAttuned } : i
      ),
    },
    message: nextAttuned
      ? `Sintonizado con ${def.name}.`
      : `Se rompió la sintonización con ${def.name}.`,
  };
}

export interface UseItemSuccess {
  ok: true;
  sheet: CharacterSheet;
  healedAmount: number;
  tempHpGranted: number;
  appliedEffects: string[];
  curedEffects: string[];
  targetDamage?: { total: number; damageType: string; breakdown: string };
  logs: string[];
}

export type UseItemResult = UseItemSuccess | ItemOpFailure;

/**
 * Ejecuta las acciones data-driven de un objeto (curar, PG temp, aplicar/curar estados, cargas).
 * Cero regex ni inferencia por nombre de texto.
 */
export function activateItem(
  sheet: CharacterSheet,
  instanceId: string,
  itemRegistry: ItemRegistry,
  rng?: RngFn
): UseItemResult {
  if (sheet.sheetLocked || sheet.mortalityState === "permadead") {
    return { ok: false, error: "Ficha bloqueada por muerte permanente." };
  }
  const inst = sheet.inventory.find((i) => i.instanceId === instanceId);
  if (!inst) return { ok: false, error: "Objeto no encontrado." };

  const def = itemRegistry.get(inst.definitionId);
  if (!def) return { ok: false, error: "Definición no registrada." };
  if (def.useActions.length === 0) {
    return { ok: false, error: `${def.name} no tiene acción activable.` };
  }

  if (def.maxCharges !== undefined) {
    const remaining = inst.chargesRemaining ?? def.maxCharges;
    if (remaining <= 0) {
      return { ok: false, error: `${def.name} no tiene cargas restantes.` };
    }
  }

  let currentHp = sheet.currentHp;
  let tempHp = sheet.tempHp;
  let activeEffects = [...sheet.activeEffectIds];
  let healedAmount = 0;
  let tempHpGranted = 0;
  const appliedEffects: string[] = [];
  const curedEffects: string[] = [];
  let targetDamage: UseItemSuccess["targetDamage"];
  const logs: string[] = [];

  for (const action of def.useActions) {
    switch (action.kind) {
      case "heal": {
        const roll = rollDiceFormula(action.formula, { rng });
        const nextHp = Math.min(sheet.maxHp, currentHp + roll.total);
        const restored = nextHp - currentHp;
        currentHp = nextHp;
        healedAmount += restored;
        logs.push(
          `${def.name}: recupera ${restored} PG (${roll.breakdown}).`
        );
        break;
      }
      case "temp_hp": {
        tempHp = Math.max(tempHp, action.amount);
        tempHpGranted = Math.max(tempHpGranted, action.amount);
        logs.push(`${def.name}: otorga ${action.amount} PG temporales.`);
        break;
      }
      case "apply_effect": {
        if (!activeEffects.includes(action.effectId)) {
          activeEffects.push(action.effectId);
          appliedEffects.push(action.effectId);
        }
        logs.push(`${def.name}: aplica estado "${action.effectId}".`);
        break;
      }
      case "cure_effects": {
        const removed = activeEffects.filter((e) =>
          action.effectIds.includes(e)
        );
        activeEffects = activeEffects.filter(
          (e) => !action.effectIds.includes(e)
        );
        curedEffects.push(...removed);
        logs.push(
          removed.length > 0
            ? `${def.name}: cura ${removed.join(", ")}.`
            : `${def.name}: no había condiciones que curar.`
        );
        break;
      }
      case "damage_target": {
        const roll = rollDiceFormula(action.formula, { rng });
        targetDamage = {
          total: roll.total,
          damageType: action.damageType,
          breakdown: roll.breakdown,
        };
        logs.push(
          `${def.name}: inflige ${roll.total} de daño ${action.damageType} (${roll.breakdown}).`
        );
        break;
      }
      case "custom_log": {
        logs.push(action.message);
        break;
      }
    }
  }

  let nextInventory = sheet.inventory;
  if (def.maxCharges !== undefined) {
    const remaining = Math.max(0, (inst.chargesRemaining ?? def.maxCharges) - 1);
    nextInventory = sheet.inventory.map((i) =>
      i.instanceId === instanceId ? { ...i, chargesRemaining: remaining } : i
    );
  } else if (def.consumeOnUse) {
    if (inst.quantity <= 1) {
      nextInventory = sheet.inventory.filter((i) => i.instanceId !== instanceId);
    } else {
      nextInventory = sheet.inventory.map((i) =>
        i.instanceId === instanceId ? { ...i, quantity: i.quantity - 1 } : i
      );
    }
  }

  return {
    ok: true,
    sheet: {
      ...sheet,
      currentHp,
      tempHp,
      mortalityState: currentHp > 0 ? "alive" : sheet.mortalityState,
      deathSaves: currentHp > 0 ? { successes: 0, failures: 0 } : sheet.deathSaves,
      activeEffectIds: activeEffects,
      inventory: nextInventory,
    },
    healedAmount,
    tempHpGranted,
    appliedEffects,
    curedEffects,
    targetDamage,
    logs,
  };
}
