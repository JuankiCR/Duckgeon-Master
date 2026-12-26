import type { CellCoord } from "@engine";
import type { PingKind } from "@/store/mapStore";

export function getHealthStatusLabel(currentHp: number, maxHp: number): {
  label: string;
  colorClass: string;
} {
  if (currentHp <= 0) {
    return { label: "Derrotado", colorClass: "text-slate-400" };
  }
  const ratio = currentHp / Math.max(1, maxHp);
  if (ratio > 0.7) return { label: "Saludable", colorClass: "text-emerald-300" };
  if (ratio > 0.35) return { label: "Herido", colorClass: "text-amber-300" };
  return { label: "Crítico", colorClass: "text-rose-300" };
}

export function formatTacticalPingMessage(params: {
  senderName: string;
  coord: CellCoord;
  kind: PingKind;
  targetName?: string;
  currentHp?: number;
  maxHp?: number;
  armorClass?: number;
  revealAc?: boolean;
  effects?: readonly string[];
}): string {
  const { senderName, coord, kind, targetName, currentHp, maxHp, armorClass, revealAc, effects } = params;
  const coordTag = `[${coord.q},${coord.r}]`;

  if (kind === "enemy" && targetName) {
    const hpStatus = getHealthStatusLabel(currentHp ?? 0, maxHp ?? 1).label;
    const acPart = revealAc && armorClass !== undefined ? ` · CA ${armorClass}` : " · CA ?";
    const fxPart = effects && effects.length > 0 ? ` · Ef: ${effects.join(", ")}` : "";
    return `🎯 ${senderName} está marcando al enemigo ${targetName} (${hpStatus} · PG ${currentHp ?? 0}/${maxHp ?? 1}${acPart}${fxPart}) ${coordTag}`;
  }

  if (kind === "ally" && targetName) {
    return `📍 ${senderName} marca a ${targetName} (PG ${currentHp ?? 0}/${maxHp ?? 1}) ${coordTag}`;
  }

  return `📍 ${senderName} señala la posición ${coordTag}`;
}

export function parseIncomingPingMessage(rawText: string): {
  kind: PingKind;
  coord: CellCoord;
} | null {
  if (!rawText.startsWith("🎯 ") && !rawText.startsWith("📍 ")) return null;
  const match = rawText.match(/\[(-?\d+),(-?\d+)\]\s*$/);
  if (!match) return null;
  const q = Number(match[1]);
  const r = Number(match[2]);
  if (!Number.isFinite(q) || !Number.isFinite(r)) return null;
  const kind: PingKind = rawText.startsWith("🎯 ")
    ? "enemy"
    : rawText.includes(" marca a ")
      ? "ally"
      : "normal";
  return { kind, coord: { q, r } };
}
