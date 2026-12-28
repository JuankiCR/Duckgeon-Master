import { describe, expect, it } from "vitest";
import {
  BUILTIN_STATUS_EFFECTS,
  collectSelectableConditionsForPack,
  createOfficialSrdBasePack,
  decodePackEntriesJson,
  encodePackEntriesJson,
  getSessionPackId,
  HomebrewPackSchema,
  SRD_BASE_PACK_ID,
} from "../../index";

const SRD_15_CONDITION_IDS = [
  "cegado",
  "hechizado",
  "ensordecido",
  "asustado",
  "agarrado",
  "incapacitado",
  "invisible",
  "paralizado",
  "petrificado",
  "envenenado",
  "derribado",
  "retenido",
  "aturdido",
  "inconsciente",
  "agotamiento",
];

describe("Catálogo SRD 5.1 y Jerarquía de Packs", () => {
  it("incluye las 15 condiciones oficiales del SRD 5.1 ES más el alias apresado", () => {
    const ids = new Set(BUILTIN_STATUS_EFFECTS.map((e) => e.id));
    for (const condId of SRD_15_CONDITION_IDS) {
      expect(ids.has(condId), `Falta condición SRD: ${condId}`).toBe(true);
    }
    expect(ids.has("apresado")).toBe(true);
  });

  it("construye el pack base oficial SRD 5.1 ES como tipo base sin dependencia", () => {
    const base = createOfficialSrdBasePack();
    expect(base.id).toBe(SRD_BASE_PACK_ID);
    expect(base.packType).toBe("base");
    expect(base.basePackId).toBeNull();
    expect(base.entries.some((e) => e.kind === "status_effect" && e.data.id === "cegado")).toBe(true);
  });

  it("codifica y decodifica formato v2 y soporta packs legados en array plano", () => {
    const legacyJson = JSON.stringify([{ kind: "weather", data: { id: "ceniza" } }]);
    const legacy = decodePackEntriesJson(legacyJson);
    expect(legacy.packType).toBe("expansion");
    expect(legacy.basePackId).toBe(SRD_BASE_PACK_ID);
    expect(legacy.campaignId).toBeNull();
    expect(legacy.entries).toHaveLength(1);

    const encoded = encodePackEntriesJson({
      packType: "session",
      basePackId: "base-custom",
      campaignId: "camp-abc",
      entries: [],
    });
    const decoded = decodePackEntriesJson(encoded);
    expect(decoded.packType).toBe("session");
    expect(decoded.basePackId).toBe("base-custom");
    expect(decoded.campaignId).toBe("camp-abc");
  });

  it("genera IDs deterministas y seguros para packs de sesión", () => {
    const id = getSessionPackId("camp-1234567890-abcdef");
    expect(id.startsWith("sess-")).toBe(true);
    expect(id.length).toBeLessThanOrEqual(36);
    expect(id).toBe(getSessionPackId("camp-1234567890-abcdef"));
  });

  it("agrupa condiciones del pack base SRD y de la expansión actual", () => {
    const expansion = HomebrewPackSchema.parse({
      id: "exp-reloj",
      name: "El Reloj de Bruma",
      packType: "expansion",
      basePackId: SRD_BASE_PACK_ID,
      entries: [
        {
          kind: "status_effect",
          data: {
            id: "pulso_bruma",
            name: "Pulso de Bruma",
            category: "debuff",
            description: "Niebla mental.",
            modifiers: [],
          },
        },
      ],
    });
    const groups = collectSelectableConditionsForPack({
      currentPack: expansion,
      allPacks: [expansion],
    });
    expect(groups.baseConditions.some((c) => c.id === "cegado")).toBe(true);
    expect(groups.packConditions.map((c) => c.id)).toEqual(["pulso_bruma"]);
  });

  it("permite heredar condiciones desde un pack base personalizado", () => {
    const customBase = HomebrewPackSchema.parse({
      id: "base-scifi",
      name: "Base Sci-Fi",
      packType: "base",
      basePackId: null,
      entries: [
        {
          kind: "status_effect",
          data: {
            id: "irradiado",
            name: "Irradiado",
            category: "condition",
            description: "Exposición a radiación.",
            modifiers: [],
          },
        },
      ],
    });
    const exp = HomebrewPackSchema.parse({
      id: "exp-estacion",
      name: "Estación Orbital",
      packType: "expansion",
      basePackId: "base-scifi",
      entries: [],
    });
    const groups = collectSelectableConditionsForPack({
      currentPack: exp,
      allPacks: [customBase, exp],
    });
    expect(groups.basePackName).toBe("Base Sci-Fi");
    expect(groups.baseConditions.map((c) => c.id)).toEqual(["irradiado"]);
  });
});
