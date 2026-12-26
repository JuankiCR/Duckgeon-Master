import type { MortalityPolicy, MortalityState } from "../schemas/campaign";

export interface DeathSaves {
  successes: number;
  failures: number;
}

export interface MortalityTransition {
  state: MortalityState;
  currentHp: number;
  deathSaves: DeathSaves;
  sheetLocked: boolean;
  spawnLootableCorpse: boolean;
  reason: string;
}

export const INITIAL_DEATH_SAVES: Readonly<DeathSaves> = {
  successes: 0,
  failures: 0,
};

function resolveDeathOutcome(policy: MortalityPolicy): {
  state: MortalityState;
  sheetLocked: boolean;
  spawnLootableCorpse: boolean;
} {
  if (policy === "permadeath") {
    return { state: "permadead", sheetLocked: true, spawnLootableCorpse: true };
  }
  return { state: "dead", sheetLocked: false, spawnLootableCorpse: policy === "gritty" };
}

/**
 * Aplica una tirada de salvación contra la muerte (1d20 natural).
 */
export function applyDeathSaveRoll(params: {
  currentState: MortalityState;
  deathSaves: DeathSaves;
  naturalRoll: number;
  policy: MortalityPolicy;
}): MortalityTransition {
  const { currentState, deathSaves, naturalRoll, policy } = params;

  if (currentState === "dead" || currentState === "permadead") {
    return {
      state: currentState,
      currentHp: 0,
      deathSaves: { ...deathSaves },
      sheetLocked: currentState === "permadead",
      spawnLootableCorpse: false,
      reason: "El personaje ya está muerto.",
    };
  }

  if (naturalRoll === 20) {
    return {
      state: "alive",
      currentHp: 1,
      deathSaves: { successes: 0, failures: 0 },
      sheetLocked: false,
      spawnLootableCorpse: false,
      reason: "20 natural: recupera consciencia con 1 PG.",
    };
  }

  let successes = deathSaves.successes;
  let failures = deathSaves.failures;

  if (naturalRoll === 1) {
    failures = Math.min(3, failures + 2);
  } else if (naturalRoll >= 10) {
    successes = Math.min(3, successes + 1);
  } else {
    failures = Math.min(3, failures + 1);
  }

  if (failures >= 3) {
    const outcome = resolveDeathOutcome(policy);
    return {
      ...outcome,
      currentHp: 0,
      deathSaves: { successes, failures: 3 },
      reason:
        policy === "permadeath"
          ? "3 fallos: muerte permanente (ficha bloqueada)."
          : "3 fallos: el personaje ha caído.",
    };
  }

  if (successes >= 3) {
    return {
      state: "stabilized",
      currentHp: 0,
      deathSaves: { successes: 0, failures: 0 },
      sheetLocked: false,
      spawnLootableCorpse: false,
      reason: "3 éxitos: personaje estabilizado a 0 PG.",
    };
  }

  return {
    state: "dying",
    currentHp: 0,
    deathSaves: { successes, failures },
    sheetLocked: false,
    spawnLootableCorpse: false,
    reason:
      naturalRoll === 1
        ? "1 natural: suma 2 fallos contra la muerte."
        : naturalRoll >= 10
          ? "Éxito en salvación contra la muerte."
          : "Fallo en salvación contra la muerte.",
  };
}

/**
 * Aplica daño a un personaje y actualiza su estado de mortalidad según reglas D&D 5e
 * y la política de la campaña (`standard`, `gritty`, `permadeath`).
 */
export function applyDamageToMortality(params: {
  currentHp: number;
  maxHp: number;
  currentState: MortalityState;
  deathSaves: DeathSaves;
  damage: number;
  isCritical?: boolean;
  instantDeathAtZeroHp?: boolean;
  policy: MortalityPolicy;
}): MortalityTransition {
  const {
    currentHp,
    maxHp,
    currentState,
    deathSaves,
    isCritical = false,
    instantDeathAtZeroHp = false,
    policy,
  } = params;
  const damage = Math.max(0, Math.floor(params.damage));

  if (currentState === "dead" || currentState === "permadead") {
    return {
      state: currentState,
      currentHp: 0,
      deathSaves: { ...deathSaves },
      sheetLocked: currentState === "permadead",
      spawnLootableCorpse: false,
      reason: "El objetivo ya está muerto.",
    };
  }

  // Si ya estaba en 0 PG (agonizando o estabilizado)
  if (currentHp <= 0 && (currentState === "dying" || currentState === "stabilized")) {
    if (damage >= maxHp) {
      const outcome = resolveDeathOutcome(policy);
      return {
        ...outcome,
        currentHp: 0,
        deathSaves: { successes: deathSaves.successes, failures: 3 },
        reason: "Daño masivo a 0 PG: muerte instantánea.",
      };
    }
    const failDelta = isCritical ? 2 : 1;
    const failures = Math.min(3, deathSaves.failures + failDelta);
    if (failures >= 3) {
      const outcome = resolveDeathOutcome(policy);
      return {
        ...outcome,
        currentHp: 0,
        deathSaves: { successes: deathSaves.successes, failures: 3 },
        reason: isCritical
          ? "Golpe crítico estando agonizante: 3 fallos."
          : "Daño recibido estando a 0 PG: 3 fallos.",
      };
    }
    return {
      state: "dying",
      currentHp: 0,
      deathSaves: { successes: deathSaves.successes, failures },
      sheetLocked: false,
      spawnLootableCorpse: false,
      reason: isCritical
        ? "Golpe crítico a 0 PG: suma 2 fallos."
        : "Daño a 0 PG: suma 1 fallo.",
    };
  }

  const remaining = currentHp - damage;
  if (remaining > 0) {
    return {
      state: "alive",
      currentHp: remaining,
      deathSaves: { successes: 0, failures: 0 },
      sheetLocked: false,
      spawnLootableCorpse: false,
      reason: `Daño aplicado (${remaining} PG restantes).`,
    };
  }

  if (instantDeathAtZeroHp) {
    return {
      state: "dead",
      currentHp: 0,
      deathSaves: { successes: 0, failures: 3 },
      sheetLocked: false,
      spawnLootableCorpse: true,
      reason: "Reducido a 0 PG (derrotado).",
    };
  }

  const overflow = Math.abs(remaining);
  if (overflow >= maxHp) {
    const outcome = resolveDeathOutcome(policy);
    return {
      ...outcome,
      currentHp: 0,
      deathSaves: { successes: 0, failures: 3 },
      reason: "Daño masivo: el exceso iguala o supera los PG máximos.",
    };
  }

  return {
    state: "dying",
    currentHp: 0,
    deathSaves: { successes: 0, failures: 0 },
    sheetLocked: false,
    spawnLootableCorpse: false,
    reason: "Cae a 0 PG: comienza a agonizar.",
  };
}

export function stabilizeCharacter(
  currentState: MortalityState
): { state: MortalityState; deathSaves: DeathSaves } {
  if (currentState === "dead" || currentState === "permadead") {
    return {
      state: currentState,
      deathSaves: { successes: 0, failures: 3 },
    };
  }
  return {
    state: "stabilized",
    deathSaves: { successes: 0, failures: 0 },
  };
}
