"use client";

import { Account, Client, Realtime, Storage, TablesDB } from "appwrite";
import { getPublicAppwriteConfig } from "./config";

export interface BrowserAppwriteServices {
  client: Client;
  account: Account;
  tablesDB: TablesDB;
  storage: Storage;
  realtime: Realtime;
  databaseId: string;
}

let cachedServices: BrowserAppwriteServices | null = null;

/**
 * Crea o devuelve el singleton del cliente Appwrite 2.0 para el navegador.
 */
export function getBrowserAppwrite(): BrowserAppwriteServices {
  if (cachedServices) return cachedServices;

  const config = getPublicAppwriteConfig();
  if (!config.endpoint || !config.projectId) {
    throw new Error(
      "Appwrite cliente no configurado. Define NEXT_PUBLIC_APPWRITE_ENDPOINT y NEXT_PUBLIC_APPWRITE_PROJECT_ID."
    );
  }

  const client = new Client()
    .setEndpoint(config.endpoint)
    .setProject(config.projectId);

  cachedServices = {
    client,
    account: new Account(client),
    tablesDB: new TablesDB(client),
    storage: new Storage(client),
    realtime: new Realtime(client),
    databaseId: config.databaseId,
  };

  return cachedServices;
}
