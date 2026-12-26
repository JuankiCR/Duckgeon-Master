"use client";

import { AppwriteException, ID } from "appwrite";
import { create } from "zustand";
import { getBrowserAppwrite } from "@/infrastructure/appwrite/client";
import { clearCachedJwt, authFetch } from "@/infrastructure/appwrite/authFetch";
import { useEconomyStore } from "./economyStore";
import { useMapStore } from "./mapStore";
import { useNarrativeStore } from "./narrativeStore";
import { useSessionHudStore } from "./sessionHudStore";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
}

export interface AuthStoreState {
  user: AuthUser | null;
  loading: boolean;
  initialized: boolean;
  error: string | null;
  checkSession: () => Promise<AuthUser | null>;
  refreshProfile: () => Promise<void>;
  updateProfile: (patch: { name?: string; avatarUrl?: string | null }) => Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  register: (name: string, email: string, password: string) => Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
  login: (email: string, password: string) => Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
  logout: () => Promise<void>;
  clearError: () => void;
}

function formatAuthError(err: unknown): string {
  if (err instanceof AppwriteException) {
    if (err.code === 409) return "Ya existe una cuenta registrada con ese correo.";
    if (err.code === 401) return "Correo o contraseña incorrectos.";
    if (err.code === 429) return "Demasiados intentos. Espera unos segundos e inténtalo de nuevo.";
    return err.message || "Error de autenticación con Appwrite.";
  }
  if (err instanceof Error) return err.message;
  return "No se pudo completar la autenticación.";
}

function clearAllCampaignStores(): void {
  useMapStore.getState().clearCampaignState();
  useEconomyStore.getState().clearEconomyState();
  useNarrativeStore.getState().clearNarrativeState();
  useSessionHudStore.getState().clearSessionHud();
}

export const useAuthStore = create<AuthStoreState>((set) => ({
  user: null,
  loading: false,
  initialized: false,
  error: null,

  clearError: () => set({ error: null }),

  checkSession: async () => {
    set({ loading: true, error: null });
    try {
      const { account } = getBrowserAppwrite();
      const u = await account.get();
      const prefs = (u.prefs ?? {}) as { avatarUrl?: string };
      const user: AuthUser = {
        id: u.$id,
        name: u.name || u.email,
        email: u.email,
        avatarUrl: prefs.avatarUrl || undefined,
      };
      set({ user, loading: false, initialized: true, error: null });
      return user;
    } catch {
      clearCachedJwt();
      set({ user: null, loading: false, initialized: true });
      return null;
    }
  },

  refreshProfile: async () => {
    try {
      const res = await authFetch("/api/profile");
      if (!res.ok) return;
      const data = (await res.json()) as { id: string; name: string; email: string; avatarUrl?: string };
      set({
        user: {
          id: data.id,
          name: data.name,
          email: data.email,
          avatarUrl: data.avatarUrl || undefined,
        },
      });
    } catch {
      // Silencioso
    }
  },

  updateProfile: async (patch) => {
    set({ loading: true, error: null });
    try {
      const res = await authFetch("/api/profile", {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { id?: string; name?: string; email?: string; avatarUrl?: string; error?: string };
      if (!res.ok || !data.id) {
        const error = data.error || "No se pudo actualizar el perfil.";
        set({ loading: false, error });
        return { ok: false, error };
      }
      const user: AuthUser = {
        id: data.id,
        name: data.name || "",
        email: data.email || "",
        avatarUrl: data.avatarUrl || undefined,
      };
      set({ user, loading: false, error: null });
      return { ok: true, user };
    } catch (err) {
      const error = formatAuthError(err);
      set({ loading: false, error });
      return { ok: false, error };
    }
  },

  changePassword: async (currentPassword, newPassword) => {
    if (newPassword.length < 8) {
      return { ok: false, error: "La nueva contraseña debe tener al menos 8 caracteres." };
    }
    set({ loading: true, error: null });
    try {
      const { account } = getBrowserAppwrite();
      await account.updatePassword({ password: newPassword, oldPassword: currentPassword });
      set({ loading: false, error: null });
      return { ok: true };
    } catch (err) {
      const error = formatAuthError(err);
      set({ loading: false, error });
      return { ok: false, error };
    }
  },

  register: async (rawName, rawEmail, password) => {
    const name = rawName.trim();
    const email = rawEmail.trim();
    if (name.length < 2) {
      const error = "Escribe tu nombre (mínimo 2 caracteres).";
      set({ error });
      return { ok: false, error };
    }
    if (!email.includes("@")) {
      const error = "Introduce un correo electrónico válido.";
      set({ error });
      return { ok: false, error };
    }
    if (password.length < 8) {
      const error = "La contraseña debe tener al menos 8 caracteres.";
      set({ error });
      return { ok: false, error };
    }

    set({ loading: true, error: null });
    try {
      const { account } = getBrowserAppwrite();
      try {
        await account.deleteSession({ sessionId: "current" });
      } catch {
        // Sin sesión previa activa
      }
      await account.create({
        userId: ID.unique(),
        email,
        password,
        name,
      });
      await account.createEmailPasswordSession({ email, password });
      clearCachedJwt();
      const u = await account.get();
      const user: AuthUser = { id: u.$id, name: u.name || name, email: u.email };
      set({ user, loading: false, initialized: true, error: null });
      return { ok: true, user };
    } catch (err) {
      const error = formatAuthError(err);
      set({ loading: false, error });
      return { ok: false, error };
    }
  },

  login: async (rawEmail, password) => {
    const email = rawEmail.trim();
    if (!email.includes("@") || !password) {
      const error = "Introduce tu correo y contraseña.";
      set({ error });
      return { ok: false, error };
    }

    set({ loading: true, error: null });
    try {
      const { account } = getBrowserAppwrite();
      try {
        await account.deleteSession({ sessionId: "current" });
      } catch {
        // Sin sesión previa activa
      }
      await account.createEmailPasswordSession({ email, password });
      clearCachedJwt();
      const u = await account.get();
      const user: AuthUser = { id: u.$id, name: u.name || email, email: u.email };
      set({ user, loading: false, initialized: true, error: null });
      return { ok: true, user };
    } catch (err) {
      const error = formatAuthError(err);
      set({ loading: false, error });
      return { ok: false, error };
    }
  },

  logout: async () => {
    set({ loading: true, error: null });
    try {
      const { account } = getBrowserAppwrite();
      await account.deleteSession({ sessionId: "current" });
    } catch {
      // Ya cerrada o inválida
    } finally {
      clearCachedJwt();
      clearAllCampaignStores();
      set({ user: null, loading: false, initialized: true, error: null });
    }
  },
}));
