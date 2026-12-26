"use client";

import { authFetch } from "@/infrastructure/appwrite/authFetch";

export async function uploadTokenAvatarFile(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await authFetch("/api/media/avatar", { method: "POST", body: form });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || "Error subiendo imagen.");
  }
  return data.url;
}
