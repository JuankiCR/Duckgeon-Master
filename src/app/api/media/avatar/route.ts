import { NextResponse } from "next/server";
import { ID } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import { getPublicAppwriteConfig } from "@/infrastructure/appwrite/config";
import { BUCKET_IDS } from "@/infrastructure/appwrite/schema";
import { getAdminAppwrite } from "@/infrastructure/appwrite/server";
import {
  AuthRequiredError,
  requireAuthUser,
  unauthorizedJson,
} from "@/server/auth/requireAuth";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    await requireAuthUser(request);
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No se envió ninguna imagen." },
        { status: 400 }
      );
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Formato no permitido. Usa PNG, JPG o WebP." },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "La imagen supera el límite de 5 MB." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-60) || "avatar.png";
    const { storage } = getAdminAppwrite();
    const config = getPublicAppwriteConfig();

    const uploaded = await storage.createFile({
      bucketId: BUCKET_IDS.avatars,
      fileId: ID.unique(),
      file: InputFile.fromBuffer(buffer, safeName),
    });

    const url = `${config.endpoint.replace(/\/$/, "")}/storage/buckets/${BUCKET_IDS.avatars}/files/${uploaded.$id}/view?project=${config.projectId}`;
    return NextResponse.json({ fileId: uploaded.$id, url }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthRequiredError) return unauthorizedJson(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error subiendo imagen." },
      { status: 500 }
    );
  }
}
