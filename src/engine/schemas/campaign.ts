import { z } from "zod";
import {
  GridTypeSchema,
  HexOrientationSchema,
  SceneEnvironmentSchema,
  SquareDiagonalRuleSchema,
} from "./grid";

export const MortalityPolicySchema = z.enum([
  "standard",
  "gritty",
  "permadeath",
]);
export type MortalityPolicy = z.infer<typeof MortalityPolicySchema>;

export const MortalityStateSchema = z.enum([
  "alive",
  "dying",
  "stabilized",
  "dead",
  "permadead",
]);
export type MortalityState = z.infer<typeof MortalityStateSchema>;

export const IdentityPublicProfileSchema = z.object({
  displayName: z.string().min(1),
  avatarUrl: z.string().url().optional(),
  disposition: z.enum(["friendly", "neutral", "hostile", "mysterious"]),
});
export type IdentityPublicProfile = z.infer<typeof IdentityPublicProfileSchema>;

export const IdentityTrueProfileSchema = z.object({
  trueName: z.string().min(1),
  trueAvatarUrl: z.string().url().optional(),
  role: z.string().min(1),
  faction: z.string().optional(),
  secretNotes: z.string().default(""),
});
export type IdentityTrueProfile = z.infer<typeof IdentityTrueProfileSchema>;

export const CampaignSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  joinCode: z.string().min(4),
  dmUserId: z.string().min(1),
  dmName: z.string().min(1),
  description: z.string().default(""),
  isPublic: z.boolean().default(false),
  sessionStatus: z.enum(["prep", "live", "paused"]).default("prep"),
  mortalityPolicy: MortalityPolicySchema.default("standard"),
  defaultGridType: GridTypeSchema.default("hex"),
  activeSceneId: z.string().nullable().optional(),
  memberUserIds: z.array(z.string()).default([]),
  enabledPackIds: z.array(z.string()).default(["pack-base-srd5e"]),
});
export type Campaign = z.infer<typeof CampaignSchema>;

export const ScenePublicSchema = z.object({
  id: z.string().min(1),
  campaignId: z.string().min(1),
  name: z.string().min(1),
  gridType: GridTypeSchema.default("hex"),
  hexOrientation: HexOrientationSchema.default("pointy"),
  squareDiagonalRule: SquareDiagonalRuleSchema.default("5e_standard"),
  cols: z.number().int().min(5).max(120),
  rows: z.number().int().min(5).max(120),
  cellSizePx: z.number().int().min(20).max(128).default(48),
  hasFog: z.boolean().default(true),
  environment: SceneEnvironmentSchema.default({
    lighting: "bright",
    weatherId: "despejado",
    customEffectIds: [],
  }),
  tilesJson: z.string().default("{}"),
  revealedCellsJson: z.string().default("[]"),
});
export type ScenePublic = z.infer<typeof ScenePublicSchema>;

export const TokenPublicSchema = z.object({
  id: z.string().min(1),
  campaignId: z.string().min(1),
  sceneId: z.string().min(1),
  entityType: z.enum(["character", "monster", "npc"]),
  displayName: z.string().min(1),
  avatarUrl: z.string().optional(),
  coordX: z.number().int(),
  coordY: z.number().int(),
  sizeCells: z.number().int().min(1).max(4).default(1),
  currentHp: z.number().int().min(0),
  maxHp: z.number().int().min(1),
  armorClass: z.number().int().min(0),
  activeEffectIds: z.array(z.string()).default([]),
  mortalityState: MortalityStateSchema.default("alive"),
  isVisible: z.boolean().default(true),
});
export type TokenPublic = z.infer<typeof TokenPublicSchema>;
