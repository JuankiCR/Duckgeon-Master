import { describe, expect, it } from "vitest";
import {
  CharacterClassSchema,
  ConditionSchema,
  CurrencySchema,
  EquipmentSchema,
  MagicItemSchema,
  MonsterSchema,
  RaceSchema,
  SpellSchema,
} from "@engine";
import currencies from "@/data/srd/currencies.json";
import conditions from "@/data/srd/conditions.json";
import equipment from "@/data/srd/equipment.json";
import races from "@/data/srd/races.json";
import classes from "@/data/srd/classes.json";
import spells from "@/data/srd/spells.json";
import monsters from "@/data/srd/monsters.json";
import magicItems from "@/data/srd/magic-items.json";

describe("Seeds SRD 5.1 ES migrados", () => {
  it("valida todos los catálogos con Zod v4", () => {
    expect(CurrencySchema.array().parse(currencies).length).toBeGreaterThan(0);
    expect(ConditionSchema.array().parse(conditions).length).toBeGreaterThan(0);
    expect(EquipmentSchema.array().parse(equipment).length).toBeGreaterThan(0);
    expect(RaceSchema.array().parse(races).length).toBeGreaterThan(0);
    expect(CharacterClassSchema.array().parse(classes).length).toBeGreaterThan(0);
    expect(SpellSchema.array().parse(spells).length).toBeGreaterThan(0);
    expect(MonsterSchema.array().parse(monsters).length).toBeGreaterThan(0);
    expect(MagicItemSchema.array().parse(magicItems).length).toBeGreaterThan(0);
  });
});
