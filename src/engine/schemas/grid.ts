import { z } from "zod";
import { LightingLevelSchema } from "../extensibility/modifiers";

export const GridTypeSchema = z.enum(["hex", "square"]);
export type GridType = z.infer<typeof GridTypeSchema>;

export const HexOrientationSchema = z.enum(["pointy", "flat"]);
export type HexOrientation = z.infer<typeof HexOrientationSchema>;

export const SquareDiagonalRuleSchema = z.enum(["5e_standard", "5_10_5"]);
export type SquareDiagonalRule = z.infer<typeof SquareDiagonalRuleSchema>;

export const AxialCoordSchema = z.object({
  q: z.number().int(),
  r: z.number().int(),
});
export type AxialCoord = z.infer<typeof AxialCoordSchema>;

export const SquareCoordSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
});
export type SquareCoord = z.infer<typeof SquareCoordSchema>;

export const SceneEnvironmentSchema = z.object({
  lighting: LightingLevelSchema.default("bright"),
  weatherId: z.string().min(1).default("despejado"),
  customEffectIds: z.array(z.string().min(1)).default([]),
});
export type SceneEnvironment = z.infer<typeof SceneEnvironmentSchema>;
