import { describe, expect, it } from "vitest";
import {
  buildMonsterHotbarSlots,
  formatAttackSummary,
  type ResolveAttackResult,
} from "@engine";

const sampleHit: ResolveAttackResult = {
  attackName: "Espada larga (+5)",
  rollMode: "normal",
  attackNatural: 16,
  attackTotal: 21,
  effectiveAc: 15,
  hit: true,
  isCritical: false,
  damageBreakdown: "1d8+3",
  damage: {
    rawDamage: 9,
    damageAfterTraits: 9,
    tempHpAbsorbed: 0,
    hpDamage: 9,
    nextTempHp: 0,
    traitApplied: "normal",
    transition: {
      currentHp: 6,
      state: "alive",
      deathSaves: { successes: 0, failures: 0 },
      sheetLocked: false,
      spawnLootableCorpse: false,
      reason: "Con vida",
    },
  },
  summary: "raw",
};

describe("Combate táctico: CA oculta y ataques de monstruo", () => {
  it("oculta la CA exacta cuando revealAc=false y la muestra cuando revealAc=true", () => {
    const hidden = formatAttackSummary(sampleHit, { revealAc: false });
    expect(hidden).toContain("21 → ¡IMPACTO!");
    expect(hidden).not.toContain("CA 15");

    const shown = formatAttackSummary(sampleHit, { revealAc: true });
    expect(shown).toContain("vs CA 15");

    const missHidden = formatAttackSummary(
      { ...sampleHit, hit: false, attackTotal: 11, damage: undefined },
      { revealAc: false }
    );
    expect(missHidden).toContain("11 → FALLO");
    expect(missHidden).not.toContain("CA 15");
  });

  it("genera slots rápidos con alcance para monstruos seleccionados por el DM", () => {
    const slots = buildMonsterHotbarSlots({ name: "Goblin", reachFeet: 5 });
    expect(slots[0]?.kind).toBe("attack");
    expect(slots[0]?.rangeNormalFeet).toBe(5);
    expect(slots[1]?.kind).toBe("attack");
    expect(slots[1]?.isRanged).toBe(true);
    expect(slots[1]?.rangeMaxFeet).toBe(120);
  });
});
