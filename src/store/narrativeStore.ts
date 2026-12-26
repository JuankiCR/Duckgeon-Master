import { create } from "zustand";
import {
  evaluateDialogueChoice,
  hideIdentity,
  revealIdentityToAll,
  revealIdentityToPlayer,
  type ActorIdentityRecord,
  type CampaignQuest,
  type DialogueConsequence,
  type DialogueTree,
  type QuestStatus,
  type StoryTimelineEntry,
} from "@engine";

function buildInitialIdentities(): ActorIdentityRecord[] {
  return [
    {
      entityId: "npc-grom",
      campaignId: "demo-camp",
      publicProfile: {
        displayName: 'Grom "Ojo de Ágata"',
        title: "Tabernero",
        disposition: "friendly",
      },
      trueProfile: {
        trueName: 'Grom "Ojo de Ágata"',
        role: "Veterano / Mercader",
        faction: "Guardia de Villaplateada",
        disposition: "friendly",
        secretNotes: "Recompensará al grupo con 250 po si recuperan el Relicario.",
      },
      revealedToAll: true,
      revealedToUserIds: [],
    },
    {
      entityId: "npc-malakor",
      campaignId: "demo-camp",
      publicProfile: {
        displayName: "Figura Encapuchada",
        title: "Desconocido",
        disposition: "mysterious",
      },
      trueProfile: {
        trueName: "Malakor el Nigromante",
        role: "Líder de Culto",
        faction: "Culto del Ojo Carmesí",
        disposition: "hostile",
        secretNotes: "Planea corromper el Relicario del Sol Naciente en el Sanctum.",
      },
      revealedToAll: false,
      revealedToUserIds: [],
    },
  ];
}

function buildInitialDialogues(): DialogueTree[] {
  return [
    {
      id: "dlg-grom",
      npcEntityId: "npc-grom",
      title: "Conversación con Grom",
      startNodeId: "start",
      nodes: {
        start: {
          id: "start",
          speakerEntityId: "npc-grom",
          rawText:
            "¡Bienvenidos al Jabalí Tuerto! ¿Buscáis suministros o noticias del Relicario?",
          choices: [
            {
              id: "c-shop",
              label: "Muéstrame tu mercancía",
              nextNodeId: null,
              consequences: [{ kind: "open_shop", shopId: "shop-grom" }],
            },
            {
              id: "c-persuade",
              label: "Pedir pistas sobre el atajo (Persuasión CD 12)",
              nextNodeId: "hint_ok",
              skillCheck: { skill: "Persuasión", dc: 12, failureNodeId: "hint_fail" },
              consequences: [
                { kind: "complete_objective", questId: "q-relic", objectiveId: "o-1" },
                { kind: "grant_clue", questId: "q-relic", clueId: "clue-shortcut" },
              ],
            },
            { id: "c-bye", label: "Volveré luego", nextNodeId: null, consequences: [] },
          ],
        },
        hint_ok: {
          id: "hint_ok",
          speakerEntityId: "npc-grom",
          rawText: "Susurro en enano: seguid el sendero antiguo, cuidado con el foso.",
          language: "Enano",
          choices: [{ id: "c-end", label: "Gracias, Grom", nextNodeId: null, consequences: [] }],
        },
        hint_fail: {
          id: "hint_fail",
          speakerEntityId: "npc-grom",
          rawText: "No puedo hablar de eso frente a tantos oídos.",
          choices: [{ id: "c-end2", label: "Entendido", nextNodeId: null, consequences: [] }],
        },
      },
    },
    {
      id: "dlg-malakor",
      npcEntityId: "npc-malakor",
      title: "Encuentro con la Figura Encapuchada",
      startNodeId: "start",
      nodes: {
        start: {
          id: "start",
          speakerEntityId: "npc-malakor",
          rawText: "El ojo despierta cuando la sangre del alba toca el altar.",
          language: "Abisal",
          choices: [
            {
              id: "c-insight",
              label: "Examinar su símbolo bajo la capucha (Perspicacia CD 13)",
              nextNodeId: "revealed",
              skillCheck: { skill: "Perspicacia", dc: 13, failureNodeId: "unmasked_fail" },
              consequences: [
                { kind: "reveal_identity", entityId: "npc-malakor", scope: "player" },
                { kind: "unlock_quest", questId: "q-cult-secret" },
              ],
            },
            {
              id: "c-attack",
              label: "¡Desenvainar armas!",
              nextNodeId: null,
              consequences: [{ kind: "start_combat" }],
            },
          ],
        },
        revealed: {
          id: "revealed",
          speakerEntityId: "npc-malakor",
          rawText: "Así que me habéis reconocido... pero el ritual ya ha comenzado.",
          choices: [
            {
              id: "c-fight",
              label: "Detenerlo (Iniciar combate)",
              nextNodeId: null,
              consequences: [{ kind: "start_combat" }],
            },
          ],
        },
        unmasked_fail: {
          id: "unmasked_fail",
          speakerEntityId: "npc-malakor",
          rawText: "Solo veis sombras danzando bajo su capucha.",
          choices: [{ id: "c-close", label: "Retroceder", nextNodeId: null, consequences: [] }],
        },
      },
    },
  ];
}

