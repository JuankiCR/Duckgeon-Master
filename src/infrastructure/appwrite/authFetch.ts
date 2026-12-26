"use client";

import { getBrowserAppwrite } from "./client";

const JWT_TTL_MS = 10 * 60 * 1000;

let cachedJwt: { token: string; expiresAt: number } | null = null;

export function clearCachedJwt(): void {
  cachedJwt = null;
}

export async function getAuthJwt(): Promise<string> {
  const now = Date.now();
  if (cachedJwt && cachedJwt.expiresAt > now) {
    return cachedJwt.token;
  }

  const { account } = getBrowserAppwrite();
  const res = await account.createJWT();
  cachedJwt = {
    token: res.jwt,
    expiresAt: now + JWT_TTL_MS,
  };
  return res.jwt;
}

/**
 * Wrapper de `fetch` que adjunta un JWT fresco de Appwrite 2.0 en `Authorization: Bearer`.
 * Si el servidor devuelve 401, limpia la caché y reintenta una vez con un JWT nuevo.
 */
export async function authFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const perform = async (): Promise<Response> => {
    const token = await getAuthJwt();
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return fetch(input, { ...init, headers });
  };

  const first = await perform();
  if (first.status !== 401) {
    return first;
  }

  clearCachedJwt();
  return perform();
}
