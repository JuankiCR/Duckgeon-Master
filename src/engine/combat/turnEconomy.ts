import { z } from "zod";

export type TurnResource =
  | "action"
  | "bonus_action"
  | "reaction"
  | "free_interaction";

export const TurnEconomySchema = z.object({
  tokenId: z.string().min(1),
  round: z.number().int().min(1),
  actionUsed: z.boolean().default(false),
  bonusActionUsed: z.boolean().default(false),
  reactionUsed: z.boolean().default(false),
  freeInteractionUsed: z.boolean().default(false),
  movementUsedFeet: z.number().min(0).default(0),
  movementMaxFeet: z.number().min(0).default(30),
  isDodging: z.boolean().default(false),
  isDisengaging: z.boolean().default(false),
  attackDisadvantageThisTurn: z.boolean().optional(),
});
export type TurnEconomy = z.infer<typeof TurnEconomySchema>;

export function createTurnEconomy(
  tokenId: string,
  round: number,
  speedFeet: number
): TurnEconomy {
  return {
    tokenId,
    round,
    actionUsed: false,
    bonusActionUsed: false,
    reactionUsed: false,
    freeInteractionUsed: false,
    movementUsedFeet: 0,
    movementMaxFeet: Math.max(0, speedFeet),
    isDodging: false,
    isDisengaging: false,
    attackDisadvantageThisTurn: false,
  };
}

export type TurnEconomyResult =
  | { ok: true; economy: TurnEconomy }
  | { ok: false; error: string };

export function consumeTurnResource(
  economy: TurnEconomy,
  resource: TurnResource
): TurnEconomyResult {
  switch (resource) {
    case "action":
      if (economy.actionUsed) return { ok: false, error: "Ya usaste tu Acción este turno." };
      return { ok: true, economy: { ...economy, actionUsed: true } };
    case "bonus_action":
      if (economy.bonusActionUsed) return { ok: false, error: "Ya usaste tu Acción Adicional." };
      return { ok: true, economy: { ...economy, bonusActionUsed: true } };
    case "reaction":
      if (economy.reactionUsed) return { ok: false, error: "Ya usaste tu Reacción esta ronda." };
      return { ok: true, economy: { ...economy, reactionUsed: true } };
    case "free_interaction":
      if (economy.freeInteractionUsed) {
        return { ok: false, error: "Ya usaste tu Interacción Gratuita." };
      }
      return { ok: true, economy: { ...economy, freeInteractionUsed: true } };
  }
}

export function consumeTurnMovement(
  economy: TurnEconomy,
  feet: number
): TurnEconomyResult {
  const safeFeet = Math.max(0, feet);
  const nextUsed = economy.movementUsedFeet + safeFeet;
  if (nextUsed > economy.movementMaxFeet) {
    return {
      ok: false,
      error: `Movimiento insuficiente (quedan ${Math.max(0, economy.movementMaxFeet - economy.movementUsedFeet)} pies).`,
    };
  }
  return { ok: true, economy: { ...economy, movementUsedFeet: nextUsed } };
}

export function performDash(economy: TurnEconomy, baseSpeedFeet: number): TurnEconomyResult {
  const action = consumeTurnResource(economy, "action");
  if (!action.ok) return action;
  return {
    ok: true,
    economy: {
      ...action.economy,
      movementMaxFeet: action.economy.movementMaxFeet + Math.max(0, baseSpeedFeet),
    },
  };
}

export function performDodge(economy: TurnEconomy): TurnEconomyResult {
  const action = consumeTurnResource(economy, "action");
  if (!action.ok) return action;
  return {
    ok: true,
    economy: { ...action.economy, isDodging: true },
  };
}

export function performDisengage(economy: TurnEconomy): TurnEconomyResult {
  const action = consumeTurnResource(economy, "action");
  if (!action.ok) return action;
  return {
    ok: true,
    economy: { ...action.economy, isDisengaging: true },
  };
}
