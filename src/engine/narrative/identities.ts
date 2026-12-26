import { z } from "zod";

export const DispositionSchema = z.enum([
  "friendly",
  "neutral",
  "hostile",
  "mysterious",
]);
export type Disposition = z.infer<typeof DispositionSchema>;

export const ActorIdentityRecordSchema = z.object({
  entityId: z.string().min(1),
  campaignId: z.string().min(1),
  publicProfile: z.object({
    displayName: z.string().min(1),
    title: z.string().default("Desconocido"),
    disposition: DispositionSchema.default("mysterious"),
    avatarUrl: z.string().max(512).optional(),
  }),
  trueProfile: z.object({
    trueName: z.string().min(1),
    role: z.string().min(1),
    faction: z.string().optional(),
    disposition: DispositionSchema.default("neutral"),
    secretNotes: z.string().default(""),
  }),
  revealedToAll: z.boolean().default(false),
  revealedToUserIds: z.array(z.string()).default([]),
});
export type ActorIdentityRecord = z.infer<typeof ActorIdentityRecordSchema>;

export interface ProjectedActorIdentity {
  entityId: string;
  displayName: string;
  roleLabel: string;
  disposition: Disposition;
  isIdentityRevealed: boolean;
  faction?: string;
  /** Solo presente para `viewerRole === "dm"` */
  trueName?: string;
  secretNotes?: string;
  revealedToAll?: boolean;
  revealedToUserIds?: string[];
}

/**
 * Proyección Zero-Leak de identidad de PNJ / actor.
 * - Jugador sin revelación: recibe SOLO el perfil público (jamás trueName, faction ni secretNotes).
 * - Jugador con revelación individual o global: recibe nombre/rol/facción reales, jamás secretNotes.
 * - DM: recibe ambos perfiles y notas secretas.
 */
export function projectActorIdentityForViewer(params: {
  record: ActorIdentityRecord;
  viewerRole: "dm" | "player";
  viewerUserId?: string;
}): ProjectedActorIdentity {
  const { record, viewerRole, viewerUserId } = params;

  if (viewerRole === "dm") {
    return {
      entityId: record.entityId,
      displayName: record.publicProfile.displayName,
      roleLabel: record.trueProfile.role,
      disposition: record.trueProfile.disposition,
      isIdentityRevealed: record.revealedToAll,
      faction: record.trueProfile.faction,
      trueName: record.trueProfile.trueName,
      secretNotes: record.trueProfile.secretNotes,
      revealedToAll: record.revealedToAll,
      revealedToUserIds: [...record.revealedToUserIds],
    };
  }

  const revealed =
    record.revealedToAll ||
    Boolean(viewerUserId && record.revealedToUserIds.includes(viewerUserId));

  if (revealed) {
    return {
      entityId: record.entityId,
      displayName: record.trueProfile.trueName,
      roleLabel: record.trueProfile.role,
      disposition: record.trueProfile.disposition,
      isIdentityRevealed: true,
      faction: record.trueProfile.faction,
    };
  }

  return {
    entityId: record.entityId,
    displayName: record.publicProfile.displayName,
    roleLabel: record.publicProfile.title,
    disposition: record.publicProfile.disposition,
    isIdentityRevealed: false,
  };
}

export function revealIdentityToPlayer(
  record: ActorIdentityRecord,
  userId: string
): ActorIdentityRecord {
  if (record.revealedToUserIds.includes(userId)) return record;
  return {
    ...record,
    revealedToUserIds: [...record.revealedToUserIds, userId],
  };
}

export function revealIdentityToAll(
  record: ActorIdentityRecord
): ActorIdentityRecord {
  return { ...record, revealedToAll: true };
}

export function hideIdentity(record: ActorIdentityRecord): ActorIdentityRecord {
  return {
    ...record,
    revealedToAll: false,
    revealedToUserIds: [],
  };
}
