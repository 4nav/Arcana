import { WALLS } from "./constants";
import type { Rect } from "./geometry";
import {
  LEVEL_1,
  makeThing,
  isSolid,
  isActive,
  focusPoint,
  type Thing,
} from "./Objects";

import { spark, type Particle } from "./Particles";

export class World {
  things: Thing[] = [];

  readonly walls: Rect[] = WALLS;

  constructor() {
    this.reset();
  }
  reset() {
    this.things = LEVEL_1.things.map(makeThing);
  }

  get start() {
    return LEVEL_1.start;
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
      if (t.needs) {
        t.state = t.needs.every((id) => isActive(this.thing(id)))
          ? "OPEN"
          : "LOCKED";
      }
      t.fade += ((isActive(t) ? 1 : 0) - t.fade) * Math.min(1, dt * 6);

      if (t.kind === "torch" && isActive(t) && Math.random() < 10 * dt) {
        const f = focusPoint(t);
        spark(particles, f.x, f.y - 10, "#ffd23f", 50);
      }
    }
  }
}
