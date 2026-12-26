import { z } from "zod";
import type { CharacterSheet } from "../character/sheet";
import { walletToCopper } from "../economy/currency";
import type { Chest, ChestItemEntry } from "../economy/commerce";
import { MortalityPolicySchema, type MortalityPolicy } from "../schemas/campaign";

export const MemorialEntrySchema = z.object({
  id: z.string().min(1),
  campaignId: z.string().min(1),
  characterId: z.string().min(1),
  characterName: z.string().min(1),
  race: z.string().min(1),
  characterClass: z.string().min(1),
  level: z.number().int().min(1),
  causeOfDeath: z.string().min(1),
  sessionNumber: z.number().int().min(1),
  policy: MortalityPolicySchema,
  diedAt: z.string().min(1),
});
export type MemorialEntry = z.infer<typeof MemorialEntrySchema>;

/**
 * Convierte las pertenencias y monedas de un personaje caído en un cofre saqueable (`Chest`).
 */
export function createLootableCorpseChest(params: {
  sheet: CharacterSheet;
  campaignId: string;
  sceneId: string;
}): Chest {
  const { sheet, campaignId, sceneId } = params;
  const grouped = new Map<string, number>();
  for (const inst of sheet.inventory) {
    grouped.set(
      inst.definitionId,
      (grouped.get(inst.definitionId) ?? 0) + inst.quantity
    );
  }
  const items: ChestItemEntry[] = Array.from(grouped.entries()).map(
    ([definitionId, quantity]) => ({ definitionId, quantity })
  );

  return {
    id: `corpse-${sheet.id}-${Date.now().toString(36)}`,
    campaignId,
    sceneId,
    title: `Cadáver de ${sheet.name}`,
    isLocked: false,
    isOpened: true,
    copper: walletToCopper(sheet.wallet),
    items,
  };
}

export function createMemorialEntry(params: {
  sheet: CharacterSheet;
  campaignId: string;
  causeOfDeath: string;
  sessionNumber: number;
  policy: MortalityPolicy;
}): MemorialEntry {
  const { sheet, campaignId, causeOfDeath, sessionNumber, policy } = params;
  return {
    id: `mem-${sheet.id}-${Date.now().toString(36)}`,
    campaignId,
    characterId: sheet.id,
    characterName: sheet.name,
    race: sheet.race,
    characterClass: sheet.characterClass,
    level: sheet.level,
    causeOfDeath: causeOfDeath.trim() || "Cayó en combate",
    sessionNumber: Math.max(1, Math.floor(sessionNumber)),
    policy,
    diedAt: new Date().toISOString(),
  };
}
