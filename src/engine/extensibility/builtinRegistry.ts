import { ModuleRegistry } from "./registry";
import type { StatusEffectDefinition, WeatherDefinition } from "./modifiers";

export const SRD_BASE_PACK_ID = "srd-5e-base";

export const BUILTIN_STATUS_EFFECTS: readonly StatusEffectDefinition[] = [
  {
    id: "cegado",
    name: "Cegado",
    category: "condition",
    description:
      "No puede ver; falla pruebas que requieran vista. Ataques propios con desventaja y ataques contra él con ventaja.",
    icon: "eye-off",
    stackable: false,
    modifiers: [
      {
        kind: "vision_cap",
        maxRangeFeet: 0,
        reason: "Cegado (no puede ver)",
        appliesToSenses: ["normal", "darkvision"],
      },
      {
        kind: "roll_modifier",
        scope: "perception_sight",
        mode: "auto_fail",
        reason: "Cegado",
      },
      { kind: "roll_modifier", scope: "attack", mode: "disadvantage" },
      { kind: "roll_modifier", scope: "attack_against", mode: "advantage" },
    ],
  },
  {
    id: "hechizado",
    name: "Hechizado",
    category: "condition",
    description:
      "No puede atacar al encantador ni elegirlo como objetivo de efectos dañinos. El encantador tiene ventaja en pruebas sociales.",
    icon: "sparkles",
    stackable: false,
    modifiers: [],
  },
  {
    id: "ensordecido",
    name: "Ensordecido",
    category: "condition",
    description: "No puede oír y falla pruebas que requieran audición.",
    icon: "volume-x",
    stackable: false,
    modifiers: [],
  },
  {
    id: "asustado",
    name: "Asustado",
    category: "condition",
    description:
      "Desventaja en ataques y pruebas de característica mientras la fuente del miedo esté a la vista.",
    icon: "alert-triangle",
    stackable: false,
    modifiers: [
      { kind: "roll_modifier", scope: "attack", mode: "disadvantage" },
      { kind: "roll_modifier", scope: "ability_check", mode: "disadvantage" },
    ],
  },
  {
    id: "agarrado",
    name: "Agarrado",
    category: "condition",
    description:
      "La velocidad se reduce a 0 y no puede beneficiarse de bonificaciones a la velocidad.",
    icon: "hand",
    stackable: false,
    modifiers: [
      { kind: "speed_multiplier", multiplier: 0, reason: "Agarrado" },
    ],
  },
  {
    id: "incapacitado",
    name: "Incapacitado",
    category: "condition",
    description: "No puede realizar acciones ni reacciones.",
    icon: "ban",
    stackable: false,
    modifiers: [],
  },
  {
    id: "invisible",
    name: "Invisible",
    category: "condition",
    description:
      "Imposible de ver sin magia o sentido especial; ventaja en ataques propios y desventaja al ser atacado.",
    icon: "ghost",
    stackable: false,
    modifiers: [
      { kind: "roll_modifier", scope: "attack", mode: "advantage" },
      { kind: "roll_modifier", scope: "attack_against", mode: "disadvantage" },
    ],
  },
  {
    id: "paralizado",
    name: "Paralizado",
    category: "condition",
    description:
      "Incapacitado, velocidad 0, falla salvaciones de FUE y DES. Ataques contra él tienen ventaja y son críticos automáticos a 5 pies.",
    icon: "zap-off",
    stackable: false,
    modifiers: [
      { kind: "speed_multiplier", multiplier: 0, reason: "Paralizado" },
      { kind: "roll_modifier", scope: "attack_against", mode: "advantage" },
      {
        kind: "roll_modifier",
        scope: "attack_against",
        mode: "auto_crit_within_5ft",
      },
    ],
  },
  {
    id: "petrificado",
    name: "Petrificado",
    category: "condition",
    description:
      "Transformado en piedra. Velocidad 0, ataques en contra con ventaja, resistencia a daño físico e inmunidad a veneno.",
    icon: "mountain",
    stackable: false,
    modifiers: [
      { kind: "speed_multiplier", multiplier: 0, reason: "Petrificado" },
      { kind: "roll_modifier", scope: "attack_against", mode: "advantage" },
      { kind: "damage_trait", mode: "resistance", damageType: "contundente" },
      { kind: "damage_trait", mode: "resistance", damageType: "cortante" },
      { kind: "damage_trait", mode: "resistance", damageType: "perforante" },
      { kind: "damage_trait", mode: "immunity", damageType: "veneno" },
    ],
  },
  {
    id: "envenenado",
    name: "Envenenado",
    category: "condition",
    description: "Desventaja en tiradas de ataque y pruebas de característica.",
    icon: "skull",
    stackable: false,
    modifiers: [
      { kind: "roll_modifier", scope: "attack", mode: "disadvantage" },
      { kind: "roll_modifier", scope: "ability_check", mode: "disadvantage" },
    ],
  },
  {
    id: "derribado",
    name: "Derribado",
    category: "condition",
    description:
      "Solo puede arrastrarse; desventaja en ataques propios y ventaja para atacantes cuerpo a cuerpo.",
    icon: "arrow-down",
    stackable: false,
    modifiers: [
      { kind: "roll_modifier", scope: "attack", mode: "disadvantage" },
      { kind: "speed_multiplier", multiplier: 0.5, reason: "Arrastrarse" },
    ],
  },
  {
    id: "retenido",
    name: "Retenido",
    category: "condition",
    description:
      "Velocidad 0. Ataques propios con desventaja, ataques en contra con ventaja y desventaja en salvaciones de DES.",
    icon: "lock",
    stackable: false,
    modifiers: [
      { kind: "speed_multiplier", multiplier: 0, reason: "Retenido" },
      { kind: "roll_modifier", scope: "attack", mode: "disadvantage" },
      { kind: "roll_modifier", scope: "attack_against", mode: "advantage" },
    ],
  },
  {
    id: "apresado",
    name: "Apresado",
    category: "condition",
    description: "Velocidad reducida a 0 (alias clásico de Agarrado/Retenido).",
    icon: "lock",
    stackable: false,
    modifiers: [
      { kind: "speed_multiplier", multiplier: 0, reason: "Apresado" },
    ],
  },
  {
    id: "aturdido",
    name: "Aturdido",
    category: "condition",
    description:
      "Incapacitado, velocidad 0, falla salvaciones de FUE y DES; ataques en su contra tienen ventaja.",
    icon: "stars",
    stackable: false,
    modifiers: [
      { kind: "speed_multiplier", multiplier: 0, reason: "Aturdido" },
      { kind: "roll_modifier", scope: "attack_against", mode: "advantage" },
    ],
  },
  {
    id: "inconsciente",
    name: "Inconsciente",
    category: "condition",
    description:
      "Velocidad 0, no percibe su entorno, ataques en contra con ventaja y crítico automático a 5 pies.",
    icon: "moon",
    stackable: false,
    modifiers: [
      { kind: "speed_multiplier", multiplier: 0, reason: "Inconsciente" },
      {
        kind: "vision_cap",
        maxRangeFeet: 0,
        reason: "Inconsciente",
        appliesToSenses: ["normal", "darkvision", "truesight"],
      },
      { kind: "roll_modifier", scope: "attack_against", mode: "advantage" },
      {
        kind: "roll_modifier",
        scope: "attack_against",
        mode: "auto_crit_within_5ft",
      },
    ],
  },
  {
    id: "agotamiento",
    name: "Agotamiento",
    category: "condition",
    description:
      "Acumulable (niveles 1–6). Desde nivel 1 impone desventaja en pruebas de característica; niveles mayores reducen velocidad, PG máximos y tiradas.",
    icon: "battery-low",
    stackable: true,
    modifiers: [
      { kind: "roll_modifier", scope: "ability_check", mode: "disadvantage" },
    ],
  },
  {
    id: "vision_en_la_oscuridad_60",
    name: "Visión en la oscuridad (60 pies)",
    category: "racial",
    description:
      "Permite ver en oscuridad normal hasta 60 pies como si fuera luz tenue (escala de grises).",
    icon: "moon-star",
    stackable: false,
    modifiers: [
      { kind: "vision_sense", sense: "darkvision", rangeFeet: 60 },
    ],
  },
  {
    id: "vision_en_la_oscuridad_120",
    name: "Visión en la oscuridad superior (120 pies)",
    category: "racial",
    description:
      "Permite ver en oscuridad normal hasta 120 pies como si fuera luz tenue.",
    icon: "moon-star",
    stackable: false,
    modifiers: [
      { kind: "vision_sense", sense: "darkvision", rangeFeet: 120 },
    ],
  },
  {
    id: "vista_del_diablo",
    name: "Vista del Diablo",
    category: "class_feature",
    description:
      "Permite ver normalmente hasta 120 pies en oscuridad normal y mágica.",
    icon: "flame",
    stackable: false,
    modifiers: [
      {
        kind: "vision_sense",
        sense: "darkvision",
        rangeFeet: 120,
        piercesMagicalDarkness: true,
      },
    ],
  },
  {
    id: "vision_reducida_humo",
    name: "Visión reducida (Humo)",
    category: "debuff",
    description: "El humo espeso limita la visión visual más allá de 15 pies.",
    icon: "cloud-fog",
    stackable: false,
    modifiers: [
      {
        kind: "obscurement",
        level: "heavily_obscured",
        beyondFeet: 15,
        reason: "Humo espeso (límite 15 pies)",
      },
    ],
  },
];

