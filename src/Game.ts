import { loadSprites, type AnimName } from "./sprites";
import {
  loadTiles,
  drawTiles,
  FLOOR,
  WALL,
  TORCH,
  drawUnlitTorch,
} from "./tiles";
import { recognize, type Point } from "./spellrecogniser";

export const W = 1280;
export const H = 720;
const TILE = 80;
const PLAYER_SPEED = 200;
const HIT_W = 36;
const HIT_H = 24;
const MIN_SCORE = 0.65;
const FADE_TIME = 0.6;

const WIZARD = {
  y: 160,
  w: 16,
  h: 32,
  idle: { x: 128, frames: 4 },
  run: { x: 192, frames: 4 },
};

type Rect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

type Torch = Rect & { state: "UNLIT" | "LIT" };

const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export class Game {
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private time = 0;
  private dead = false;
  private keys = new Set<string>();
  private canvas: HTMLCanvasElement;
  private drawing: Point[] | null = null;
  private fades: { points: Point[]; color: string; age: number }[] = [];
  private readout = { text: "", age: 99 };

  private player!: { x: number; y: number };
  private facing: 1 | -1 = 1;
  private anim: AnimName = "idle";
  private animT = 0;
  private torch!: Torch;
  private readonly door: Rect = { x: 560, y: 0, w: 160, h: 2 * TILE };
  private readonly walls: Rect[] = [
    { x: 0, y: 0, w: 560, h: 2 * TILE },
    { x: 720, y: 0, w: 560, h: 2 * TILE },
    { x: 0, y: H - TILE, w: W, h: TILE },
    { x: 0, y: 0, w: TILE, h: H },
    { x: W - TILE, y: 0, w: TILE, h: H },
  ];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
    this.reset();
  }

  async start() {
    try {
      await Promise.all([loadSprites(), loadTiles()]);
    } catch (err) {
      this.ctx.fillStyle = "#ff6b6b";
      this.ctx.font = "24px monospace";
      this.ctx.fillText(String(err), 40, 60);
      return;
    }
    if (this.dead) return;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    this.canvas.addEventListener("pointerdown", this.onDown);
    this.canvas.addEventListener("pointermove", this.onMove);
    this.canvas.addEventListener("pointerup", this.onUp);
    this.canvas.addEventListener("pointercancel", this.onUp);
    const loop = (t: number) => {
      const dt = Math.min((t - (this.last || t)) / 1000, 0.05);
      this.last = t;
      this.time += dt;
      this.update(dt);
      this.render();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerup", this.onUp);
    this.canvas.removeEventListener("pointercancel", this.onUp);
  }

  private reset() {
    this.player = { x: 640, y: 620 };
    this.facing = 1;
    this.anim = "idle";
    this.animT = 0;
    this.drawing = null;
    this.fades = [];
    this.readout.age = 99;
    this.torch = { x: 200, y: 260, w: 55, h: 25, state: "UNLIT" };
  }

  private get unlocked() {
    return this.torch.state === "LIT";
  }

  private hitbox(): Rect {
    return {
      x: this.player.x - HIT_W / 2,
      y: this.player.y - HIT_H,
      w: HIT_W,
      h: HIT_H,
    };
  }

  private solids(): Rect[] {
    const s = [...this.walls, this.torch];
    if (!this.unlocked) s.push(this.door);
    return s;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (k.startsWith("arrow")) e.preventDefault();
    if (k === "r") this.reset();
    this.keys.add(k);
  };
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());

  private toLogical(e: PointerEvent): Point {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * W) / r.width,
      y: ((e.clientY - r.top) * H) / r.height,
    };
  }

  private onUp = () => {
    if (!this.drawing) return;
    const points = this.drawing;
    this.drawing = null;

    const res = recognize(points);
    let text = "too short";
    let color = "#7a7a99";
    if (res) {
      const tag = `${res.name} ${res.score.toFixed(2)}`;
      if (res.score > MIN_SCORE) {
        text = tag;
        color = "#ffd27a";
      } else {
        text = `no match (closest: ${tag})`;
      }
    }
    this.fades.push({ points, color, age: 0 });
    this.readout = { text, age: 0 };
  };

  private onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.drawing = [this.toLogical(e)];
  };

  private onMove = (e: PointerEvent) => {
    this.drawing?.push(this.toLogical(e));
  };

  private update(dt: number) {
    const k = this.keys;
    let dx =
      (k.has("d") || k.has("arrowright") ? 1 : 0) -
      (k.has("a") || k.has("arrowleft") ? 1 : 0);
    let dy =
      (k.has("s") || k.has("arrowdown") ? 1 : 0) -
      (k.has("w") || k.has("arrowup") ? 1 : 0);

    if (dx && dy) {
      dx *= Math.SQRT1_2;
      dy *= Math.SQRT1_2;
    }
    this.move(dx * PLAYER_SPEED * dt, dy * PLAYER_SPEED * dt);

    if (dx) this.facing = dx > 0 ? 1 : -1;
    const want: AnimName = dx || dy ? "run" : "idle";
    if (want !== this.anim) {
      this.anim = want;
      this.animT = 0;
    } else this.animT += dt;

    for (const f of this.fades) f.age += dt;
    this.fades = this.fades.filter((f) => f.age < FADE_TIME);
    this.readout.age += dt;
  }

  private move(dx: number, dy: number) {
    const p = this.player;
    const solids = this.solids();
    p.x += dx;
    if (solids.some((s) => overlap(this.hitbox(), s))) p.x -= dx;
    p.y += dy;
    if (solids.some((s) => overlap(this.hitbox(), s))) p.y -= dy;
  }

  private render() {
    const c = this.ctx;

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
        drawTiles(c, "dungeon", sx, sy, 16, 16, tx * TILE, ty * TILE);
      }
    }

    for (const w of this.walls) {
      if (w.h !== 2 * TILE) {
        c.fillStyle = "#3a3860";
        c.fillRect(w.x, w.y, w.w, w.h);
        continue;
      }

      for (let x = w.x; x < w.x + w.w; x += TILE) {
        drawTiles(c, "dungeon", ...WALL.top, 16, 16, x, 0);
        drawTiles(c, "dungeon", ...WALL.mid, 16, 16, x, TILE);
      }
    }

    this.drawDoor();

    const things = [
      { y: this.torch.y + this.torch.h, draw: () => this.drawTorch() },
      { y: this.player.y, draw: () => this.drawPlayer() },
    ].sort((a, b) => a.y - b.y);

    for (const t of things) t.draw();

    for (const f of this.fades) {
      this.trail(f.points, f.color, 1 - f.age / FADE_TIME);
    }

    if (this.drawing) this.trail(this.drawing, "#9ad7ff", 1);
    this.drawReadout();
  }

  private drawTorch() {
    const t = this.torch;
    const dx = t.x - 15;
    const dy = t.y + t.h - 65;

    if (t.state === "LIT") {
      const frame = Math.floor(this.time * 8) % TORCH.frames;
      drawTiles(
        this.ctx,
        "props",
        TORCH.x + frame * TORCH.stride,
        TORCH.y,
        16,
        16,
        dx,
        dy,
      );
    } else {
      drawUnlitTorch(this.ctx, dx, dy);
    }
  }

  private drawPlayer() {
    const c = this.ctx;

    const a = this.anim === "run" ? WIZARD.run : WIZARD.idle;
    const frame = Math.floor(this.animT * 8) % a.frames;

    c.save();

    if (this.facing === -1) {
      c.translate(this.player.x * 2, 0);
      c.scale(-1, 1);
    }

    drawTiles(
      c,
      "dungeon",
      a.x + frame * WIZARD.w,
      WIZARD.y,
      WIZARD.w,
      WIZARD.h,
      this.player.x - 40,
      this.player.y - 160,
    );

    c.restore();
  }

  private drawDoor() {
    if (this.unlocked) {
      drawTiles(this.ctx, "dungeon", 80, 232, 32, 40, 560, 0);
    } else {
      drawTiles(this.ctx, "dungeon", 30, 232, 36, 40, 550, 0);
    }
  }

  private trail(pts: Point[], color: string, alpha: number) {
    if (pts.length < 2) return;
    const c = this.ctx;

    c.save();
    c.globalAlpha = Math.max(0, alpha);
    c.strokeStyle = color;
    c.shadowColor = color;
    c.shadowBlur = 12;
    c.lineWidth = 4;
    c.lineWidth = 4;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) {
      c.lineTo(p.x, p.y);
    }
    c.stroke();
    c.restore();
  }

  private drawReadout() {
    if (this.readout.age > 3) return;
    const c = this.ctx;

    c.save();
    c.globalAlpha = Math.min(1, 3 - this.readout.age);
    c.font = "20px monospace";
    c.textBaseline = "top";
    c.fillStyle = "#ffe9b0";
    c.fillText(this.readout.text, TILE + 20, H - TILE - 40);
    c.restore();
  }
}
