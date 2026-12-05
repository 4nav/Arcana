import { W, H, TILE } from "./constants";
import type { Rect } from "./geometry";
import {
  BURN_TIME,
  focusPoint,
  isActive,
  type Level,
  type Thing,
} from "./Objects";
import { BOLT_COLOR, isBoltSpell } from "./spells";
import { TEMPLATES, type RuneName } from "./templates";
import { FLOOR, WALL, TORCH, drawTiles, drawUnlitTorch } from "./tiles";

// Floor (with variety (verity is that you)) + walls.
export function drawRoom(ctx: CanvasRenderingContext2D, walls: Rect[]) {
  for (let ty = 0; ty < H / TILE; ++ty) {
    for (let tx = 0; tx < W / TILE; ++tx) {
      const h = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;
      const r = h % 100;

      const [sx, sy] =
        r < 72
          ? FLOOR.plain
          : r < 86
            ? FLOOR.cracks[h % 2]
            : FLOOR.decor[h % 5];
      drawTiles(ctx, "dungeon", sx, sy, 16, 16, tx * TILE, ty * TILE);
    }
  }

  for (const w of walls) {
    if (w.h !== 2 * TILE) {
      ctx.fillStyle = "#3a3860";
      ctx.fillRect(w.x, w.y, w.w, w.h);
      continue;
    }

    for (let x = w.x; x < w.x + w.w; x += TILE) {
      drawTiles(ctx, "dungeon", ...WALL.top, 16, 16, x, 0);
      drawTiles(ctx, "dungeon", ...WALL.mid, 16, 16, x, TILE);
    }
  }
}

export function drawDoor(ctx: CanvasRenderingContext2D, d: Thing) {
  const { x, y } = d.rect;
  if (isActive(d)) {
    drawTiles(ctx, "dungeon", 80, 232, 32, 40, x, y);
  } else {
    drawTiles(ctx, "dungeon", 30, 232, 36, 40, x, y);
  }
}

export function drawGlow(
  ctx: CanvasRenderingContext2D,
  things: Thing[],
  time: number,
) {
  for (const t of things) {
    // a torch glows while lit; a fire wall glows until it is put out
    const k =
      t.kind === "torch" ? t.fade : t.kind === "fire" ? 1 - t.fade : 0;
    if (k < 0.01) continue;

    const aim = focusPoint(t);
    const r = 300 + Math.sin(time * 14) * 12;
    const g = ctx.createRadialGradient(aim.x, aim.y, 0, aim.x, aim.y, r);

    g.addColorStop(0, `rgb(255, 170, 60, ${k * 0.28})`);
    g.addColorStop(1, "rgba(255, 170,60,0)");

    ctx.fillStyle = g;
    ctx.fillRect(aim.x - r, aim.y - r, 2 * r, 2 * r);
  }
}

// depth sort
export function drawThing(
  ctx: CanvasRenderingContext2D,
  t: Thing,
  time: number,
) {
  if (t.kind === "torch") drawTorch(ctx, t, time);
  if (t.kind === "barricade") drawBarricade(ctx, t, time);
  if (t.kind === "block") drawBlock(ctx, t, time);
  if (t.kind === "plate") drawPlate(ctx, t);
  if (t.kind === "spikes") drawSpikes(ctx, t);
  if (t.kind === "fire") drawFire(ctx, t, time);
}

function drawBarricade(ctx: CanvasRenderingContext2D, t: Thing, time: number) {
  const { x, y, w, h } = t.rect;

  // one 16px sprite per 80px of width: intact planks or rubble
  const sx = t.state === "DESTROYED" ? 16 : 0;

  const cols = Math.round(w / TILE);
  const rows = Math.round(h / TILE);

  for (let j = 0; j < rows; ++j) {
    for (let i = 0; i < cols; ++i) {
      drawTiles(ctx, "props", sx, 0, 16, 16, x + i * TILE, y + j * TILE);
    }
  }

  if (t.state !== "BURNING") return;

  const p = Math.min(1, t.age / BURN_TIME);
  ctx.fillStyle = `rgba(25, 10, 0, ${0.55 * p})`;
  ctx.fillRect(x, y, w, h);

  drawFlames(ctx, x, y, w, rows, time, 0);
}

// Flames on the art's 5px grid, one band per 80px row.
function drawFlames(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  rows: number,
  time: number,
  boost: number,
) {
  for (let row = 0; row < rows; ++row) {
    for (let i = 0; i < w / 5; ++i) {
      const wave =
        Math.sin(time * 12 + i * 1.7 + row * 3.1) +
        Math.sin(time * 7 + i * 2.9 + row * 1.3);
      const cells = Math.floor((wave + 2) * 2.2) + boost;

      for (let j = 0; j < cells; ++j) {
        ctx.fillStyle = j < cells - 2 ? "#ffd23f" : "#ff7a1a";
        ctx.fillRect(x + i * 5, y + (row + 1) * TILE - 5 * (j + 1), 5, 5);
      }
    }
  }
}

