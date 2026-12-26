import { z } from "zod";
import {
  projectMessageForRecipient,
  type LanguageRegistry,
  type ProjectedMessage,
} from "../languages/polyglot";
import { rollD20, type RngFn } from "../rules/dice";
import {
  DispositionSchema,
  projectActorIdentityForViewer,
  type ActorIdentityRecord,
} from "./identities";

export const DialogueConsequenceSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("reveal_identity"),
    entityId: z.string().min(1),
    scope: z.enum(["player", "all"]),
  }),
  z.object({
    kind: z.literal("unlock_quest"),
    questId: z.string().min(1),
  }),
  z.object({
    kind: z.literal("complete_objective"),
    questId: z.string().min(1),
    objectiveId: z.string().min(1),
  }),
  z.object({
    kind: z.literal("grant_clue"),
    questId: z.string().min(1),
    clueId: z.string().min(1),
  }),
  z.object({
    kind: z.literal("open_shop"),
    shopId: z.string().min(1),
  }),
  z.object({
    kind: z.literal("start_combat"),
  }),
  z.object({
    kind: z.literal("change_disposition"),
    entityId: z.string().min(1),
    disposition: DispositionSchema,
  }),
]);
export type DialogueConsequence = z.infer<typeof DialogueConsequenceSchema>;

export const DialogueChoiceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  nextNodeId: z.string().nullable(),
  skillCheck: z
    .object({
      skill: z.string().min(1),
      dc: z.number().int().min(1),
      failureNodeId: z.string().min(1),
    })
    .optional(),
  consequences: z.array(DialogueConsequenceSchema).default([]),
});
export type DialogueChoice = z.infer<typeof DialogueChoiceSchema>;

export const DialogueNodeSchema = z.object({
  id: z.string().min(1),
  speakerEntityId: z.string().min(1),
  rawText: z.string().min(1),
  language: z.string().optional(),
  choices: z.array(DialogueChoiceSchema).default([]),
});
export type DialogueNode = z.infer<typeof DialogueNodeSchema>;

export const DialogueTreeSchema = z.object({
  id: z.string().min(1),
  npcEntityId: z.string().min(1),
  title: z.string().min(1),
  startNodeId: z.string().min(1),
  nodes: z.record(z.string(), DialogueNodeSchema),
});
export type DialogueTree = z.infer<typeof DialogueTreeSchema>;

export interface ProjectedDialogueNode {
  id: string;
  speakerDisplayName: string;
  speakerRoleLabel: string;
  isIdentityRevealed: boolean;
  message: ProjectedMessage;
  choices: DialogueChoice[];
}

export function projectDialogueNodeForViewer(params: {
  node: DialogueNode;
  identityRecord?: ActorIdentityRecord;
  viewerRole: "dm" | "player";
  viewerUserId?: string;
  knownLanguages?: readonly string[];
  languageRegistry?: LanguageRegistry;
}): ProjectedDialogueNode {
  const identity = params.identityRecord
    ? projectActorIdentityForViewer({
        record: params.identityRecord,
        viewerRole: params.viewerRole,
        viewerUserId: params.viewerUserId,
      })
    : null;

  return {
    id: params.node.id,
    speakerDisplayName: identity?.displayName ?? params.node.speakerEntityId,
    speakerRoleLabel: identity?.roleLabel ?? "PNJ",
    isIdentityRevealed: identity?.isIdentityRevealed ?? false,
    message: projectMessageForRecipient({
      rawText: params.node.rawText,
      language: params.node.language,
      recipientRole: params.viewerRole,
      recipientKnownLanguages: params.knownLanguages,
      registry: params.languageRegistry,
    }),
    choices: params.node.choices,
  };
}

export interface EvaluateDialogueChoiceResult {
  nextNodeId: string | null;
  checkResult?: {
    skill: string;
    dc: number;
    rollNatural: number;
    rollTotal: number;
    success: boolean;
  };
  triggeredConsequences: DialogueConsequence[];
}

export function evaluateDialogueChoice(params: {
  choice: DialogueChoice;
  skillBonus?: number;
  rng?: RngFn;
}): EvaluateDialogueChoiceResult {
  const { choice, skillBonus = 0, rng } = params;

  if (!choice.skillCheck) {
    return {
      nextNodeId: choice.nextNodeId,
      triggeredConsequences: choice.consequences,
    };
  }

  const roll = rollD20({ modifier: skillBonus, rng });
  const success = roll.total >= choice.skillCheck.dc;
  return {
    nextNodeId: success ? choice.nextNodeId : choice.skillCheck.failureNodeId,
    checkResult: {
      skill: choice.skillCheck.skill,
      dc: choice.skillCheck.dc,
      rollNatural: roll.natural,
      rollTotal: roll.total,
      success,
    },
    triggeredConsequences: success ? choice.consequences : [],
  };
}
