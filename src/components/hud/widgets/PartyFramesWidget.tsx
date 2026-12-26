"use client";

import { Eye } from "lucide-react";
import { useMapStore } from "@/store/mapStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { getTokenRoleMeta } from "@/ui/hud/roleFrame";

export function PartyFramesWidget() {
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const tokens = useMapStore((s) => s.tokens);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);
  const perspectiveTokenId = useMapStore((s) => s.perspectiveTokenId);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const selectToken = useMapStore((s) => s.selectToken);
  const setPerspectiveTokenId = useMapStore((s) => s.setPerspectiveTokenId);

  const inCombat = useSessionHudStore((s) => s.inCombat);
  const initiativeOrder = useSessionHudStore((s) => s.initiativeOrder);
  const activeTurnIndex = useSessionHudStore((s) => s.activeTurnIndex);

  const activeTurnTokenId = inCombat
    ? initiativeOrder[activeTurnIndex]?.tokenId
    : undefined;
  const party = tokens.filter(
    (t) => t.sceneId === activeSceneId && t.entityType === "character"
  );

  return (
    <div className="flex h-full flex-col gap-1.5 overflow-y-auto p-2 text-xs">
      {party.length === 0 && (
        <p className="text-[11px] text-slate-400">Sin PJs en esta escena.</p>
      )}
      {party.map((member) => {
        const hpPct = Math.max(
          0,
          Math.min(100, (member.currentHp / member.maxHp) * 100)
        );
        const isSelected = member.id === selectedTokenId;
        const isTurn = member.id === activeTurnTokenId;
        const isPerspective = perspectiveTokenId === member.id;
        const roleMeta = getTokenRoleMeta(member.entityType);

        return (
          <div
            key={member.id}
            onClick={() => selectToken(member.id)}
            className={`cursor-pointer rounded-lg border p-1.5 transition-colors ${
              isTurn
                ? "border-amber-400 bg-amber-500/15"
                : isSelected
                  ? "border-sky-400/70 bg-sky-500/10"
                  : "border-slate-800 bg-slate-900/70 hover:border-slate-700"
            }`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                {member.avatarUrl ? (
                  <img
                    src={member.avatarUrl}
                    alt={member.name}
                    className={`h-6 w-6 shrink-0 rounded-full object-cover ${roleMeta.ringClass}`}
                  />
                ) : (
                  <div
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-slate-950 ${roleMeta.ringClass}`}
                    style={{ backgroundColor: member.color || roleMeta.hexColor }}
                  >
                    {member.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <span className="truncate font-medium text-slate-100">
                  {member.name}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {isDmMode && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPerspectiveTokenId(isPerspective ? null : member.id);
                    }}
                    className={`rounded p-0.5 ${
                      isPerspective
                        ? "bg-amber-500/30 text-amber-200"
                        : "text-slate-400 hover:text-white"
                    }`}
                    title="Ver línea de visión de este PJ"
                  >
                    <Eye className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded bg-slate-800">
              <div
                className="h-full bg-emerald-500"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-400">
              <span>
                {member.currentHp}/{member.maxHp} PG
              </span>
              {member.activeEffectIds.length > 0 && (
                <span className="text-purple-300">
                  {member.activeEffectIds.length} ef.
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
