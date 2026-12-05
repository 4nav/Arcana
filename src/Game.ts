import type { RuneName } from "./templates";
import { loadTiles } from "./tiles";
import { TILE, HIT_H } from "./constants";
import { overlap } from "./geometry";
import { isActive, isFlat, isSolid } from "./Objects";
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
  drawHud,
} from "./render";
import { Levitation } from "./Levitation";
import { Aim } from "./Aim";

export class Game {
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private time = 0;
  private dead = false;
  private aim = new Aim();
  private keyboard = new Keyboard({
    reset: () => this.reset(),
    cancel: () => this.cancel(),
    next: () => this.nextLevel(),
  });
  private canvas: HTMLCanvasElement;
  private sketch: Sketch;
  private particles: Particle[] = [];
  private bolts = new Bolts();
  private lev = new Levitation();
  private cleared = false;
  private clearedT = 0;

  private player!: Player;
  private world = new World();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
    this.sketch = new Sketch(this.canvas, {
      shoot: (name) => this.shoot(name),
      canDraw: () => !this.cleared,
      holding: () => this.aim.holding || this.lev.holding,
      fire: () => this.fire(),
      cancel: () => this.cancel(),
    });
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
    this.lev.reset();
    this.aim.cancel();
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
    if (this.cleared) this.aim.cancel();
    this.aim.update(dt, this.player, this.sketch.mouse, this.particles);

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

    this.lev.update(dt, this.world, this.player, this.sketch.mouse, (text) =>
      this.sketch.showMessage(text),
    );
    this.world.update(dt, this.particles);
    const exit = this.world.exit;

    if (isSolid(exit) && overlap(this.player.hitbox(), exit.rect)) {
      this.player.y = exit.rect.y + exit.rect.h + HIT_H;
    }

    this.particles = updateParticles(this.particles, dt);
    this.bolts.update(dt, this.world, this.particles, (text) =>
      this.sketch.showMessage(text),
    );
  }

  private render() {
    const c = this.ctx;

    drawRoom(c, this.world.walls);
    drawDoor(c, this.world.exit);

    for (const t of this.world.things) {
      if (isFlat(t)) drawThing(c, t, this.time);
    }

    drawGlow(c, this.world.things, this.time);

    // Depth-sort things and the wizard by their feet.
    const drawList = [
      ...this.world.things
        .filter((t) => t.kind !== "door" && !isFlat(t))
        .map((t) => ({
          y: t.rect.y + t.rect.h,
          draw: () => drawThing(c, t, this.time),
        })),
      { y: this.player.y, draw: () => this.player.draw(c) },
    ].sort((a, b) => a.y - b.y);

    for (const d of drawList) d.draw();

    drawParticles(c, this.particles);
    this.aim.draw(c, this.player);

    this.sketch.draw(c);
    drawHud(c, this.world.level, this.world.index);
    if (this.cleared) drawCleared(c, this.clearedT, this.world.isFinal);
  }

  private shoot(name: RuneName) {
    if (!isBoltSpell(name)) {
      return { text: `${name} not learned yet`, color: IDLE_COLOR };
    }

    this.aim.begin(name, this.player.facing);

    return {
      text: `${BOLT_LABEL[name]} ready: aim, then click`,
      color: BOLT_COLOR[name],
    };
  }

  // A click: fire the held spell, otherwise set down a floating stone.
  private fire() {
    if (this.aim.holding) {
      const shot = this.aim.take(this.player);
      if (shot) this.bolts.fire(shot.spell, shot.from, shot.angle);
    } else {
      this.setDown();
    }
  }

  // Right-click / Esc: drop the held spell first, then the stone.
  private cancel() {
    if (this.aim.holding) this.aim.cancel();
    else this.setDown();
  }

  private setDown() {
    if (!this.lev.drop(this.world, this.player)) {
      this.sketch.showMessage("No room to set the stone down there");
    }
  }

  private nextLevel() {
    if (!this.cleared) return;
    this.world.increment();
    this.reset();
  }
}
