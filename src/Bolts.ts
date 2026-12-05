import { BOLT_SPEED, BOLT_R, W, H } from "./constants";
import { overlap, type Rect } from "./geometry";
import {
  KINDS,
  focusPoint,
  hitRect,
  isFlat,
  isSolid,
  isTargetable,
  setState,
  type Thing,
} from "./Objects";
import { emit, spark, burst, type Particle } from "./Particles";
import {
  BOLT_BODY,
  BOLT_COLOR,
  BOLT_FRINGE,
  BOLT_RIM,
  type BoltSpell,
} from "./spells";
import type { World } from "./world";
import type { Point } from "./spellrecogniser";

type Bolt = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spell: BoltSpell;
  done: boolean;
};

export class Bolts {
  private list: Bolt[] = [];

  clear() {
    this.list = [];
  }

  fire(spell: BoltSpell, from: Point, angle: number) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);

    this.list.push({
      x: from.x + 36 * dx,
      y: from.y + 36 * dy,
      vx: dx * BOLT_SPEED,
      vy: dy * BOLT_SPEED,
      spell,
      done: false,
    });
  }

  update(
    dt: number,
    world: World,
    particles: Particle[],
    say: (text: string) => void,
  ) {
    const blockers = [
      ...world.walls,
      ...world.things
        .filter((t) => isSolid(t) && !isFlat(t) && !KINDS[t.kind].react)
        .map((t) => t.rect),
    ];

    for (const b of this.list) {
      const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 8));

      for (let i = 0; i < steps && !b.done; ++i) {
        b.x += (b.vx * dt) / steps;
        b.y += (b.vy * dt) / steps;

        const box: Rect = {
          x: b.x - BOLT_R,
          y: b.y - BOLT_R,
          w: 2 * BOLT_R,
          h: 2 * BOLT_R,
        };

        const target = world.things.find(
          (t) => isTargetable(t) && overlap(box, hitRect(t)),
        );

        if (target) {
          this.contact(b, target, particles, say);
          b.done = true;
        } else if (blockers.some((s) => overlap(box, s))) {
          burst(particles, b.x, b.y, colors(b.spell), 10, 90);
          b.done = true;
        } else if (b.x < -40 || b.x > W + 40 || b.y < -40 || b.y > H + 40) {
          b.done = true;
        }
      }

      if (!b.done) this.emitBody(b, particles);
    }

    this.list = this.list.filter((b) => !b.done);
  }

  private contact(
    b: Bolt,
    t: Thing,
    particles: Particle[],
    say: (text: string) => void,
  ) {
    const r = KINDS[t.kind].react!(t, b.spell);
    const f = focusPoint(t);

    if (r.state) {
      setState(t, r.state);
      const [n, speed] = b.spell === "pyra" ? [40, 220] : [30, 160];
      burst(particles, f.x, f.y - 10, colors(b.spell), n, speed);
    } else {
      burst(particles, b.x, b.y, colors(b.spell), 10, 90);
    }

    say(r.text);
  }

  private emitBody(b: Bolt, particles: Particle[]) {
    const { color, rim } = colors(b.spell);
    const len = Math.hypot(b.vx, b.vy) || 1;
    const tx = b.vx / len;
    const ty = b.vy / len;

    for (const [dx, dy] of BOLT_BODY) {
      emit(particles, b.x + dx, b.y + dy, 0, 0, color, 0.06);
    }

    for (const [dx, dy] of BOLT_FRINGE) {
      if (Math.random() < 0.45) {
        emit(particles, b.x + dx, b.y + dy, 0, 0, rim, 0.08);
      }
    }

    emit(particles, b.x, b.y, 0, 0, "#ffffff", 0.06);

    if (Math.random() < 0.7) {
      spark(
        particles,
        b.x - tx * 12,
        b.y - 12 * ty,
        Math.random() < 0.5 ? color : rim,
        25,
        0.25,
      );
    }
  }
}

const colors = (spell: BoltSpell) => ({
  color: BOLT_COLOR[spell],
  rim: BOLT_RIM[spell],
});
