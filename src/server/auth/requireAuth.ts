import { NextResponse } from "next/server";
import { Account, Client } from "node-appwrite";
import { getPublicAppwriteConfig } from "@/infrastructure/appwrite/config";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
}

export class AuthRequiredError extends Error {
  readonly status = 401;
  constructor(message = "Sesión requerida. Inicia sesión para continuar.") {
    super(message);
    this.name = "AuthRequiredError";
  }
}

export async function requireAuthUser(
  request: Request
): Promise<AuthenticatedUser> {
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  const jwt = match?.[1]?.trim();

  if (!jwt) {
    throw new AuthRequiredError();
  }

  const config = getPublicAppwriteConfig();
  if (!config.endpoint || !config.projectId) {
    throw new AuthRequiredError("Appwrite no está configurado en el servidor.");
  }

  try {
    const client = new Client()
      .setEndpoint(config.endpoint)
      .setProject(config.projectId)
      .setJWT(jwt);

    const account = new Account(client);
    const user = await account.get();
    return {
      id: user.$id,
      name: user.name?.trim() || user.email,
      email: user.email,
    };
  } catch {
    throw new AuthRequiredError("Sesión expirada o inválida. Vuelve a iniciar sesión.");
  }
}

export function unauthorizedJson(err: unknown): NextResponse {
  const message =
    err instanceof Error ? err.message : "No autorizado.";
  return NextResponse.json({ error: message }, { status: 401 });
}
