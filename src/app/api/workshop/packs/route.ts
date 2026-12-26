import { NextResponse } from "next/server";
import { Query } from "node-appwrite";
import {
  createStarterCrimsonCryptPack,
  HomebrewPackSchema,
  type HomebrewPack,
} from "@engine";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";
import { safeJsonParse } from "@/server/campaigns/serializers";

interface PackRow {
  $id: string;
  ownerUserId: string;
  name: string;
  version: string;
  author: string;
  description?: string | null;
  entriesJson: string;
  isPublic: boolean;
}

function toRowId(packId: string): string {
  const clean = packId
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean.slice(0, 36).replace(/[-._]+$/, "") || `pack-${Date.now().toString(36)}`;
}

function deserializePack(row: PackRow): HomebrewPack | null {
  const entries = safeJsonParse<unknown[]>(row.entriesJson, []);
  const parsed = HomebrewPackSchema.safeParse({
    id: row.$id,
    name: row.name,
    version: row.version || "1.0.0",
    author: row.author || "DM",
    description: row.description ?? "",
    entries,
  });
  return parsed.success ? parsed.data : null;
}

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const { tablesDB, databaseId } = getAdminAppwrite();
    const res = await tablesDB.listRows({
      databaseId,
      tableId: TABLE_IDS.homebrewPacks,
      queries: [Query.limit(100)],
    });

    const dbPacks = (res.rows as unknown as PackRow[])
      .filter((r) => r.isPublic || r.ownerUserId === user.id)
      .map(deserializePack)
      .filter((p): p is HomebrewPack => Boolean(p));

    const starter = createStarterCrimsonCryptPack();
    const hasStarter = dbPacks.some((p) => p.id === toRowId(starter.id) || p.id === starter.id);
    const packs = hasStarter ? dbPacks : [starter, ...dbPacks];

    return NextResponse.json({ packs });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error cargando packs." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const raw = await request.json();
    const parsed = HomebrewPackSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Pack inválido." },
        { status: 400 }
      );
    }

    const { tablesDB, databaseId } = getAdminAppwrite();
    const rowId = toRowId(parsed.data.id);

    await tablesDB.upsertRow({
      databaseId,
      tableId: TABLE_IDS.homebrewPacks,
      rowId,
      data: {
        ownerUserId: user.id,
        name: parsed.data.name.slice(0, 140),
        version: parsed.data.version.slice(0, 32),
        author: (parsed.data.author || user.name).slice(0, 120),
        description: parsed.data.description,
        entriesJson: JSON.stringify(parsed.data.entries),
        isPublic: true,
      },
    });

    return NextResponse.json({ pack: { ...parsed.data, id: rowId } });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error guardando pack." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const { searchParams } = new URL(request.url);
    const packId = searchParams.get("packId")?.trim();
    if (!packId) {
      return NextResponse.json({ error: "Falta packId." }, { status: 400 });
    }
    const { tablesDB, databaseId } = getAdminAppwrite();
    const rowId = toRowId(packId);
    const existing = (await tablesDB.getRow({
      databaseId,
      tableId: TABLE_IDS.homebrewPacks,
      rowId,
    })) as unknown as PackRow;

    if (existing.ownerUserId !== user.id) {
      return NextResponse.json(
        { error: "Solo el creador del pack puede eliminarlo." },
        { status: 403 }
      );
    }

    await tablesDB.deleteRow({
      databaseId,
      tableId: TABLE_IDS.homebrewPacks,
      rowId,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error eliminando pack." },
      { status: 500 }
    );
  }
}
