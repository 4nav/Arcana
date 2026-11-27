import { loadSprites, drawSprite, type AnimName } from "./sprites";

export const W = 1280;
export const H = 720;
const TILE = 80;
const PLAYER_SPEED = 200;
const HIT_W = 36;
const HIT_H = 24;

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
  private readonly door: Rect = { x: 600, y: 0, w: 80, h: TILE };
  private readonly walls: Rect[] = [
    { x: 0, y: 0, w: 600, h: TILE },
    { x: 680, y: 0, w: 600, h: TILE },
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
      await loadSprites();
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
    this.torch = { x: 200, y: 260, w: 32, h: 24, state: "UNLIT" };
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
    for (let ty = 0; ty < H / TILE; ty++)
      for (let tx = 0; tx < W / TILE; tx++) {
        c.fillStyle = (tx + ty) % 2 ? "#1c1a38" : "#201e40";
        c.fillRect(tx * TILE, ty * TILE, TILE, TILE);
      }
    for (const w of this.walls) {
      c.fillStyle = "#3a3860";
      c.fillRect(w.x, w.y, w.w, w.h);
      c.fillStyle = "#4b4880";
      c.fillRect(w.x, w.y, w.w, 6);
    }
    this.drawDoor();

    const things = [
      { y: this.torch.y + this.torch.h, draw: () => this.drawTorch() },
      { y: this.player.y, draw: () => this.drawPlayer() },
    ].sort((a, b) => a.y - b.y);
    for (const t of things) t.draw();
  }

  private drawDoor() {
    const c = this.ctx,
      d = this.door;
    if (this.unlocked) {
      const glow = 0.5 + 0.5 * Math.sin(this.time * 4);
      c.fillStyle = "#0a0614";
      c.fillRect(d.x, d.y, d.w, d.h);
      c.fillStyle = `rgba(138,92,255,${0.5 + glow * 0.5})`;
      c.fillRect(d.x, d.y, 6, d.h);
      c.fillRect(d.x + d.w - 6, d.y, 6, d.h);
    } else {
      c.fillStyle = "#4a3320";
      c.fillRect(d.x, d.y, d.w, d.h);
      c.fillStyle = "#6b4a2e";
      c.fillRect(d.x + 4, d.y + 4, d.w - 8, d.h - 8);
      c.fillStyle = "#c9a227";
      c.fillRect(d.x + d.w / 2 - 6, d.y + 28, 12, 16);
    }
  }

  private drawTorch() {
    const c = this.ctx,
      t = this.torch;
    const bx = t.x + t.w / 2,
      base = t.y + t.h;
    c.fillStyle = "#3a3a4a";
    c.fillRect(t.x, base - 16, t.w, 16);
    c.fillStyle = "#5a3d2b";
    c.fillRect(bx - 6, base - 64, 12, 52);
    c.fillStyle = "#3a3a4a";
    c.fillRect(bx - 18, base - 72, 36, 14);
    if (t.state === "LIT") {
      const f = Math.round(Math.sin(this.time * 18) * 3 + 3);
      c.fillStyle = "#ff7a1a";
      c.fillRect(bx - 9, base - 100 - f, 18, 28 + f);
      c.fillStyle = "#ffd23f";
      c.fillRect(bx - 5, base - 92 - f, 10, 20 + f);
    }
  }

  private drawPlayer() {
    drawSprite(
      this.ctx,
      this.anim,
      this.animT,
      this.player.x,
      this.player.y,
      1,
      this.facing === -1,
    );
  }
}
