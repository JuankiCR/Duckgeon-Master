"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Stage } from "react-konva";
import Konva from "konva";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { cellKey, checkLineOfShot, findPortalAtCoord, getAbilityModifier, rollD20, rollDiceFormula, type CellCoord } from "@engine";
import { useAuthStore } from "@/store/authStore";
import { useMapStore, type MapTokenState, type SceneState } from "@/store/mapStore";
import { useEconomyStore } from "@/store/economyStore";
import { useHudStore } from "@/store/hudStore";
import { usePromptsStore } from "@/store/promptsStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { StaticTerrainLayer } from "./layers/StaticTerrainLayer";
import { FogAndWeatherLayer } from "./layers/FogAndWeatherLayer";
import { AnimatedEffectsLayer } from "./layers/AnimatedEffectsLayer";
import { TacticalOverlayLayer, type ArmedOverlayData } from "./layers/TacticalOverlayLayer";
import { TokensLayer } from "./layers/TokensLayer";
import { useBattlemapDerivedState, VTT_TERRAIN_REGISTRY } from "./useBattlemapDerivedState";
import { useMapGestures } from "./useMapGestures";
import { useTokenWalkAnimation } from "./useTokenWalkAnimation";
import { playPingSound } from "@/ui/vtt/pingSound";
import { formatTacticalPingMessage } from "@/ui/vtt/pingFormat";
import type { VttSyncAction } from "./useCampaignVttSync";

interface KonvaBattlemapStageProps {
  width: number;
  height: number;
  isSpacePressed: boolean;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

export default function KonvaBattlemapStage(props: KonvaBattlemapStageProps) {
  const scenes = useMapStore((s) => s.scenes);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const scene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0] ?? null;
  if (!scene) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#090d14] text-sm text-slate-400">
        No hay escena activa cargada en esta campaña.
      </div>
    );
  }
  return <KonvaBattlemapStageInner {...props} scene={scene} />;
}

