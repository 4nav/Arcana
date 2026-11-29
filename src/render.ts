import { W, H, TILE } from "./constants";
import type { Rect } from "./geometry";
import { BURN_TIME, focusPoint, isActive, type Thing } from "./Objects";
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
    if (t.kind !== "torch" || t.fade < 0.01) continue;

    const aim = focusPoint(t);
    const r = 300 + Math.sin(time * 14) * 12;
    const g = ctx.createRadialGradient(aim.x, aim.y, 0, aim.x, aim.y, r);

    g.addColorStop(0, `rgb(255, 170, 60, ${t.fade * 0.28})`);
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
}

function drawBarricade(ctx: CanvasRenderingContext2D, t: Thing, time: number) {
  const { x, y, w, h } = t.rect;

  // one 16px sprite per 80px of width: intact planks or rubble
  const sx = t.state === "DESTROYED" ? 16 : 0;

  for (let i = 0; i < w / TILE; ++i) {
    drawTiles(ctx, "props", sx, 0, 16, 16, x + i * TILE, y);
  }

  if (t.state !== "BURNING") return;

  const p = Math.min(1, t.age / BURN_TIME);
  ctx.fillStyle = `rgba(25, 10, 0, ${0.55 * p})`;
  ctx.fillRect(x, y, w, h);

  for (let i = 0; i < w / 5; ++i) {
    const wave = Math.sin(time * 12 + i * 1.7) + Math.sin(time * 7 + i * 2.9);
    const cells = Math.floor((wave + 2) * 2.2);

    for (let j = 0; j < cells; ++j) {
      ctx.fillStyle = j < cells - 2 ? "#ffd23f" : "#ff7a1a";
      ctx.fillRect(x + i * 5, y + h - 5 * (j + 1), 5, 5);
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

export function drawCleared(ctx: CanvasRenderingContext2D, t: number) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, t * 2);

  ctx.fillStyle = "rgba(4,3,14,0.8)";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#d8d4ff";
  ctx.textAlign = "center";
  ctx.font = "48px monospace";
  ctx.fillText("CHAMBER CLEARED", W / 2, H / 2 - 10);

  ctx.font = "20px monospace";
  ctx.fillStyle = "#9a96c8";
  ctx.fillText("R: replay    N: next chamber", W / 2, H / 2 + 36);

  ctx.restore();
}
