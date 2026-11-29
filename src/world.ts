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
    for (const t of this.things) {
      t.age += dt;

      if (t.needs) {
        const next = t.needs.every((id) => isActive(this.thing(id)))
          ? "OPEN"
          : "LOCKED";

        if (t.state !== next) setState(t, next);
      }

      t.fade += ((isActive(t) ? 1 : 0) - t.fade) * Math.min(1, dt * 6);

      KINDS[t.kind].update?.(t, dt, particles);
    }
  }
}
