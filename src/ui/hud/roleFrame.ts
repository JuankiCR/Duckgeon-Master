export type TokenEntityType = "character" | "npc" | "monster";

export interface TokenRoleMeta {
  label: string;
  shortLabel: string;
  hexColor: string;
  ringClass: string;
  borderClass: string;
  badgeClass: string;
}

const ROLE_META: Record<TokenEntityType, TokenRoleMeta> = {
  character: {
    label: "Personaje",
    shortLabel: "PJ",
    hexColor: "#38bdf8",
    ringClass: "ring-2 ring-sky-400",
    borderClass: "border-sky-400/70",
    badgeClass: "border-sky-400/50 bg-sky-500/20 text-sky-200",
  },
  npc: {
    label: "PNJ Aliado",
    shortLabel: "PNJ",
    hexColor: "#10b981",
    ringClass: "ring-2 ring-emerald-400",
    borderClass: "border-emerald-400/70",
    badgeClass: "border-emerald-400/50 bg-emerald-500/20 text-emerald-200",
  },
  monster: {
    label: "Enemigo",
    shortLabel: "Enemigo",
    hexColor: "#ef4444",
    ringClass: "ring-2 ring-rose-500",
    borderClass: "border-rose-500/70",
    badgeClass: "border-rose-500/50 bg-rose-500/20 text-rose-200",
  },
};

export function getTokenRoleMeta(entityType: TokenEntityType): TokenRoleMeta {
  return ROLE_META[entityType] ?? ROLE_META.character;
}
