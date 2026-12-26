"use client";

import { useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { GripHorizontal, Minus, Plus, X } from "lucide-react";
import type { HudWidgetDescriptor } from "@/ui/hud/widgetRegistry";
import type { ViewportSize, WidgetPlacement } from "@/store/hudStore";

interface HudWidgetFrameProps {
  descriptor: HudWidgetDescriptor;
  placement: WidgetPlacement;
  isEditMode: boolean;
  performanceMode: boolean;
  viewport: ViewportSize;
  onMove: (id: string, x: number, y: number, viewport: ViewportSize) => void;
  onResize: (id: string, w: number, h: number, viewport: ViewportSize) => void;
  onFocus: (id: string) => void;
  onToggleMinimize: (id: string) => void;
  onToggleVisible: (id: string) => void;
  children: ReactNode;
}

export function HudWidgetFrame({
  descriptor,
  placement,
  isEditMode,
  performanceMode,
  viewport,
  onMove,
  onResize,
  onFocus,
  onToggleMinimize,
  onToggleVisible,
  children,
}: HudWidgetFrameProps) {
  const dragOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
    mode: "move" | "resize";
  } | null>(null);

  const handleHeaderPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    onFocus(placement.id);
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: placement.x,
      startY: placement.y,
      mode: "move",
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleResizePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    onFocus(placement.id);
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: placement.width,
      startY: placement.height,
      mode: "resize",
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin) return;
    const dx = e.clientX - origin.pointerX;
    const dy = e.clientY - origin.pointerY;
    if (origin.mode === "move") {
      onMove(placement.id, origin.startX + dx, origin.startY + dy, viewport);
    } else {
      onResize(placement.id, origin.startX + dx, origin.startY + dy, viewport);
    }
  };

  const handlePointerUp = () => {
    dragOriginRef.current = null;
  };

  const surfaceClass = performanceMode
    ? "bg-[#0e141f]/95"
    : "bg-[#0e141f]/82 backdrop-blur-sm";

  return (
    <section
      onPointerDown={() => onFocus(placement.id)}
      style={{
        transform: `translate3d(${placement.x}px, ${placement.y}px, 0)`,
        width: placement.width,
        height: placement.minimized ? "auto" : placement.height,
        zIndex: placement.zIndex,
      }}
      className={`pointer-events-auto absolute top-0 left-0 flex flex-col overflow-hidden rounded-xl border shadow-lg transition-[border-color,box-shadow] duration-150 ${surfaceClass} ${
        isEditMode
          ? "border-amber-400/70 ring-1 ring-amber-400/25"
          : "border-slate-700/85"
      }`}
    >
      <header
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`flex h-7 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/90 px-2 text-[11px] font-semibold tracking-wide text-slate-200 select-none ${
          isEditMode ? "cursor-move" : "cursor-grab active:cursor-grabbing"
        }`}
      >
        <div className="flex items-center gap-1.5 truncate">
          <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span className="truncate">{descriptor.title}</span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onToggleMinimize(placement.id)}
            className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-white"
            title={placement.minimized ? "Expandir" : "Minimizar"}
          >
            {placement.minimized ? (
              <Plus className="h-3 w-3" />
            ) : (
              <Minus className="h-3 w-3" />
            )}
          </button>
          {isEditMode && (
            <button
              type="button"
              onClick={() => onToggleVisible(placement.id)}
              className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
              title="Ocultar widget"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </header>

      {!placement.minimized && (
        <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
      )}

      {isEditMode && descriptor.resizable && !placement.minimized && (
        <div
          onPointerDown={handleResizePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="absolute right-0 bottom-0 h-4 w-4 cursor-nwse-resize"
          title="Redimensionar"
        >
          <span className="absolute right-1 bottom-1 block h-2 w-2 border-r-2 border-b-2 border-amber-400/80" />
        </div>
      )}
    </section>
  );
}
