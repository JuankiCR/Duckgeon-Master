import { describe, expect, it } from "vitest";
import {
  deriveMonsterGroupKey,
  finalizeInitiativeOrder,
  rollInitiativeForMonsters,
  type InitiativeParticipant,
} from "@engine";

describe("Iniciativa táctica", () => {
  it("agrupa nombres de monstruos por tipo ignorando numeración", () => {
    expect(deriveMonsterGroupKey("Goblin 1")).toBe("goblin");
    expect(deriveMonsterGroupKey("Goblin 2")).toBe("goblin");
    expect(deriveMonsterGroupKey("Esqueleto #3")).toBe("esqueleto");
    expect(deriveMonsterGroupKey("Ogro")).toBe("ogro");
  });

  it("tira iniciativa agrupada por tipo de monstruo y ordena con desempate por DES", () => {
    const base: InitiativeParticipant[] = [
      { tokenId: "p1", name: "Elara", isHostile: false, entityType: "character", dexMod: 3, total: 15, rollNatural: 12, included: true },
      { tokenId: "p2", name: "Borin", isHostile: false, entityType: "character", dexMod: 1, total: 15, rollNatural: 14, included: true },
      { tokenId: "m1", name: "Goblin 1", groupKey: "goblin", isHostile: true, entityType: "monster", dexMod: 2, included: true },
      { tokenId: "m2", name: "Goblin 2", groupKey: "goblin", isHostile: true, entityType: "monster", dexMod: 2, included: true },
      { tokenId: "npc1", name: "Grom", isHostile: false, entityType: "npc", dexMod: 0, included: false },
    ];

    let step = 0;
    const seq = [0.5, 0.9]; // d20 = 11, luego 19
    const rolled = rollInitiativeForMonsters(base, true, () => seq[step++] ?? 0.5);
    const m1 = rolled.find((p) => p.tokenId === "m1")!;
    const m2 = rolled.find((p) => p.tokenId === "m2")!;
    expect(m1.total).toBe(m2.total);
    expect(m1.rollNatural).toBe(11);

    const order = finalizeInitiativeOrder(rolled);
    expect(order).toHaveLength(4);
    // Elara (15, DES +3) gana el desempate sobre Borin (15, DES +1), luego Goblins (13)
    expect(order[0]?.tokenId).toBe("p1");
    expect(order[1]?.tokenId).toBe("p2");
    expect(order[2]?.initiative).toBe(13);
  });
});
