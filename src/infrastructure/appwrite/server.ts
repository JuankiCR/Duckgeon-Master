import { Account, Client, Storage, TablesDB, Users } from "node-appwrite";
import { getServerAppwriteConfig } from "./config";

export interface AdminAppwriteServices {
  client: Client;
  tablesDB: TablesDB;
  users: Users;
  storage: Storage;
  databaseId: string;
}

export interface SessionAppwriteServices {
  client: Client;
  account: Account;
  tablesDB: TablesDB;
  databaseId: string;
}

const g = globalThis as unknown as {
  __dmv2AdminAppwrite?: AdminAppwriteServices;
};

/**
 * Cliente administrativo de Appwrite 2.0 (solo servidor, singleton con API Key desde env).
 */
export function getAdminAppwrite(): AdminAppwriteServices {
  if (g.__dmv2AdminAppwrite) return g.__dmv2AdminAppwrite;

  const config = getServerAppwriteConfig();
  const client = new Client()
    .setEndpoint(config.endpoint)
    .setProject(config.projectId)
    .setKey(config.apiKey);

  const services: AdminAppwriteServices = {
    client,
    tablesDB: new TablesDB(client),
    users: new Users(client),
    storage: new Storage(client),
    databaseId: config.databaseId,
  };

  g.__dmv2AdminAppwrite = services;
  return services;
}

/**
 * Cliente SSR por sesión de usuario (crear SIEMPRE uno fresco por request).
 */
export function createSessionAppwrite(
  sessionSecret: string,
  forwardedUserAgent?: string
): SessionAppwriteServices {
  const config = getServerAppwriteConfig();
  const client = new Client()
    .setEndpoint(config.endpoint)
    .setProject(config.projectId)
    .setSession(sessionSecret);

  if (forwardedUserAgent) {
    client.setForwardedUserAgent(forwardedUserAgent);
  }

  return {
    client,
    account: new Account(client),
    tablesDB: new TablesDB(client),
    databaseId: config.databaseId,
  };
}
