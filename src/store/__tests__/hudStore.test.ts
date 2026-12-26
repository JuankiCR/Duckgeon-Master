import { beforeEach, describe, expect, it } from "vitest";
import { createDefaultHudWidgetRegistry } from "@/ui/hud/widgetRegistry";
import { buildPresetLayout, useHudStore } from "../hudStore";

describe("hudStore y WidgetRegistry", () => {
  const viewport = { width: 1280, height: 720 };

  beforeEach(() => {
    useHudStore.setState({
      activePreset: "exploration",
      isEditMode: false,
      widgets: buildPresetLayout("exploration", viewport, true),
      hydrated: true,
    });
  });

  it("construye layouts por preset y respeta permisos de DM", () => {
    useHudStore.getState().applyPreset("combat", viewport, false);
    const combat = useHudStore.getState().widgets;
    expect(combat.combat_tracker?.visible).toBe(true);
    expect(combat.target_frame?.visible).toBe(true);
    expect(combat.dm_editor?.visible).toBe(false);

    useHudStore.getState().applyPreset("builder", viewport, true);
    const builder = useHudStore.getState().widgets;
    expect(builder.dm_editor?.visible).toBe(true);
    expect(builder.chat_log?.visible).toBe(false);
  });

  it("aplica snap, clamping, resize mínimo y bringToFront", () => {
    useHudStore.getState().moveWidget("unit_frame", -50, 5000, viewport);
    const moved = useHudStore.getState().widgets.unit_frame!;
    expect(moved.x).toBeGreaterThanOrEqual(0);
    expect(moved.y + moved.height).toBeLessThanOrEqual(viewport.height);

    useHudStore.getState().resizeWidget("chat_log", 10, 10, viewport);
    const resized = useHudStore.getState().widgets.chat_log!;
    expect(resized.width).toBe(270);
    expect(resized.height).toBe(180);

    const prevMax = Math.max(
      ...Object.values(useHudStore.getState().widgets).map((w) => w.zIndex)
    );
    useHudStore.getState().bringToFront("unit_frame");
    expect(useHudStore.getState().widgets.unit_frame!.zIndex).toBe(prevMax + 1);
  });

  it("permite registrar nuevos widgets custom en HudWidgetRegistry", () => {
    const reg = createDefaultHudWidgetRegistry();
    expect(reg.size).toBe(11);
    reg.register({
      id: "minimap",
      title: "Minimapa",
      minWidth: 160,
      minHeight: 160,
      resizable: true,
    });
    expect(reg.has("minimap")).toBe(true);
    expect(reg.size).toBe(12);
  });
});
