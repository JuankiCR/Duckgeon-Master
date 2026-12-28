import { create } from "zustand";
import type { CraftProposalRecord, PlayerPromptRecord } from "@engine";

export interface PromptsStoreState {
  prompts: PlayerPromptRecord[];
  craftProposals: CraftProposalRecord[];
  autoResolvePlayerSaves: boolean;
  hydratePrompts: (items: readonly PlayerPromptRecord[]) => void;
  upsertPrompt: (item: PlayerPromptRecord) => void;
  hydrateCraftProposals: (items: readonly CraftProposalRecord[]) => void;
  upsertCraftProposal: (item: CraftProposalRecord) => void;
  setAutoResolvePlayerSaves: (value: boolean) => void;
  reset: () => void;
}

export const usePromptsStore = create<PromptsStoreState>((set) => ({
  prompts: [],
  craftProposals: [],
  autoResolvePlayerSaves: false,

  hydratePrompts: (items) => set({ prompts: [...items] }),

  upsertPrompt: (item) =>
    set((state) => {
      const idx = state.prompts.findIndex((p) => p.id === item.id);
      if (idx === -1) return { prompts: [item, ...state.prompts] };
      const next = [...state.prompts];
      next[idx] = item;
      return { prompts: next };
    }),

  hydrateCraftProposals: (items) => set({ craftProposals: [...items] }),

  upsertCraftProposal: (item) =>
    set((state) => {
      const idx = state.craftProposals.findIndex((p) => p.id === item.id);
      if (idx === -1) return { craftProposals: [item, ...state.craftProposals] };
      const next = [...state.craftProposals];
      next[idx] = item;
      return { craftProposals: next };
    }),

  setAutoResolvePlayerSaves: (value) => set({ autoResolvePlayerSaves: value }),

  reset: () =>
    set({
      prompts: [],
      craftProposals: [],
      autoResolvePlayerSaves: false,
    }),
}));