// A wall of flame; once it's out, only scorch marks and ash remain.
function drawFire(ctx: CanvasRenderingContext2D, t: Thing, time: number) {
  const { x, y, w, h } = t.rect;

  if (t.state === "OUT") {
    ctx.fillStyle = "rgba(20, 12, 8, 0.45)";
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = "rgba(29, 21, 20, 0.7)";
    for (let j = 0; j < h / 5; ++j) {
      for (let i = 0; i < w / 5; ++i) {
        const k = ((i * 73856093) ^ (j * 19349663) ^ 0x9e3779b9) >>> 0;
        if (k % 7 === 0) ctx.fillRect(x + i * 5, y + j * 5, 5, 5);
      }
    }
    return;
  }

  ctx.fillStyle = "rgba(25, 10, 0, 0.45)";
  ctx.fillRect(x, y, w, h);
  drawFlames(ctx, x, y, w, Math.round(h / TILE), time, 3);
}

// A stone: sits on the floor, or hovers (eased by `fade`) with a shadow below.
function drawBlock(ctx: CanvasRenderingContext2D, t: Thing, time: number) {
  const { x, y, w, h } = t.rect;
  const lift = t.fade * (24 + Math.sin(time * 4) * 4);

  ctx.save();
  ctx.globalAlpha = 0.35 - 0.15 * t.fade;
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h - 8, w * (0.42 - 0.08 * t.fade), 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (t.fade > 0.05) {
    const cx = x + w / 2;
    const cy = y + h / 2 - lift;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 70);
    g.addColorStop(0, `rgba(201, 167, 255, ${0.35 * t.fade})`);
    g.addColorStop(1, "rgba(201, 167, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - 70, cy - 70, 140, 140);
  }

  drawTiles(ctx, "props", 80, 32, 16, 16, x, y - lift);
}

function drawPlate(ctx: CanvasRenderingContext2D, t: Thing) {
  const sx = t.state === "DOWN" ? 64 : 48;
  drawTiles(ctx, "dungeon", sx, 208, 16, 16, t.rect.x, t.rect.y);
}

function drawSpikes(ctx: CanvasRenderingContext2D, t: Thing) {
  const { x, y, w, h } = t.rect;
  for (let j = 0; j < Math.round(h / TILE); ++j) {
    for (let i = 0; i < Math.round(w / TILE); ++i) {
      drawTiles(ctx, "props", 0, 16, 16, 16, x + i * TILE, y + j * TILE);
    }
  }
}

function torchSprite(t: Thing): Rect {
  return {
    x: t.rect.x - 15,
    y: t.rect.y + t.rect.h - 65,
    w: 80,
    h: 80,
  };
}

function drawTorch(ctx: CanvasRenderingContext2D, t: Thing, time: number) {
  const { x: dx, y: dy } = torchSprite(t);

  if (t.state === "LIT") {
    const frame = Math.floor(time * 8) % TORCH.frames;
    drawTiles(
      ctx,
      "props",
      TORCH.x + frame * TORCH.stride,
      TORCH.y,
      16,
      16,
      dx,
      dy,
    );
  } else {
    drawUnlitTorch(ctx, dx, dy);
  }
}

export function drawCleared(
  ctx: CanvasRenderingContext2D,
  t: number,
  final = false,
) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, t * 2);

  ctx.fillStyle = "rgba(4,3,14,0.8)";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#d8d4ff";
  ctx.textAlign = "center";
  ctx.font = "48px monospace";
  ctx.fillText(final ? "ALL CHAMBERS CLEARED" : "CHAMBER CLEARED", W / 2, H / 2 - 10);

  ctx.font = "20px monospace";
  ctx.fillStyle = "#9a96c8";
  ctx.fillText(
    final ? "R: replay    N: begin again" : "R: replay    N: next chamber",
    W / 2,
    H / 2 + 36,
  );

  ctx.restore();
}

// Bottom bar: level title, the runes you can cast, and a tutorial line.
const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

function drawRuneGlyph(
  ctx: CanvasRenderingContext2D,
  name: RuneName,
  x: number,
  y: number,
  size: number,
) {
  const pts = TEMPLATES[name][0];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1;
  const k = size / span;

  ctx.beginPath();
  pts.forEach(([px, py], i) => {
    const gx = x + (px - minX) * k;
    const gy = y + (py - minY) * k;
    if (i === 0) ctx.moveTo(gx, gy);
    else ctx.lineTo(gx, gy);
  });
  ctx.stroke();
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  level: Level,
  index: number,
) {
  const top = H - TILE;

  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  ctx.font = "16px monospace";
  ctx.fillStyle = "#d8d4ff";
  ctx.fillText(`${ROMAN[index] ?? index + 1}. ${level.title}`, TILE + 20, top + 18);

  // rune legend, right-aligned
  const gap = 22;
  const size = 24;
  const labels = level.runes.map((r) => (isBoltSpell(r) ? r.toUpperCase() : r));
  ctx.font = "13px monospace";
  const widths = labels.map((l) => size + 8 + ctx.measureText(l).width);
  let x =
    W - TILE - 20 - widths.reduce((a, b) => a + b, 0) - gap * (widths.length - 1);

  level.runes.forEach((r, i) => {
    const col = isBoltSpell(r) ? BOLT_COLOR[r] : "#d8d4ff";
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    drawRuneGlyph(ctx, r, x, top + 6, size);
    ctx.fillStyle = col;
    ctx.fillText(labels[i], x + size + 8, top + 18);
    x += widths[i] + gap;
  });

  // tutorial line, wrapped to the bar
  ctx.font = "14px monospace";
  ctx.fillStyle = "#9a96c8";
  const maxW = W - 2 * (TILE + 20);
  const lines: string[] = [];
  let line = "";
  for (const word of level.hint.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, TILE + 20, top + 44 + i * 18));

  ctx.restore();
}
