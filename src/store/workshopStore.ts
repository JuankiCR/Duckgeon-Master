import { create } from "zustand";
import {
  applyHomebrewPackToRegistries,
  createDefaultBackgroundRegistry,
  createDefaultLanguageRegistry,
  createStarterCrimsonCryptPack,
  HomebrewEntrySchema,
  parseHomebrewPackJson,
  removeHomebrewPackFromRegistries,
  serializeHomebrewPack,
  SRD_BASE_PACK_ID,
  type HomebrewEntry,
  type HomebrewPack,
  type PackType,
  type WorkshopRegistryTargets,
} from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { SHARED_ITEM_REGISTRY } from "./economyStore";
import { VTT_ENGINE_REGISTRIES } from "@/components/vtt/useBattlemapDerivedState";

export const SHARED_LANGUAGE_REGISTRY = createDefaultLanguageRegistry();
export const SHARED_BACKGROUND_REGISTRY = createDefaultBackgroundRegistry();

export interface WorkshopPackRecord extends HomebrewPack {
  ownerUserId?: string;
  isPublic?: boolean;
  isOwner?: boolean;
  isStarter?: boolean;
}

const STORAGE_KEY = "dmv2.workshop.packs.v1";
const STARTER_ID = createStarterCrimsonCryptPack().id;

function toSlugId(name: string, maxLen = 28): string {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, maxLen)
      .replace(/-+$/, "") || "pack"
  );
}

function makeUniquePackId(name: string): string {
  const suffix = Date.now().toString(36).slice(-5);
  return `${toSlugId(name, 26)}-${suffix}`.slice(0, 36);
}

function getSharedTargets(): WorkshopRegistryTargets {
  return {
    items: SHARED_ITEM_REGISTRY,
    engine: VTT_ENGINE_REGISTRIES,
    languages: SHARED_LANGUAGE_REGISTRY,
    backgrounds: SHARED_BACKGROUND_REGISTRY,
  };
}

function saveToLocal(packs: readonly WorkshopPackRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(packs));
  } catch {
    // Cuota llena
  }
}

function makeStarterRecord(): WorkshopPackRecord {
  return {
    ...createStarterCrimsonCryptPack(),
    ownerUserId: "system",
    isPublic: true,
    isOwner: false,
    isStarter: true,
  };
}

function loadFromLocal(): WorkshopPackRecord[] {
  if (typeof window === "undefined") return [makeStarterRecord()];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [makeStarterRecord()];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [makeStarterRecord()];
    }
    const valid: WorkshopPackRecord[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const res = parseHomebrewPackJson(JSON.stringify(item));
      if (!res.ok) continue;
      const isStarter = res.pack.id === STARTER_ID || Boolean(obj.isStarter);
      valid.push({
        ...res.pack,
        ownerUserId: typeof obj.ownerUserId === "string" ? obj.ownerUserId : undefined,
        isPublic: typeof obj.isPublic === "boolean" ? obj.isPublic : true,
        isOwner: isStarter ? false : typeof obj.isOwner === "boolean" ? obj.isOwner : true,
        isStarter,
      });
    }
    return valid.length > 0 ? valid : [makeStarterRecord()];
  } catch {
    return [makeStarterRecord()];
  }
}

function reconcileRegistries(
  prevPacks: readonly WorkshopPackRecord[],
  prevEnabledIds: readonly string[],
  nextPacks: readonly WorkshopPackRecord[],
  nextEnabledIds: readonly string[]
) {
  const targets = getSharedTargets();
  const nextSet = new Set(nextEnabledIds);
  for (const oldPack of prevPacks) {
    if (prevEnabledIds.includes(oldPack.id) && !nextSet.has(oldPack.id)) {
      removeHomebrewPackFromRegistries(oldPack, targets);
    }
  }
  for (const oldPack of prevPacks) {
    if (nextSet.has(oldPack.id)) {
      const updated = nextPacks.find((p) => p.id === oldPack.id);
      if (!updated) {
        removeHomebrewPackFromRegistries(oldPack, targets);
      } else {
        const nextEntryKeys = new Set(
          updated.entries.map((e) => `${e.kind}:${e.data.id}`)
        );
        const removedEntries = oldPack.entries.filter(
          (e) => !nextEntryKeys.has(`${e.kind}:${e.data.id}`)
        );
        if (removedEntries.length > 0) {
          removeHomebrewPackFromRegistries(
            { ...oldPack, entries: removedEntries },
            targets
          );
        }
      }
    }
  }
  for (const pack of nextPacks) {
    if (nextSet.has(pack.id)) {
      applyHomebrewPackToRegistries(pack, targets);
    }
  }
}