function KonvaBattlemapStageInner({ width, height, isSpacePressed, onSyncAction, scene }: KonvaBattlemapStageProps & { scene: SceneState }) {
  const user = useAuthStore((s) => s.user);
  const scenes = useMapStore((s) => s.scenes);
  const tokens = useMapStore((s) => s.tokens);
  const sheets = useEconomyStore((s) => s.sheets);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);
  const activeTool = useMapStore((s) => s.activeTool);
  const selectedTerrainId = useMapStore((s) => s.selectedTerrainId);
  const brushRadius = useMapStore((s) => s.brushRadius);
  const aoeShape = useMapStore((s) => s.aoeShape);
  const aoeSizeFeet = useMapStore((s) => s.aoeSizeFeet);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const perspectiveTokenId = useMapStore((s) => s.perspectiveTokenId);
  const performanceMode = useMapStore((s) => s.performanceMode);
  const showCoordinates = useMapStore((s) => s.showCoordinates);
  const pings = useMapStore((s) => s.pings);
  const combatFx = useMapStore((s) => s.combatFx);

  const selectToken = useMapStore((s) => s.selectToken);
  const setTargetToken = useMapStore((s) => s.setTargetToken);
  const moveToken = useMapStore((s) => s.moveToken);
  const adjustTokenHp = useMapStore((s) => s.adjustTokenHp);
  const pushHistorySnapshot = useMapStore((s) => s.pushHistorySnapshot);
  const applyTerrainStroke = useMapStore((s) => s.applyTerrainStroke);
  const applyFogStroke = useMapStore((s) => s.applyFogStroke);
  const updateActiveScene = useMapStore((s) => s.updateActiveScene);
  const setPortalDraftCoord = useMapStore((s) => s.setPortalDraftCoord);
  const setPendingPortalPrompt = useMapStore((s) => s.setPendingPortalPrompt);
  const setUnlinkedStairsPrompt = useMapStore((s) => s.setUnlinkedStairsPrompt);
  const addPing = useMapStore((s) => s.addPing);
  const addCombatFx = useMapStore((s) => s.addCombatFx);
  const setWidgetVisibility = useHudStore((s) => s.setWidgetVisibility);

  const inCombat = useSessionHudStore((s) => s.inCombat);
  const combatPhase = useSessionHudStore((s) => s.combatPhase);
  const autoCombatOnSight = useSessionHudStore((s) => s.autoCombatOnSight);
  const beginInitiativePhase = useSessionHudStore((s) => s.beginInitiativePhase);
  const setSpottedAlert = useSessionHudStore((s) => s.setSpottedAlert);
  const activeTurnIndex = useSessionHudStore((s) => s.activeTurnIndex);
  const initiativeOrder = useSessionHudStore((s) => s.initiativeOrder);
  const turnEconomy = useSessionHudStore((s) => s.turnEconomy);
  const movementPaused = useSessionHudStore((s) => s.movementPaused);
  const showEnemyAc = useSessionHudStore((s) => s.showEnemyAc);
  const armedAction = useSessionHudStore((s) => s.armedAction);
  const setArmedAction = useSessionHudStore((s) => s.setArmedAction);
  const setPendingRoll = useSessionHudStore((s) => s.setPendingRoll);
  const pendingAoe = useSessionHudStore((s) => s.pendingAoe);
  const setPendingAoe = useSessionHudStore((s) => s.setPendingAoe);
  const spendTurnMovement = useSessionHudStore((s) => s.spendTurnMovement);
  const addMessage = useSessionHudStore((s) => s.addMessage);

  const sceneNames = useMemo(() => new Map(scenes.map((s) => [s.id, s.name])), [scenes]);
  const sceneTokens = useMemo(
    () =>
      tokens
        .filter((t) => t.sceneId === scene.id)
        .map((t) => {
          if (t.avatarUrl || t.entityType !== "character") return t;
          const sheet = sheets.find((s) => s.id === t.id || `tok-${s.id}`.slice(0, 36) === t.id);
          return sheet?.avatarUrl ? { ...t, avatarUrl: sheet.avatarUrl } : t;
        }),
    [tokens, sheets, scene.id]
  );
  const selectedToken = useMemo(() => sceneTokens.find((t) => t.id === selectedTokenId) ?? null, [sceneTokens, selectedTokenId]);
  const activeTurnTokenId = inCombat ? initiativeOrder[activeTurnIndex]?.tokenId : undefined;
  const remainingMovementFeet = inCombat && turnEconomy && selectedToken?.id === turnEconomy.tokenId
    ? Math.max(0, turnEconomy.movementMaxFeet - turnEconomy.movementUsedFeet)
    : null;

  const gestures = useMapGestures();
  const { walkPath } = useTokenWalkAnimation();
  const [hoveredCell, setHoveredCell] = useState<CellCoord | null>(null);
  const [measureOrigin, setMeasureOrigin] = useState<CellCoord | null>(null);
  const isPaintingRef = useRef(false);
  const stageRef = useRef<Konva.Stage | null>(null);
  const seenEnemiesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    seenEnemiesRef.current.clear();
  }, [scene.id]);

  useEffect(() => {
    Konva.pixelRatio = performanceMode ? 1 : Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
  }, [performanceMode]);

  const derived = useBattlemapDerivedState({
    scene, sceneTokens, selectedToken, selectedTokenId, perspectiveTokenId,
    activeTool, hoveredCell, inCombat, remainingMovementFeet, aoeShape, aoeSizeFeet,
  });

  // Detectar enemigos hostiles al entrar en línea de visión (LoS) fuera de combate
  useEffect(() => {
    if (combatPhase !== "idle" || inCombat) return;
    const spotter = sceneTokens.find((t) => t.entityType === "character");
    if (!spotter) return;
    for (const tok of sceneTokens) {
      if (tok.entityType !== "monster" || tok.currentHp <= 0) continue;
      if (seenEnemiesRef.current.has(tok.id)) continue;
      if (!derived.activeLosSet.has(cellKey(tok.coord))) continue;
      seenEnemiesRef.current.add(tok.id);
      if (isDmMode && autoCombatOnSight) {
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
      } else {
        setSpottedAlert({ spotterName: spotter.name, enemyName: tok.name, enemyTokenId: tok.id });
      }
      break;
    }
  }, [
    autoCombatOnSight, beginInitiativePhase, combatPhase, derived.activeLosSet,
    inCombat, isDmMode, onSyncAction, sceneTokens, setSpottedAlert, sheets,
  ]);

  const canControlToken = (tok: MapTokenState): boolean => {
    if (isDmMode) return true;
    if (tok.entityType !== "character") return false;
    const sheet = sheets.find((s) => s.id === tok.id || `tok-${s.id}`.slice(0, 36) === tok.id);
    return !sheet || !user || sheet.userId === user.id;
  };

  const canMoveNow = (tok: MapTokenState): { ok: boolean; reason?: string } => {
    if (isDmMode) return { ok: true };
    if (!canControlToken(tok)) return { ok: false, reason: "Solo puedes mover tu propio personaje." };
    if (movementPaused) return { ok: false, reason: "El DM ha pausado el movimiento." };
    if (inCombat && activeTurnTokenId && activeTurnTokenId !== tok.id) return { ok: false, reason: "Espera tu turno para moverte." };
    return { ok: true };
  };

  const evaluateArrival = (tokenId: string, coord: CellCoord) => {
    const tileId = scene.tiles[cellKey(coord)];
    const hitPortal = findPortalAtCoord(scene.portals, coord);
    if (hitPortal) {
      const tok = sceneTokens.find((t) => t.id === tokenId);
      setUnlinkedStairsPrompt(null);
      setPendingPortalPrompt({
        portal: hitPortal, sourceSceneId: scene.id, tokenId, tokenName: tok?.name ?? "Token",
        tileKind: tileId === "floor_stairs_up" ? "stairs_up" : tileId === "floor_stairs_down" ? "stairs_down" : "portal",
      });
    } else if (isDmMode && (tileId === "floor_stairs_up" || tileId === "floor_stairs_down")) {
      setPendingPortalPrompt(null);
      setUnlinkedStairsPrompt({ coord, tileId, sceneId: scene.id });
    } else {
      setPendingPortalPrompt(null);
      setUnlinkedStairsPrompt(null);
    }
  };

  const armedOverlay = useMemo<ArmedOverlayData | null>(() => {
    if (!armedAction) return null;
    const actor = sceneTokens.find((t) => t.id === armedAction.actorTokenId);
    if (!actor) return null;
    const rangeNormal = armedAction.slot.rangeNormalFeet ?? 5;
    const rangeMax = armedAction.slot.rangeMaxFeet ?? rangeNormal;
    let hoveredTargetInfo: ArmedOverlayData["hoveredTargetInfo"] = null;
    if (hoveredCell) {
      const target = sceneTokens.find((t) => cellKey(t.coord) === cellKey(hoveredCell) && (armedAction.slot.spellIsHealing || t.id !== actor.id));
      if (target) {
        const dist = derived.geometry.distanceFeet(actor.coord, target.coord);
        const intermediateTokenKeys = new Set(
          sceneTokens
            .filter(
              (t) =>
                t.id !== actor.id &&
                t.id !== target.id &&
                t.currentHp > 0 &&
                t.mortalityState !== "dead" &&
                t.mortalityState !== "permadead"
            )
            .map((t) => cellKey(t.coord))
        );
        const los = checkLineOfShot({
          geometry: derived.geometry,
          origin: actor.coord,
          target: target.coord,
          tiles: scene.tiles,
          terrainRegistry: VTT_TERRAIN_REGISTRY,
          intermediateTokenKeys,
        });
        const inRange = dist <= rangeMax;
        const valid = inRange && !los.isBlocked;
        const label = !inRange ? `Fuera (${dist} ft)` : los.isBlocked ? "Bloqueado" : `${dist} ft${los.coverBonusAc > 0 ? ` · Cob. +${los.coverBonusAc}` : ""}${dist > rangeNormal ? " · Desv." : ""}`;
        hoveredTargetInfo = { coord: target.coord, label, valid };
      }
    }
    return { origin: actor.coord, rangeNormalFeet: rangeNormal, rangeMaxFeet: rangeMax, color: armedAction.slot.color || "#f59e0b", hoveredTargetInfo };
  }, [armedAction, derived.geometry, hoveredCell, scene.tiles, sceneTokens]);

  const tryCommitArmedTarget = (target: MapTokenState): boolean => {
    if (!armedAction) return false;
    if (!inCombat && (armedAction.slot.kind === "attack" || !armedAction.slot.spellIsHealing)) {
      addMessage({ sender: "Sistema", channel: "combat", rawText: "Solo puedes atacar cuando el combate está activo." });
      setArmedAction(null);
      return true;
    }
    const actor = sceneTokens.find((t) => t.id === armedAction.actorTokenId);
    if (!actor) { setArmedAction(null); return false; }
    if (!armedAction.slot.spellIsHealing && target.id === actor.id) return false;
    const dist = derived.geometry.distanceFeet(actor.coord, target.coord);
    const rangeNormal = armedAction.slot.rangeNormalFeet ?? 5;
    const rangeMax = armedAction.slot.rangeMaxFeet ?? rangeNormal;
    if (dist > rangeMax) {
      addMessage({ sender: "Sistema", channel: "combat", rawText: `${armedAction.slot.label}: objetivo fuera de alcance (${dist}/${rangeMax} ft).` });
      return true;
    }
    const intermediateTokenKeys = new Set(
      sceneTokens
        .filter(
          (t) =>
            t.id !== actor.id &&
            t.id !== target.id &&
            t.currentHp > 0 &&
            t.mortalityState !== "dead" &&
            t.mortalityState !== "permadead"
        )
        .map((t) => cellKey(t.coord))
    );
    const los = checkLineOfShot({
      geometry: derived.geometry,
      origin: actor.coord,
      target: target.coord,
      tiles: scene.tiles,
      terrainRegistry: VTT_TERRAIN_REGISTRY,
      intermediateTokenKeys,
    });
    if (los.isBlocked) {
      addMessage({ sender: "Sistema", channel: "combat", rawText: `${armedAction.slot.label} bloqueado: ${los.blockingReason}.` });
      return true;
    }
    setPendingRoll({
      id: `roll-${Date.now().toString(36)}`,
      actorTokenId: actor.id, actorName: actor.name,
      targetTokenId: target.id, targetName: target.name,
      slot: armedAction.slot, distanceFeet: dist,
      coverBonusAc: los.coverBonusAc, isLongRange: dist > rangeNormal,
    });
    setTargetToken(target.id);
    setArmedAction(null);
    return true;
  };

  const triggerTacticalPing = (cell: CellCoord, directToken?: MapTokenState) => {
    const tok = directToken ?? sceneTokens.find((t) => cellKey(t.coord) === cellKey(cell));
    const senderName = isDmMode
      ? "DM"
      : selectedToken?.entityType === "character"
        ? selectedToken.name
        : user?.name || "Jugador";
    const kind = tok ? (tok.entityType === "monster" ? "enemy" : "ally") : "normal";
    addPing({
      coord: cell,
      label: tok ? tok.name : `${cell.q},${cell.r}`,
      senderName,
      kind,
      targetTokenId: tok?.id,
      targetName: tok?.name,
      targetEntityType: tok?.entityType,
      targetHp: tok?.currentHp,
      targetMaxHp: tok?.maxHp,
      targetAc: tok?.baseAc,
      targetAvatarUrl: tok?.avatarUrl,
      targetEffects: tok?.activeEffectIds,
    });
    playPingSound(kind);

    const rawText = formatTacticalPingMessage({
      senderName,
      coord: cell,
      kind,
      targetName: tok?.name,
      currentHp: tok?.currentHp,
      maxHp: tok?.maxHp,
      armorClass: tok?.baseAc,
      revealAc: showEnemyAc,
      effects: tok?.activeEffectIds,
    });
    if (onSyncAction) {
      void onSyncAction({ type: "send_message", rawText, channel: "general", senderName }).catch(() =>
        addMessage({ sender: senderName, channel: "general", rawText })
      );
    } else {
      addMessage({ sender: senderName, channel: "general", rawText });
    }
  };

  const getPointerCell = (): CellCoord | null => {
    const stage = stageRef.current;
    if (!stage) return null;
    const pointer = stage.getPointerPosition();
    if (!pointer) return null;
    const cell = derived.geometry.pixelToCell({ x: (pointer.x - stage.x()) / stage.scaleX(), y: (pointer.y - stage.y()) / stage.scaleY() }, scene.cellSizePx);
    return derived.geometry.isWithinBounds(cell, scene.cols, scene.rows) ? cell : null;
  };

  const applyBrushAt = (cell: CellCoord) => {
    const targets = (brushRadius > 0 ? derived.geometry.getRange(cell, brushRadius) : [cell])
      .filter((c) => derived.geometry.isWithinBounds(c, scene.cols, scene.rows)).map(cellKey);
    if (activeTool === "paint") applyTerrainStroke(targets, selectedTerrainId);
    else if (activeTool === "erase") applyTerrainStroke(targets, null);
    else if (activeTool === "fog_reveal") applyFogStroke(targets, "reveal");
    else if (activeTool === "fog_hide") applyFogStroke(targets, "hide");
  };

  const handleSelectClickMovement = (cell: CellCoord) => {
    if (armedAction) {
      const target = sceneTokens.find((t) => cellKey(t.coord) === cellKey(cell));
      if (target) tryCommitArmedTarget(target);
      else setArmedAction(null);
      return;
    }
    if (!selectedToken || !derived.pathPreview?.reachable || derived.pathPreview.path.length <= 1) return;
    if (sceneTokens.some((t) => cellKey(t.coord) === cellKey(cell) && t.currentHp > 0 && t.mortalityState !== "dead" && t.mortalityState !== "permadead")) return;
    const check = canMoveNow(selectedToken);
    if (!check.ok) { addMessage({ sender: "Sistema", channel: "general", rawText: check.reason ?? "No puedes moverte." }); return; }
    const moveLimit =
      inCombat && remainingMovementFeet !== null
        ? remainingMovementFeet
        : selectedToken.speedFeet;
    if (!isDmMode && derived.pathPreview.totalCostFeet > moveLimit) {
      addMessage({
        sender: "Sistema",
        channel: inCombat ? "combat" : "general",
        rawText: inCombat
          ? `Movimiento insuficiente (${derived.pathPreview.totalCostFeet}/${moveLimit} ft).`
          : `Máximo ${moveLimit} ft por movimiento (${derived.pathPreview.totalCostFeet} ft). Muévete por tramos.`,
      });
      return;
    }
    const cost = derived.pathPreview.totalCostFeet;
    walkPath({
      path: derived.pathPreview.path,
      onStep: (stepCoord) => {
        moveToken(selectedToken.id, stepCoord);
        const def = VTT_TERRAIN_REGISTRY.get(scene.tiles[cellKey(stepCoord)] ?? "");
        if (def?.hazard) {
          const hazard = def.hazard;
          const stepKey = cellKey(stepCoord);
          if (hazard.revealAs) {
            const nextTiles = { ...scene.tiles, [stepKey]: hazard.revealAs };
            useMapStore.setState((state) => ({
              scenes: state.scenes.map((sc) =>
                sc.id === scene.id ? { ...sc, tiles: nextTiles } : sc
              ),
            }));
            if (onSyncAction) {
              void onSyncAction({ type: "update_scene", sceneId: scene.id, patch: { tiles: nextTiles } }).catch(() => undefined);
            }
          }
          const autoResolve = usePromptsStore.getState().autoResolvePlayerSaves;
          const activeCampId = useMapStore.getState().activeCampaignId;
          const sheet = sheets.find(
            (s) => s.id === selectedToken.id || `tok-${s.id}`.slice(0, 36) === selectedToken.id
          );
          if (
            selectedToken.entityType === "character" &&
            hazard.saveAbility &&
            hazard.saveDc &&
            activeCampId &&
            onSyncAction &&
            !autoResolve &&
            sheet?.userId
          ) {
            void onSyncAction({
              type: "create_player_prompts",
              prompts: [
                {
                  targetUserId: sheet.userId,
                  promptType: "trap_save",
                  payload: {
                    title: `Trampa: ${hazard.name}`,
                    reason: `${selectedToken.name} activó ${hazard.name}.`,
                    targetCharacterId: sheet.id,
                    targetTokenId: selectedToken.id,
                    targetName: selectedToken.name,
                    ability: hazard.saveAbility,
                    dc: hazard.saveDc,
                    hideDc: false,
                    rollMode: "normal",
                    onFailDamageFormula: hazard.damageFormula,
                    onFailDamageType: hazard.damageType,
                    halfDamageOnSave: hazard.halfOnSave,
                    negateDamageOnSave: hazard.negateOnSave,
                  },
                },
              ],
            }).catch(() => undefined);
            addCombatFx({ kind: "floating_text", toCoord: stepCoord, color: "#fbbf24", text: `¡${hazard.name}!` });
            addMessage({ sender: "Trampa", channel: "combat", rawText: `${selectedToken.name} activó ${hazard.name} — salvación enviada al jugador.` });
            return false;
          }

          let rawDmg = rollDiceFormula(hazard.damageFormula).total;
          let saveNote = "";
          if (hazard.saveAbility && hazard.saveDc) {
            const mod = sheet ? getAbilityModifier(sheet.abilities[hazard.saveAbility]) : 0;
            const saveRoll = rollD20({ modifier: mod });
            const saved = saveRoll.total >= hazard.saveDc;
            saveNote = ` (salv. ${saveRoll.total} vs CD ${hazard.saveDc})`;
            if (saved) {
              rawDmg = hazard.negateOnSave ? 0 : hazard.halfOnSave ? Math.floor(rawDmg / 2) : rawDmg;
            }
          }
          if (rawDmg > 0) adjustTokenHp(selectedToken.id, -rawDmg);
          addCombatFx({ kind: "floating_text", toCoord: stepCoord, color: rawDmg > 0 ? "#fb7185" : "#34d399", text: rawDmg > 0 ? `-${rawDmg} (${hazard.name})` : `¡Evita ${hazard.name}!` });
          addMessage({ sender: "Trampa", channel: "combat", rawText: `${selectedToken.name} activa ${hazard.name}${saveNote}${rawDmg > 0 ? ` y recibe ${rawDmg} de daño.` : " y evita el daño."}` });
          return false;
        }
      },
      onComplete: (finalCoord) => {
        if (onSyncAction) void onSyncAction({ type: "move_token", tokenId: selectedToken.id, coord: finalCoord }).catch(() => undefined);
        if (inCombat && turnEconomy?.tokenId === selectedToken.id) {
          spendTurnMovement(cost);
          if (onSyncAction) {
            const st = useSessionHudStore.getState();
            void onSyncAction({ type: "sync_combat", inCombat: st.inCombat, round: st.round, activeTurnIndex: st.activeTurnIndex, initiativeOrder: st.initiativeOrder, turnEconomy: st.turnEconomy as unknown as Record<string, unknown> }).catch(() => undefined);
          }
        }
        evaluateArrival(selectedToken.id, finalCoord);
      },
    });
  };

  const isPanMode = activeTool === "pan" || isSpacePressed;

  return (
    <div ref={gestures.containerRef} className={`relative h-full w-full touch-none select-none ${gestures.isMousePanning || isPanMode ? "cursor-grab active:cursor-grabbing" : armedAction ? "cursor-crosshair" : ""}`}>
      <Stage
        ref={stageRef} width={Math.max(100, width)} height={Math.max(100, height)}
        x={gestures.stagePos.x} y={gestures.stagePos.y} scaleX={gestures.zoom} scaleY={gestures.zoom}
        draggable={isPanMode}
        onDragEnd={(e) => { if (e.target === stageRef.current) gestures.setStagePos({ x: e.target.x(), y: e.target.y() }); }}
        onMouseDown={(e) => {
          if (gestures.handleStageMouseDownPan(e) || isPanMode || e.evt.button !== 0) return;
          const cell = getPointerCell();
          if (!cell) return;
          if (activeTool === "select") handleSelectClickMovement(cell);
          else if (activeTool === "portal" && isDmMode) { setPortalDraftCoord(cell); setWidgetVisibility("dm_editor", true); }
          else if (activeTool === "paint" || activeTool === "erase" || activeTool === "fog_reveal" || activeTool === "fog_hide") {
            isPaintingRef.current = true; pushHistorySnapshot();
            if ((activeTool === "fog_reveal" || activeTool === "fog_hide") && !scene.hasFog) updateActiveScene({ hasFog: true });
            applyBrushAt(cell);
          } else if (activeTool === "aoe") {
            const origin = aoeShape === "sphere" ? cell : selectedToken?.coord ?? cell;
            const cells = derived.geometry
              .getAoeCells({ shape: aoeShape, origin, target: cell, sizeFeet: aoeSizeFeet })
              .filter((c) => derived.geometry.isWithinBounds(c, scene.cols, scene.rows));
            setPendingAoe({ origin, target: cell, shape: aoeShape, sizeFeet: aoeSizeFeet, cells });
          } else if (activeTool === "measure") setMeasureOrigin(cell);
          else if (activeTool === "ping") triggerTacticalPing(cell);
        }}
        onMouseMove={(e) => {
          if (gestures.handleStageMouseMovePan(e)) return;
          const cell = getPointerCell();
          setHoveredCell(cell);
          if (isPaintingRef.current && cell) applyBrushAt(cell);
        }}
        onMouseUp={() => {
          gestures.handleStageMouseUpPan();
          if (isPaintingRef.current && onSyncAction) {
            const latest = useMapStore.getState().scenes.find((s) => s.id === scene.id);
            if (latest) void onSyncAction({ type: "update_scene", sceneId: scene.id, patch: { hasFog: latest.hasFog, tiles: latest.tiles, revealedKeys: latest.revealedKeys } }).catch(() => undefined);
          }
          isPaintingRef.current = false;
        }}
        onMouseLeave={() => { gestures.handleStageMouseUpPan(); isPaintingRef.current = false; setHoveredCell(null); }}
      >
        <StaticTerrainLayer geometry={derived.geometry} allCells={derived.allCells} cols={scene.cols} rows={scene.rows} cellSizePx={scene.cellSizePx} tiles={scene.tiles} terrainRegistry={VTT_TERRAIN_REGISTRY} portals={scene.portals} sceneNames={sceneNames} isDmMode={isDmMode} showCoordinates={showCoordinates} zoom={gestures.zoom} />
        <FogAndWeatherLayer geometry={derived.geometry} allCells={derived.allCells} cellSizePx={scene.cellSizePx} hasFog={scene.hasFog} lighting={scene.lighting} isDmMode={isDmMode} revealedSet={derived.revealedSet} activeLosSet={derived.activeLosSet} visionMode={derived.visionMode} lightSources={derived.lightSources} bounds={derived.bounds} />
        <AnimatedEffectsLayer geometry={derived.geometry} cellSizePx={scene.cellSizePx} tiles={scene.tiles} portals={scene.portals} weather={derived.weather} combatFx={combatFx} pings={pings} performanceMode={performanceMode} bounds={derived.bounds} />
        <TacticalOverlayLayer geometry={derived.geometry} allCells={derived.allCells} cellSizePx={scene.cellSizePx} activeTool={activeTool} hoveredCell={hoveredCell} brushRadius={brushRadius} inCombat={inCombat} reachableCosts={derived.reachableCosts} pathPreview={derived.pathPreview} tokenSpeedFeet={remainingMovementFeet ?? selectedToken?.speedFeet ?? 30} armedOverlay={armedOverlay} tiles={scene.tiles} terrainRegistry={VTT_TERRAIN_REGISTRY} aoeCells={pendingAoe ? pendingAoe.cells : derived.aoeCells} measureOrigin={measureOrigin} />
        <TokensLayer
          geometry={derived.geometry} cellSizePx={scene.cellSizePx} tokens={sceneTokens} selectedTokenId={selectedTokenId}
          canDrag={!armedAction && activeTool !== "ping" && (activeTool === "select" || (isDmMode && activeTool === "portal")) && !isPanMode && (isDmMode || !movementPaused)}
          isDmMode={isDmMode} hasFog={scene.hasFog} activeLosSet={derived.activeLosSet}
          onSelectToken={(tokenId) => {
            const tok = sceneTokens.find((t) => t.id === tokenId);
            if (!tok) return;
            if (activeTool === "ping") return;
            if (armedAction && tryCommitArmedTarget(tok)) return;
            if (!isDmMode && tok.entityType === "monster") { setTargetToken(tok.id); return; }
            selectToken(tokenId);
          }}
          onMoveToken={(tokenId, coord) => {
            const tok = sceneTokens.find((t) => t.id === tokenId);
            if (!tok) return false;
            if (!canMoveNow(tok).ok) return false;
            const dragLimit =
              inCombat && turnEconomy?.tokenId === tok.id
                ? Math.max(0, turnEconomy.movementMaxFeet - turnEconomy.movementUsedFeet)
                : tok.speedFeet;
            if (!isDmMode && derived.geometry.distanceFeet(tok.coord, coord) > dragLimit) {
              addMessage({
                sender: "Sistema",
                channel: inCombat ? "combat" : "general",
                rawText: `Máximo ${dragLimit} ft por movimiento. Muévete por tramos.`,
              });
              return false;
            }
            moveToken(tokenId, coord);
            if (onSyncAction) void onSyncAction({ type: "move_token", tokenId, coord }).catch(() => undefined);
            evaluateArrival(tokenId, coord);
            return true;
          }}
        />
      </Stage>
      <div className="pointer-events-auto absolute right-3 bottom-3 z-[600] flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#0b1322]/90 px-1.5 py-1 text-[10px] text-slate-200 shadow-lg" title="2 dedos / rueda: mover · Ctrl+rueda / pellizco: zoom · Clic derecho o Espacio: mover">
        <button type="button" onClick={gestures.zoomOut} className="rounded p-1 hover:bg-slate-800" title="Alejar"><Minus className="h-3 w-3" /></button>
        <button type="button" onClick={gestures.resetView} className="min-w-[38px] rounded px-1 font-mono hover:bg-slate-800" title="Restablecer vista">{Math.round(gestures.zoom * 100)}%</button>
        <button type="button" onClick={gestures.zoomIn} className="rounded p-1 hover:bg-slate-800" title="Acercar"><Plus className="h-3 w-3" /></button>
        <button type="button" onClick={gestures.resetView} className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white" title="Centrar"><RotateCcw className="h-3 w-3" /></button>
      </div>
    </div>
  );
}
