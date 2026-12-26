import { NextResponse } from "next/server";
import { Query } from "node-appwrite";
import { z } from "zod";
import { TABLE_IDS } from "@/infrastructure/appwrite/schema";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";

const UpdateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  avatarUrl: z.string().trim().max(512).nullable().optional(),
});

export async function GET(request: Request) {
  try {
    const authUser = await requireAuthUser(request);
    const { users } = getAdminAppwrite();
    const full = await users.get({ userId: authUser.id });
    const prefs = (full.prefs ?? {}) as { avatarUrl?: string };
    return NextResponse.json({
      id: full.$id,
      name: full.name || full.email,
      email: full.email,
      avatarUrl: prefs.avatarUrl ?? "",
    });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error obteniendo perfil." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const authUser = await requireAuthUser(request);
    const raw = await request.json();
    const parsed = UpdateProfileSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos de perfil inválidos." },
        { status: 400 }
      );
    }

    const { users, tablesDB, databaseId } = getAdminAppwrite();
    const current = await users.get({ userId: authUser.id });
    let nextName = current.name || current.email;
    const nextPrefs = { ...(current.prefs as Record<string, unknown>) };

    if (parsed.data.name) {
      await users.updateName({ userId: authUser.id, name: parsed.data.name });
      nextName = parsed.data.name;
      // Mantener sincronizado dmName en campañas del usuario
      const owned = await tablesDB.listRows({
        databaseId,
        tableId: TABLE_IDS.campaigns,
        queries: [Query.equal("dmUserId", [authUser.id]), Query.limit(50)],
      });
      await Promise.allSettled(
        owned.rows.map((row) =>
          tablesDB.updateRow({
            databaseId,
            tableId: TABLE_IDS.campaigns,
            rowId: row.$id,
            data: { dmName: nextName.slice(0, 80) },
          })
        )
      );
    }

    if (parsed.data.avatarUrl !== undefined) {
      nextPrefs.avatarUrl = parsed.data.avatarUrl ?? "";
      await users.updatePrefs({ userId: authUser.id, prefs: nextPrefs });
    }

    return NextResponse.json({
      id: authUser.id,
      name: nextName,
      email: current.email,
      avatarUrl: String(nextPrefs.avatarUrl ?? ""),
    });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "No se pudo actualizar el perfil." },
      { status: 500 }
    );
  }
}
