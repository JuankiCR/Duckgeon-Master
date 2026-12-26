"use client";

import Link from "next/link";
import { Eye, EyeOff, MessageSquare, Users } from "lucide-react";
import {
  projectActorIdentityForViewer,
  projectDialogueNodeForViewer,
} from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useAuthStore } from "@/store/authStore";
import { useEconomyStore } from "@/store/economyStore";
import { useHudStore } from "@/store/hudStore";
import { useMapStore } from "@/store/mapStore";
import { useNarrativeStore } from "@/store/narrativeStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import type { VttSyncAction } from "@/components/vtt/useCampaignVttSync";
import { DmDialogueCreator } from "./DmDialogueCreator";

interface NpcDialogueWidgetProps {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export function NpcDialogueWidget({ onSyncAction }: NpcDialogueWidgetProps) {
  const identities = useNarrativeStore((s) => s.identities);
  const dialogues = useNarrativeStore((s) => s.dialogues);
  const activeDialogueId = useNarrativeStore((s) => s.activeDialogueId);
  const activeNodeId = useNarrativeStore((s) => s.activeNodeId);
  const revealToPlayer = useNarrativeStore((s) => s.revealToPlayer);
  const revealToAll = useNarrativeStore((s) => s.revealToAll);
  const hideActorIdentity = useNarrativeStore((s) => s.hideActorIdentity);
  const openDialogue = useNarrativeStore((s) => s.openDialogue);
  const closeDialogue = useNarrativeStore((s) => s.closeDialogue);
  const pickDialogueChoice = useNarrativeStore((s) => s.pickDialogueChoice);

  const user = useAuthStore((s) => s.user);
  const sheets = useEconomyStore((s) => s.sheets);
  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const tokens = useMapStore((s) => s.tokens);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);

  const addMessage = useSessionHudStore((s) => s.addMessage);
  const startCombat = useSessionHudStore((s) => s.startCombat);
  const toggleWidgetVisibility = useHudStore((s) => s.toggleWidgetVisibility);
  const shopOpen = useHudStore((s) => Boolean(s.widgets.shop_chest?.visible));

  const viewerToken = tokens.find((t) => t.id === selectedTokenId);
  const selectedSheet = viewerToken
    ? sheets.find((s) => s.id === viewerToken.id || `tok-${s.id}`.slice(0, 36) === viewerToken.id)
    : undefined;
  const viewerUserId = user?.id ?? viewerToken?.id ?? "tok-elara";
  const targetPlayerUserId = selectedSheet?.userId ?? viewerToken?.id ?? viewerUserId;
  const knownLanguages = viewerToken?.knownLanguages ?? ["Común"];
  const viewerRole = isDmMode ? "dm" : "player";

  const handleReveal = (entityId: string, mode: "player" | "all" | "hide") => {
    if (mode === "player") revealToPlayer(entityId, targetPlayerUserId);
    else if (mode === "all") revealToAll(entityId);
    else hideActorIdentity(entityId);

    if (activeCampaignId && onSyncAction) {
      void onSyncAction({
        type: "set_identity_visibility",
        entityId,
        mode,
        ...(mode === "player" ? { targetUserId: targetPlayerUserId } : {}),
      }).catch(() => undefined);
    }
  };

  const activeTree = dialogues.find((d) => d.id === activeDialogueId);
  const activeNode =
    activeTree && activeNodeId ? activeTree.nodes[activeNodeId] : undefined;

