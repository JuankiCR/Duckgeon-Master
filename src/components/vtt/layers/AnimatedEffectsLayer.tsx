"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import { Layer, Shape } from "react-konva";
import type Konva from "konva";
import type {
  CellCoord,
  IGridGeometry,
  ScenePortal,
  WeatherDefinition,
} from "@engine";
import type { CombatFxEvent, PingMarker } from "@/store/mapStore";

const ANIMATED_TILE_IDS = new Set([
  "hazard_fire",
  "hazard_brazier",
  "water_shallow",
  "water_deep",
  "cover_altar",
  "cover_mirror",
]);

interface AnimatedCell {
  tileId: string;
  x: number;
  y: number;
  phase: number;
}

function hashUnit(seed: number): number {
  const s = Math.sin(seed * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

function parseCellKey(key: string): CellCoord | null {
  const [qStr, rStr] = key.split(",");
  const q = Number(qStr);
  const r = Number(rStr);
  if (!Number.isFinite(q) || !Number.isFinite(r)) return null;
  return { q, r };
}

interface AnimatedEffectsLayerProps {
  geometry: IGridGeometry;
  cellSizePx: number;
  tiles: Record<string, string>;
  portals?: readonly ScenePortal[];
  weather?: WeatherDefinition;
  combatFx?: readonly CombatFxEvent[];
  pings?: readonly PingMarker[];
  performanceMode: boolean;
  bounds: { minX: number; minY: number; width: number; height: number };
}

export const AnimatedEffectsLayer = memo(function AnimatedEffectsLayer({
  geometry,
  cellSizePx,
  tiles,
  portals,
  weather,
  combatFx = [],
  pings = [],
  performanceMode,
  bounds,
}: AnimatedEffectsLayerProps) {
  const layerRef = useRef<Konva.Layer | null>(null);
  const timeRef = useRef(0);
  const fxRef = useRef<readonly CombatFxEvent[]>(combatFx);
  fxRef.current = combatFx;
  const pingsRef = useRef<readonly PingMarker[]>(pings);
  pingsRef.current = pings;

  const animatedCells = useMemo<AnimatedCell[]>(() => {
    const out: AnimatedCell[] = [];
    let idx = 0;
    for (const [key, tileId] of Object.entries(tiles)) {
      if (!ANIMATED_TILE_IDS.has(tileId)) continue;
      const coord = parseCellKey(key);
      if (!coord) continue;
      const center = geometry.cellToPixel(coord, cellSizePx);
      out.push({
        tileId,
        x: center.x,
        y: center.y,
        phase: hashUnit(idx * 2.13 + coord.q * 0.7 + coord.r * 1.1) * Math.PI * 2,
      });
      idx++;
    }
    return out;
  }, [tiles, geometry, cellSizePx]);

  const weatherOverlay = weather?.canvasOverlayId;
  const hasFx = combatFx.length > 0 || pings.length > 0;
  const hasAnimations =
    animatedCells.length > 0 ||
    Boolean(portals?.length) ||
    Boolean(weatherOverlay) ||
    hasFx;

  useEffect(() => {
    if (!hasAnimations) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      timeRef.current = 0;
      layerRef.current?.batchDraw();
      return;
    }

    const minFrameMs = hasFx ? 32 : performanceMode ? 100 : 48; // ~30 FPS FX / ~10-20 FPS ambiente
    let rafId = 0;
    let lastDraw = 0;

    const tick = (now: number) => {
      if (now - lastDraw >= minFrameMs) {
        lastDraw = now;
        timeRef.current = now / 1000;
        layerRef.current?.batchDraw();
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [hasAnimations, hasFx, performanceMode]);

  if (!hasAnimations) return null;

  return (
    <Layer ref={layerRef} listening={false}>
      <Shape
        listening={false}
        perfectDrawEnabled={false}
        sceneFunc={(konvaCtx) => {
          const ctx = konvaCtx._context as CanvasRenderingContext2D;
          const t = timeRef.current;
          const r = cellSizePx * 0.42;

          // 1. Bloques ambientales animados
          for (const cell of animatedCells) {
            const { x: cx, y: cy, tileId, phase } = cell;

            if (tileId === "hazard_fire" || tileId === "hazard_brazier") {
              const pulse = 0.85 + Math.sin(t * 6.5 + phase) * 0.15;
              const sway = Math.sin(t * 8.2 + phase) * r * 0.12;
              const glowR = r * 1.15 * pulse;

              ctx.fillStyle = "rgba(249, 115, 22, 0.16)";
              ctx.beginPath();
              ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = "rgba(251, 146, 60, 0.72)";
              ctx.beginPath();
              ctx.moveTo(cx + sway, cy - r * (0.68 * pulse));
              ctx.lineTo(cx + r * 0.34, cy + r * 0.28);
              ctx.lineTo(cx - r * 0.34, cy + r * 0.28);
              ctx.closePath();
              ctx.fill();

              ctx.fillStyle = "rgba(254, 240, 138, 0.88)";
              ctx.beginPath();
              ctx.moveTo(cx + sway * 0.6, cy - r * (0.34 * pulse));
              ctx.lineTo(cx + r * 0.18, cy + r * 0.22);
              ctx.lineTo(cx - r * 0.18, cy + r * 0.22);
              ctx.closePath();
              ctx.fill();

              // 2 chispas ascendentes deterministas
              for (let s = 0; s < 2; s++) {
                const prog = ((t * 0.9 + phase * 0.15 + s * 0.5) % 1);
                const sy = cy + r * 0.1 - prog * r * 1.05;
                const sx = cx + Math.sin(t * 5 + phase + s * 2.4) * r * 0.26;
                ctx.fillStyle = `rgba(254, 240, 138, ${(1 - prog) * 0.7})`;
                ctx.beginPath();
                ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
                ctx.fill();
              }
            } else if (tileId === "water_shallow" || tileId === "water_deep") {
              const drift = Math.sin(t * 1.9 + phase) * r * 0.24;
              const alpha = tileId === "water_shallow" ? 0.42 : 0.3;
              ctx.strokeStyle = `rgba(186, 230, 253, ${alpha})`;
              ctx.lineWidth = 1.3;
              ctx.beginPath();
              ctx.arc(cx - r * 0.2 + drift, cy - r * 0.14, r * 0.22, Math.PI, 0);
              ctx.moveTo(cx + drift * -0.8, cy + r * 0.18);
              ctx.arc(cx + r * 0.18 - drift * 0.8, cy + r * 0.18, r * 0.2, 0, Math.PI);
              ctx.stroke();
            } else if (tileId === "cover_altar" || tileId === "cover_mirror") {
              const glow = 0.12 + (Math.sin(t * 2.6 + phase) * 0.5 + 0.5) * 0.2;
              ctx.fillStyle =
                tileId === "cover_altar"
                  ? `rgba(192, 132, 252, ${glow})`
                  : `rgba(56, 189, 248, ${glow})`;
              ctx.beginPath();
              ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // 2. Pulso energético en portales
          if (portals && portals.length > 0) {
            for (let i = 0; i < portals.length; i++) {
              const p = portals[i]!;
              const c = geometry.cellToPixel(p.coord, cellSizePx);
              const pulse = (t * 0.7 + i * 0.3) % 1;
              const radius = cellSizePx * (0.28 + pulse * 0.26);
              ctx.strokeStyle = p.colorHex || "#38bdf8";
              ctx.globalAlpha = (1 - pulse) * 0.65;
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
              ctx.stroke();
              ctx.globalAlpha = 1;
            }
          }

          // 3. Climas animados deterministas
          if (weatherOverlay) {
            const { minX, minY, width, height } = bounds;
            if (weatherOverlay === "weather_fog") {
              ctx.fillStyle = "rgba(203, 213, 225, 0.14)";
              ctx.fillRect(minX, minY, width, height);
              const bandCount = performanceMode ? 4 : 6;
              ctx.fillStyle = "rgba(226, 232, 240, 0.16)";
              for (let i = 0; i < bandCount; i++) {
                const by = minY + (height / (bandCount + 1)) * (i + 1);
                const bandW = width * 0.68;
                const shift = ((t * (16 + i * 4) + i * 190) % (width + bandW)) - bandW;
                ctx.fillRect(minX + shift, by - 16, bandW, 30 + (i % 2) * 14);
              }
            } else if (weatherOverlay === "weather_rain") {
              ctx.fillStyle = "rgba(30, 58, 138, 0.16)";
              ctx.fillRect(minX, minY, width, height);
              const count = performanceMode ? 55 : 105;
              ctx.strokeStyle = "rgba(147, 197, 253, 0.44)";
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              for (let i = 0; i < count; i++) {
                const baseX = hashUnit(i * 3.17) * width;
                const baseY = hashUnit(i * 7.41) * height;
                const fall = (baseY + t * 280) % Math.max(1, height);
                const sway = (fall * 0.32) % Math.max(1, width);
                const rx = minX + ((baseX - sway + width) % Math.max(1, width));
                const ry = minY + fall;
                ctx.moveTo(rx, ry);
                ctx.lineTo(rx - 9, ry + 26);
              }
              ctx.stroke();
            } else if (weatherOverlay === "weather_snow") {
              ctx.fillStyle = "rgba(226, 232, 240, 0.16)";
              ctx.fillRect(minX, minY, width, height);
              const count = performanceMode ? 50 : 95;
              ctx.fillStyle = "rgba(248, 250, 252, 0.72)";
              for (let i = 0; i < count; i++) {
                const speed = 28 + hashUnit(i * 4.13) * 26;
                const sy = minY + ((hashUnit(i * 7.41) * height + t * speed) % Math.max(1, height));
                const sx = minX + hashUnit(i * 3.17) * width + Math.sin(t * 1.4 + i) * 14;
                const rad = 1.5 + hashUnit(i * 1.93) * 2.1;
                ctx.beginPath();
                ctx.arc(sx, sy, rad, 0, Math.PI * 2);
                ctx.fill();
              }
            } else if (weatherOverlay === "weather_sand") {
              ctx.fillStyle = "rgba(217, 119, 6, 0.2)";
              ctx.fillRect(minX, minY, width, height);
              const count = performanceMode ? 20 : 34;
              ctx.strokeStyle = "rgba(253, 186, 116, 0.38)";
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              for (let i = 0; i < count; i++) {
                const sy = minY + hashUnit(i * 5.29) * height;
                const len = 90 + hashUnit(i * 2.71) * 140;
                const sx = minX + (((hashUnit(i * 9.11) * width + t * 220) % (width + len)) - len);
                ctx.moveTo(sx, sy);
                ctx.lineTo(sx + len, sy - 14);
              }
              ctx.stroke();
            } else if (weatherOverlay === "weather_magical_darkness") {
              ctx.fillStyle = "rgba(20, 8, 42, 0.5)";
              ctx.fillRect(minX, minY, width, height);
              const motes = performanceMode ? 20 : 40;
              for (let i = 0; i < motes; i++) {
                const pulse = 0.2 + (Math.sin(t * 2.2 + i) * 0.5 + 0.5) * 0.38;
                const mx = minX + hashUnit(i * 5.13) * width + Math.cos(t * 0.6 + i) * 12;
                const my = minY + hashUnit(i * 2.71) * height + Math.sin(t * 0.7 + i) * 12;
                ctx.fillStyle = `rgba(192, 132, 252, ${pulse})`;
                ctx.beginPath();
                ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }

          // 4. Efectos visuales de combate (tajos, proyectiles, conjuros, curación, texto flotante)
          const nowMs = Date.now();
          for (const fx of fxRef.current) {
            const age = nowMs - fx.createdAt;
            const duration =
              fx.kind === "floating_text" ? 1050 : fx.kind === "heal" ? 680 : fx.kind === "spell" ? 620 : 400;
            if (age < 0 || age > duration) continue;
            const p = age / duration;
            const toPt = geometry.cellToPixel(fx.toCoord, cellSizePx);
            ctx.save();
            ctx.globalAlpha = Math.max(0, 1 - p * p);

            if (fx.kind === "slash") {
              ctx.strokeStyle = fx.color;
              ctx.lineWidth = 4 * (1 - p * 0.5);
              ctx.beginPath();
              ctx.arc(toPt.x, toPt.y, cellSizePx * 0.5, -Math.PI * 0.8 + p * 0.5, -Math.PI * 0.1 + p * 0.9);
              ctx.stroke();
            } else if (fx.kind === "projectile" && fx.fromCoord) {
              const fromPt = geometry.cellToPixel(fx.fromCoord, cellSizePx);
              const px = fromPt.x + (toPt.x - fromPt.x) * p;
              const py = fromPt.y + (toPt.y - fromPt.y) * p;
              ctx.strokeStyle = fx.color;
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.moveTo(fromPt.x + (toPt.x - fromPt.x) * Math.max(0, p - 0.2), fromPt.y + (toPt.y - fromPt.y) * Math.max(0, p - 0.2));
              ctx.lineTo(px, py);
              ctx.stroke();
              ctx.fillStyle = "#fef08a";
              ctx.beginPath();
              ctx.arc(px, py, 4, 0, Math.PI * 2);
              ctx.fill();
            } else if (fx.kind === "spell" || fx.kind === "heal") {
              const rad = cellSizePx * (0.2 + p * 0.95);
              ctx.strokeStyle = fx.color;
              ctx.lineWidth = fx.kind === "heal" ? 2.8 : 4 * (1 - p * 0.5);
              ctx.beginPath();
              ctx.arc(toPt.x, toPt.y, rad, 0, Math.PI * 2);
              ctx.stroke();
            } else if (fx.kind === "floating_text" && fx.text) {
              const fy = toPt.y - cellSizePx * 0.55 - p * 34;
              ctx.font = "bold 14px sans-serif";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.strokeStyle = "rgba(2, 6, 23, 0.95)";
              ctx.lineWidth = 3.5;
              ctx.strokeText(fx.text, toPt.x, fy);
              ctx.fillStyle = fx.color;
              ctx.fillText(fx.text, toPt.x, fy);
            }
            ctx.restore();
          }

          // 5. Pings tácticos animados (ondas radar + etiqueta)
          for (const ping of pingsRef.current) {
            const age = nowMs - ping.createdAt;
            if (age < 0 || age > 4200) continue;
            const pt = geometry.cellToPixel(ping.coord, cellSizePx);
            const color =
              ping.kind === "enemy" ? "#ef4444" : ping.kind === "ally" ? "#10b981" : "#facc15";
            const fade = Math.max(0, 1 - Math.max(0, age - 3200) / 1000);

            ctx.save();
            for (let w = 0; w < 2; w++) {
              const wave = ((age + w * 480) % 960) / 960;
              ctx.strokeStyle = color;
              ctx.globalAlpha = (1 - wave) * 0.85 * fade;
              ctx.lineWidth = 2.6;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, cellSizePx * (0.18 + wave * 0.78), 0, Math.PI * 2);
              ctx.stroke();
            }

            ctx.globalAlpha = fade;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
            ctx.fill();

            const tag = ping.targetName
              ? `${ping.senderName}: ${ping.targetName}`
              : `${ping.senderName}`;
            ctx.font = "bold 10px sans-serif";
            const tw = Math.max(48, ctx.measureText(tag).width + 12);
            const by = pt.y - cellSizePx * 0.96;
            ctx.fillStyle = "rgba(2, 6, 23, 0.92)";
            ctx.fillRect(pt.x - tw / 2, by, tw, 17);
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.2;
            ctx.strokeRect(pt.x - tw / 2, by, tw, 17);
            ctx.fillStyle = "#f8fafc";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(tag, pt.x, by + 8.5);
            ctx.restore();
          }
        }}
      />
    </Layer>
  );
});
