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
  type HomebrewEntry,
  type HomebrewPack,
  type WorkshopRegistryTargets,
} from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { SHARED_ITEM_REGISTRY } from "./economyStore";
import { VTT_ENGINE_REGISTRIES } from "@/components/vtt/useBattlemapDerivedState";

export const SHARED_LANGUAGE_REGISTRY = createDefaultLanguageRegistry();
export const SHARED_BACKGROUND_REGISTRY = createDefaultBackgroundRegistry();

const STORAGE_KEY = "dmv2.workshop.packs.v1";

function getSharedTargets(): WorkshopRegistryTargets {
  return {
    items: SHARED_ITEM_REGISTRY,
    engine: VTT_ENGINE_REGISTRIES,
    languages: SHARED_LANGUAGE_REGISTRY,
    backgrounds: SHARED_BACKGROUND_REGISTRY,
  };
}

function saveToLocal(packs: readonly HomebrewPack[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(packs));
  } catch {
    // Cuota llena
  }
}

function loadFromLocal(): HomebrewPack[] {
  if (typeof window === "undefined") return [createStarterCrimsonCryptPack()];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createStarterCrimsonCryptPack()];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createStarterCrimsonCryptPack()];
    }
    const valid = parsed
      .map((item) => parseHomebrewPackJson(JSON.stringify(item)))
      .filter((r): r is { ok: true; pack: HomebrewPack } => r.ok)
      .map((r) => r.pack);
    return valid.length > 0 ? valid : [createStarterCrimsonCryptPack()];
  } catch {
    return [createStarterCrimsonCryptPack()];
  }
}

function syncEnabledPacks(
  packs: readonly HomebrewPack[],
  enabledPackIds: readonly string[],
  removedPack?: HomebrewPack
) {
  const targets = getSharedTargets();
  if (removedPack) removeHomebrewPackFromRegistries(removedPack, targets);
  const enabledSet = new Set(enabledPackIds);
  for (const pack of packs) {
    if (enabledSet.has(pack.id)) applyHomebrewPackToRegistries(pack, targets);
  }
}

async function persistPackRemote(pack: HomebrewPack): Promise<void> {
  try {
    await authFetch("/api/workshop/packs", {
      method: "POST",
      body: JSON.stringify(pack),
    });
  } catch {
    // Silencioso si no hay sesión o red
  }
}

const INITIAL_PACKS = loadFromLocal();
const INITIAL_ENABLED = INITIAL_PACKS.map((p) => p.id);
syncEnabledPacks(INITIAL_PACKS, INITIAL_ENABLED);

export interface WorkshopStoreState {
  packs: HomebrewPack[];
  enabledPackIds: string[];
  selectedPackId: string;
  loadingRemote: boolean;
  selectPack: (packId: string) => void;
  togglePack: (packId: string) => void;
  loadRemotePacks: () => Promise<void>;
  syncCampaignPacks: (campaignEnabledPackIds: readonly string[]) => void;
  addEntryToPack: (packId: string, entry: HomebrewEntry) => { ok: true } | { ok: false; error: string };
  removeEntryFromPack: (packId: string, entryId: string) => void;
  importPackJson: (rawJson: string) => { ok: true; message: string } | { ok: false; error: string };
  exportPackJson: (packId: string) => string | null;
}

