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
import {
  KINDS,
  LEVEL_1,
  makeThing,
  isSolid,
  isActive,
  hitRect,
  type Rect,
  type Thing,
} from "./Objects";

export const W = 1280;
export const H = 720;
const TILE = 80;
const PLAYER_SPEED = 200;
const HIT_W = 36;
const HIT_H = 24;
const MIN_SCORE = 0.65;
const FADE_TIME = 0.6;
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

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: string;
};

type BoltSpell = "pyra" | "glacius";

type Bolt = {
  x: number;
  y: number;
  vx: number;
  spell: BoltSpell;
  done: boolean;
};

const BOLT_COLOR: Record<BoltSpell, string> = {
  pyra: "#ffb347",
  glacius: "#9ad7ff",
};

const BOLT_RIM: Record<BoltSpell, string> = {
  pyra: "#ff7b1c",
  glacius: "#5aa9e6",
};

const BOLT_BODY: [number, number][] = [
  [-5, 0],
  [5, 0],
  [0, -5],
  [0, 5],
];

const BOLT_FRINGE: [number, number][] = [
  [-10, 0],
  [10, 0],
  [0, -10],
  [0, 10],
  [-5, -5],
  [5, -5],
  [-5, 5],
  [5, 5],
];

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
  private particles: Particle[] = [];
  private bolts: Bolt[] = [];
  private cleared = false;
  private clearedT = 0;
  private things: Thing[] = [];

  private player!: { x: number; y: number };
  private facing: 1 | -1 = 1;
  private anim: AnimName = "idle";
  private animT = 0;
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
    const level = LEVEL_1;
    this.player = { ...level.start };
    this.facing = 1;
    this.anim = "idle";
    this.animT = 0;
    this.drawing = null;
    this.fades = [];
    this.readout.age = 99;
    this.particles = [];
    this.bolts = [];
    this.cleared = false;
    this.clearedT = 0;
    this.things = level.things.map(makeThing);
  }

  private thing(id: string): Thing {
    return this.things.find((t) => t.id === id)!;
  }

  private get exit(): Thing {
    return this.things.find((t) => t.kind === "door")!;
  }

  private focus(t: Thing): Point {
    const h = hitRect(t);
    return {
      x: h.x + h.w / 2,
      y: h.y + h.h / 2,
    };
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
    return [...this.walls, ...this.things.filter(isSolid).map((t) => t.rect)];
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
        const cast = this.shoot(res.name);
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
    const door = this.exit.rect;

    if (
      isActive(this.exit) &&
      !this.cleared &&
      hb.y < TILE &&
      hb.x >= door.x &&
      hb.x + hb.w <= door.x + door.w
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

    if (this.cleared) this.clearedT += dt;

    this.updateThings(dt);

    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 120 * dt;
    }

    this.particles = this.particles.filter((p) => p.age < p.life);
    this.updateBolts(dt);
  }

  private move(dx: number, dy: number) {
    const p = this.player;
    const solids = this.solids();
    p.x += dx;
    if (solids.some((s) => overlap(this.hitbox(), s))) p.x -= dx;
    p.y += dy;
    if (solids.some((s) => overlap(this.hitbox(), s))) p.y -= dy;
  }

  private updateThings(dt: number) {
    for (const t of this.things) {
      if (t.needs) {
        t.state = t.needs.every((id) => isActive(this.thing(id)))
          ? "OPEN"
          : "LOCKED";
      }
      t.fade += ((isActive(t) ? 1 : 0) - t.fade) * Math.min(1, dt * 6);

      if (t.kind === "torch" && isActive(t) && Math.random() < 10 * dt) {
        const f = this.focus(t);
        this.spark(f.x, f.y - 10, "#ffd23f", 50);
      }
    }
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

    this.drawDoor(this.exit);
    this.drawGlow();

    const drawList = [
      ...this.things
        .filter((t) => t.kind !== "door")
        .map((t) => ({
          y: t.rect.y + t.rect.h,
          draw: () => this.drawThing(t),
        })),
      { y: this.player.y, draw: () => this.drawPlayer() },
    ].sort((a, b) => a.y - b.y);

    for (const d of drawList) d.draw();

    for (const p of this.particles) {
      this.ctx.globalAlpha = 1 - p.age / p.life;
      this.ctx.fillStyle = p.color;
      this.ctx.fillRect(Math.round(p.x / 5) * 5, Math.round(p.y / 5) * 5, 5, 5);
    }

    this.ctx.globalAlpha = 1;

    for (const f of this.fades) {
      this.trail(f.points, f.color, 1 - f.age / FADE_TIME);
    }

    if (this.drawing) this.trail(this.drawing, "#9ad7ff", 1);
    this.drawReadout();
    if (this.cleared) this.drawCleared();
  }

  private drawTorch(t: Thing) {
    const { x: dx, y: dy } = this.torchSprite(t);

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

  private drawThing(t: Thing) {
    if (t.kind === "torch") this.drawTorch(t);
  }

  private drawGlow() {
    const c = this.ctx;
    for (const t of this.things) {
      if (t.kind !== "torch" || t.fade < 0.01) continue;

      const aim = this.focus(t);
      const r = 300 + Math.sin(this.time * 14) * 12;
      const g = c.createRadialGradient(aim.x, aim.y, 0, aim.x, aim.y, r);

      g.addColorStop(0, `rgb(255, 170, 60, ${t.fade * 0.28})`);
      g.addColorStop(1, "rgba(255, 170,60,0)");

      c.fillStyle = g;
      c.fillRect(aim.x - r, aim.y - r, 2 * r, 2 * r);
    }
  }

  private torchSprite(t: Thing): Rect {
    return {
      x: t.rect.x - 15,
      y: t.rect.y + t.rect.h - 65,
      w: 80,
      h: 80,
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

  private drawDoor(d: Thing) {
    const { x, y } = d.rect;
    if (isActive(d)) {
      drawTiles(this.ctx, "dungeon", 80, 232, 32, 40, x, y);
    } else {
      drawTiles(this.ctx, "dungeon", 30, 232, 36, 40, x, y);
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

  private shoot(name: RuneName) {
    if (name === "pyra" || name === "glacius") {
      const hb = this.hitbox();
      this.bolts.push({
        x: this.facing === 1 ? hb.x + hb.w + 6 : hb.x - 6,
        y: hb.y + hb.h - CAST_HEIGHT,
        vx: this.facing * BOLT_SPEED,
        spell: name,
        done: false,
      });

      return {
        text: name === "pyra" ? "Pyra" : "Glacius",
        color: BOLT_COLOR[name],
      };
    } else {
      return { text: `${name} not learned yet`, color: "#7a7a99" };
    }
  }

  private updateBolts(dt: number) {
    const solids = [
      ...this.walls,
      ...this.things
        .filter((t) => isSolid(t) && !KINDS[t.kind].react)
        .map((t) => t.rect),
    ];

    for (const b of this.bolts) {
      b.x += b.vx * dt;
      this.throwBolt(b);

      const box: Rect = {
        x: b.x - BOLT_R,
        y: b.y - BOLT_R,
        w: BOLT_R * 2,
        h: BOLT_R * 2,
      };

      const target = this.things.find(
        (t) => KINDS[t.kind].react && overlap(box, hitRect(t)),
      );

      if (target) {
        this.contact(b, target);
        b.done = true;
      } else if (solids.some((s) => overlap(box, s))) {
        this.burst(b.x, b.y, b.spell, 10, 90);
        b.done = true;
      }
    }

    this.bolts = this.bolts.filter((b) => !b.done);
  }

  private contact(b: Bolt, t: Thing) {
    const r = KINDS[t.kind].react!(t, b.spell);
    const f = this.focus(t);

    if (r.state) {
      t.state = r.state;
      const [n, speed] = b.spell === "pyra" ? [40, 220] : [30, 160];

      this.burst(f.x, f.y - 10, b.spell, n, speed);
    } else {
      this.burst(b.x, b.y, b.spell, 10, 90);
    }

    this.readout = { text: r.text, age: 0 };
  }
  private emit(
    x: number,
    y: number,
    vx: number,
    vy: number,
    color: string,
    life: number,
  ) {
    this.particles.push({ x, y, vx, vy, age: 0, life, color });
  }

  private spark(
    x: number,
    y: number,
    color: string,
    speed: number,
    life?: number,
  ) {
    const a = Math.random() * Math.PI * 2;
    const s = Math.random() * speed;

    this.emit(
      x,
      y,
      Math.cos(a) * s,
      Math.sin(a) * s - 40,
      color,
      life ?? 0.4 + Math.random() * 0.7,
    );
  }

  private burst(
    x: number,
    y: number,
    spell: BoltSpell,
    n: number,
    speed: number,
  ) {
    for (let i = 0; i < n; ++i) {
      const r = Math.random();

      const color =
        r < 0.2 ? "#ffffff" : r < 0.45 ? BOLT_RIM[spell] : BOLT_COLOR[spell];

      this.spark(x, y, color, speed);
    }
  }

  private throwBolt(b: Bolt) {
    const color = BOLT_COLOR[b.spell];
    const rim = BOLT_RIM[b.spell];
    const tail = Math.sign(b.vx);

    for (const [dx, dy] of BOLT_BODY) {
      this.emit(b.x + dx, b.y + dy, 0, 0, color, 0.06);
    }

    for (const [dx, dy] of BOLT_FRINGE) {
      if (Math.random() < 0.45) {
        this.emit(b.x + dx, b.y + dy, 0, 0, rim, 0.08);
      }
    }

    this.emit(b.x, b.y, 0, 0, "#ffffff", 0.06);

    if (Math.random() < 0.7) {
      this.spark(
        b.x - tail * 12,
        b.y,
        Math.random() < 0.5 ? color : rim,
        25,
        0.25,
      );
    }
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
