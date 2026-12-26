import type { IGridGeometry, ScenePortal, TerrainDefinition } from "@engine";

export function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<{ x: number; y: number }>
) {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i]!.x, points[i]!.y);
  }
  ctx.closePath();
}

export function drawTerrainDetail(
  ctx: CanvasRenderingContext2D,
  def: TerrainDefinition | undefined,
  center: { x: number; y: number },
  size: number,
  poly: ReadonlyArray<{ x: number; y: number }>,
  isDmMode: boolean
) {
  if (!def) {
    drawPolygonPath(ctx, poly);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    ctx.stroke();
    return;
  }

  const r = size * 0.42;
  const cx = center.x;
  const cy = center.y;

  // Base border
  drawPolygonPath(ctx, poly);
  ctx.strokeStyle =
    def.category === "wall"
      ? "rgba(148, 163, 184, 0.42)"
      : "rgba(148, 163, 184, 0.2)";
  ctx.lineWidth = def.category === "wall" ? 1.5 : 1;
  ctx.stroke();

  switch (def.id) {
    case "floor_wood": {
      ctx.strokeStyle = "rgba(0, 0, 0, 0.24)";
      ctx.lineWidth = 1;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.9, cy + i * r * 0.45);
        ctx.lineTo(cx + r * 0.9, cy + i * r * 0.45);
        ctx.stroke();
      }
      return;
    }
    case "floor_stone": {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - r * 0.55, cy - r * 0.4, r * 1.1, r * 0.8);
      return;
    }
    case "floor_grass": {
      ctx.strokeStyle = "rgba(134, 239, 172, 0.28)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.35, cy + r * 0.15);
      ctx.lineTo(cx - r * 0.22, cy - r * 0.15);
      ctx.moveTo(cx - r * 0.22, cy + r * 0.15);
      ctx.lineTo(cx - r * 0.1, cy - r * 0.08);
      ctx.moveTo(cx + r * 0.2, cy + r * 0.28);
      ctx.lineTo(cx + r * 0.32, cy + r * 0.04);
      ctx.stroke();
      return;
    }
    case "floor_carpet": {
      ctx.strokeStyle = "rgba(245, 158, 11, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - r * 0.65, cy - r * 0.65, r * 1.3, r * 1.3);
      return;
    }
    case "floor_snow": {
      ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
      ctx.beginPath();
      ctx.arc(cx - r * 0.3, cy - r * 0.2, r * 0.16, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.32, cy + r * 0.24, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case "floor_bones": {
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.42, cy - r * 0.25);
      ctx.lineTo(cx + r * 0.42, cy + r * 0.25);
      ctx.moveTo(cx + r * 0.42, cy - r * 0.25);
      ctx.lineTo(cx - r * 0.42, cy + r * 0.25);
      ctx.stroke();
      ctx.fillStyle = "#f1f5f9";
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.28, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case "floor_stairs_up":
    case "floor_stairs_down": {
      ctx.strokeStyle =
        def.id === "floor_stairs_up" ? "#cbd5e1" : "#94a3b8";
      ctx.lineWidth = 1.5;
      for (let i = -1.5; i <= 1.5; i += 1) {
        const y = cy + i * r * 0.32;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.55, y);
        ctx.lineTo(cx + r * 0.55, y);
        ctx.stroke();
      }
      ctx.fillStyle = def.id === "floor_stairs_up" ? "#fde68a" : "#7dd3fc";
      ctx.font = `bold ${Math.max(10, Math.round(size * 0.3))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(def.id === "floor_stairs_up" ? "▲" : "▼", cx, cy);
      return;
    }
    case "wall_stone":
    case "wall_wood": {
      ctx.strokeStyle =
        def.id === "wall_stone"
          ? "rgba(148, 163, 184, 0.28)"
          : "rgba(180, 118, 60, 0.32)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.72, cy);
      ctx.lineTo(cx + r * 0.72, cy);
      ctx.moveTo(cx, cy - r * 0.58);
      ctx.lineTo(cx, cy);
      ctx.moveTo(cx - r * 0.32, cy);
      ctx.lineTo(cx - r * 0.32, cy + r * 0.58);
      ctx.moveTo(cx + r * 0.32, cy);
      ctx.lineTo(cx + r * 0.32, cy + r * 0.58);
      ctx.stroke();
      return;
    }
    case "wall_bookshelf": {
      ctx.fillStyle = "#3f2210";
      ctx.fillRect(cx - r * 0.7, cy - r * 0.5, r * 1.4, r * 1.0);
      const spines = ["#dc2626", "#2563eb", "#16a34a", "#d97706", "#9333ea"];
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = spines[i]!;
        ctx.fillRect(cx - r * 0.6 + i * r * 0.25, cy - r * 0.38, r * 0.18, r * 0.76);
      }
      return;
    }
    case "wall_trees": {
      ctx.fillStyle = "#0b2416";
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.08, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#166534";
      ctx.beginPath();
      ctx.arc(cx - r * 0.22, cy - r * 0.14, r * 0.42, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.26, cy - r * 0.08, r * 0.38, 0, Math.PI * 2);
      ctx.arc(cx, cy + r * 0.22, r * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(134, 239, 172, 0.2)";
      ctx.beginPath();
      ctx.arc(cx - r * 0.26, cy - r * 0.22, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case "door_wood_closed":
    case "door_iron_closed": {
      ctx.fillStyle = def.id === "door_iron_closed" ? "#334155" : "#92400e";
      ctx.fillRect(cx - r * 0.72, cy - r * 0.24, r * 1.44, r * 0.48);
      ctx.strokeStyle = def.id === "door_iron_closed" ? "#94a3b8" : "#f59e0b";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(cx - r * 0.72, cy - r * 0.24, r * 1.44, r * 0.48);
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(cx + r * 0.38, cy, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case "door_wood_open": {
      ctx.strokeStyle = "#eab308";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.65, cy + r * 0.2);
      ctx.lineTo(cx - r * 0.65, cy - r * 0.6);
      ctx.stroke();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = "rgba(234, 179, 8, 0.45)";
      ctx.beginPath();
      ctx.arc(cx - r * 0.65, cy + r * 0.2, r * 0.8, -Math.PI / 2, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      return;
    }
    case "door_bars_closed": {
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.8;
      for (let i = -2; i <= 2; i++) {
        const x = cx + i * r * 0.28;
        ctx.beginPath();
        ctx.moveTo(x, cy - r * 0.55);
        ctx.lineTo(x, cy + r * 0.55);
        ctx.stroke();
      }
      return;
    }
    case "cover_table":
    case "cover_bar": {
      ctx.fillStyle = def.id === "cover_bar" ? "#92400e" : "#78350f";
      const w = def.id === "cover_bar" ? r * 1.6 : r * 1.25;
      const h = def.id === "cover_bar" ? r * 0.72 : r * 0.92;
      ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = 1.3;
      ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
      return;
    }
    case "cover_pillar":
    case "cover_rock": {
      ctx.fillStyle = def.id === "cover_pillar" ? "#475569" : "#52525b";
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      return;
    }
    case "cover_altar": {
      ctx.fillStyle = "#3b0764";
      ctx.fillRect(cx - r * 0.72, cy - r * 0.5, r * 1.44, r);
      ctx.strokeStyle = "#c084fc";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - r * 0.72, cy - r * 0.5, r * 1.44, r);
      ctx.fillStyle = "#e879f9";
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.28);
      ctx.lineTo(cx + r * 0.24, cy);
      ctx.lineTo(cx, cy + r * 0.28);
      ctx.lineTo(cx - r * 0.24, cy);
      ctx.closePath();
      ctx.fill();
      return;
    }
    case "cover_sarcophagus": {
      ctx.fillStyle = "#64748b";
      ctx.fillRect(cx - r * 0.48, cy - r * 0.78, r * 0.96, r * 1.56);
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1.3;
      ctx.strokeRect(cx - r * 0.48, cy - r * 0.78, r * 0.96, r * 1.56);
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.52);
      ctx.lineTo(cx, cy + r * 0.48);
      ctx.moveTo(cx - r * 0.24, cy - r * 0.22);
      ctx.lineTo(cx + r * 0.24, cy - r * 0.22);
      ctx.stroke();
      return;
    }
    case "cover_mirror": {
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.36, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return;
    }
    case "cover_chest": {
      ctx.fillStyle = "#78350f";
      ctx.fillRect(cx - r * 0.58, cy - r * 0.4, r * 1.16, r * 0.8);
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - r * 0.58, cy - r * 0.4, r * 1.16, r * 0.8);
      ctx.fillStyle = "#fde047";
      ctx.fillRect(cx - r * 0.1, cy - r * 0.08, r * 0.2, r * 0.22);
      return;
    }
    case "cover_cart": {
      ctx.fillStyle = "#713f12";
      ctx.fillRect(cx - r * 0.65, cy - r * 0.42, r * 1.3, r * 0.84);
      ctx.strokeStyle = "#a16207";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(cx - r * 0.65, cy - r * 0.42, r * 1.3, r * 0.84);
      ctx.strokeStyle = "#292524";
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - r * 0.72, cy - r * 0.52, r * 0.28, r * 0.12);
      ctx.strokeRect(cx + r * 0.44, cy - r * 0.52, r * 0.28, r * 0.12);
      ctx.strokeRect(cx - r * 0.72, cy + r * 0.4, r * 0.28, r * 0.12);
      ctx.strokeRect(cx + r * 0.44, cy + r * 0.4, r * 0.28, r * 0.12);
      return;
    }
    case "water_shallow":
    case "water_deep": {
      ctx.strokeStyle =
        def.id === "water_shallow"
          ? "rgba(186, 230, 253, 0.45)"
          : "rgba(96, 165, 250, 0.35)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx - r * 0.24, cy - r * 0.15, r * 0.22, Math.PI, 0);
      ctx.arc(cx + r * 0.2, cy + r * 0.15, r * 0.24, 0, Math.PI);
      ctx.stroke();
      return;
    }
    case "hazard_fire":
    case "hazard_brazier": {
      if (def.id === "hazard_brazier") {
        ctx.fillStyle = "#27272a";
        ctx.beginPath();
        ctx.arc(cx, cy + r * 0.1, r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.62);
      ctx.lineTo(cx + r * 0.42, cy + r * 0.32);
      ctx.lineTo(cx - r * 0.42, cy + r * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.28);
      ctx.lineTo(cx + r * 0.22, cy + r * 0.24);
      ctx.lineTo(cx - r * 0.22, cy + r * 0.24);
      ctx.closePath();
      ctx.fill();
      return;
    }
    case "hazard_spikes": {
      ctx.fillStyle = "#cbd5e1";
      const pts = [
        [-0.32, -0.18],
        [0.32, -0.18],
        [-0.32, 0.32],
        [0.32, 0.32],
      ];
      for (const [dx, dy] of pts) {
        ctx.beginPath();
        ctx.moveTo(cx + dx! * r, cy + dy! * r - r * 0.28);
        ctx.lineTo(cx + dx! * r + r * 0.16, cy + dy! * r + r * 0.08);
        ctx.lineTo(cx + dx! * r - r * 0.16, cy + dy! * r + r * 0.08);
        ctx.closePath();
        ctx.fill();
      }
      return;
    }
    case "hazard_pit_open": {
      ctx.fillStyle = "#020617";
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      return;
    }
    case "hazard_pit_hidden": {
      if (isDmMode) {
        drawPolygonPath(ctx, poly);
        ctx.fillStyle = "rgba(168, 85, 247, 0.28)";
        ctx.fill();
        ctx.fillStyle = "#e9d5ff";
        ctx.font = `bold ${Math.max(10, Math.round(size * 0.28))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("T", cx, cy);
      }
      return;
    }
    case "hazard_magical_darkness": {
      drawPolygonPath(ctx, poly);
      ctx.fillStyle = "rgba(46, 16, 101, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(167, 139, 250, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 1.45);
      ctx.stroke();
      return;
    }
    case "floor_torchlight": {
      const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r * 0.9);
      grad.addColorStop(0, "rgba(253, 224, 71, 0.45)");
      grad.addColorStop(1, "rgba(245, 158, 11, 0)");
      ctx.fillStyle = grad;
      drawPolygonPath(ctx, poly);
      ctx.fill();
      return;
    }
    default: {
      if (def.category === "difficult") {
        drawPolygonPath(ctx, poly);
        ctx.fillStyle = "rgba(245, 158, 11, 0.16)";
        ctx.fill();
      } else if (def.category === "cover") {
        drawPolygonPath(ctx, poly);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }
}

