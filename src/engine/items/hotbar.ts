import type { CharacterSheet, EffectiveCharacterStats } from "../character/sheet";
import type { ItemRegistry } from "./catalog";

export interface DynamicHotbarSlot {
  slot: number;
  label: string;
  shortTag: string;
  kind: "attack" | "item" | "spell" | "roll" | "tool";
  color: string;
  attackBonus?: number;
  damageFormula?: string;
  damageType?: string;
  rangeNormalFeet?: number;
  rangeMaxFeet?: number;
  isRanged?: boolean;
  spellDamageFormula?: string;
  spellDamageType?: string;
  spellIsHealing?: boolean;
  itemInstanceId?: string;
  spellName?: string;
  tool?: "measure" | "ping";
}

function makeShortTag(name: string): string {
  const clean = name
    .replace(/^(Poción de|Varita de|Escudo de|Arco|Espada|Daga de)\s+/i, "")
    .trim();
  return (clean.slice(0, 4) || name.slice(0, 4)).trim();
}

function formatDamageWithBonus(formula: string, bonus: number): string {
  if (bonus === 0) return formula;
  return bonus > 0 ? `${formula}+${bonus}` : `${formula}${bonus}`;
}

/**
 * Construye una barra de acciones (máx. 9 slots) fiel al inventario,
 * armas equipadas y conjuros reales del personaje.
 */
export function buildCharacterHotbarSlots(
  sheet: CharacterSheet,
  itemRegistry: ItemRegistry,
  derived: EffectiveCharacterStats
): DynamicHotbarSlot[] {
  const result: Omit<DynamicHotbarSlot, "slot">[] = [];

  // 1. Armas realmente equipadas
  for (const w of derived.equippedWeapons) {
    if (result.length >= 6) break;
    const bonusStr = w.attackBonus >= 0 ? `+${w.attackBonus}` : `${w.attackBonus}`;
    const isRanged = w.rangeNormalFeet > 10;
    result.push({
      label: `${w.name} (${bonusStr})`,
      shortTag: makeShortTag(w.name),
      kind: "attack",
      color: isRanged ? "#38bdf8" : "#f59e0b",
      attackBonus: w.attackBonus,
      damageFormula: formatDamageWithBonus(w.damageFormula, w.damageBonus),
      damageType: w.damageType,
      rangeNormalFeet: w.rangeNormalFeet,
      rangeMaxFeet: w.rangeMaxFeet,
      isRanged,
    });
  }

  // 2. Objetos activables (pociones, antídotos, varitas con cargas)
  for (const inst of sheet.inventory) {
    if (result.length >= 6) break;
    const def = itemRegistry.get(inst.definitionId);
    if (!def || def.useActions.length === 0) continue;
    const suffix =
      def.maxCharges !== undefined
        ? ` (${inst.chargesRemaining ?? def.maxCharges}c)`
        : inst.quantity > 1
          ? ` ×${inst.quantity}`
          : "";
    result.push({
      label: `${def.name}${suffix}`,
      shortTag: makeShortTag(def.name),
      kind: "item",
      color: "#22c55e",
      itemInstanceId: inst.instanceId,
    });
  }

  // 3. Conjuros seleccionados del personaje
  for (const spell of sheet.selectedSpells ?? []) {
    if (result.length >= 6) break;
    const isHealing = /curar|sanar|restaurar|auxilio/i.test(spell);
    result.push({
      label: spell,
      shortTag: makeShortTag(spell),
      kind: "spell",
      color: isHealing ? "#34d399" : "#c084fc",
      spellName: spell,
      rangeNormalFeet: isHealing ? 30 : 60,
      rangeMaxFeet: isHealing ? 30 : 60,
      isRanged: true,
      attackBonus: derived.proficiencyBonus + 3,
      spellDamageFormula: isHealing ? "1d8+3" : "1d10",
      spellDamageType: isHealing ? "curación" : "arcano",
      spellIsHealing: isHealing,
    });
  }

  // 4. Utilidades tácticas universales al final (hasta 9 slots totales)
  const utilities: Omit<DynamicHotbarSlot, "slot">[] = [
    { label: "Tirada d20", shortTag: "d20", kind: "roll", color: "#a855f7" },
    { label: "Regla de distancia", shortTag: "Reg", kind: "tool", color: "#eab308", tool: "measure" },
    { label: "Ping táctico", shortTag: "Png", kind: "tool", color: "#facc15", tool: "ping" },
  ];
  for (const util of utilities) {
    if (result.length >= 9) break;
    result.push(util);
  }

  return result.slice(0, 9).map((entry, idx) => ({ ...entry, slot: idx + 1 }));
}

export function buildMonsterHotbarSlots(token: {
  name: string;
  reachFeet?: number;
}): DynamicHotbarSlot[] {
  const reach = token.reachFeet ?? 5;
  return [
    {
      slot: 1,
      label: `Golpe de ${token.name} (+4)`,
      shortTag: "Golp",
      kind: "attack",
      color: "#ef4444",
      attackBonus: 4,
      damageFormula: "1d6+2",
      damageType: "contundente",
      rangeNormalFeet: reach,
      rangeMaxFeet: reach,
      isRanged: false,
    },
    {
      slot: 2,
      label: `Disparo de ${token.name} (+4)`,
      shortTag: "Disp",
      kind: "attack",
      color: "#38bdf8",
      attackBonus: 4,
      damageFormula: "1d6+2",
      damageType: "perforante",
      rangeNormalFeet: 60,
      rangeMaxFeet: 120,
      isRanged: true,
    },
    { slot: 3, label: "Tirada d20", shortTag: "d20", kind: "roll", color: "#a855f7" },
    { slot: 4, label: "Regla de distancia", shortTag: "Reg", kind: "tool", color: "#eab308", tool: "measure" },
    { slot: 5, label: "Ping táctico", shortTag: "Png", kind: "tool", color: "#facc15", tool: "ping" },
  ];
}

export function buildDefaultUtilityHotbar(): DynamicHotbarSlot[] {
  return [
    { slot: 1, label: "Tirada d20", shortTag: "d20", kind: "roll", color: "#a855f7" },
    { slot: 2, label: "Regla de distancia", shortTag: "Reg", kind: "tool", color: "#eab308", tool: "measure" },
    { slot: 3, label: "Ping táctico", shortTag: "Png", kind: "tool", color: "#facc15", tool: "ping" },
  ];
}