export const useWorkshopStore = create<WorkshopStoreState>((set, get) => ({
  packs: INITIAL_PACKS,
  enabledPackIds: INITIAL_ENABLED,
  selectedPackId: INITIAL_PACKS[0]?.id ?? "pack-cripta-ojo-carmesi",
  loadingRemote: false,

  selectPack: (packId) => set({ selectedPackId: packId }),

  syncCampaignPacks: (campaignEnabledPackIds) => {
    const { packs, enabledPackIds } = get();
    const nextEnabled = Array.from(new Set([...enabledPackIds, ...campaignEnabledPackIds]));
    syncEnabledPacks(packs, nextEnabled);
    set({ enabledPackIds: nextEnabled });
  },

  loadRemotePacks: async () => {
    set({ loadingRemote: true });
    try {
      const res = await authFetch("/api/workshop/packs");
      if (!res.ok) return;
      const data = (await res.json()) as { packs?: HomebrewPack[] };
      if (!data.packs || data.packs.length === 0) return;
      const nextEnabled = Array.from(
        new Set([...get().enabledPackIds, ...data.packs.map((p) => p.id)])
      );
      syncEnabledPacks(data.packs, nextEnabled);
      saveToLocal(data.packs);
      set({
        packs: data.packs,
        enabledPackIds: nextEnabled,
        selectedPackId: data.packs.some((p) => p.id === get().selectedPackId)
          ? get().selectedPackId
          : data.packs[0]!.id,
      });
    } catch {
      // Mantiene caché local
    } finally {
      set({ loadingRemote: false });
    }
  },

  togglePack: (packId) => {
    const { packs, enabledPackIds } = get();
    const pack = packs.find((p) => p.id === packId);
    if (!pack) return;
    const isEnabled = enabledPackIds.includes(packId);
    const nextEnabled = isEnabled
      ? enabledPackIds.filter((id) => id !== packId)
      : [...enabledPackIds, packId];
    syncEnabledPacks(packs, nextEnabled, isEnabled ? pack : undefined);
    set({ enabledPackIds: nextEnabled });
  },

  addEntryToPack: (packId, rawEntry) => {
    const parsed = HomebrewEntrySchema.safeParse(rawEntry);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Entrada homebrew inválida." };
    }
    const entry = parsed.data;
    const { packs, enabledPackIds } = get();
    let updatedPack: HomebrewPack | null = null;
    const nextPacks = packs.map((p) => {
      if (p.id !== packId) return p;
      const filtered = p.entries.filter(
        (e) => !(e.kind === entry.kind && e.data.id === entry.data.id)
      );
      updatedPack = { ...p, entries: [...filtered, entry] };
      return updatedPack;
    });
    syncEnabledPacks(nextPacks, enabledPackIds);
    saveToLocal(nextPacks);
    set({ packs: nextPacks });
    if (updatedPack) void persistPackRemote(updatedPack);
    return { ok: true };
  },

  removeEntryFromPack: (packId, entryId) => {
    const { packs, enabledPackIds } = get();
    const oldPack = packs.find((p) => p.id === packId);
    if (!oldPack) return;
    const removedEntry = oldPack.entries.find((e) => e.data.id === entryId);
    let updatedPack: HomebrewPack | null = null;
    const nextPacks = packs.map((p) => {
      if (p.id !== packId) return p;
      updatedPack = { ...p, entries: p.entries.filter((e) => e.data.id !== entryId) };
      return updatedPack;
    });
    if (removedEntry && enabledPackIds.includes(packId)) {
      removeHomebrewPackFromRegistries(
        { ...oldPack, entries: [removedEntry] },
        getSharedTargets()
      );
    }
    syncEnabledPacks(nextPacks, enabledPackIds);
    saveToLocal(nextPacks);
    set({ packs: nextPacks });
    if (updatedPack) void persistPackRemote(updatedPack);
  },

  importPackJson: (rawJson) => {
    const result = parseHomebrewPackJson(rawJson);
    if (!result.ok) return result;
    const { packs, enabledPackIds } = get();
    const incoming = result.pack;
    const previous = packs.find((p) => p.id === incoming.id);
    const nextPacks = previous
      ? packs.map((p) => (p.id === incoming.id ? incoming : p))
      : [...packs, incoming];
    const nextEnabled = enabledPackIds.includes(incoming.id)
      ? enabledPackIds
      : [...enabledPackIds, incoming.id];
    syncEnabledPacks(nextPacks, nextEnabled, previous);
    saveToLocal(nextPacks);
    set({ packs: nextPacks, enabledPackIds: nextEnabled, selectedPackId: incoming.id });
    void persistPackRemote(incoming);
    return {
      ok: true,
      message: `Pack "${incoming.name}" guardado y activado (${incoming.entries.length} entradas).`,
    };
  },

  exportPackJson: (packId) => {
    const pack = get().packs.find((p) => p.id === packId);
    return pack ? serializeHomebrewPack(pack) : null;
  },
}));