export function drawPortals(
  ctx: CanvasRenderingContext2D,
  geometry: IGridGeometry,
  portals: readonly ScenePortal[] | undefined,
  cellSizePx: number,
  sceneNames?: ReadonlyMap<string, string>
) {
  if (!portals || portals.length === 0) return;

  for (const portal of portals) {
    const c = geometry.cellToPixel(portal.coord, cellSizePx);
    const radius = cellSizePx * 0.36;
    const color = portal.colorHex || "#38bdf8";

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(14, 165, 233, 0.22)";
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius * 0.72, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius * 0.45, Math.PI, 0, false);
    ctx.lineTo(c.x + radius * 0.45, c.y + radius * 0.42);
    ctx.moveTo(c.x - radius * 0.45, c.y);
    ctx.lineTo(c.x - radius * 0.45, c.y + radius * 0.42);
    ctx.stroke();

    const targetName = sceneNames?.get(portal.targetSceneId);
    const tag = targetName ? `→ ${targetName}` : portal.label;
    const shortTag = tag.length > 16 ? `${tag.slice(0, 15)}…` : tag;

    ctx.font = "bold 9px sans-serif";
    const textW = ctx.measureText(shortTag).width + 8;
    const bx = c.x - textW / 2;
    const by = c.y - radius - 14;
    ctx.fillStyle = "rgba(2, 6, 23, 0.85)";
    ctx.fillRect(bx, by, textW, 13);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, textW, 13);

    ctx.fillStyle = "#e0f2fe";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(shortTag, c.x, by + 6.5);
    ctx.restore();
  }
}
