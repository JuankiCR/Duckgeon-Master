import { describe, expect, it } from "vitest";
import {
  formatTacticalPingMessage,
  getHealthStatusLabel,
  parseIncomingPingMessage,
} from "../pingFormat";

describe("pingFormat", () => {
  it("calcula etiquetas de salud correctamente", () => {
    expect(getHealthStatusLabel(10, 10).label).toBe("Saludable");
    expect(getHealthStatusLabel(5, 10).label).toBe("Herido");
    expect(getHealthStatusLabel(2, 10).label).toBe("Crítico");
    expect(getHealthStatusLabel(0, 10).label).toBe("Derrotado");
  });

  it("formatea ping de enemigo ocultando CA por defecto y permite parsearlo por Realtime", () => {
    const hidden = formatTacticalPingMessage({
      senderName: "Elara",
      coord: { q: 4, r: -2 },
      kind: "enemy",
      targetName: "Goblin",
      currentHp: 4,
      maxHp: 7,
      armorClass: 15,
      revealAc: false,
      effects: ["envenenado"],
    });
    expect(hidden).toContain("Elara está marcando al enemigo Goblin");
    expect(hidden).toContain("CA ?");
    expect(hidden).not.toContain("CA 15");
    expect(hidden).toContain("envenenado");

    const parsed = parseIncomingPingMessage(hidden);
    expect(parsed).toEqual({ kind: "enemy", coord: { q: 4, r: -2 } });

    const shown = formatTacticalPingMessage({
      senderName: "DM",
      coord: { q: 1, r: 2 },
      kind: "enemy",
      targetName: "Ogro",
      currentHp: 59,
      maxHp: 59,
      armorClass: 11,
      revealAc: true,
    });
    expect(shown).toContain("CA 11");
  });
});