function buildInitialQuests(): CampaignQuest[] {
  return [
    {
      id: "q-relic",
      campaignId: "demo-camp",
      title: "El Relicario del Sol Naciente",
      category: "principal",
      status: "active",
      giverNpcId: "npc-grom",
      summary: "Recupera la reliquia robada del templo de Villaplateada.",
      objectives: [
        { id: "o-1", text: "Hablar con Grom en la taberna", done: false, secretUntilUnlocked: false },
        { id: "o-2", text: "Cruzar el Sendero de los Susurros", done: false, secretUntilUnlocked: false },
        { id: "o-3", text: "Recuperar el relicario en el Sanctum", done: false, secretUntilUnlocked: false },
      ],
      clues: [
        {
          id: "clue-shortcut",
          title: "Nota de Grom",
          rawText: "La trampilla está junto al matorral del centro del camino.",
          language: "Enano",
          unlocked: false,
        },
      ],
      rewardCopper: 25000,
    },
    {
      id: "q-runes",
      campaignId: "demo-camp",
      title: "Pista en lengua antigua",
      category: "secundaria",
      status: "active",
      summary: "Descifra las runas halladas en la Cámara de los Espejos.",
      objectives: [
        { id: "o-4", text: "Traducir las runas Dracónicas", done: false, secretUntilUnlocked: false },
      ],
      clues: [
        {
          id: "clue-draconic",
          title: "Inscripción del Altar",
          rawText: "Sol, luego Fuego, luego Agua abren la puerta sellada.",
          language: "Dracónico",
          unlocked: true,
        },
      ],
      rewardCopper: 5000,
    },
    {
      id: "q-cult-secret",
      campaignId: "demo-camp",
      title: "La Conspiración del Ojo Carmesí",
      category: "secreta",
      status: "hidden",
      summary: "Investigación oculta sobre Malakor y su culto.",
      objectives: [
        { id: "o-s1", text: "Confirmar la identidad de Malakor", done: false, secretUntilUnlocked: false },
      ],
      clues: [],
      rewardCopper: 10000,
    },
  ];
}

function buildInitialTimeline(): StoryTimelineEntry[] {
  return [
    {
      id: "tl-1",
      campaignId: "demo-camp",
      actNumber: 1,
      sessionNumber: 1,
      title: "Refugio en el Jabalí Tuerto",
      publicSummary: "El grupo acepta el encargo de Grom durante la tormenta.",
      dmSecretSummary: "Un espía del culto observaba desde la mesa del fondo.",
      sceneId: "scene-tavern",
      keyDecisions: ["Aceptaron buscar el Relicario sin pedir adelanto."],
    },
    {
      id: "tl-2",
      campaignId: "demo-camp",
      actNumber: 1,
      sessionNumber: 2,
      title: "Sombras en el Sendero",
      publicSummary: "El grupo se interna en la niebla hacia las ruinas.",
      dmSecretSummary: "Malakor dejó 3 goblins y un lobo vigilando el foso oculto.",
      sceneId: "scene-forest",
      keyDecisions: ["Decidieron avanzar de noche."],
    },
  ];
}