async function persistPackRemote(
  pack: WorkshopPackRecord
): Promise<
  | { ok: true; pack: WorkshopPackRecord }
  | { ok: false; error: string; unauthorized?: boolean }
> {
  try {
    const res = await authFetch("/api/workshop/packs", {
      method: "POST",
      body: JSON.stringify({
        id: pack.id,
        name: pack.name,
        version: pack.version,
        author: pack.author,
        description: pack.description,
        packType: pack.packType ?? "expansion",
        basePackId: pack.packType === "base" ? null : (pack.basePackId ?? SRD_BASE_PACK_ID),
        campaignId: pack.packType === "session" ? (pack.campaignId ?? null) : null,
        entries: pack.entries,
        isPublic: pack.packType === "session" ? false : (pack.isPublic ?? true),
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      pack?: WorkshopPackRecord;
      error?: string;
    };
    if (!res.ok || !json.pack) {
      return {
        ok: false,
        error: json.error || "No se pudo guardar el pack en la nube.",
        unauthorized: res.status === 401,
      };
    }
    return { ok: true, pack: json.pack };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Error de red.";
    const unauthorized = msg.toLowerCase().includes("no configurado") || msg.toLowerCase().includes("sesión");
    return { ok: false, error: msg, unauthorized };
  }
}

const INITIAL_PACKS = loadFromLocal();
const INITIAL_ENABLED = INITIAL_PACKS.map((p) => p.id);
reconcileRegistries([], [], INITIAL_PACKS, INITIAL_ENABLED);

export interface WorkshopStoreState {
  packs: WorkshopPackRecord[];
  enabledPackIds: string[];
  selectedPackId: string;
  loadingRemote: boolean;
  syncError: string | null;
  clearSyncError: () => void;
  selectPack: (packId: string) => void;
  togglePack: (packId: string) => void;
  loadRemotePacks: (campaignId?: string) => Promise<void>;
  upsertPackRecord: (pack: WorkshopPackRecord) => void;
  syncCampaignPacks: (
    campaignEnabledPackIds: readonly string[],
    extraPacks?: readonly HomebrewPack[]
  ) => void;
  createPack: (input: {
    name: string;
    version?: string;
    description?: string;
    isPublic?: boolean;
    packType?: PackType;
    basePackId?: string | null;
  }) => Promise<{ ok: true; pack: WorkshopPackRecord } | { ok: false; error: string }>;
  updatePackMeta: (
    packId: string,
    patch: {
      name: string;
      version: string;
      description: string;
      isPublic: boolean;
      packType?: PackType;
      basePackId?: string | null;
    }
  ) => Promise<{ ok: true; pack: WorkshopPackRecord } | { ok: false; error: string }>;
  duplicatePack: (
    sourcePackId: string
  ) => Promise<{ ok: true; pack: WorkshopPackRecord } | { ok: false; error: string }>;
  deletePack: (
    packId: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  addEntryToPack: (
    packId: string,
    entry: HomebrewEntry,
    previousEntryId?: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  removeEntryFromPack: (
    packId: string,
    entryId: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  importPackJson: (
    rawJson: string
  ) => Promise<{ ok: true; message: string } | { ok: false; error: string }>;
  exportPackJson: (packId: string) => string | null;
}

export const useWorkshopStore = create<WorkshopStoreState>((set, get) => ({
  packs: INITIAL_PACKS,
  enabledPackIds: INITIAL_ENABLED,
  selectedPackId: INITIAL_PACKS[0]?.id ?? STARTER_ID,
  loadingRemote: false,
  syncError: null,

  clearSyncError: () => set({ syncError: null }),
  selectPack: (packId) => set({ selectedPackId: packId }),

  syncCampaignPacks: (campaignEnabledPackIds, extraPacks) => {
    const { packs: prevPacks, enabledPackIds: prevEnabled } = get();
    const mergedMap = new Map<string, WorkshopPackRecord>();
    for (const p of prevPacks) mergedMap.set(p.id, p);
    if (extraPacks) {
      for (const ep of extraPacks) {
        const existing = mergedMap.get(ep.id);
        mergedMap.set(ep.id, {
          ...existing,
          ...ep,
          isStarter: ep.id === STARTER_ID ? true : existing?.isStarter ?? false,
          isPublic: existing?.isPublic ?? true,
          isOwner: existing?.isOwner ?? false,
        });
      }
    }
    const nextPacks = Array.from(mergedMap.values());
    const nextEnabled = Array.from(new Set(campaignEnabledPackIds.filter(Boolean)));
    reconcileRegistries(prevPacks, prevEnabled, nextPacks, nextEnabled);
    set({ packs: nextPacks, enabledPackIds: nextEnabled });
  },

  upsertPackRecord: (pack) => {
    const { packs: prevPacks, enabledPackIds: prevEnabled } = get();
    const nextPacks = prevPacks.some((p) => p.id === pack.id)
      ? prevPacks.map((p) => (p.id === pack.id ? pack : p))
      : [pack, ...prevPacks];
    const nextEnabled = Array.from(new Set([...prevEnabled, pack.id]));
    reconcileRegistries(prevPacks, prevEnabled, nextPacks, nextEnabled);
    saveToLocal(nextPacks);
    set({ packs: nextPacks, enabledPackIds: nextEnabled });
  },

  loadRemotePacks: async (campaignId) => {
    set({ loadingRemote: true, syncError: null });
    try {
      const url = campaignId
        ? `/api/workshop/packs?campaignId=${encodeURIComponent(campaignId)}`
        : "/api/workshop/packs";
      const res = await authFetch(url);
      if (!res.ok) return;
      const data = (await res.json()) as { packs?: WorkshopPackRecord[] };
      if (!data.packs || data.packs.length === 0) return;
      const { packs: prevPacks, enabledPackIds: prevEnabled, selectedPackId } = get();
      const nextPacks = data.packs;
      const nextEnabled = Array.from(
        new Set([
          ...prevEnabled.filter((id) => nextPacks.some((p) => p.id === id)),
          ...nextPacks.map((p) => p.id),
        ])
      );
      reconcileRegistries(prevPacks, prevEnabled, nextPacks, nextEnabled);
      saveToLocal(nextPacks);
      set({
        packs: nextPacks,
        enabledPackIds: nextEnabled,
        selectedPackId: nextPacks.some((p) => p.id === selectedPackId)
          ? selectedPackId
          : nextPacks[0]!.id,
      });
    } catch {
      // Mantiene caché local
    } finally {
      set({ loadingRemote: false });
    }
  },

  togglePack: (packId) => {
    const { packs, enabledPackIds } = get();
    if (!packs.some((p) => p.id === packId)) return;
    const nextEnabled = enabledPackIds.includes(packId)
      ? enabledPackIds.filter((id) => id !== packId)
      : [...enabledPackIds, packId];
    reconcileRegistries(packs, enabledPackIds, packs, nextEnabled);
    set({ enabledPackIds: nextEnabled });
  },

  createPack: async (input) => {
    const cleanName = input.name.trim();
    if (cleanName.length < 2) {
      return { ok: false, error: "Escribe un nombre de al menos 2 caracteres." };
    }
    const packType: PackType = input.packType ?? "expansion";
    const draft: WorkshopPackRecord = {
      id: makeUniquePackId(cleanName),
      name: cleanName,
      version: input.version?.trim() || "1.0.0",
      author: "DM",
      description: input.description?.trim() ?? "",
      packType,
      basePackId: packType === "base" ? null : (input.basePackId ?? SRD_BASE_PACK_ID),
      campaignId: null,
      entries: [],
      isPublic: input.isPublic ?? true,
      isOwner: true,
      isStarter: false,
    };

    const saved = await persistPackRemote(draft);
    const finalPack = saved.ok ? saved.pack : draft;
    const { packs: prevPacks, enabledPackIds: prevEnabled } = get();
    const nextPacks = [finalPack, ...prevPacks.filter((p) => p.id !== finalPack.id)];
    const nextEnabled = Array.from(new Set([...prevEnabled, finalPack.id]));
    reconcileRegistries(prevPacks, prevEnabled, nextPacks, nextEnabled);
    saveToLocal(nextPacks);
    set({
      packs: nextPacks,
      enabledPackIds: nextEnabled,
      selectedPackId: finalPack.id,
      syncError: saved.ok
        ? null
        : saved.unauthorized
          ? "Pack guardado solo en este navegador. Inicia sesión para sincronizarlo y usarlo en campañas."
          : saved.error,
    });
    return { ok: true, pack: finalPack };
  },

  updatePackMeta: async (packId, patch) => {
    const { packs, enabledPackIds } = get();
    const current = packs.find((p) => p.id === packId);
    if (!current) return { ok: false, error: "Pack no encontrado." };
    if (current.isStarter) {
      return { ok: false, error: "El pack oficial es de solo lectura. Duplícalo para editarlo." };
    }
    const nextType: PackType = patch.packType ?? current.packType ?? "expansion";
    const updated: WorkshopPackRecord = {
      ...current,
      name: patch.name.trim() || current.name,
      version: patch.version.trim() || current.version,
      description: patch.description.trim(),
      isPublic: nextType === "session" ? false : patch.isPublic,
      packType: nextType,
      basePackId:
        nextType === "base"
          ? null
          : patch.basePackId !== undefined
            ? (patch.basePackId || SRD_BASE_PACK_ID)
            : (current.basePackId ?? SRD_BASE_PACK_ID),
    };
    const saved = await persistPackRemote(updated);
    if (!saved.ok && !saved.unauthorized) {
      set({ syncError: saved.error });
      return { ok: false, error: saved.error };
    }
    const finalPack = saved.ok ? saved.pack : updated;
    const nextPacks = packs.map((p) => (p.id === packId ? finalPack : p));
    saveToLocal(nextPacks);
    set({
      packs: nextPacks,
      enabledPackIds,
      syncError: saved.ok
        ? null
        : "Cambios guardados localmente. Inicia sesión para sincronizar con la nube.",
    });
    return { ok: true, pack: finalPack };
  },

  duplicatePack: async (sourcePackId) => {
    const { packs, enabledPackIds } = get();
    const source = packs.find((p) => p.id === sourcePackId);
    if (!source) return { ok: false, error: "Pack origen no encontrado." };
    const cloneName = `${source.name} (Copia)`.slice(0, 140);
    const draft: WorkshopPackRecord = {
      id: makeUniquePackId(source.name),
      name: cloneName,
      version: source.version || "1.0.0",
      author: "DM",
      description: source.description,
      packType: source.packType === "base" ? "base" : "expansion",
      basePackId: source.packType === "base" ? null : (source.basePackId ?? SRD_BASE_PACK_ID),
      campaignId: null,
      entries: source.entries.map((e) => ({ ...e })),
      isPublic: false,
      isOwner: true,
      isStarter: false,
    };
    const saved = await persistPackRemote(draft);
    const finalPack = saved.ok ? saved.pack : draft;
    const nextPacks = [finalPack, ...packs];
    const nextEnabled = Array.from(new Set([...enabledPackIds, finalPack.id]));
    reconcileRegistries(packs, enabledPackIds, nextPacks, nextEnabled);
    saveToLocal(nextPacks);
    set({
      packs: nextPacks,
      enabledPackIds: nextEnabled,
      selectedPackId: finalPack.id,
      syncError: saved.ok
        ? null
        : saved.unauthorized
          ? "Copia creada localmente. Inicia sesión para guardarla en la nube."
          : saved.error,
    });
    return { ok: true, pack: finalPack };
  },

  deletePack: async (packId) => {
    const { packs, enabledPackIds, selectedPackId } = get();
    const target = packs.find((p) => p.id === packId);
    if (!target) return { ok: false, error: "Pack no encontrado." };
    if (target.isStarter) {
      return { ok: false, error: "No puedes eliminar el pack oficial de ejemplo." };
    }
    try {
      const res = await authFetch(
        `/api/workshop/packs?packId=${encodeURIComponent(packId)}`,
        { method: "DELETE" }
      );
      if (!res.ok && res.status !== 404 && res.status !== 401) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        const msg = json.error || "No se pudo eliminar el pack.";
        set({ syncError: msg });
        return { ok: false, error: msg };
      }
    } catch {
      // Si es local/offline, continuar con borrado local
    }

    const nextPacks = packs.filter((p) => p.id !== packId);
    const nextEnabled = enabledPackIds.filter((id) => id !== packId);
    reconcileRegistries(packs, enabledPackIds, nextPacks, nextEnabled);
    saveToLocal(nextPacks);
    set({
      packs: nextPacks,
      enabledPackIds: nextEnabled,
      selectedPackId:
        selectedPackId === packId ? (nextPacks[0]?.id ?? "") : selectedPackId,
      syncError: null,
    });
    return { ok: true };
  },

  addEntryToPack: async (packId, rawEntry, previousEntryId) => {
    const parsed = HomebrewEntrySchema.safeParse(rawEntry);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Entrada homebrew inválida.",
      };
    }
    const entry = parsed.data;
    const { packs, enabledPackIds } = get();
    const current = packs.find((p) => p.id === packId);
    if (!current) return { ok: false, error: "Pack no encontrado." };
    if (current.isStarter) {
      return { ok: false, error: "El pack oficial es de solo lectura. Duplícalo para editarlo." };
    }
    const filtered = current.entries.filter(
      (e) =>
        !(
          (previousEntryId && e.data.id === previousEntryId) ||
          (e.kind === entry.kind && e.data.id === entry.data.id)
        )
    );
    const updatedPack: WorkshopPackRecord = {
      ...current,
      entries: [...filtered, entry],
    };

    const saved = await persistPackRemote(updatedPack);
    if (!saved.ok && !saved.unauthorized) {
      set({ syncError: saved.error });
      return { ok: false, error: saved.error };
    }
    const finalPack = saved.ok ? saved.pack : updatedPack;
    const nextPacks = packs.map((p) => (p.id === packId ? finalPack : p));
    reconcileRegistries(packs, enabledPackIds, nextPacks, enabledPackIds);
    saveToLocal(nextPacks);
    set({
      packs: nextPacks,
      syncError: saved.ok
        ? null
        : "Entrada guardada localmente. Inicia sesión para sincronizar en la nube.",
    });
    return { ok: true };
  },

  removeEntryFromPack: async (packId, entryId) => {
    const { packs, enabledPackIds } = get();
    const current = packs.find((p) => p.id === packId);
    if (!current) return { ok: false, error: "Pack no encontrado." };
    if (current.isStarter) {
      return { ok: false, error: "El pack oficial es de solo lectura." };
    }
    const updatedPack: WorkshopPackRecord = {
      ...current,
      entries: current.entries.filter((e) => e.data.id !== entryId),
    };
    const saved = await persistPackRemote(updatedPack);
    if (!saved.ok && !saved.unauthorized) {
      set({ syncError: saved.error });
      return { ok: false, error: saved.error };
    }
    const finalPack = saved.ok ? saved.pack : updatedPack;
    const nextPacks = packs.map((p) => (p.id === packId ? finalPack : p));
    reconcileRegistries(packs, enabledPackIds, nextPacks, enabledPackIds);
    saveToLocal(nextPacks);
    set({ packs: nextPacks, syncError: null });
    return { ok: true };
  },

  importPackJson: async (rawJson) => {
    const result = parseHomebrewPackJson(rawJson);
    if (!result.ok) return result;
    const { packs, enabledPackIds } = get();
    const existing = packs.find((p) => p.id === result.pack.id);
    const mustFork =
      result.pack.id === STARTER_ID ||
      Boolean(existing && !existing.isOwner);
    const incoming: WorkshopPackRecord = mustFork
      ? {
          ...result.pack,
          id: makeUniquePackId(result.pack.name),
          name: `${result.pack.name} (Importado)`.slice(0, 140),
          isPublic: false,
          isOwner: true,
          isStarter: false,
        }
      : {
          ...result.pack,
          isPublic: existing?.isPublic ?? true,
          isOwner: true,
          isStarter: false,
        };

    const saved = await persistPackRemote(incoming);
    if (!saved.ok && !saved.unauthorized) {
      set({ syncError: saved.error });
      return { ok: false, error: saved.error };
    }
    const finalPack = saved.ok ? saved.pack : incoming;
    const nextPacks = packs.some((p) => p.id === finalPack.id)
      ? packs.map((p) => (p.id === finalPack.id ? finalPack : p))
      : [finalPack, ...packs];
    const nextEnabled = Array.from(new Set([...enabledPackIds, finalPack.id]));
    reconcileRegistries(packs, enabledPackIds, nextPacks, nextEnabled);
    saveToLocal(nextPacks);
    set({
      packs: nextPacks,
      enabledPackIds: nextEnabled,
      selectedPackId: finalPack.id,
      syncError: saved.ok
        ? null
        : "Importado localmente. Inicia sesión para sincronizarlo con la nube.",
    });
    return {
      ok: true,
      message: mustFork
        ? `Pack importado como copia propia "${finalPack.name}" (${finalPack.entries.length} entradas).`
        : `Pack "${finalPack.name}" guardado y activado (${finalPack.entries.length} entradas).`,
    };
  },

  exportPackJson: (packId) => {
    const pack = get().packs.find((p) => p.id === packId);
    return pack ? serializeHomebrewPack(pack) : null;
  },
}));
