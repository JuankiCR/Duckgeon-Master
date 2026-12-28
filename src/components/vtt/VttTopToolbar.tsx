"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Compass,
  Dices,
  DoorOpen,
  Eraser,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  Grid3x3,
  Hammer,
  Hand,
  Hexagon,
  Lock,
  MessageSquare,
  MousePointer2,
  Package,
  Paintbrush,
  Pause,
  Play,
  Plus,
  Radio,
  Redo2,
  Ruler,
  ScrollText,
  SlidersHorizontal,
  Store,
  Swords,
  Undo2,
  Unlock,
} from "lucide-react";
import { useMapStore, type VttTool } from "@/store/mapStore";
import { useHudStore, type HudPresetId, type ViewportSize } from "@/store/hudStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { useEconomyStore } from "@/store/economyStore";
import { usePromptsStore } from "@/store/promptsStore";
import type { RealtimeStatus, VttSyncAction } from "./useCampaignVttSync";

const TOOLS: ReadonlyArray<{ id: VttTool; label: string; icon: typeof MousePointer2; dmOnly?: boolean }> = [
  { id: "select", label: "Sel", icon: MousePointer2 },
  { id: "pan", label: "Mover", icon: Hand },
  { id: "paint", label: "Pintar", icon: Paintbrush, dmOnly: true },
  { id: "erase", label: "Borrar", icon: Eraser, dmOnly: true },
  { id: "fog_reveal", label: "Luz+", icon: Eye, dmOnly: true },
  { id: "fog_hide", label: "Niebla", icon: EyeOff, dmOnly: true },
  { id: "portal", label: "Portal", icon: DoorOpen, dmOnly: true },
  { id: "aoe", label: "AoE", icon: Flame },
  { id: "measure", label: "Regla", icon: Ruler },
  { id: "ping", label: "Ping", icon: Radio },
];

const PRESETS: ReadonlyArray<{ id: HudPresetId; label: string; dmOnly?: boolean }> = [
  { id: "exploration", label: "Exploración" },
  { id: "combat", label: "Combate" },
  { id: "roleplay", label: "Roleplay" },
  { id: "builder", label: "Constructor", dmOnly: true },
];

interface VttTopToolbarProps {
  viewport: ViewportSize;
  campaignId?: string;
  joinCode?: string;
  viewerRole?: "dm" | "player";
  sessionStatus?: string;
  realtimeStatus?: RealtimeStatus;
  onUpdateSessionStatus?: (next: "lobby" | "activa" | "pausada") => Promise<void>;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
  onOpenPromptsModal?: () => void;
  onOpenPacksModal?: () => void;
  onOpenCraftProposalModal?: () => void;
}

