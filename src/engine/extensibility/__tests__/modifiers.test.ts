import { describe, expect, it } from "vitest";
import {
  ModuleRegistry,
  createDefaultEngineRegistries,
  evaluateModifiers,
  resolveEffectiveVision,
  type StatusEffectDefinition,
  type WeatherDefinition,
} from "@engine";

describe("ModuleRegistry", () => {
  it("registra, consulta y clona entradas sin duplicados accidentales", () => {
    const reg = new ModuleRegistry<string, { id: string; label: string }>();
    reg.register({ id: "custom_a", label: "A" });
    expect(reg.has("custom_a")).toBe(true);
    expect(reg.getOrThrow("custom_a").label).toBe("A");
    expect(() => reg.register({ id: "custom_a", label: "Dup" })).toThrow();

    const copy = reg.clone();
    copy.upsert({ id: "custom_b", label: "B" });
    expect(reg.size).toBe(1);
    expect(copy.size).toBe(2);
  });
});

describe("resolveEffectiveVision", () => {
  const registries = createDefaultEngineRegistries();

  it("permite ver en oscuridad normal en escala de grises con Visión en la oscuridad 60 pies", () => {
    const darkvision = registries.statusEffects.getOrThrow(
      "vision_en_la_oscuridad_60"
    );
    const res = resolveEffectiveVision([{ type: "normal", rangeFeet: 120 }], [darkvision], {
      lighting: "darkness",
    });

    expect(res.effectiveRangeFeet).toBe(60);
    expect(res.visionMode).toBe("dim_grayscale");
    expect(res.sightDisadvantage).toBe(true);
  });

  it("reduce visión normal a 0 pies cuando no hay sentidos especiales en oscuridad", () => {
    const res = resolveEffectiveVision([{ type: "normal", rangeFeet: 120 }], [], {
      lighting: "darkness",
    });

    expect(res.effectiveRangeFeet).toBe(0);
    expect(res.visionMode).toBe("blind");
    expect(res.sightAutoFail).toBe(true);
  });

  it("Cegado anula visión normal y darkvision pero conserva blindsight", () => {
    const blinded = registries.statusEffects.getOrThrow("cegado");
    const darkvision = registries.statusEffects.getOrThrow(
      "vision_en_la_oscuridad_60"
    );
    const res = resolveEffectiveVision(
      [
        { type: "normal", rangeFeet: 120 },
        { type: "blindsight", rangeFeet: 10 },
      ],
      [blinded, darkvision],
      { lighting: "bright" }
    );

    expect(res.effectiveRangeFeet).toBe(10);
    expect(res.visionMode).toBe("special");
    expect(res.sightAutoFail).toBe(true);
  });

  it("Vista del Diablo perfora oscuridad mágica", () => {
    const devilsSight = registries.statusEffects.getOrThrow("vista_del_diablo");
    const res = resolveEffectiveVision([{ type: "normal", rangeFeet: 120 }], [devilsSight], {
      lighting: "magical_darkness",
    });

    expect(res.effectiveRangeFeet).toBe(120);
    expect(res.visionMode).toBe("special");
  });

  it("Niebla densa recorta visión a 15 pies y acepta climas/efectos custom registrados", () => {
    const denseFog = registries.weathers.getOrThrow("niebla_densa");
    const res = resolveEffectiveVision([{ type: "normal", rangeFeet: 120 }], [], {
      lighting: "bright",
      weather: denseFog,
    });
    expect(res.effectiveRangeFeet).toBe(15);

    const customWeather: WeatherDefinition = {
      id: "ceniza_volcanica",
      name: "Ceniza volcánica",
      description: "Ciega ligeramente y reduce visión a 25 pies.",
      icon: "flame",
      movementCostMultiplier: 1.5,
      visionCapFeet: 25,
      obscurement: "lightly_obscured",
      effects: [],
    };
    const customGoggles: StatusEffectDefinition = {
      id: "gafas_penumbra",
      name: "Gafas de penumbra",
      category: "item",
      description: "Otorga visión en la oscuridad 30 pies y +1 CA.",
      icon: "glasses",
      stackable: false,
      modifiers: [
        { kind: "vision_sense", sense: "darkvision", rangeFeet: 30 },
        { kind: "stat_bonus", target: "ac", value: 1 },
      ],
    };

    registries.weathers.register(customWeather);
    registries.statusEffects.register(customGoggles);

    const customRes = resolveEffectiveVision(
      [{ type: "normal", rangeFeet: 120 }],
      [registries.statusEffects.getOrThrow("gafas_penumbra")],
      {
        lighting: "darkness",
        weather: registries.weathers.getOrThrow("ceniza_volcanica"),
      }
    );
    expect(customRes.effectiveRangeFeet).toBe(25);
    expect(customRes.sightDisadvantage).toBe(true);
  });
});

describe("evaluateModifiers", () => {
  const registries = createDefaultEngineRegistries();

  it("combina velocidad, ventajas/desventajas, bonos numéricos y daño", () => {
    const invisible = registries.statusEffects.getOrThrow("invisible");
    const poisoned = registries.statusEffects.getOrThrow("envenenado");
    const paralyzed = registries.statusEffects.getOrThrow("paralizado");
    const buff: StatusEffectDefinition = {
      id: "escudo_fe",
      name: "Escudo de fe",
      category: "spell",
      description: "+2 CA y resistencia al fuego.",
      icon: "shield",
      stackable: false,
      modifiers: [
        { kind: "stat_bonus", target: "ac", value: 2 },
        { kind: "damage_trait", mode: "resistance", damageType: "Fuego" },
      ],
    };

    const evaluated = evaluateModifiers([invisible, poisoned, paralyzed, buff]);

    expect(evaluated.statBonuses.ac).toBe(2);
    expect(evaluated.speedMultiplier).toBe(0);
    // Ventaja (invisible) + Desventaja (envenenado) se cancelan a normal
    expect(evaluated.rolls.attack.netMode).toBe("normal");
    expect(evaluated.rolls.attack_against.autoCritWithin5ft).toBe(true);
    expect(evaluated.resistances).toContain("fuego");
  });
});
