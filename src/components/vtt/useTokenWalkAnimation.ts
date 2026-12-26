"use client";

import { useCallback, useEffect, useRef } from "react";
import type { CellCoord } from "@engine";

export function useTokenWalkAnimation() {
  const timerRef = useRef<number | null>(null);
  const walkingRef = useRef(false);

  const cancelWalk = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    walkingRef.current = false;
  }, []);

  useEffect(() => cancelWalk, [cancelWalk]);

  const walkPath = useCallback(
    (params: {
      path: readonly CellCoord[];
      stepMs?: number;
      onStep: (coord: CellCoord, stepIndex: number) => boolean | void;
      onComplete: (finalCoord: CellCoord, stoppedEarly: boolean) => void;
    }) => {
      cancelWalk();
      const { path, onStep, onComplete } = params;
      if (path.length <= 1) return;

      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const stepMs = reduced ? 0 : (params.stepMs ?? 145);

      if (stepMs === 0) {
        for (let i = 1; i < path.length; i++) {
          const stop = onStep(path[i]!, i) === false;
          if (stop) {
            onComplete(path[i]!, true);
            return;
          }
        }
        onComplete(path[path.length - 1]!, false);
        return;
      }

      walkingRef.current = true;
      let idx = 1;

      const advance = () => {
        const nextCoord = path[idx];
        if (!nextCoord) {
          walkingRef.current = false;
          timerRef.current = null;
          onComplete(path[path.length - 1]!, false);
          return;
        }
        const shouldContinue = onStep(nextCoord, idx) !== false;
        if (!shouldContinue) {
          walkingRef.current = false;
          timerRef.current = null;
          onComplete(nextCoord, true);
          return;
        }
        if (idx >= path.length - 1) {
          walkingRef.current = false;
          timerRef.current = null;
          onComplete(nextCoord, false);
          return;
        }
        idx += 1;
        timerRef.current = window.setTimeout(advance, stepMs);
      };

      // Ejecutar primer paso de inmediato para respuesta instantánea al clic
      advance();
    },
    [cancelWalk]
  );

  return { walkPath, cancelWalk, isWalkingRef: walkingRef };
}
