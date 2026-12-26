import { describe, expect, it } from "vitest";
import {
  applyHomebrewPackToRegistries,
  createDefaultEngineRegistries,
  createDefaultItemRegistry,
  createDefaultLanguageRegistry,
  createStarterCrimsonCryptPack,
  evaluateModifiers,
  HomebrewPackSchema,
  parseHomebrewPackJson,
  projectMessageForRecipient,
  removeHomebrewPackFromRegistries,
  resolveEffectiveVision,
  serializeHomebrewPack,
} from "@/engine";

describe("Workshop / Packs Homebrew Tipados", () => {
  it("valida el pack inicial de La Cripta del Ojo Carmesí con Zod", () => {
    const pack = createStarterCrimsonCryptPack();
    const parsed = HomebrewPackSchema.safeParse(pack);
    expect(parsed.success).toBe(true);
    expect(pack.entries).toHaveLength(4);
  });

  it("inyecta ítem, estado con vision_cap, clima e idioma en los registries", () => {
    const items = createDefaultItemRegistry();
    const engine = createDefaultEngineRegistries();
    const languages = createDefaultLanguageRegistry();
    const pack = createStarterCrimsonCryptPack();

    const applied = applyHomebrewPackToRegistries(pack, {
      items,
      engine,
      languages,
    });
    expect(applied.registeredIds).toEqual([
      "amuleto_ojo_carmesi",
      "miasma_carmesi",
      "tormenta_ceniza",
      "antiguo_carmesi",
    ]);

    // Estado reductor de visión + desventaja al ataque
    const miasma = engine.statusEffects.getOrThrow("miasma_carmesi");
    const vision = resolveEffectiveVision(
      [{ type: "darkvision", rangeFeet: 60 }],
      [miasma],
      { lighting: "darkness" }
    );
    expect(vision.effectiveRangeFeet).toBe(10);
    expect(evaluateModifiers([miasma]).rolls.attack.netMode).toBe("disadvantage");

    // Clima homebrew
    const ceniza = engine.weathers.getOrThrow("tormenta_ceniza");
    expect(ceniza.movementCostMultiplier).toBe(1.5);
    const weatherVision = resolveEffectiveVision(
      [{ type: "normal", rangeFeet: 120 }],
      [],
      { lighting: "bright", weather: ceniza }
    );
    expect(weatherVision.effectiveRangeFeet).toBe(20);

    // Idioma homebrew con proyección Zero-Leak
    const raw = "El Ojo Carmesí despierta";
    const unknownPlayer = projectMessageForRecipient({
      rawText: raw,
      language: "Antiguo Carmesí",
      recipientRole: "player",
      recipientKnownLanguages: ["Común", "Élfico"],
      registry: languages,
    });
    expect(unknownPlayer.understands).toBe(false);
    expect(unknownPlayer.renderedText).not.toBe(raw);
    expect(unknownPlayer.renderedText).not.toContain("Carmesí");

    const initiatedPlayer = projectMessageForRecipient({
      rawText: raw,
      language: "Antiguo Carmesí",
      recipientRole: "player",
      recipientKnownLanguages: ["Común", "Antiguo Carmesí"],
      registry: languages,
    });
    expect(initiatedPlayer.understands).toBe(true);
    expect(initiatedPlayer.renderedText).toBe(raw);

    // Desregistrar limpiamente
    const removed = removeHomebrewPackFromRegistries(pack, {
      items,
      engine,
      languages,
    });
    expect(removed.removedIds).toHaveLength(4);
    expect(items.has("amuleto_ojo_carmesi")).toBe(false);
    expect(engine.statusEffects.has("miasma_carmesi")).toBe(false);
    expect(engine.weathers.has("tormenta_ceniza")).toBe(false);
    expect(languages.has("antiguo_carmesi")).toBe(false);
  });

  it("serializa y rechaza JSON inválido o esquema mal formado sin lanzar excepciones", () => {
    const pack = createStarterCrimsonCryptPack();
    const json = serializeHomebrewPack(pack);
    const roundtrip = parseHomebrewPackJson(json);
    expect(roundtrip.ok).toBe(true);

    const badJson = parseHomebrewPackJson("{no-json");
    expect(badJson.ok).toBe(false);

    const badSchema = parseHomebrewPackJson(
      JSON.stringify({ id: "", name: "Sin ID", entries: [{ kind: "invalido" }] })
    );
    expect(badSchema.ok).toBe(false);
  });
});