export interface DialoguePickResult {
  checkSummary?: string;
  consequences: DialogueConsequence[];
  closed: boolean;
}

export interface NarrativeStoreState {
  identities: ActorIdentityRecord[];
  dialogues: DialogueTree[];
  quests: CampaignQuest[];
  timeline: StoryTimelineEntry[];
  activeDialogueId: string | null;
  activeNodeId: string | null;

  revealToPlayer: (entityId: string, userId: string) => void;
  revealToAll: (entityId: string) => void;
  hideActorIdentity: (entityId: string) => void;
  openDialogue: (npcEntityId: string) => void;
  closeDialogue: () => void;
  pickDialogueChoice: (
    choiceId: string,
    viewerUserId: string,
    skillBonus?: number
  ) => DialoguePickResult;
  setQuestStatus: (questId: string, status: QuestStatus) => void;
  toggleQuestObjective: (questId: string, objectiveId: string) => void;
  unlockQuestClue: (questId: string, clueId: string) => void;
  addTimelineEntry: (entry: Omit<StoryTimelineEntry, "id">) => void;
  upsertIdentity: (identity: ActorIdentityRecord) => void;
  upsertQuest: (quest: CampaignQuest) => void;
  upsertDialogue: (dialogue: DialogueTree) => void;
  clearNarrativeState: () => void;
  hydrateNarrative: (payload: {
    identities?: ActorIdentityRecord[];
    dialogues?: DialogueTree[];
    quests?: CampaignQuest[];
    timeline?: StoryTimelineEntry[];
  }) => void;
  resetNarrativeDemo: () => void;
}

