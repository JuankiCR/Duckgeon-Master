import { describe, expect, it } from "vitest";
import {
  computePromptRollBonus,
  evaluateModifiers,
  evaluatePromptResolution,
  projectPromptForViewer,
  type PlayerPromptRecord,
} from "../../index";

const fixedRng = (val: number) => () => val;

function makePrompt(
  overrides: Omit<Partial<PlayerPromptRecord>, "payload"> & {
    payload?: Partial<PlayerPromptRecord["payload"]>;
  } = {}
): PlayerPromptRecord {
  return {
    id: overrides.id ?? "p-1",
    campaignId: overrides.campaignId ?? "c-1",
    targetUserId: overrides.targetUserId ?? "u-1",
    promptType: overrides.promptType ?? "saving_throw",
    status: overrides.status ?? "pending",
    payload: {
      title: "Prueba",
      reason: "",
      targetName: "Bram",
      ability: "dex",
      dc: 14,
      hideDc: false,
      rollMode: "normal",
      ...overrides.payload,
    },
  };
}

describe("Solicitudes de tirada Zero-Leak (player_prompts)", () => {
  it("oculta la CD al jugador cuando hideDc es true pero la mantiene para el DM", () => {
    const prompt = makePrompt({ payload: { dc: 17, hideDc: true } });
    const playerView = projectPromptForViewer(prompt, "player");
    const dmView = projectPromptForViewer(prompt, "dm");
    expect(playerView.payload.dc).toBeUndefined();
    expect(dmView.payload.dc).toBe(17);
  });

  it("calcula bonos de salvación incluyendo bonos condicionales de equipo (+1 vs cegado)", () => {
    const mods = evaluateModifiers([
      {
        id: "linterna",
        name: "Linterna de Ojo de Cobre",
        category: "item",
        description: "",
        icon: "flame",
        stackable: false,
        modifiers: [{ kind: "save_bonus", value: 1, againstCondition: "cegado" }],
      },
    ]);
    const res = computePromptRollBonus({
      kind: "saving_throw",
      abilities: { str: 10, dex: 14, con: 10, int: 10, wis: 10, cha: 10 },
      evaluatedModifiers: mods,
      ability: "dex",
      againstCondition: "cegado",
    });
    expect(res.bonus).toBe(3); // DES +2 + 1 vs cegado
    expect(res.breakdown.some((b) => b.includes("cegado"))).toBe(true);
  });

  it("calcula bonos de habilidad con competencia", () => {
    const res = computePromptRollBonus({
      kind: "skill_check",
      abilities: { str: 10, dex: 16, con: 10, int: 10, wis: 10, cha: 10 },
      level: 3,
      skillProficiencies: ["Sigilo"],
      skillId: "sigilo",
    });
    expect(res.bonus).toBe(5); // DES +3 + prof +2
  });

  it("resuelve trampa con negateOnSave sin aplicar daño al superar", () => {
    const prompt = makePrompt({
      promptType: "trap_save",
      payload: {
        title: "Trampa de foso",
        ability: "dex",
        dc: 13,
        preRolledBaseDamage: 8,
        onFailDamageType: "contundente",
        negateDamageOnSave: true,
      },
    });
    const ok = evaluatePromptResolution({
      prompt,
      bonus: 2,
      currentHp: 20,
      maxHp: 20,
      mortalityState: "alive",
      deathSaves: { successes: 0, failures: 0 },
      policy: "standard",
      rng: fixedRng(0.8), // d20 = 17 + 2 = 19 >= 13
    });
    expect(ok.resolution.succeeded).toBe(true);
    expect(ok.resolution.appliedDamage).toBeUndefined();
  });

  it("no filtra la CD en el resumen cuando hideDc es true", () => {
    const prompt = makePrompt({ payload: { dc: undefined, hideDc: true } });
    const out = evaluatePromptResolution({
      prompt,
      effectiveDc: 15,
      bonus: 0,
      currentHp: 10,
      maxHp: 10,
      mortalityState: "alive",
      deathSaves: { successes: 0, failures: 0 },
      policy: "standard",
      rng: fixedRng(0.2), // fallo
    });
    expect(out.resolution.succeeded).toBe(false);
    expect(out.resolution.summary).not.toContain("CD 15");
  });

  it("resuelve salvación contra la muerte con 20 natural reviviendo con 1 PG", () => {
    const prompt = makePrompt({
      promptType: "death_save",
      payload: { title: "Salvación contra la muerte", dc: 10 },
    });
    const out = evaluatePromptResolution({
      prompt,
      bonus: 0,
      currentHp: 0,
      maxHp: 20,
      mortalityState: "dying",
      deathSaves: { successes: 1, failures: 2 },
      policy: "permadeath",
      rng: fixedRng(0.99), // d20 = 20
    });
    expect(out.resolution.succeeded).toBe(true);
    expect(out.mortalityTransition?.state).toBe("alive");
    expect(out.mortalityTransition?.currentHp).toBe(1);
  });

  it("resuelve effect_trigger_save aplicando condición y desventaja al fallar", () => {
    const prompt = makePrompt({
      promptType: "effect_trigger_save",
      payload: {
        title: "Pulso de Bruma",
        ability: "con",
        dc: 12,
        onFailAttackDisadvantageThisTurn: true,
        onFailConditionId: "asustado",
      },
    });
    const out = evaluatePromptResolution({
      prompt,
      bonus: 0,
      currentHp: 20,
      maxHp: 20,
      mortalityState: "alive",
      deathSaves: { successes: 0, failures: 0 },
      policy: "standard",
      rng: fixedRng(0.1), // d20 = 3 < 12
    });
    expect(out.resolution.succeeded).toBe(false);
    expect(out.shouldApplyConditionId).toBe("asustado");
    expect(out.resolution.attackDisadvantageThisTurn).toBe(true);
  });

  it("resuelve concentration_save marcando pérdida de concentración si falla", () => {
    const prompt = makePrompt({
      promptType: "concentration_save",
      payload: {
        title: "Concentración: Bendición",
        ability: "con",
        dc: 10,
        sourceSpellName: "Bendición",
      },
    });
    const out = evaluatePromptResolution({
      prompt,
      bonus: 0,
      currentHp: 15,
      maxHp: 20,
      mortalityState: "alive",
      deathSaves: { successes: 0, failures: 0 },
      policy: "standard",
      rng: fixedRng(0.1),
    });
    expect(out.shouldRemoveConcentration).toBe(true);
  });

  it("resuelve craft_proposal indicando entrega del objeto al superar la tirada", () => {
    const prompt = makePrompt({
      promptType: "craft_proposal",
      payload: {
        title: "Crear: Daga de Sal",
        ability: "int",
        dc: 12,
        craftItemDraft: {
          id: "daga_sal",
          name: "Daga de Sal",
          category: "weapon",
          rarity: "comun",
          baseCostCopper: 200,
          weightLbs: 1,
          equipSlot: "main_hand",
          requiresAttunement: false,
          stackable: false,
          consumeOnUse: false,
          passiveModifiers: [],
          useActions: [],
          description: "Daga improvisada.",
        },
      },
    });
    const out = evaluatePromptResolution({
      prompt,
      bonus: 3,
      currentHp: 20,
      maxHp: 20,
      mortalityState: "alive",
      deathSaves: { successes: 0, failures: 0 },
      policy: "standard",
      rng: fixedRng(0.6), // d20 = 13 + 3 = 16 >= 12
    });
    expect(out.shouldGrantCraftItem).toBe(true);
    expect(out.resolution.grantedItemName).toBe("Daga de Sal");
  });
});
