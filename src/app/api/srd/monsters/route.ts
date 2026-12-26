import { NextResponse } from "next/server";
import monstersData from "@/data/srd/monsters.json";

interface RawSrdMonster {
  name: string;
  slug: string;
  type?: string | null;
  size?: string | null;
  armorClass?: number | null;
  hitPoints?: number | null;
  challengeRating?: string | number | null;
  xp?: number | null;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function parseCrValue(raw: string): number {
  const clean = raw.trim();
  if (clean.includes("/")) {
    const [num, den] = clean.split("/");
    const n = Number(num);
    const d = Number(den);
    if (Number.isFinite(n) && Number.isFinite(d) && d > 0) return n / d;
  }
  const v = Number(clean);
  return Number.isFinite(v) ? v : 0;
}

const MONSTERS_INDEX = (monstersData as RawSrdMonster[]).map((m) => {
  const cr = String(m.challengeRating ?? "?");
  const type = m.type ?? "Criatura";
  return {
    name: m.name,
    slug: m.slug,
    type,
    size: m.size ?? "Mediano",
    armorClass: typeof m.armorClass === "number" && m.armorClass > 0 ? m.armorClass : 12,
    hitPoints: typeof m.hitPoints === "number" && m.hitPoints > 0 ? m.hitPoints : 12,
    challengeRating: cr,
    xp: typeof m.xp === "number" && m.xp >= 0 ? m.xp : 0,
    crValue: parseCrValue(cr),
    searchKey: normalizeText(`${m.name} ${type}`),
  };
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = normalizeText((url.searchParams.get("q") ?? "").trim());
  const crFilter = url.searchParams.get("cr") ?? "all";
  const limit = Math.min(60, Math.max(1, Number(url.searchParams.get("limit") ?? 30)));

  const filtered = MONSTERS_INDEX.filter((m) => {
    if (query && !m.searchKey.includes(query)) return false;
    if (crFilter === "low") return m.crValue <= 1;
    if (crFilter === "mid") return m.crValue > 1 && m.crValue <= 4;
    if (crFilter === "high") return m.crValue >= 5;
    return true;
  });

  const monsters = filtered.slice(0, limit).map(({ searchKey: _s, crValue: _c, ...rest }) => {
    void _s;
    void _c;
    return rest;
  });

  return NextResponse.json({
    monsters,
    total: filtered.length,
    catalogSize: MONSTERS_INDEX.length,
  });
}
