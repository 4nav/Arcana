import { W, H, TILE } from "./constants";
import {
  LEVEL_1,
  makeThing,
  isSolid,
  isActive,
  hitRect,
  type Rect,
  type Thing,
} from "./Objects";

import type { Point } from "./spellrecogniser";
import { spark, type Particle } from "./Particles";

export class World {
  things: Thing[] = [];

  readonly walls: Rect[] = [
    { x: 0, y: 0, w: 560, h: 2 * TILE },
    { x: 720, y: 0, w: 560, h: 2 * TILE },
    { x: 0, y: H - TILE, w: W, h: TILE },
    { x: 0, y: 0, w: TILE, h: H },
    { x: W - TILE, y: 0, w: TILE, h: H },
  ];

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

  focus(t: Thing): Point {
    const h = hitRect(t);
    return {
      x: h.x + h.w / 2,
      y: h.y + h.h / 2,
    };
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
        const f = this.focus(t);
        spark(particles, f.x, f.y - 10, "#ffd23f", 50);
      }
    }
  }
}
