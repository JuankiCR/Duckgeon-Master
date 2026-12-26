import { rollD20, type RngFn } from "../rules/dice";

export type CombatPhase = "idle" | "rolling_initiative" | "active";

export interface InitiativeParticipant {
  tokenId: string;
  name: string;
  groupKey?: string;
  isHostile: boolean;
  entityType: "character" | "npc" | "monster";
  dexMod: number;
  ownerUserId?: string;
  rollNatural?: number;
  total?: number;
  included: boolean;
}

export interface FinalizedInitiativeEntry {
  tokenId: string;
  name: string;
  initiative: number;
  isHostile: boolean;
}

export function deriveMonsterGroupKey(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s*(?:#\d+|\d+|[ivx]+)$/i, "")
    .trim();
  return cleaned || name.trim().toLowerCase();
}

export function rollInitiativeForParticipant(
  participant: Pick<InitiativeParticipant, "dexMod">,
  rng?: RngFn
): { rollNatural: number; total: number } {
  const roll = rollD20({ modifier: participant.dexMod, rng });
  return { rollNatural: roll.natural, total: roll.total };
}

export function rollInitiativeForMonsters(
  participants: readonly InitiativeParticipant[],
  groupByType: boolean,
  rng?: RngFn
): InitiativeParticipant[] {
  const groupRolls = new Map<string, { rollNatural: number; total: number }>();

  return participants.map((p) => {
    if (!p.included || p.entityType !== "monster" || p.total !== undefined) {
      return p;
    }
    if (groupByType) {
      const key = p.groupKey || deriveMonsterGroupKey(p.name);
      let roll = groupRolls.get(key);
      if (!roll) {
        roll = rollInitiativeForParticipant(p, rng);
        groupRolls.set(key, roll);
      }
      return { ...p, groupKey: key, rollNatural: roll.rollNatural, total: roll.total };
    }
    const roll = rollInitiativeForParticipant(p, rng);
    return { ...p, rollNatural: roll.rollNatural, total: roll.total };
  });
}

export function finalizeInitiativeOrder(
  participants: readonly InitiativeParticipant[]
): FinalizedInitiativeEntry[] {
  return participants
    .filter((p) => p.included && p.total !== undefined)
    .sort((a, b) => {
      const diff = (b.total ?? 0) - (a.total ?? 0);
      if (diff !== 0) return diff;
      return b.dexMod - a.dexMod;
    })
    .map((p) => ({
      tokenId: p.tokenId,
      name: p.name,
      initiative: p.total ?? 0,
      isHostile: p.isHostile,
    }));
}
