import { WIZARD, PLAYER_SPEED, HIT_W, HIT_H } from "./constants";
import type { Rect } from "./Objects";
import { drawTiles } from "./tiles";

const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export class Player {
  x: number;
  y: number;

  facing: 1 | -1 = 1;

  anim: "idle" | "run" = "idle";
  animT = 0;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  hitbox(): Rect {
    return {
      x: this.x - HIT_W / 2,
      y: this.y - HIT_H / 2,
      w: HIT_W,
      h: HIT_H,
    };
  }

  updateMovement(dx: number, dy: number, dt: number, solids: Rect[]) {
    const mx = dx * PLAYER_SPEED * dt;
    const my = dy * PLAYER_SPEED * dt;

    this.x += mx;

    if (solids.some((s) => overlap(this.hitbox(), s))) this.x -= mx;

    this.y += my;
    if (solids.some((s) => overlap(this.hitbox(), s))) {
      this.y -= my;
    }

    if (dx) this.facing = dx > 0 ? 1 : -1;

    const want: "idle" | "run" = dx || dy ? "run" : "idle";

    if (want !== this.anim) {
      this.anim = want;
      this.animT = 0;
    } else {
      this.animT += dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    const a = this.anim === "run" ? WIZARD.run : WIZARD.idle;
    const frame = Math.floor(this.animT * 8) % a.frames;

    ctx.save();

    if (this.facing === -1) {
      ctx.translate(2 * this.x, 0);
      ctx.scale(-1, 1);
    }

    drawTiles(
      ctx,
      "dungeon",
      a.x + frame * WIZARD.w,
      WIZARD.y,
      WIZARD.w,
      WIZARD.h,
      this.x - 40,
      this.y - 160,
    );
    ctx.restore();
  }
}
