import { describe, expect, it } from "vitest";
import {
  canUnderstandLanguage,
  createDefaultLanguageRegistry,
  getBonusLanguagesCount,
  getDefaultLanguagesForRace,
  knowsScriptOfLanguage,
  projectMessageForRecipient,
  scrambleText,
} from "@engine";

describe("Polyglot 2.0", () => {
  it("cifra deterministamente preservando espacios y puntuación", () => {
    const a = scrambleText("¡Hola, mundo!", "Dracónico");
    const b = scrambleText("¡Hola, mundo!", "Dracónico");
    expect(a).toBe(b);
    expect(a).not.toBe("¡Hola, mundo!");
    expect(a).toContain(", ");
    expect(a.endsWith("!")).toBe(true);
    expect(scrambleText("Texto común", "Común")).toBe("Texto común");
  });

  it("aplica regla D&D 5e de alfabeto compartido (Dethek)", () => {
    expect(canUnderstandLanguage(["Enano"], "Gigante")).toBe(false);
    expect(knowsScriptOfLanguage(["Enano"], "Gigante")).toEqual({
      knowsScript: true,
      scriptName: "Dethek",
    });
    expect(knowsScriptOfLanguage(["Enano"], "Dracónico")).toEqual({
      knowsScript: false,
      scriptName: "Iokharic",
    });
  });

  it("garantiza Zero-Leak en projectMessageForRecipient y soporta idiomas custom", () => {
    const secret = "La llave está bajo el altar";
    const forStranger = projectMessageForRecipient({
      rawText: secret,
      language: "Enano",
      recipientRole: "player",
      recipientKnownLanguages: ["Común", "Gigante"],
    });
    expect(forStranger.understands).toBe(false);
    expect(forStranger.knowsScript).toBe(true);
    expect(forStranger.renderedText).not.toBe(secret);
    expect(forStranger.renderedText).not.toContain("llave");

    const forDm = projectMessageForRecipient({
      rawText: secret,
      language: "Enano",
      recipientRole: "dm",
    });
    expect(forDm.renderedText).toBe(secret);

    const reg = createDefaultLanguageRegistry();
    reg.register({
      id: "valyrio",
      name: "Alto Valyrio",
      type: "exotic",
      script: "Iokharic",
      typicalSpeakers: "Nobles de Valyria",
      description: "Lengua ancestral homebrew.",
      runes: ["⟁", "⟂", "⟃", "⟄", "⟅"],
    });
    const homebrew = projectMessageForRecipient({
      rawText: "Fuego",
      language: "Alto Valyrio",
      recipientRole: "player",
      recipientKnownLanguages: ["Común"],
      registry: reg,
    });
    expect(homebrew.understands).toBe(false);
    expect(homebrew.renderedText).not.toBe("Fuego");
  });

  it("otorga idiomas por raza y bonos por trasfondo", () => {
    expect(getDefaultLanguagesForRace("Elfo del bosque")).toEqual(["Común", "Élfico"]);
    expect(getBonusLanguagesCount("Humano", "Sabio")).toBe(3);
  });
});