export function VttTopToolbar({
  viewport,
  campaignId,
  joinCode,
  viewerRole = "player",
  sessionStatus,
  realtimeStatus = "connecting",
  onUpdateSessionStatus,
  onSyncAction,
  onOpenPromptsModal,
  onOpenPacksModal,
  onOpenCraftProposalModal,
}: VttTopToolbarProps) {
  const scenes = useMapStore((s) => s.scenes);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const activeTool = useMapStore((s) => s.activeTool);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const performanceMode = useMapStore((s) => s.performanceMode);
  const undoCount = useMapStore((s) => s.undoStacks[s.activeSceneId]?.length ?? 0);
  const redoCount = useMapStore((s) => s.redoStacks[s.activeSceneId]?.length ?? 0);

  const setActiveScene = useMapStore((s) => s.setActiveScene);
  const createScene = useMapStore((s) => s.createScene);
  const updateActiveScene = useMapStore((s) => s.updateActiveScene);
  const setTool = useMapStore((s) => s.setTool);
  const setIsDmMode = useMapStore((s) => s.setIsDmMode);
  const setPerformanceMode = useMapStore((s) => s.setPerformanceMode);
  const undo = useMapStore((s) => s.undo);
  const redo = useMapStore((s) => s.redo);

  const activePreset = useHudStore((s) => s.activePreset);
  const isEditMode = useHudStore((s) => s.isEditMode);
  const applyPreset = useHudStore((s) => s.applyPreset);
  const setEditMode = useHudStore((s) => s.setEditMode);
  const toggleWidgetVisibility = useHudStore((s) => s.toggleWidgetVisibility);
  const setWidgetVisibility = useHudStore((s) => s.setWidgetVisibility);
  const editorOpen = useHudStore((s) => Boolean(s.widgets.dm_editor?.visible));
  const sheetOpen = useHudStore((s) => Boolean(s.widgets.character_sheet?.visible));
  const shopOpen = useHudStore((s) => Boolean(s.widgets.shop_chest?.visible));
  const dialogueOpen = useHudStore((s) => Boolean(s.widgets.npc_dialogue?.visible));
  const movementPaused = useSessionHudStore((s) => s.movementPaused);
  const setMovementPaused = useSessionHudStore((s) => s.setMovementPaused);
  const inCombat = useSessionHudStore((s) => s.inCombat);
  const combatPhase = useSessionHudStore((s) => s.combatPhase);
  const beginInitiativePhase = useSessionHudStore((s) => s.beginInitiativePhase);
  const tokens = useMapStore((s) => s.tokens);
  const sheets = useEconomyStore((s) => s.sheets);
  const pendingPromptsCount = usePromptsStore(
    (s) => s.prompts.filter((p) => p.status === "pending").length
  );
  const pendingCraftCount = usePromptsStore(
    (s) => s.craftProposals.filter((p) => p.status === "pending").length
  );

  const activeScene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0] ?? null;
  const visibleTools = TOOLS.filter((t) => !t.dmOnly || isDmMode);
  const visiblePresets = PRESETS.filter((p) => !p.dmOnly || isDmMode);
  const canToggleDmView = viewerRole === "dm";

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#101620] px-3 py-2 text-xs">
      <div className="flex items-center gap-1.5">
        <Link
          href={campaignId ? `/campaigns/${campaignId}` : "/"}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:border-amber-500/50 hover:text-amber-300"
          title="Volver al Lobby"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>

        {activeScene && (
          <>
            <select
              value={activeScene.id}
              onChange={(e) => {
                setActiveScene(e.target.value);
                if (canToggleDmView && onSyncAction) {
                  void onSyncAction({ type: "switch_scene", sceneId: e.target.value }).catch(() => undefined);
                }
              }}
              className="h-8 max-w-[170px] rounded-lg border border-slate-700 bg-slate-900 px-2 text-slate-100 outline-none focus:border-amber-500"
            >
              {scenes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.gridType === "hex" ? "Hex" : "Cuad"})
                </option>
              ))}
            </select>

            {isDmMode && (
              <button
                type="button"
                onClick={() => {
                  const nextName = `Escena ${scenes.length + 1}`;
                  if (onSyncAction) {
                    void onSyncAction({ type: "create_scene", name: nextName, gridType: activeScene.gridType }).catch(() => undefined);
                  } else {
                    createScene({ name: nextName, gridType: activeScene.gridType, cols: 16, rows: 12 });
                  }
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-500/50"
                title="Crear nueva escena"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              disabled={!canToggleDmView}
              onClick={() => {
                const nextGrid = activeScene.gridType === "hex" ? "square" : "hex";
                updateActiveScene({ gridType: nextGrid });
                if (onSyncAction) {
                  void onSyncAction({ type: "update_scene", sceneId: activeScene.id, patch: { gridType: nextGrid } }).catch(() => undefined);
                }
              }}
              className="flex h-8 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-60"
              title="Rejilla hexagonal / cuadrada"
            >
              {activeScene.gridType === "hex" ? <Hexagon className="h-3.5 w-3.5" /> : <Grid3x3 className="h-3.5 w-3.5" />}
              <span>{activeScene.gridType === "hex" ? "Panal" : "Cuad"}</span>
            </button>
          </>
        )}

        {joinCode && (
          <code className="hidden rounded border border-amber-500/30 bg-slate-950 px-2 py-1 font-mono text-[11px] text-amber-300 sm:inline" title="Código de invitación">
            {joinCode}
          </code>
        )}
        {canToggleDmView && onUpdateSessionStatus && (
          <button
            type="button"
            onClick={() =>
              void onUpdateSessionStatus(sessionStatus === "activa" ? "lobby" : "activa")
            }
            className={`dm-btn-press h-8 rounded-lg border px-2 text-[11px] font-semibold ${
              sessionStatus === "activa"
                ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
                : "border-amber-500/50 bg-amber-500/15 text-amber-200"
            }`}
            title="Abrir o pausar el acceso de jugadores al mapa"
          >
            {sessionStatus === "activa" ? "En vivo" : "Iniciar"}
          </button>
        )}
        <span
          className={`h-2 w-2 rounded-full ${
            realtimeStatus === "live" ? "bg-emerald-400" : realtimeStatus === "error" ? "bg-rose-400" : "bg-amber-400"
          }`}
          title={`Realtime: ${realtimeStatus}`}
        />
      </div>

      <nav className="flex flex-wrap items-center gap-1">
        {visibleTools.map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => {
                setTool(tool.id);
                if (tool.dmOnly && isDmMode) {
                  setWidgetVisibility("dm_editor", true);
                }
                if (
                  (tool.id === "fog_reveal" || tool.id === "fog_hide") &&
                  activeScene &&
                  !activeScene.hasFog
                ) {
                  updateActiveScene({ hasFog: true });
                  if (onSyncAction) {
                    void onSyncAction({
                      type: "update_scene",
                      sceneId: activeScene.id,
                      patch: { hasFog: true },
                    }).catch(() => undefined);
                  }
                }
              }}
              className={`flex h-8 items-center gap-1 rounded-lg border px-2 transition-colors ${
                activeTool === tool.id
                  ? "border-amber-400 bg-amber-500/20 text-amber-200"
                  : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">{tool.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-1.5">
        {canToggleDmView && (
          <button
            type="button"
            onClick={() => {
              setWidgetVisibility("combat_tracker", true);
              if (combatPhase === "idle" && activeScene) {
                const sceneTokens = tokens.filter((t) => t.sceneId === activeScene.id);
                beginInitiativePhase(sceneTokens, sheets);
                if (onSyncAction) {
                  const st = useSessionHudStore.getState();
                  void onSyncAction({
                    type: "sync_combat",
                    inCombat: false,
                    combatPhase: "rolling_initiative",
                    round: 1,
                    activeTurnIndex: 0,
                    initiativeOrder: [],
                    initiativeParticipants: st.initiativeParticipants,
                    groupMonstersInitiative: st.groupMonstersInitiative,
                    autoCombatOnSight: st.autoCombatOnSight,
                    turnEconomy: null,
                    movementPaused: st.movementPaused,
                    showEnemyAc: st.showEnemyAc,
                  }).catch(() => undefined);
                }
              }
            }}
            className={`dm-btn-press flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium ${
              inCombat || combatPhase === "rolling_initiative"
                ? "border-rose-400 bg-rose-500/20 text-rose-200"
                : "border-slate-700 bg-slate-900 text-slate-300 hover:border-rose-400"
            }`}
            title="Iniciar o ver el combate e iniciativa"
          >
            <Swords className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">{inCombat ? "Combate" : "Pelear"}</span>
          </button>
        )}
        {canToggleDmView && (
          <button
            type="button"
            onClick={() => {
              const next = !movementPaused;
              setMovementPaused(next);
              if (onSyncAction) {
                const st = useSessionHudStore.getState();
                void onSyncAction({
                  type: "sync_combat",
                  inCombat: st.inCombat,
                  round: st.round,
                  activeTurnIndex: st.activeTurnIndex,
                  initiativeOrder: st.initiativeOrder,
                  turnEconomy: st.turnEconomy as unknown as Record<string, unknown>,
                  movementPaused: next,
                  showEnemyAc: st.showEnemyAc,
                }).catch(() => undefined);
              }
            }}
            className={`dm-btn-press flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium ${
              movementPaused
                ? "border-amber-400 bg-amber-500/20 text-amber-200"
                : "border-slate-700 bg-slate-900 text-slate-300"
            }`}
            title="Pausar o liberar el movimiento de jugadores en el mapa"
          >
            {movementPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            <span className="hidden xl:inline">{movementPaused ? "Pausado" : "Mover libre"}</span>
          </button>
        )}
        {isDmMode && onOpenPromptsModal && (
          <button
            type="button"
            onClick={onOpenPromptsModal}
            className="relative flex h-8 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20"
            title="Solicitar tiradas a jugadores y ver pendientes"
          >
            <Dices className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Tirada</span>
            {pendingPromptsCount > 0 && (
              <span className="rounded-full bg-rose-500 px-1 text-[9px] text-white">
                {pendingPromptsCount}
              </span>
            )}
          </button>
        )}
        {isDmMode && onOpenPacksModal && (
          <button
            type="button"
            onClick={onOpenPacksModal}
            className="relative flex h-8 items-center gap-1 rounded-lg border border-purple-500/40 bg-purple-500/10 px-2 text-[11px] font-medium text-purple-200 hover:bg-purple-500/20"
            title="Packs de partida, Pack de Sesión y Propuestas de jugadores"
          >
            <Package className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Packs</span>
            {pendingCraftCount > 0 && (
              <span className="rounded-full bg-emerald-500 px-1 text-[9px] text-slate-950 font-bold">
                {pendingCraftCount}
              </span>
            )}
          </button>
        )}
        {!isDmMode && onOpenCraftProposalModal && (
          <button
            type="button"
            onClick={onOpenCraftProposalModal}
            className="flex h-8 items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
            title="Proponer objeto o crafteo al DM"
          >
            <Hammer className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Proponer</span>
          </button>
        )}
        {isDmMode && (
          <button
            type="button"
            onClick={() => toggleWidgetVisibility("dm_editor")}
            className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium ${editorOpen ? "border-amber-400 bg-amber-500/20 text-amber-200" : "border-slate-700 bg-slate-900 text-slate-300"}`}
            title="Panel Constructor DM (Mapa, Tokens y Portales)"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Editor</span>
          </button>
        )}
        <button type="button" onClick={() => toggleWidgetVisibility("character_sheet")} className={`flex h-8 items-center gap-1 rounded-lg border px-2 ${sheetOpen ? "border-sky-400 bg-sky-500/20 text-sky-200" : "border-slate-700 bg-slate-900 text-slate-300"}`} title="Ficha e Inventario">
          <ScrollText className="h-3.5 w-3.5" />
        </button>
        <button type="button" onClick={() => toggleWidgetVisibility("shop_chest")} className={`flex h-8 items-center gap-1 rounded-lg border px-2 ${shopOpen ? "border-emerald-400 bg-emerald-500/20 text-emerald-200" : "border-slate-700 bg-slate-900 text-slate-300"}`} title="Tienda y Cofres">
          <Store className="h-3.5 w-3.5" />
        </button>
        <button type="button" onClick={() => toggleWidgetVisibility("npc_dialogue")} className={`flex h-8 items-center gap-1 rounded-lg border px-2 ${dialogueOpen ? "border-purple-400 bg-purple-500/20 text-purple-200" : "border-slate-700 bg-slate-900 text-slate-300"}`} title="PNJs y Diálogos">
          <MessageSquare className="h-3.5 w-3.5" />
        </button>
        <select value={activePreset} onChange={(e) => applyPreset(e.target.value as HudPresetId, viewport, isDmMode)} className="h-8 rounded-lg border border-slate-700 bg-slate-900 px-2 text-slate-200 outline-none focus:border-amber-500">
          {visiblePresets.map((p) => <option key={p.id} value={p.id}>HUD: {p.label}</option>)}
        </select>
        <button type="button" onClick={() => setEditMode(!isEditMode)} className={`flex h-8 items-center gap-1 rounded-lg border px-2 ${isEditMode ? "border-amber-400 bg-amber-500/20 text-amber-200" : "border-slate-700 bg-slate-900 text-slate-300"}`} title={isEditMode ? "Bloquear HUD" : "Editar HUD"}>
          {isEditMode ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
        </button>
        <button type="button" disabled={undoCount === 0} onClick={undo} className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 disabled:opacity-35" title="Deshacer"><Undo2 className="h-3.5 w-3.5" /></button>
        <button type="button" disabled={redoCount === 0} onClick={redo} className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 disabled:opacity-35" title="Rehacer"><Redo2 className="h-3.5 w-3.5" /></button>
        <button type="button" onClick={() => setPerformanceMode(!performanceMode)} className={`flex h-8 items-center gap-1 rounded-lg border px-2 ${performanceMode ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-slate-700 bg-slate-900 text-slate-400"}`} title="Modo Rendimiento">
          <Gauge className="h-3.5 w-3.5" />
        </button>
        {canToggleDmView && (
          <button type="button" onClick={() => setIsDmMode(!isDmMode)} className={`flex h-8 items-center gap-1 rounded-lg border px-2 font-medium ${isDmMode ? "border-purple-500/40 bg-purple-500/15 text-purple-200" : "border-sky-500/40 bg-sky-500/15 text-sky-200"}`} title="Alternar vista DM / Jugador">
            <Compass className="h-3.5 w-3.5" /><span>{isDmMode ? "DM" : "PJ"}</span>
          </button>
        )}
      </div>
    </header>
  );
}
