import { z } from "zod";

export const WalletSchema = z.object({
  pc: z.number().int().min(0).default(0),
  pp: z.number().int().min(0).default(0),
  pe: z.number().int().min(0).default(0),
  po: z.number().int().min(0).default(0),
  ppt: z.number().int().min(0).default(0),
});
export type Wallet = z.infer<typeof WalletSchema>;

export const EMPTY_WALLET: Readonly<Wallet> = {
  pc: 0,
  pp: 0,
  pe: 0,
  po: 0,
  ppt: 0,
};

export function walletToCopper(wallet: Partial<Wallet>): number {
  return (
    Math.max(0, Math.trunc(wallet.pc ?? 0)) * 1 +
    Math.max(0, Math.trunc(wallet.pp ?? 0)) * 10 +
    Math.max(0, Math.trunc(wallet.pe ?? 0)) * 50 +
    Math.max(0, Math.trunc(wallet.po ?? 0)) * 100 +
    Math.max(0, Math.trunc(wallet.ppt ?? 0)) * 1000
  );
}

export function copperToOptimalWallet(totalCopper: number): Wallet {
  let remaining = Math.max(0, Math.floor(totalCopper));
  const ppt = Math.floor(remaining / 1000);
  remaining %= 1000;
  const po = Math.floor(remaining / 100);
  remaining %= 100;
  const pe = Math.floor(remaining / 50);
  remaining %= 50;
  const pp = Math.floor(remaining / 10);
  remaining %= 10;
  const pc = remaining;
  return { pc, pp, pe, po, ppt };
}

export function addCopperToWallet(wallet: Partial<Wallet>, copper: number): Wallet {
  const nextTotal = Math.max(0, walletToCopper(wallet) + Math.floor(copper));
  return copperToOptimalWallet(nextTotal);
}

export type DeductResult =
  | { ok: true; wallet: Wallet; remainingCopper: number }
  | { ok: false; missingCopper: number };

export function deductCopperFromWallet(
  wallet: Partial<Wallet>,
  costCopper: number
): DeductResult {
  const safeCost = Math.max(0, Math.floor(costCopper));
  const current = walletToCopper(wallet);
  if (current < safeCost) {
    return { ok: false, missingCopper: safeCost - current };
  }
  const remainingCopper = current - safeCost;
  return {
    ok: true,
    wallet: copperToOptimalWallet(remainingCopper),
    remainingCopper,
  };
}

/** Regla D&D 5e: 50 monedas = 1 lb. */
export function calculateWalletWeightLbs(wallet: Partial<Wallet>): number {
  const count =
    Math.max(0, Math.trunc(wallet.pc ?? 0)) +
    Math.max(0, Math.trunc(wallet.pp ?? 0)) +
    Math.max(0, Math.trunc(wallet.pe ?? 0)) +
    Math.max(0, Math.trunc(wallet.po ?? 0)) +
    Math.max(0, Math.trunc(wallet.ppt ?? 0));
  return Number((count * 0.02).toFixed(2));
}

export function splitCopperEvenly(
  totalCopper: number,
  playerCount: number
): { perPlayerCopper: number; perPlayerWallet: Wallet; remainderCopper: number } {
  if (playerCount <= 0) {
    return {
      perPlayerCopper: 0,
      perPlayerWallet: { ...EMPTY_WALLET },
      remainderCopper: Math.max(0, Math.floor(totalCopper)),
    };
  }
  const safeTotal = Math.max(0, Math.floor(totalCopper));
  const perPlayerCopper = Math.floor(safeTotal / playerCount);
  const remainderCopper = safeTotal % playerCount;
  return {
    perPlayerCopper,
    perPlayerWallet: copperToOptimalWallet(perPlayerCopper),
    remainderCopper,
  };
}

export function calculateShopBuyPrice(
  baseCopper: number,
  buyMultiplier: number = 1
): number {
  return Math.max(0, Math.round(Math.max(0, baseCopper) * Math.max(0, buyMultiplier)));
}

export function calculateShopSellPrice(
  baseCopper: number,
  sellMultiplier: number = 0.5
): number {
  return Math.max(0, Math.floor(Math.max(0, baseCopper) * Math.max(0, sellMultiplier)));
}

export function formatCopperDisplay(totalCopper: number): string {
  const w = copperToOptimalWallet(totalCopper);
  const parts: string[] = [];
  if (w.ppt > 0) parts.push(`${w.ppt} ppt`);
  if (w.po > 0) parts.push(`${w.po} po`);
  if (w.pe > 0) parts.push(`${w.pe} pe`);
  if (w.pp > 0) parts.push(`${w.pp} pp`);
  if (w.pc > 0 || parts.length === 0) parts.push(`${w.pc} pc`);
  return parts.join(" ");
}

export type EncumbranceStatus =
  | "normal"
  | "encumbered"
  | "heavily_encumbered"
  | "overloaded";

export interface EncumbranceResult {
  totalWeightLbs: number;
  maxCapacityLbs: number;
  encumberedThresholdLbs: number;
  heavilyEncumberedThresholdLbs: number;
  status: EncumbranceStatus;
  speedPenaltyFeet: number;
  hasDisadvantage: boolean;
  percentage: number;
}

/**
 * Calcula sobrecarga según variante oficial de D&D 5e (puro, sin clases CSS).
 */
export function calculateEncumbrance(
  strScore: number,
  carriedWeightLbs: number
): EncumbranceResult {
  const safeStr = Math.max(1, strScore);
  const totalWeightLbs = Number(Math.max(0, carriedWeightLbs).toFixed(2));
  const encumberedThresholdLbs = safeStr * 5;
  const heavilyEncumberedThresholdLbs = safeStr * 10;
  const maxCapacityLbs = safeStr * 15;
  const percentage = Math.min(100, Math.round((totalWeightLbs / maxCapacityLbs) * 100));

  if (totalWeightLbs > maxCapacityLbs) {
    return {
      totalWeightLbs,
      maxCapacityLbs,
      encumberedThresholdLbs,
      heavilyEncumberedThresholdLbs,
      status: "overloaded",
      speedPenaltyFeet: 20,
      hasDisadvantage: true,
      percentage,
    };
  }
  if (totalWeightLbs > heavilyEncumberedThresholdLbs) {
    return {
      totalWeightLbs,
      maxCapacityLbs,
      encumberedThresholdLbs,
      heavilyEncumberedThresholdLbs,
      status: "heavily_encumbered",
      speedPenaltyFeet: 20,
      hasDisadvantage: true,
      percentage,
    };
  }
  if (totalWeightLbs > encumberedThresholdLbs) {
    return {
      totalWeightLbs,
      maxCapacityLbs,
      encumberedThresholdLbs,
      heavilyEncumberedThresholdLbs,
      status: "encumbered",
      speedPenaltyFeet: 10,
      hasDisadvantage: false,
      percentage,
    };
  }
  return {
    totalWeightLbs,
    maxCapacityLbs,
    encumberedThresholdLbs,
    heavilyEncumberedThresholdLbs,
    status: "normal",
    speedPenaltyFeet: 0,
    hasDisadvantage: false,
    percentage,
  };
}
