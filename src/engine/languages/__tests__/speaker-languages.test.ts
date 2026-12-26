import { describe, expect, it } from "vitest";
import {
  BUILTIN_LANGUAGES,
  canSpeakerUseLanguage,
  getAvailableLanguagesForSpeaker,
} from "@engine";

describe("Polyglot: restricción de idiomas al hablar", () => {
  it("permite al DM usar todos los idiomas y limita al jugador a los que conoce", () => {
    expect(getAvailableLanguagesForSpeaker(["Común"], true)).toHaveLength(
      BUILTIN_LANGUAGES.length
    );

    const elfLangs = getAvailableLanguagesForSpeaker(["Común", "Élfico"], false);
    expect(elfLangs.map((l) => l.name)).toEqual(["Común", "Élfico"]);

    expect(
      canSpeakerUseLanguage({ language: "Elfico", knownLanguages: ["Común", "Élfico"], isDm: false })
    ).toBe(true);
    expect(
      canSpeakerUseLanguage({ language: "Abisal", knownLanguages: ["Común", "Élfico"], isDm: false })
    ).toBe(false);
    expect(
      canSpeakerUseLanguage({ language: "Abisal", knownLanguages: ["Común"], isDm: true })
    ).toBe(true);
    expect(
      canSpeakerUseLanguage({ language: "Común", knownLanguages: [], isDm: false })
    ).toBe(true);
  });
});
