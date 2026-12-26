import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createDefaultEngineRegistries,
  MortalityPolicySchema,
  MortalityStateSchema,
  resolveAttack,
} from "@engine";

const ResolveAttackRequestSchema = z.object({
  attackName: z.string().min(1),
  attackBonus: z.number().int(),
  damageFormula: z.string().min(1),
  damageType: z.string().min(1),
  distanceFeet: z.number().min(0),
  coverBonusAc: z.union([z.literal(0), z.literal(2), z.literal(5)]).default(0),
  attackerEffectIds: z.array(z.string()).default([]),
  defenderEffectIds: z.array(z.string()).default([]),
  defenderIsDodging: z.boolean().default(false),
  defenderBaseAc: z.number().int().min(0),
  defenderHp: z.number().int().min(0),
  defenderMaxHp: z.number().int().min(1),
  defenderTempHp: z.number().int().min(0).default(0),
  defenderMortalityState: MortalityStateSchema.default("alive"),
  defenderDeathSaves: z
    .object({
      successes: z.number().int().min(0).max(3),
      failures: z.number().int().min(0).max(3),
    })
    .default({ successes: 0, failures: 0 }),
  defenderConcentratingOn: z.string().nullable().optional(),
  defenderConSaveBonus: z.number().int().default(0),
  policy: MortalityPolicySchema.default("standard"),
});

const registries = createDefaultEngineRegistries();

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  const parsed = ResolveAttackRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Payload inválido.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const attackerEffects = d.attackerEffectIds
    .map((id) => registries.statusEffects.get(id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));
  const defenderEffects = d.defenderEffectIds
    .map((id) => registries.statusEffects.get(id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));

  const result = resolveAttack({
    attackName: d.attackName,
    attackBonus: d.attackBonus,
    damageFormula: d.damageFormula,
    damageType: d.damageType,
    distanceFeet: d.distanceFeet,
    coverBonusAc: d.coverBonusAc,
    attackerEffects,
    defenderEffects,
    defenderIsDodging: d.defenderIsDodging,
    defenderBaseAc: d.defenderBaseAc,
    defenderHp: d.defenderHp,
    defenderMaxHp: d.defenderMaxHp,
    defenderTempHp: d.defenderTempHp,
    defenderMortalityState: d.defenderMortalityState,
    defenderDeathSaves: d.defenderDeathSaves,
    defenderConcentratingOn: d.defenderConcentratingOn,
    defenderConSaveBonus: d.defenderConSaveBonus,
    policy: d.policy,
  });

  return NextResponse.json({ ok: true, result });
}