export const BUILTIN_WEATHERS: readonly WeatherDefinition[] = [
  {
    id: "despejado",
    name: "Despejado",
    description: "Condiciones climáticas normales sin penalizaciones.",
    icon: "sun",
    movementCostMultiplier: 1,
    effects: [],
  },
  {
    id: "lluvia",
    name: "Lluvia",
    description: "Ligeramente oscurecido por cortina de lluvia.",
    icon: "cloud-rain",
    movementCostMultiplier: 1,
    obscurement: "lightly_obscured",
    effects: [],
    canvasOverlayId: "weather_rain",
  },
  {
    id: "niebla_densa",
    name: "Niebla densa",
    description: "Visibilidad reducida severamente más allá de 15 pies.",
    icon: "cloud-fog",
    movementCostMultiplier: 1,
    visionCapFeet: 15,
    obscurement: "heavily_obscured",
    effects: [],
    canvasOverlayId: "weather_fog",
  },
  {
    id: "tormenta_nieve",
    name: "Tormenta de nieve",
    description: "Visibilidad reducida a 30 pies y movimiento costoso.",
    icon: "snowflake",
    movementCostMultiplier: 2,
    visionCapFeet: 30,
    obscurement: "lightly_obscured",
    effects: [],
    canvasOverlayId: "weather_snow",
  },
  {
    id: "tormenta_arena",
    name: "Tormenta de arena",
    description: "Arena cegadora que reduce visibilidad a 20 pies.",
    icon: "wind",
    movementCostMultiplier: 1.5,
    visionCapFeet: 20,
    obscurement: "lightly_obscured",
    effects: [],
    canvasOverlayId: "weather_sand",
  },
  {
    id: "oscuridad_magica",
    name: "Oscuridad mágica",
    description:
      "Bloquea la luz y la visión en la oscuridad normal dentro del área afectada.",
    icon: "eclipse",
    movementCostMultiplier: 1,
    visionCapFeet: 0,
    effects: [],
    canvasOverlayId: "weather_magical_darkness",
  },
];

export interface EngineRegistries {
  statusEffects: ModuleRegistry<string, StatusEffectDefinition>;
  weathers: ModuleRegistry<string, WeatherDefinition>;
}

export function createDefaultEngineRegistries(): EngineRegistries {
  return {
    statusEffects: new ModuleRegistry<string, StatusEffectDefinition>(
      BUILTIN_STATUS_EFFECTS
    ),
    weathers: new ModuleRegistry<string, WeatherDefinition>(BUILTIN_WEATHERS),
  };
}

export function listBuiltinConditionEffects(): StatusEffectDefinition[] {
  return BUILTIN_STATUS_EFFECTS.filter((e) => e.category === "condition");
}

export function listBuiltinNonConditionEffects(): StatusEffectDefinition[] {
  return BUILTIN_STATUS_EFFECTS.filter((e) => e.category !== "condition");
}
