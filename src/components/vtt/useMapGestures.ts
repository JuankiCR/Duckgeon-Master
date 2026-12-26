"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type Konva from "konva";

const ZOOM_STORAGE_KEY = "duckgeon_v2_vtt_zoom";
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.4;

function clampZoom(value: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
}

export function useMapGestures(initialPos = { x: 180, y: 80 }) {
  const [zoom, setZoomState] = useState(1);
  const [stagePos, setStagePos] = useState(initialPos);
  const [isMousePanning, setIsMousePanning] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(zoom);
  const stagePosRef = useRef(stagePos);
  const zoomSaveTimerRef = useRef<number | null>(null);
  const mousePanStartRef = useRef<{
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    stagePosRef.current = stagePos;
  }, [stagePos]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(ZOOM_STORAGE_KEY);
      if (saved) {
        const parsed = parseFloat(saved);
        if (Number.isFinite(parsed) && parsed >= MIN_ZOOM && parsed <= MAX_ZOOM) {
          setZoomState(parsed);
        }
      }
    } catch {
      // Ignorar errores de acceso a localStorage
    }
    return () => {
      if (zoomSaveTimerRef.current !== null) {
        window.clearTimeout(zoomSaveTimerRef.current);
      }
    };
  }, []);

  const persistZoom = useCallback((next: number) => {
    if (typeof window === "undefined") return;
    if (zoomSaveTimerRef.current !== null) {
      window.clearTimeout(zoomSaveTimerRef.current);
    }
    zoomSaveTimerRef.current = window.setTimeout(() => {
      try {
        window.localStorage.setItem(ZOOM_STORAGE_KEY, String(next));
      } catch {
        // Ignorar errores de cuota
      }
    }, 180);
  }, []);

  const applyZoomAtPoint = useCallback(
    (nextRaw: number, focalX: number, focalY: number) => {
      const prevZoom = zoomRef.current;
      const nextZoom = clampZoom(nextRaw);
      if (Math.abs(nextZoom - prevZoom) < 0.0005) return;
      const prevPos = stagePosRef.current;
      const worldX = (focalX - prevPos.x) / prevZoom;
      const worldY = (focalY - prevPos.y) / prevZoom;
      const nextPos = {
        x: focalX - worldX * nextZoom,
        y: focalY - worldY * nextZoom,
      };
      zoomRef.current = nextZoom;
      stagePosRef.current = nextPos;
      setZoomState(nextZoom);
      setStagePos(nextPos);
      persistZoom(nextZoom);
    },
    [persistZoom]
  );

  const zoomIn = useCallback(() => {
    const el = containerRef.current;
    const fx = el ? el.clientWidth / 2 : 400;
    const fy = el ? el.clientHeight / 2 : 300;
    applyZoomAtPoint(zoomRef.current * 1.15, fx, fy);
  }, [applyZoomAtPoint]);

  const zoomOut = useCallback(() => {
    const el = containerRef.current;
    const fx = el ? el.clientWidth / 2 : 400;
    const fy = el ? el.clientHeight / 2 : 300;
    applyZoomAtPoint(zoomRef.current / 1.15, fx, fy);
  }, [applyZoomAtPoint]);

  const resetView = useCallback(() => {
    zoomRef.current = 1;
    stagePosRef.current = initialPos;
    setZoomState(1);
    setStagePos(initialPos);
    persistZoom(1);
  }, [initialPos, persistZoom]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let touchStartDist = 0;
    let lastTouchCenter = { x: 0, y: 0 };
    let isTwoFingerTouch = false;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      // Trackpad pinch o Ctrl/Cmd + Rueda: zoom centrado en el cursor
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.min(1.3, Math.max(0.7, Math.pow(0.994, e.deltaY)));
        applyZoomAtPoint(zoomRef.current * factor, px, py);
        return;
      }

      // Trackpad 2 dedos o rueda normal (Shift+rueda desplaza horizontalmente)
      const dx = e.shiftKey ? e.deltaY : e.deltaX;
      const dy = e.shiftKey ? 0 : e.deltaY;
      setStagePos((prev) => {
        const next = { x: prev.x - dx, y: prev.y - dy };
        stagePosRef.current = next;
        return next;
      });
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        isTwoFingerTouch = true;
        const t1 = e.touches[0]!;
        const t2 = e.touches[1]!;
        touchStartDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        lastTouchCenter = {
          x: (t1.clientX + t2.clientX) / 2,
          y: (t1.clientY + t2.clientY) / 2,
        };
      } else {
        isTwoFingerTouch = false;
        touchStartDist = 0;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !isTwoFingerTouch) return;
      e.preventDefault();
      const t1 = e.touches[0]!;
      const t2 = e.touches[1]!;
      const currentDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const currentCenter = {
        x: (t1.clientX + t2.clientX) / 2,
        y: (t1.clientY + t2.clientY) / 2,
      };

      const dx = currentCenter.x - lastTouchCenter.x;
      const dy = currentCenter.y - lastTouchCenter.y;
      if (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3) {
        setStagePos((prev) => {
          const next = { x: prev.x + dx, y: prev.y + dy };
          stagePosRef.current = next;
          return next;
        });
        lastTouchCenter = currentCenter;
      }

      if (touchStartDist > 0 && currentDist > 0) {
        const ratio = currentDist / touchStartDist;
        if (Math.abs(ratio - 1) > 0.012) {
          const rect = el.getBoundingClientRect();
          applyZoomAtPoint(
            zoomRef.current * ratio,
            currentCenter.x - rect.left,
            currentCenter.y - rect.top
          );
          touchStartDist = currentDist;
        }
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        isTwoFingerTouch = false;
        touchStartDist = 0;
      }
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    el.addEventListener("wheel", handleWheel, { passive: false });
    el.addEventListener("touchstart", handleTouchStart, { passive: true });
    el.addEventListener("touchmove", handleTouchMove, { passive: false });
    el.addEventListener("touchend", handleTouchEnd, { passive: true });
    el.addEventListener("touchcancel", handleTouchEnd, { passive: true });
    el.addEventListener("contextmenu", handleContextMenu);

    return () => {
      el.removeEventListener("wheel", handleWheel);
      el.removeEventListener("touchstart", handleTouchStart);
      el.removeEventListener("touchmove", handleTouchMove);
      el.removeEventListener("touchend", handleTouchEnd);
      el.removeEventListener("touchcancel", handleTouchEnd);
      el.removeEventListener("contextmenu", handleContextMenu);
    };
  }, [applyZoomAtPoint]);

  const handleStageMouseDownPan = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>): boolean => {
      const btn = e.evt.button;
      if (btn !== 1 && btn !== 2) return false;
      e.evt.preventDefault();
      mousePanStartRef.current = {
        clientX: e.evt.clientX,
        clientY: e.evt.clientY,
        startX: stagePosRef.current.x,
        startY: stagePosRef.current.y,
      };
      setIsMousePanning(true);
      return true;
    },
    []
  );

  const handleStageMouseMovePan = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>): boolean => {
      const start = mousePanStartRef.current;
      if (!start) return false;
      const next = {
        x: start.startX + (e.evt.clientX - start.clientX),
        y: start.startY + (e.evt.clientY - start.clientY),
      };
      stagePosRef.current = next;
      setStagePos(next);
      return true;
    },
    []
  );

  const handleStageMouseUpPan = useCallback(() => {
    if (!mousePanStartRef.current) return;
    mousePanStartRef.current = null;
    setIsMousePanning(false);
  }, []);

  return {
    zoom,
    stagePos,
    setStagePos,
    isMousePanning,
    containerRef,
    zoomIn,
    zoomOut,
    resetView,
    handleStageMouseDownPan,
    handleStageMouseMovePan,
    handleStageMouseUpPan,
  };
}
