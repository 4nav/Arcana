import { CAST_HEIGHT } from "./constants";
import { overlap } from "./geometry";
import { isFlat, isSolid, setState, type Thing } from "./Objects";
import type { Player } from "./Player";
import type { Point } from "./spellrecogniser";
import type { World } from "./world";

const LEASH = 460; // how far from the wizard a floating stone can be carried
const MAX_SPEED = 720;
const PULL = 8; // higher = snappier follow

// Vectra: a stone lifted by a bolt (state LEVITATING) follows the cursor until
// the player sets it down. The state lives on the thing; this just drives it.
export class Levitation {
  private held: Thing | null = null;

  get holding() {
    return this.held !== null;
  }

  reset() {
    this.held = null;
  }

  update(
    dt: number,
    world: World,
    player: Player,
    mouse: Point,
    say: (text: string) => void,
  ) {
    const lifted = world.things.filter(
      (t) => t.kind === "block" && t.state === "LEVITATING",
    );

    if (this.held && !lifted.includes(this.held)) this.held = null;
    for (const t of lifted) {
      if (!this.held) this.held = t;
      else if (t !== this.held) {
        setState(t, "REST"); // only one stone at a time
        say("Your will can hold only one stone");
      }
    }

    const b = this.held;
    if (!b) return;

    // Target = cursor, pulled back inside the leash around the wizard.
    const o = { x: player.x, y: player.y - CAST_HEIGHT };
    let tx = mouse.x;
    let ty = mouse.y;
    const reach = Math.hypot(tx - o.x, ty - o.y);
    if (reach > LEASH) {
      tx = o.x + ((tx - o.x) * LEASH) / reach;
      ty = o.y + ((ty - o.y) * LEASH) / reach;
    }

    const cx = b.rect.x + b.rect.w / 2;
    const cy = b.rect.y + b.rect.h / 2;
    const dist = Math.hypot(tx - cx, ty - cy);
    if (dist < 1) return;

    const step = Math.min(dist, Math.min(MAX_SPEED, dist * PULL) * dt);
    const dx = ((tx - cx) / dist) * step;
    const dy = ((ty - cy) / dist) * step;

    // Floor things (spikes, rubble) are ignored: a floating stone passes over.
    const obstacles = [
      ...world.walls,
      ...world.things
        .filter((t) => t !== b && isSolid(t) && !isFlat(t))
        .map((t) => t.rect),
    ];

    b.rect.x += dx;
    if (obstacles.some((r) => overlap(b.rect, r))) b.rect.x -= dx;
    b.rect.y += dy;
    if (obstacles.some((r) => overlap(b.rect, r))) b.rect.y -= dy;
  }

  // Set the stone down where it is. Fails if that spot is taken.
  drop(world: World, player: Player): boolean {
    const b = this.held;
    if (!b) return true;

    const taken = [
      ...world.walls,
      world.exit.rect, // never block the doorway
      player.hitbox(),
      ...world.things
        .filter((t) => t !== b && isSolid(t))
        .map((t) => t.rect),
    ];
    if (taken.some((r) => overlap(b.rect, r))) return false;

    setState(b, "REST");
    this.held = null;
    return true;
  }
}
