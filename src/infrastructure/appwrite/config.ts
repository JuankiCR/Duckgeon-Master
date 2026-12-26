export interface PublicAppwriteConfig {
  endpoint: string;
  projectId: string;
  databaseId: string;
}

export interface ServerAppwriteConfig extends PublicAppwriteConfig {
  apiKey: string;
}

/**
 * Lee exclusivamente variables de entorno públicas.
 * Nunca contiene valores de credenciales ni API keys hardcodeadas.
 */
export function getPublicAppwriteConfig(): PublicAppwriteConfig {
  return {
    endpoint: process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT?.trim() ?? "",
    projectId: process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID?.trim() ?? "",
    databaseId:
      process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID?.trim() || "duckgeon_v2_db",
  };
}

export function isAppwriteServerConfigured(): boolean {
  const pub = getPublicAppwriteConfig();
  const apiKey = process.env.APPWRITE_API_KEY?.trim() ?? "";
  return Boolean(pub.endpoint && pub.projectId && apiKey);
}

export function getServerAppwriteConfig(): ServerAppwriteConfig {
  const pub = getPublicAppwriteConfig();
  const apiKey = process.env.APPWRITE_API_KEY?.trim() ?? "";

  if (!pub.endpoint || !pub.projectId || !apiKey) {
    throw new Error(
      "Appwrite no está configurado en el servidor. Define NEXT_PUBLIC_APPWRITE_ENDPOINT, NEXT_PUBLIC_APPWRITE_PROJECT_ID y APPWRITE_API_KEY en .env.local."
    );
  }

  return {
    ...pub,
    apiKey,
  };
}
