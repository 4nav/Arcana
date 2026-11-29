import { BOLT_SPEED, BOLT_R, CAST_HEIGHT } from "./constants";
import { overlap, type Rect } from "./geometry";
import { KINDS, focusPoint, hitRect, isSolid, type Thing } from "./Objects";
import { emit, spark, burst, type Particle } from "./Particles";
import {
  BOLT_BODY,
  BOLT_COLOR,
  BOLT_FRINGE,
  BOLT_RIM,
  type BoltSpell,
} from "./spells";
import type { World } from "./world";

type Bolt = {
  x: number;
  y: number;
  vx: number;
  spell: BoltSpell;
  done: boolean;
};

export class Bolts {
  private list: Bolt[] = [];

  clear() {
    this.list = [];
  }

  fire(spell: BoltSpell, hitbox: Rect, facing: 1 | -1) {
    this.list.push({
      x: facing === 1 ? hitbox.x + hitbox.w + 6 : hitbox.x - 6,
      y: hitbox.y + hitbox.h - CAST_HEIGHT,
      vx: facing * BOLT_SPEED,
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
    // Things that react to spells are hit via their hit rect; anything else
    // solid just stops (and fizzles) the bolt.
    const blockers = [
      ...world.walls,
      ...world.things
        .filter((t) => isSolid(t) && !KINDS[t.kind].react)
        .map((t) => t.rect),
    ];

    for (const b of this.list) {
      b.x += b.vx * dt;
      this.emitBody(b, particles);

      const box: Rect = {
        x: b.x - BOLT_R,
        y: b.y - BOLT_R,
        w: BOLT_R * 2,
        h: BOLT_R * 2,
      };

      const target = world.things.find(
        (t) => KINDS[t.kind].react && overlap(box, hitRect(t)),
      );

      if (target) {
        this.contact(b, target, particles, say);
        b.done = true;
      } else if (blockers.some((s) => overlap(box, s))) {
        burst(particles, b.x, b.y, colors(b.spell), 10, 90);
        b.done = true;
      }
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
      t.state = r.state;
      const [n, speed] = b.spell === "pyra" ? [40, 220] : [30, 160];
      burst(particles, f.x, f.y - 10, colors(b.spell), n, speed);
    } else {
      burst(particles, b.x, b.y, colors(b.spell), 10, 90);
    }

    say(r.text);
  }

  // Re-emitted every frame at the bolt's position: a flickering comet.
  private emitBody(b: Bolt, particles: Particle[]) {
    const { color, rim } = colors(b.spell);
    const tail = Math.sign(b.vx);

    for (const [dx, dy] of BOLT_BODY) {
      emit(particles, b.x + dx, b.y + dy, 0, 0, color, 0.06);
    }

    for (const [dx, dy] of BOLT_FRINGE) {
      if (Math.random() < 0.45) {
        emit(particles, b.x + dx, b.y + dy, 0, 0, rim, 0.08);
      }
    }

    emit(particles, b.x, b.y, 0, 0, "#ffffff", 0.06); // white-hot core

    if (Math.random() < 0.7) {
      spark(particles, b.x - tail * 12, b.y, Math.random() < 0.5 ? color : rim, 25, 0.25);
    }
  }
}

const colors = (spell: BoltSpell) => ({
  color: BOLT_COLOR[spell],
  rim: BOLT_RIM[spell],
});
