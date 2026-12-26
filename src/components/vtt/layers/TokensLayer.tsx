"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Circle, Group, Image as KonvaImage, Layer, Line, Rect, Text } from "react-konva";
import type Konva from "konva";
import { cellKey, type CellCoord, type IGridGeometry } from "@engine";
import { getTokenRoleMeta } from "@/ui/hud/roleFrame";
import type { MapTokenState } from "@/store/mapStore";

const AVATAR_IMAGE_CACHE = new Map<string, HTMLImageElement>();

function TokenAvatarClip({ url, radius, initials }: { url: string; radius: number; initials: string }) {
  const groupRef = useRef<Konva.Group | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(() => AVATAR_IMAGE_CACHE.get(url) ?? null);

  useEffect(() => {
    const cached = AVATAR_IMAGE_CACHE.get(url);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      setImg(cached);
      groupRef.current?.getLayer()?.batchDraw();
      return;
    }
    let active = true;
    const el = new window.Image();
    el.decoding = "async";
    el.onload = () => {
      if (!active || el.naturalWidth <= 0) return;
      AVATAR_IMAGE_CACHE.set(url, el);
      setImg(el);
      groupRef.current?.getLayer()?.batchDraw();
    };
    el.onerror = () => { if (active) setImg(null); };
    el.src = url;
    return () => { active = false; };
  }, [url]);

  if (!img || img.naturalWidth === 0 || img.naturalHeight === 0) {
    return (
      <Text
        text={initials} fontSize={Math.max(10, radius * 0.7)} fontStyle="bold" fill="#0f172a"
        width={radius * 2} height={radius * 2} x={-radius} y={-radius}
        align="center" verticalAlign="middle" listening={false} perfectDrawEnabled={false}
      />
    );
  }

  const size = (radius - 1) * 2;
  const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;

  return (
    <Group
      ref={groupRef} listening={false}
      clipFunc={(ctx) => {
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1, radius - 2), 0, Math.PI * 2, false);
        ctx.closePath();
      }}
    >
      <KonvaImage image={img} x={-drawW / 2} y={-drawH / 2} width={drawW} height={drawH} listening={false} perfectDrawEnabled={false} />
    </Group>
  );
}

interface SmoothTokenNodeProps {
  token: MapTokenState;
  targetPos: { x: number; y: number };
  cellSizePx: number;
  isSelected: boolean;
  canDrag: boolean;
  geometry: IGridGeometry;
  onSelectToken: (tokenId: string) => void;
  onMoveToken: (tokenId: string, coord: CellCoord) => boolean | void;
}

