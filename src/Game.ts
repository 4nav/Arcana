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
import type { RuneName } from "./templates";

export const W = 1280;
export const H = 720;
const TILE = 80;
const PLAYER_SPEED = 200;
const HIT_W = 36;
const HIT_H = 24;
const MIN_SCORE = 0.65;
const FADE_TIME = 0.6;
const AIM_RADIUS = 160;
const BOLT_SPEED = 520;
const BOLT_R = 10;
const CAST_HEIGHT = 60;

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

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: string;
};

const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const centroid = (pts: Point[]): Point => ({
  x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
  y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
});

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
  private particles: Particle[] = [];
  private hint = {
    x: 0,
    y: 0,
    age: 99,
    color: "#ffb347",
  };
  private glow = 0;
  private cleared = false;
  private clearedT = 0;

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
    this.particles = [];
    this.hint.age = 99;
    this.glow = 0;
    this.cleared = false;
    this.clearedT = 0;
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

      if (res.score < MIN_SCORE) {
        text = `no match (closest: ${tag})`;
      } else {
        const cast = this.cast(res.name, points);
        text = `${cast.text} (${res.score.toFixed(2)})`;
        color = cast.color;
      }
    }
    this.fades.push({ points, color, age: 0 });
    this.readout = { text, age: 0 };
  };

  private onDown = (e: PointerEvent) => {
    if (e.button !== 0 || this.cleared) return;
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
    if (this.cleared) dx = dy = 0;
    this.move(dx * PLAYER_SPEED * dt, dy * PLAYER_SPEED * dt);

    const hb = this.hitbox();

    if (
      this.unlocked &&
      !this.cleared &&
      hb.y < TILE &&
      hb.x >= this.door.x &&
      hb.x + hb.w <= this.door.x + this.door.w
    ) {
      this.cleared = true;
    }
    if (dx) this.facing = dx > 0 ? 1 : -1;
    const want: AnimName = dx || dy ? "run" : "idle";
    if (want !== this.anim) {
      this.anim = want;
      this.animT = 0;
    } else this.animT += dt;

    for (const f of this.fades) f.age += dt;
    this.fades = this.fades.filter((f) => f.age < FADE_TIME);
    this.readout.age += dt;

    this.hint.age += dt;
    if (this.cleared) this.clearedT += dt;

    const target = this.unlocked ? 1 : 0;
    this.glow += (target - this.glow) * Math.min(1, dt * 6);

    if (this.unlocked && Math.random() < 10 * dt) {
      const aim = this.torchAim();
      this.spark(aim.x, aim.y - 10, "#ffd23f", 50);
    }

    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 120 * dt;
    }

    this.particles = this.particles.filter((p) => p.age < p.life);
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
    this.drawGlow();

    const things = [
      { y: this.torch.y + this.torch.h, draw: () => this.drawTorch() },
      { y: this.player.y, draw: () => this.drawPlayer() },
    ].sort((a, b) => a.y - b.y);

    for (const t of things) t.draw();

    for (const p of this.particles) {
      this.ctx.globalAlpha = 1 - p.age / p.life;
      this.ctx.fillStyle = p.color;
      this.ctx.fillRect(Math.round(p.x / 5) * 5, Math.round(p.y / 5) * 5, 5, 5);
    }

    this.ctx.globalAlpha = 1;
    this.drawHint();

    for (const f of this.fades) {
      this.trail(f.points, f.color, 1 - f.age / FADE_TIME);
    }

    if (this.drawing) this.trail(this.drawing, "#9ad7ff", 1);
    this.drawReadout();
    if (this.cleared) this.drawCleared();
  }

  private drawTorch() {
    const t = this.torch;
    const { x: dx, y: dy } = this.torchSprite();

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

  private drawGlow() {
    if (this.glow < 0.01) return;

    const c = this.ctx;
    const aim = this.torchAim();
    const r = 300 + Math.sin(this.time * 14) * 12;

    const g = c.createRadialGradient(aim.x, aim.y, 0, aim.x, aim.y, r);

    g.addColorStop(0, `rgba(255,170,60,${0.28 * this.glow})`);
    g.addColorStop(1, "rgba(255,170,60,0)");

    c.fillStyle = g;
    c.fillRect(aim.x - r, aim.y - r, r * 2, r * 2);
  }

  private torchSprite(): Rect {
    const t = this.torch;

    return {
      x: t.x - 15,
      y: t.y + t.h - 65,
      w: 80,
      h: 80,
    };
  }

  private torchAim(): Point {
    const s = this.torchSprite();

    return {
      x: s.x + s.w / 2,
      y: s.y + 30,
    };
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

  private cast(name: RuneName, points: Point[]) {
    const aim = this.torchAim();
    const c = centroid(points);

    const inRange = Math.hypot(c.x - aim.x, c.y - aim.y) <= AIM_RADIUS;

    const t = this.torch;

    if (name === "pyra") {
      if (t.state === "LIT") {
        return {
          text: "Pyra: already burning",
          color: "#7a7a99",
        };
      }
      if (!inRange) {
        this.hint = { ...aim, age: 0, color: "#ffb347" };

        return {
          text: "Pyra fizzles: nothing left to burn :/",
          color: "#7a7a99",
        };
      }

      t.state = "LIT";

      for (let i = 0; i < 40; ++i) {
        this.spark(aim.x, aim.y - 10, "#ffb347", 220);
      }

      return {
        text: "PYRA! The door unlocks",
        color: "#ffb347",
      };
    }

    if (name === "glacius") {
      if (t.state === "UNLIT") {
        return {
          text: "Glacius: nothing to freeze",
          color: "#7a7a99",
        };
      }

      if (!inRange) {
        this.hint = { ...aim, age: 0, color: "#9ad7ff" };

        return {
          text: "Glacius didnt work! Nothing left to freeze.",
          color: "#7a7a99",
        };
      }

      t.state = "UNLIT";

      for (let i = 0; i < 30; ++i) {
        this.spark(aim.x, aim.y - 10, "#9ad7ff", 160);
      }

      return {
        text: "Glacius! The flame goes out",
        color: "#9ad7ff",
      };
    }

    return {
      text: `${name} not learn yet`,
      color: "#7a7a99",
    };
  }

  private spark(x: number, y: number, color: string, speed: number) {
    const a = Math.random() * Math.PI * 2;
    const s = Math.random() * speed;

    this.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 40,
      age: 0,
      life: 0.4 + Math.random() * 0.7,
      color,
    });
  }

  private drawHint() {
    if (this.hint.age > 1) return;

    const c = this.ctx;

    c.save();
    c.globalAlpha = 1 - this.hint.age;
    c.strokeStyle = this.hint.color;
    c.lineWidth = 3;
    c.setLineDash([12, 12]);

    c.beginPath();
    c.arc(this.hint.x, this.hint.y, AIM_RADIUS, 0, Math.PI * 2);

    c.stroke();
    c.restore();
  }

  private drawCleared() {
    const c = this.ctx;
    const a = Math.min(1, this.clearedT * 2);

    c.save();
    c.globalAlpha = a;

    c.fillStyle = "rgba(4,3,14,0.8)";
    c.fillRect(0, 0, W, H);

    c.fillStyle = "#d8d4ff";
    c.textAlign = "center";
    c.font = "48px monospace";
    c.fillText("CHAMBER CLEARED", W / 2, H / 2 - 10);

    c.font = "20px monospace";
    c.fillStyle = "#9a96c8";
    c.fillText("Press R to replay", W / 2, H / 2 + 36);

    c.restore();
  }
}
