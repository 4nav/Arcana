import { loadSprites, type AnimName } from "./sprites";
import { loadTiles, drawTiles, FLOOR, WALL, TORCH } from "./tiles";

export const W = 1280;
export const H = 720;
const TILE = 80;
const PLAYER_SPEED = 200;
const HIT_W = 36;
const HIT_H = 24;
const WIZARD = {
  x: 128,
  y: 160,
  w: 16,
  h: 32,
  frames: 8,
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
  }

  private reset() {
    this.player = { x: 640, y: 620 };
    this.facing = 1;
    this.anim = "idle";
    this.animT = 0;
    this.torch = { x: 200, y: 260, w: 56, h: 32, state: "UNLIT" };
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
      if (w.y !== 0 || w.x === 0 || w.x === W - TILE) {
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
  }

  private drawTorch() {
    const t = this.torch;

    const dx = t.x + t.w / 2 - 40;
    const dy = t.y + t.h - 80;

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
      drawTiles(this.ctx, "props", 0, 58, 16, 6, dx, t.y + t.h - 30);
    }
  }

  private drawPlayer() {
    const c = this.ctx;

    const frame =
      this.anim === "run" ? Math.floor(this.animT * 8) % WIZARD.frames : 0;

    c.save();
    if (this.facing === -1) {
      c.translate(this.player.x * 2, 0);
      c.scale(-1, 1);
    }

    drawTiles(
      c,
      "dungeon",
      WIZARD.x + frame * WIZARD.w,
      WIZARD.y,
      WIZARD.w,
      WIZARD.h,
      this.player.x - 40,
      this.player.y - 160,
    );
    c.restore();
  }

  private drawDoor() {
    const d = this.door;

    if (this.unlocked) {
      drawTiles(this.ctx, "dungeon", 80, 232, 48, 40, 520, 0);
    } else {
      drawTiles(this.ctx, "dungeon", 16, 232, 48, 40, 520, 0);
    }
  }
}
