import { z } from "zod";
import {
  projectMessageForRecipient,
  type LanguageRegistry,
  type ProjectedMessage,
} from "../languages/polyglot";

export const QuestStatusSchema = z.enum([
  "hidden",
  "active",
  "completed",
  "failed",
]);
export type QuestStatus = z.infer<typeof QuestStatusSchema>;

export const QuestObjectiveSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  done: z.boolean().default(false),
  secretUntilUnlocked: z.boolean().default(false),
});
export type QuestObjective = z.infer<typeof QuestObjectiveSchema>;

export const QuestClueSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  rawText: z.string().min(1),
  language: z.string().optional(),
  unlocked: z.boolean().default(false),
});
export type QuestClue = z.infer<typeof QuestClueSchema>;

export const CampaignQuestSchema = z.object({
  id: z.string().min(1),
  campaignId: z.string().min(1),
  title: z.string().min(1),
  category: z.enum(["principal", "secundaria", "faccion", "secreta"]),
  status: QuestStatusSchema.default("active"),
  giverNpcId: z.string().optional(),
  summary: z.string().default(""),
  objectives: z.array(QuestObjectiveSchema).default([]),
  clues: z.array(QuestClueSchema).default([]),
  rewardCopper: z.number().int().min(0).default(0),
});
export type CampaignQuest = z.infer<typeof CampaignQuestSchema>;

export const StoryTimelineEntrySchema = z.object({
  id: z.string().min(1),
  campaignId: z.string().min(1),
  actNumber: z.number().int().min(1),
  sessionNumber: z.number().int().min(1),
  title: z.string().min(1),
  publicSummary: z.string().min(1),
  dmSecretSummary: z.string().default(""),
  sceneId: z.string().optional(),
  keyDecisions: z.array(z.string()).default([]),
});
export type StoryTimelineEntry = z.infer<typeof StoryTimelineEntrySchema>;

export interface ProjectedQuestClue {
  id: string;
  title: string;
  unlocked: boolean;
  message: ProjectedMessage;
}

export interface ProjectedQuest {
  id: string;
  title: string;
  category: CampaignQuest["category"];
  status: QuestStatus;
  summary: string;
  objectives: QuestObjective[];
  clues: ProjectedQuestClue[];
  rewardCopper: number;
}

export function projectQuestForViewer(params: {
  quest: CampaignQuest;
  viewerRole: "dm" | "player";
  knownLanguages?: readonly string[];
  languageRegistry?: LanguageRegistry;
}): ProjectedQuest | null {
  const { quest, viewerRole, knownLanguages, languageRegistry } = params;
  if (viewerRole === "player" && quest.status === "hidden") {
    return null;
  }

  const objectives =
    viewerRole === "dm"
      ? quest.objectives
      : quest.objectives.filter((o) => !o.secretUntilUnlocked || o.done);

  const clues = quest.clues
    .filter((c) => viewerRole === "dm" || c.unlocked)
    .map((c) => ({
      id: c.id,
      title: c.title,
      unlocked: c.unlocked,
      message: projectMessageForRecipient({
        rawText: c.rawText,
        language: c.language,
        recipientRole: viewerRole,
        recipientKnownLanguages: knownLanguages,
        registry: languageRegistry,
      }),
    }));

  return {
    id: quest.id,
    title: quest.title,
    category: quest.category,
    status: quest.status,
    summary: quest.summary,
    objectives,
    clues,
    rewardCopper: quest.rewardCopper,
  };
}

export function projectTimelineEntryForViewer(params: {
  entry: StoryTimelineEntry;
  viewerRole: "dm" | "player";
}) {
  const { entry, viewerRole } = params;
  if (viewerRole === "dm") return entry;
  return {
    id: entry.id,
    campaignId: entry.campaignId,
    actNumber: entry.actNumber,
    sessionNumber: entry.sessionNumber,
    title: entry.title,
    publicSummary: entry.publicSummary,
    sceneId: entry.sceneId,
    keyDecisions: entry.keyDecisions,
  };
}
