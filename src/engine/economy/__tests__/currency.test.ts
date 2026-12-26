import { describe, expect, it } from "vitest";
import {
  addCopperToWallet,
  calculateEncumbrance,
  calculateShopBuyPrice,
  calculateShopSellPrice,
  calculateWalletWeightLbs,
  copperToOptimalWallet,
  deductCopperFromWallet,
  formatCopperDisplay,
  splitCopperEvenly,
  walletToCopper,
} from "@engine";

describe("Economía base cobre y sobrecarga", () => {
  it("convierte y optimiza monederos sin pérdida", () => {
    const wallet = { pc: 5, pp: 3, pe: 1, po: 12, ppt: 1 };
    const total = walletToCopper(wallet);
    expect(total).toBe(1000 + 1200 + 50 + 30 + 5);
    expect(walletToCopper(copperToOptimalWallet(total))).toBe(total);
    expect(formatCopperDisplay(1250)).toBe("1 ppt 2 po 1 pe");
    expect(calculateWalletWeightLbs({ po: 50 })).toBe(1);
  });

  it("valida débitos, adiciones y reparto con residuo", () => {
    const start = { po: 10, pp: 0, pe: 0, pc: 0, ppt: 0 };
    const fail = deductCopperFromWallet(start, 1500);
    expect(fail.ok).toBe(false);
    if (!fail.ok) expect(fail.missingCopper).toBe(500);

    const ok = deductCopperFromWallet(start, 250);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.remainingCopper).toBe(750);

    const added = addCopperToWallet(start, 100);
    expect(walletToCopper(added)).toBe(1100);

    const split = splitCopperEvenly(100, 3);
    expect(split.perPlayerCopper).toBe(33);
    expect(split.remainderCopper).toBe(1);
  });

  it("calcula precios de tienda y umbrales de sobrecarga 5e", () => {
    expect(calculateShopBuyPrice(100, 1.2)).toBe(120);
    expect(calculateShopSellPrice(101, 0.5)).toBe(50);

    expect(calculateEncumbrance(10, 40).status).toBe("normal");
    expect(calculateEncumbrance(10, 60)).toMatchObject({
      status: "encumbered",
      speedPenaltyFeet: 10,
      hasDisadvantage: false,
    });
    expect(calculateEncumbrance(10, 120)).toMatchObject({
      status: "heavily_encumbered",
      speedPenaltyFeet: 20,
      hasDisadvantage: true,
    });
    expect(calculateEncumbrance(10, 160).status).toBe("overloaded");
  });
});
