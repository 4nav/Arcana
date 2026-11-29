import type { RuneName } from "./templates";
import { loadTiles } from "./tiles";
import { TILE } from "./constants";
import { isActive } from "./Objects";
import { type Particle, updateParticles, drawParticles } from "./Particles";
import { World } from "./world";
import { Player } from "./Player";
import { Keyboard } from "./Keys";
import { Sketch } from "./Sketch";
import { Bolts } from "./Bolts";
import { BOLT_COLOR, BOLT_LABEL, IDLE_COLOR, isBoltSpell } from "./spells";
import {
  drawRoom,
  drawDoor,
  drawGlow,
  drawThing,
  drawCleared,
} from "./render";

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
  private bolts = new Bolts();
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
    this.bolts.clear();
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
    this.bolts.update(dt, this.world, this.particles, (text) =>
      this.sketch.showMessage(text),
    );
  }

  private render() {
    const c = this.ctx;

    drawRoom(c, this.world.walls);
    drawDoor(c, this.world.exit);
    drawGlow(c, this.world.things, this.time);

    // Depth-sort things and the wizard by their feet.
    const drawList = [
      ...this.world.things
        .filter((t) => t.kind !== "door")
        .map((t) => ({
          y: t.rect.y + t.rect.h,
          draw: () => drawThing(c, t, this.time),
        })),
      { y: this.player.y, draw: () => this.player.draw(c) },
    ].sort((a, b) => a.y - b.y);

    for (const d of drawList) d.draw();

    drawParticles(c, this.particles);

    this.sketch.draw(c);
    if (this.cleared) drawCleared(c, this.clearedT);
  }

  // Called by Sketch for a recognised rune: launch the bolt, say what happened.
  private shoot(name: RuneName) {
    if (!isBoltSpell(name)) {
      return { text: `${name} not learned yet`, color: IDLE_COLOR };
    }

    this.bolts.fire(name, this.player.hitbox(), this.player.facing);
    return { text: BOLT_LABEL[name], color: BOLT_COLOR[name] };
  }
}