const SmoothTokenNode = memo(function SmoothTokenNode({
  token, targetPos, cellSizePx, isSelected, canDrag, geometry, onSelectToken, onMoveToken,
}: SmoothTokenNodeProps) {
  const groupRef = useRef<Konva.Group | null>(null);
  const curPosRef = useRef(targetPos);
  const isDraggingRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const node = groupRef.current;
    if (!node || isDraggingRef.current) return;

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const startX = curPosRef.current.x;
    const startY = curPosRef.current.y;
    const dx = targetPos.x - startX;
    const dy = targetPos.y - startY;
    const dist = Math.hypot(dx, dy);
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced || dist < 1 || dist > cellSizePx * 6) {
      curPosRef.current = targetPos;
      node.position(targetPos);
      node.getLayer()?.batchDraw();
      return;
    }

    const durationMs = 145;
    const startTime = performance.now();

    const step = (now: number) => {
      if (isDraggingRef.current) { rafRef.current = null; return; }
      const rawT = Math.min(1, (now - startTime) / durationMs);
      // Interpolación continua sin frenazos bruscos entre casillas
      const nx = startX + dx * rawT;
      const ny = startY + dy * rawT;
      curPosRef.current = { x: nx, y: ny };
      node.position({ x: nx, y: ny });
      node.getLayer()?.batchDraw();
      if (rawT < 1) rafRef.current = window.requestAnimationFrame(step);
      else rafRef.current = null;
    };

    rafRef.current = window.requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [targetPos.x, targetPos.y, targetPos, cellSizePx]);

  const radius = cellSizePx * (0.36 + (token.sizeCells - 1) * 0.18);
  const isDead =
    token.mortalityState === "dead" ||
    token.mortalityState === "permadead" ||
    (token.entityType === "monster" && token.currentHp <= 0);
  const hpRatio = Math.max(0, Math.min(1, token.currentHp / Math.max(1, token.maxHp)));
  const initials = token.name.slice(0, 2).toUpperCase();
  const roleMeta = getTokenRoleMeta(token.entityType);
  const shortName = token.name.length > 11 ? `${token.name.slice(0, 10)}…` : token.name;

  return (
    <Group
      ref={groupRef}
      x={curPosRef.current.x}
      y={curPosRef.current.y}
      opacity={isDead ? 0.55 : 1}
      draggable={canDrag}
      onClick={() => onSelectToken(token.id)}
      onTap={() => onSelectToken(token.id)}
      onDragStart={() => {
        isDraggingRef.current = true;
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        onSelectToken(token.id);
      }}
      onDragEnd={(evt) => {
        isDraggingRef.current = false;
        const node = evt.target;
        const prevPos = curPosRef.current;
        const snapped = geometry.pixelToCell({ x: node.x(), y: node.y() }, cellSizePx);
        const center = geometry.cellToPixel(snapped, cellSizePx);
        const allowed = onMoveToken(token.id, snapped) !== false;
        const finalPos = allowed ? center : prevPos;
        curPosRef.current = finalPos;
        node.position(finalPos);
        node.getLayer()?.batchDraw();
      }}
    >
      {isSelected && (
        <Circle radius={radius + 6} stroke="#f59e0b" strokeWidth={2.5} listening={false} perfectDrawEnabled={false} />
      )}
      {token.entityType === "monster" && (
        <>
          <Line points={[0, -(radius + 5), 0, -(radius + 1)]} stroke="#ef4444" strokeWidth={2} listening={false} />
          <Line points={[0, radius + 1, 0, radius + 4]} stroke="#ef4444" strokeWidth={2} listening={false} />
          <Line points={[-(radius + 5), 0, -(radius + 1), 0]} stroke="#ef4444" strokeWidth={2} listening={false} />
          <Line points={[radius + 1, 0, radius + 5, 0]} stroke="#ef4444" strokeWidth={2} listening={false} />
        </>
      )}
      <Circle radius={radius + 1.5} fill="#020617" stroke={roleMeta.hexColor} strokeWidth={token.entityType === "npc" ? 2.5 : 3} perfectDrawEnabled={false} />
      {token.entityType === "npc" && (
        <Circle radius={radius - 1} stroke="#fde68a" strokeWidth={0.8} listening={false} perfectDrawEnabled={false} />
      )}
      <Circle radius={radius - 1.5} fill={token.color || roleMeta.hexColor} perfectDrawEnabled={false} />
      {token.avatarUrl ? (
        <TokenAvatarClip url={token.avatarUrl} radius={radius} initials={initials} />
      ) : (
        <Text
          text={initials} fontSize={Math.max(10, radius * 0.7)} fontStyle="bold" fill="#0f172a"
          width={radius * 2} height={radius * 2} x={-radius} y={-radius}
          align="center" verticalAlign="middle" listening={false} perfectDrawEnabled={false}
        />
      )}
      {isDead && (
        <>
          <Circle radius={radius - 1} fill="rgba(2, 6, 23, 0.58)" listening={false} perfectDrawEnabled={false} />
          <Line
            points={[-(radius * 0.45), -(radius * 0.45), radius * 0.45, radius * 0.45]}
            stroke="#f87171"
            strokeWidth={3}
            lineCap="round"
            listening={false}
          />
          <Line
            points={[radius * 0.45, -(radius * 0.45), -(radius * 0.45), radius * 0.45]}
            stroke="#f87171"
            strokeWidth={3}
            lineCap="round"
            listening={false}
          />
        </>
      )}
      <Rect x={-radius} y={radius + 3} width={radius * 2} height={4} cornerRadius={2} fill="#020617" listening={false} />
      <Rect x={-radius} y={radius + 3} width={radius * 2 * hpRatio} height={4} cornerRadius={2} fill={hpRatio > 0.5 ? "#22c55e" : hpRatio > 0.25 ? "#f59e0b" : "#ef4444"} listening={false} />
      <Rect x={-radius - 6} y={radius + 9} width={(radius + 6) * 2} height={12} cornerRadius={3} fill="rgba(2, 6, 23, 0.8)" listening={false} />
      <Text text={isDead ? "Caído" : shortName} fontSize={9} fontStyle="bold" fill={isDead ? "#fca5a5" : roleMeta.hexColor} x={-radius - 6} y={radius + 9} width={(radius + 6) * 2} height={12} align="center" verticalAlign="middle" listening={false} perfectDrawEnabled={false} />
    </Group>
  );
});

interface TokensLayerProps {
  geometry: IGridGeometry;
  cellSizePx: number;
  tokens: readonly MapTokenState[];
  selectedTokenId: string | null;
  canDrag: boolean;
  isDmMode: boolean;
  hasFog: boolean;
  activeLosSet: ReadonlySet<string>;
  onSelectToken: (tokenId: string) => void;
  onMoveToken: (tokenId: string, coord: CellCoord) => boolean | void;
}

export const TokensLayer = memo(function TokensLayer({
  geometry, cellSizePx, tokens, selectedTokenId, canDrag, isDmMode, hasFog, activeLosSet, onSelectToken, onMoveToken,
}: TokensLayerProps) {
  const visibleTokens = tokens.filter((token) =>
    isDmMode || !hasFog ? true : activeLosSet.has(cellKey(token.coord))
  );

  return (
    <Layer>
      {visibleTokens.map((token) => (
        <SmoothTokenNode
          key={token.id}
          token={token}
          targetPos={geometry.cellToPixel(token.coord, cellSizePx)}
          cellSizePx={cellSizePx}
          isSelected={token.id === selectedTokenId}
          canDrag={canDrag}
          geometry={geometry}
          onSelectToken={onSelectToken}
          onMoveToken={onMoveToken}
        />
      ))}
    </Layer>
  );
});