export const useNarrativeStore = create<NarrativeStoreState>((set, get) => ({
  identities: [],
  dialogues: [],
  quests: [],
  timeline: [],
  activeDialogueId: null,
  activeNodeId: null,

  revealToPlayer: (entityId, userId) =>
    set((state) => ({
      identities: state.identities.map((rec) =>
        rec.entityId === entityId ? revealIdentityToPlayer(rec, userId) : rec
      ),
    })),

  revealToAll: (entityId) =>
    set((state) => ({
      identities: state.identities.map((rec) =>
        rec.entityId === entityId ? revealIdentityToAll(rec) : rec
      ),
    })),

  hideActorIdentity: (entityId) =>
    set((state) => ({
      identities: state.identities.map((rec) =>
        rec.entityId === entityId ? hideIdentity(rec) : rec
      ),
    })),

  openDialogue: (npcEntityId) => {
    const tree = get().dialogues.find((d) => d.npcEntityId === npcEntityId);
    if (!tree) return;
    set({ activeDialogueId: tree.id, activeNodeId: tree.startNodeId });
  },

  closeDialogue: () => set({ activeDialogueId: null, activeNodeId: null }),

  pickDialogueChoice: (choiceId, viewerUserId, skillBonus = 3) => {
    const state = get();
    const tree = state.dialogues.find((d) => d.id === state.activeDialogueId);
    const node = tree && state.activeNodeId ? tree.nodes[state.activeNodeId] : undefined;
    const choice = node?.choices.find((c) => c.id === choiceId);
    if (!tree || !choice) return { consequences: [], closed: false };

    const res = evaluateDialogueChoice({ choice, skillBonus });
    for (const c of res.triggeredConsequences) {
      if (c.kind === "reveal_identity") {
        if (c.scope === "all") state.revealToAll(c.entityId);
        else state.revealToPlayer(c.entityId, viewerUserId);
      } else if (c.kind === "unlock_quest") {
        state.setQuestStatus(c.questId, "active");
      } else if (c.kind === "complete_objective") {
        set((st) => ({
          quests: st.quests.map((q) =>
            q.id !== c.questId
              ? q
              : {
                  ...q,
                  objectives: q.objectives.map((o) =>
                    o.id === c.objectiveId ? { ...o, done: true } : o
                  ),
                }
          ),
        }));
      } else if (c.kind === "grant_clue") {
        state.unlockQuestClue(c.questId, c.clueId);
      } else if (c.kind === "change_disposition") {
        set((st) => ({
          identities: st.identities.map((rec) =>
            rec.entityId === c.entityId
              ? {
                  ...rec,
                  publicProfile: { ...rec.publicProfile, disposition: c.disposition },
                }
              : rec
          ),
        }));
      }
    }

    const closed = !res.nextNodeId;
    set({
      activeDialogueId: closed ? null : tree.id,
      activeNodeId: res.nextNodeId,
    });

    const checkSummary = res.checkResult
      ? `${res.checkResult.skill} ${res.checkResult.rollTotal} vs CD ${res.checkResult.dc} (${res.checkResult.success ? "Éxito" : "Fallo"})`
      : undefined;

    return {
      checkSummary,
      consequences: res.triggeredConsequences,
      closed,
    };
  },

  setQuestStatus: (questId, status) =>
    set((state) => ({
      quests: state.quests.map((q) =>
        q.id === questId ? { ...q, status } : q
      ),
    })),

  toggleQuestObjective: (questId, objectiveId) =>
    set((state) => ({
      quests: state.quests.map((q) =>
        q.id !== questId
          ? q
          : {
              ...q,
              objectives: q.objectives.map((o) =>
                o.id === objectiveId ? { ...o, done: !o.done } : o
              ),
            }
      ),
    })),

  unlockQuestClue: (questId, clueId) =>
    set((state) => ({
      quests: state.quests.map((q) =>
        q.id !== questId
          ? q
          : {
              ...q,
              clues: q.clues.map((cl) =>
                cl.id === clueId ? { ...cl, unlocked: true } : cl
              ),
            }
      ),
    })),

  addTimelineEntry: (entry) =>
    set((state) => ({
      timeline: [
        ...state.timeline,
        { ...entry, id: `tl-${Date.now().toString(36)}` },
      ],
    })),

  upsertIdentity: (identity) =>
    set((state) => {
      const exists = state.identities.some((i) => i.entityId === identity.entityId);
      return {
        identities: exists
          ? state.identities.map((i) =>
              i.entityId === identity.entityId ? identity : i
            )
          : [...state.identities, identity],
      };
    }),

  upsertQuest: (quest) =>
    set((state) => {
      const exists = state.quests.some((q) => q.id === quest.id);
      return {
        quests: exists
          ? state.quests.map((q) => (q.id === quest.id ? quest : q))
          : [...state.quests, quest],
      };
    }),

  upsertDialogue: (dialogue) =>
    set((state) => {
      const exists = state.dialogues.some((d) => d.id === dialogue.id);
      return {
        dialogues: exists
          ? state.dialogues.map((d) => (d.id === dialogue.id ? dialogue : d))
          : [...state.dialogues, dialogue],
      };
    }),

  clearNarrativeState: () =>
    set({
      identities: [],
      dialogues: [],
      quests: [],
      timeline: [],
      activeDialogueId: null,
      activeNodeId: null,
    }),

  hydrateNarrative: (payload) =>
    set((state) => ({
      identities: payload.identities ?? state.identities,
      dialogues: payload.dialogues ?? state.dialogues,
      quests: payload.quests ?? state.quests,
      timeline: payload.timeline ?? state.timeline,
    })),

  resetNarrativeDemo: () =>
    set({
      identities: buildInitialIdentities(),
      dialogues: buildInitialDialogues(),
      quests: buildInitialQuests(),
      timeline: buildInitialTimeline(),
      activeDialogueId: null,
      activeNodeId: null,
    }),
}));
