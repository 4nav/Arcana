import {
  loadTiles,
  drawTiles,
  FLOOR,
  WALL,
  TORCH,
  drawUnlitTorch,
} from "./tiles";
import type { RuneName } from "./templates";
import {
  KINDS,
  isSolid,
  isActive,
  hitRect,
  type Rect,
  type Thing,
} from "./Objects";

import {
  type Particle,
  emit,
  spark,
  burst,
  updateParticles,
  drawParticles,
} from "./Particles";

import { World } from "./world";
import { Player } from "./Player";
import { Keyboard } from "./Keys";
import { Sketch } from "./Sketch";

export const W = 1280;
export const H = 720;
const TILE = 80;
const BOLT_SPEED = 520;
const BOLT_R = 10;
const CAST_HEIGHT = 60;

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
  private keyboard = new Keyboard(() => this.reset());
  private canvas: HTMLCanvasElement;
  private sketch: Sketch;
  private particles: Particle[] = [];
  private bolts: Bolt[] = [];
  private cleared = false;
  private clearedT = 0;

  private player!: Player;
  private world = new World();
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
    this.sketch = new Sketch(
      this.canvas,
      (name) => this.shoot(name),
      () => !this.cleared,
    );
    this.reset();
  }

  async start() {
    try {
      await loadTiles();
    } catch (err) {
      this.ctx.fillStyle = "#ff6b6b";
      this.ctx.font = "24px monospace";
      this.ctx.fillText(String(err), 40, 60);
      return;
    }
    if (this.dead) return;
    this.keyboard.start();
    this.sketch.start();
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
    this.keyboard.destroy();
    this.sketch.destroy();
  }

  private reset() {
    this.world.reset();
    this.player = new Player(this.world.start.x, this.world.start.y);
    this.sketch.reset();
    this.particles = [];
    this.bolts = [];
    this.cleared = false;
    this.clearedT = 0;
  }

  private update(dt: number) {
    let { dx, dy } = this.keyboard.movement;
    if (dx && dy) {
      dx *= Math.SQRT1_2;
      dy *= Math.SQRT1_2;
    }
    if (this.cleared) dx = dy = 0;

    this.player.updateMovement(dx, dy, dt, this.world.solids());

    const hb = this.player.hitbox();
    const door = this.world.exit.rect;

    if (
      isActive(this.world.exit) &&
      !this.cleared &&
      hb.y < TILE &&
      hb.x >= door.x &&
      hb.x + hb.w <= door.x + door.w
    ) {
      this.cleared = true;
    }

    this.sketch.update(dt);
    if (this.cleared) this.clearedT += dt;

    this.world.update(dt, this.particles);

    this.particles = updateParticles(this.particles, dt);
    this.updateBolts(dt);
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

    for (const w of this.world.walls) {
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

    this.drawDoor(this.world.exit);
    this.drawGlow();

    const drawList = [
      ...this.world.things
        .filter((t) => t.kind !== "door")
        .map((t) => ({
          y: t.rect.y + t.rect.h,
          draw: () => this.drawThing(t),
        })),
      { y: this.player.y, draw: () => this.player.draw(this.ctx) },
    ].sort((a, b) => a.y - b.y);

    for (const d of drawList) d.draw();

    drawParticles(this.ctx, this.particles);

    this.sketch.draw(this.ctx);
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
    for (const t of this.world.things) {
      if (t.kind !== "torch" || t.fade < 0.01) continue;

      const aim = this.world.focus(t);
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

  private drawDoor(d: Thing) {
    const { x, y } = d.rect;
    if (isActive(d)) {
      drawTiles(this.ctx, "dungeon", 80, 232, 32, 40, x, y);
    } else {
      drawTiles(this.ctx, "dungeon", 30, 232, 36, 40, x, y);
    }
  }

  private shoot(name: RuneName) {
    if (name === "pyra" || name === "glacius") {
      const hb = this.player.hitbox();
      this.bolts.push({
        x: this.player.facing === 1 ? hb.x + hb.w + 6 : hb.x - 6,
        y: hb.y + hb.h - CAST_HEIGHT,
        vx: this.player.facing * BOLT_SPEED,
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
      ...this.world.walls,
      ...this.world.things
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

      const target = this.world.things.find(
        (t) => KINDS[t.kind].react && overlap(box, hitRect(t)),
      );

      if (target) {
        this.contact(b, target);
        b.done = true;
      } else if (solids.some((s) => overlap(box, s))) {
        burst(
          this.particles,
          b.x,
          b.y,
          {
            color: BOLT_COLOR[b.spell],
            rim: BOLT_RIM[b.spell],
          },
          10,
          90,
        );
        b.done = true;
      }
    }

    this.bolts = this.bolts.filter((b) => !b.done);
  }

  private contact(b: Bolt, t: Thing) {
    const r = KINDS[t.kind].react!(t, b.spell);
    const f = this.world.focus(t);

    if (r.state) {
      t.state = r.state;
      const [n, speed] = b.spell === "pyra" ? [40, 220] : [30, 160];

      burst(
        this.particles,
        f.x,
        f.y - 10,
        {
          color: BOLT_COLOR[b.spell],
          rim: BOLT_RIM[b.spell],
        },
        n,
        speed,
      );
    } else {
      burst(
        this.particles,
        b.x,
        b.y,
        {
          color: BOLT_COLOR[b.spell],
          rim: BOLT_RIM[b.spell],
        },
        10,
        90,
      );
    }

    this.sketch.showMessage(r.text);
  }

  private throwBolt(b: Bolt) {
    const color = BOLT_COLOR[b.spell];
    const rim = BOLT_RIM[b.spell];
    const tail = Math.sign(b.vx);

    for (const [dx, dy] of BOLT_BODY) {
      emit(this.particles, b.x + dx, b.y + dy, 0, 0, color, 0.06);
    }

    for (const [dx, dy] of BOLT_FRINGE) {
      if (Math.random() < 0.45) {
        emit(this.particles, b.x + dx, b.y + dy, 0, 0, rim, 0.08);
      }
    }

    emit(this.particles, b.x, b.y, 0, 0, "#ffffff", 0.06);

    if (Math.random() < 0.7) {
      spark(
        this.particles,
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