  if (activeTree && activeNode) {
    const speakerRecord = identities.find(
      (i) => i.entityId === activeNode.speakerEntityId
    );
    const projected = projectDialogueNodeForViewer({
      node: activeNode,
      identityRecord: speakerRecord,
      viewerRole,
      viewerUserId,
      knownLanguages,
    });

    const handleChoice = async (choiceId: string) => {
      if (activeCampaignId) {
        void authFetch("/api/narrative/dialogue-step", {
          method: "POST",
          body: JSON.stringify({
            tree: activeTree,
            currentNodeId: activeNode.id,
            choiceId,
            identityRecord: speakerRecord,
            viewerRole,
            viewerUserId,
            knownLanguages,
            skillBonus: 3,
          }),
        }).catch(() => undefined);
      }
      const outcome = pickDialogueChoice(choiceId, viewerUserId, 3);
      if (outcome.checkSummary) {
        addMessage({
          sender: viewerToken?.name ?? "Jugador",
          channel: "general",
          rawText: `Diálogo · ${outcome.checkSummary}`,
        });
      }
      for (const c of outcome.consequences) {
        if (c.kind === "open_shop" && !shopOpen) {
          toggleWidgetVisibility("shop_chest");
        } else if (c.kind === "start_combat") {
          startCombat(tokens.filter((t) => t.sceneId === activeSceneId));
        } else if (c.kind === "reveal_identity") {
          if (activeCampaignId && onSyncAction) {
            void onSyncAction({
              type: "set_identity_visibility",
              entityId: c.entityId,
              mode: c.scope === "all" ? "all" : "player",
              ...(c.scope !== "all" ? { targetUserId: targetPlayerUserId } : {}),
            }).catch(() => undefined);
          }
          addMessage({
            sender: "Sistema",
            channel: "general",
            rawText:
              c.scope === "all"
                ? "Identidad revelada al grupo."
                : `Identidad revelada únicamente a ${viewerToken?.name ?? "ti"}.`,
          });
        }
      }
    };

    return (
      <div className="flex h-full flex-col gap-2 p-2.5 text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
          <div>
            <p className="font-semibold text-amber-300">
              {projected.speakerDisplayName}
            </p>
            <p className="text-[10px] text-slate-400">
              {projected.speakerRoleLabel}
              {projected.message.language && ` · ${projected.message.language}`}
            </p>
          </div>
          <button
            type="button"
            onClick={closeDialogue}
            className="rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300"
          >
            Salir
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto rounded border border-slate-800 bg-slate-900/75 p-2.5 leading-relaxed">
          <p
            className={
              projected.message.understands
                ? "text-slate-100"
                : "font-serif tracking-wider text-purple-200"
            }
          >
            {projected.message.renderedText}
          </p>
          {!projected.message.understands && projected.message.knowsScript && (
            <p className="mt-1 text-[10px] text-sky-300">
              Reconoces la escritura {projected.message.scriptName}, pero no comprendes el idioma.
            </p>
          )}
        </div>

        <div className="space-y-1">
          {projected.choices.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => handleChoice(ch.id)}
              className="flex w-full items-center justify-between rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-left text-[11px] text-slate-200 hover:border-amber-400"
            >
              <span>{ch.label}</span>
              {ch.skillCheck && (
                <span className="ml-2 shrink-0 rounded bg-sky-500/20 px-1 text-[9px] text-sky-200">
                  CD {ch.skillCheck.dc}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-2 overflow-y-auto p-2.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-slate-400">
          Viendo como:{" "}
          <strong className="text-slate-200">
            {isDmMode ? "DM (Omnisciente)" : viewerToken?.name ?? "Jugador"}
          </strong>
        </span>
        <Link
          href="/story"
          className="text-[10px] text-amber-300 hover:underline"
        >
          Crónica →
        </Link>
      </div>

      {isDmMode && <DmDialogueCreator />}

      {identities.map((record) => {
        const view = projectActorIdentityForViewer({
          record,
          viewerRole,
          viewerUserId,
        });
        return (
          <div
            key={record.entityId}
            className="space-y-1.5 rounded border border-slate-800 bg-slate-900/75 p-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">
                  {view.displayName}
                </p>
                <p className="text-[10px] text-slate-400">
                  {view.roleLabel}
                  {view.faction && ` · ${view.faction}`}
                </p>
                {isDmMode && view.trueName && view.trueName !== view.displayName && (
                  <p className="text-[10px] text-purple-300">
                    Real (DM): {view.trueName}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => openDialogue(record.entityId)}
                className="flex shrink-0 items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[10px] text-amber-200"
              >
                <MessageSquare className="h-3 w-3" /> Hablar
              </button>
            </div>

            {isDmMode && (
              <div className="flex flex-wrap gap-1 pt-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => handleReveal(record.entityId, "player")}
                  className="inline-flex items-center gap-0.5 rounded border border-sky-500/40 bg-sky-500/15 px-1.5 py-0.5 text-sky-200"
                >
                  <Eye className="h-2.5 w-2.5" /> A {viewerToken?.name ?? "PJ"}
                </button>
                <button
                  type="button"
                  onClick={() => handleReveal(record.entityId, "all")}
                  className="inline-flex items-center gap-0.5 rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-emerald-200"
                >
                  <Users className="h-2.5 w-2.5" /> A todos
                </button>
                <button
                  type="button"
                  onClick={() => handleReveal(record.entityId, "hide")}
                  className="inline-flex items-center gap-0.5 rounded border border-slate-700 px-1.5 py-0.5 text-slate-300"
                >
                  <EyeOff className="h-2.5 w-2.5" /> Ocultar
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
