import { WALLS } from "./constants";
import type { Rect } from "./geometry";
import {
  KINDS,
  LEVELS,
  makeThing,
  isSolid,
  isActive,
  setState,
  type Thing,
} from "./Objects";

import { type Particle } from "./Particles";

export class World {
  private idx = 0;
  things: Thing[] = [];

  readonly walls: Rect[] = WALLS;

  constructor() {
    this.reset();
  }
  reset() {
    this.things = this.level.things.map(makeThing);
  }

  get level() {
    return LEVELS[this.idx];
  }
  increment() {
    this.idx = (this.idx + 1) % LEVELS.length;
  }

  get index() {
    return this.idx;
  }

  get isFinal() {
    return this.idx === LEVELS.length - 1;
  }

  get start() {
    return this.level.start;
  }

  thing(id: string): Thing {
    return this.things.find((t) => t.id === id)!;
  }

  get exit(): Thing {
    return this.things.find((t) => t.kind === "door")!;
  }

  solids(): Rect[] {
    return [...this.walls, ...this.things.filter(isSolid).map((t) => t.rect)];
  }

  update(dt: number, particles: Particle[]) {
    // Per-kind logic first (plates read the stones, barricades burn)...
    for (const t of this.things) {
      t.age += dt;
      KINDS[t.kind].update?.(t, dt, particles, this.things);
    }

    // ...then anything that depends on other things (doors) and the easing,
    // so a door never lags a frame behind the plate that opens it.
    for (const t of this.things) {
      if (t.needs) {
        const next = t.needs.every((id) => isActive(this.thing(id)))
          ? "OPEN"
          : "LOCKED";

        if (t.state !== next) setState(t, next);
      }

      t.fade += ((isActive(t) ? 1 : 0) - t.fade) * Math.min(1, dt * 6);
    }
  }
}
