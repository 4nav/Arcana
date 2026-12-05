import type { RuneName } from "./templates";
import type { Rect } from "./geometry";
import { burst, spark, type Particle } from "./Particles";

export type Kind =
  | "torch"
  | "door"
  | "barricade"
  | "block"
  | "plate"
  | "spikes"
  | "fire";

export type Thing = {
  id: string;
  kind: Kind;
  rect: Rect;
  state: string;
  age: number;
  needs?: string[];
  fade: number;
};

export const setState = (t: Thing, state: string) => {
  t.state = state;
  t.age = 0;
};

export type Reaction = { state?: string; text: string };

type KindDef = {
  w: number;
  h: number;
  initial: string;
  solid: (t: Thing) => boolean;
  active: (t: Thing) => boolean;
  hit: (r: Rect) => Rect;
  react?: (t: Thing, spell: RuneName) => Reaction;
  targetable?: (t: Thing) => boolean;
  flat?: (t: Thing) => boolean;
  update?: (
    t: Thing,
    dt: number,
    particles: Particle[],
    things: Thing[],
  ) => void;
};
export const BURN_TIME = 1.4;
export const KINDS: Record<Kind, KindDef> = {
  torch: {
    w: 55,
    h: 25,
    initial: "UNLIT",
    solid: () => true,
    active: (t) => t.state === "LIT",

    hit: (r) => ({ x: r.x + 1, y: r.y + r.h - 65, w: 48, h: 60 }),

    react: (t, spell) => {
      if (spell === "pyra") {
        return t.state === "UNLIT"
          ? { state: "LIT", text: "BOOM! The torch turns on with a flame!" }
          : { text: "Pyra: Already burning" };
      }

      if (spell === "glacius") {
        return t.state === "LIT"
          ? { state: "UNLIT", text: "Brrrrr! The flame goes out" }
          : { text: "Glacius: nothing to freeze" };
      }
      return { text: `${spell}: no effect.` };
    },

    update: (t, dt, particles) => {
      if (t.state === "LIT" && Math.random() < 10 * dt) {
        const f = focusPoint(t);
        spark(particles, f.x, f.y - 10, "#ffd23f", 50);
      }
    },
  },

  door: {
    w: 160,
    h: 160,
    initial: "LOCKED",
    solid: (t) => t.state === "LOCKED",
    active: (t) => t.state === "OPEN",
    hit: (r) => r,
  },

  barricade: {
    w: 80,
    h: 80,
    initial: "INTACT",
    solid: (t) => t.state !== "DESTROYED",
    active: (t) => t.state === "DESTROYED",
    hit: (r) => r,
    targetable: (t) => t.state !== "DESTROYED",
    flat: (t) => t.state === "DESTROYED",

    react: (t, spell) => {
      if (spell === "pyra") {
        return t.state === "INTACT"
          ? {
              state: "BURNING",
              text: "The barricade catches fire!",
            }
          : { text: "Pyra: already burning" };
      }

      return {
        text: `${spell}: no effect on wood`,
      };
    },

    update: (t, dt, particles) => {
      if (t.state !== "BURNING") return;

      const { x, y, w, h } = t.rect;
      const tiles = Math.max(1, Math.round((w * h) / 6400));

      // tall barricades burn along their whole height
      for (let i = 0; i < tiles; ++i) {
        if (Math.random() < 40 * dt) {
          spark(
            particles,
            x + w * Math.random(),
            y + 20 + (h - 50) * Math.random(),
            Math.random() < 0.5 ? "#ff7a1a" : "#ffd23f",
            40,
            0.5,
          );
        }
      }

      if (t.age >= BURN_TIME) {
        setState(t, "DESTROYED");
        for (let i = 0; i < tiles; ++i) {
          burst(
            particles,
            x + w * Math.random(),
            y + h * Math.random(),
            { color: "#ff7a1a", rim: "#ffd23f" },
            24,
            180,
          );
        }
      }
    },
  },

  // A stone you can lift with Vectra and carry with the mouse.
  block: {
    w: 80,
    h: 80,
    initial: "REST",
    solid: (t) => t.state !== "LEVITATING",
    active: (t) => t.state === "LEVITATING", // drives the hover easing (fade)
    hit: (r) => r,
    targetable: (t) => t.state !== "LEVITATING", // bolts fly under a floating stone

    react: (_t, spell) =>
      spell === "vectra"
        ? {
            state: "LEVITATING",
            text: "The stone floats! Move the mouse, click to set it down",
          }
        : { text: `${spell}: the stone doesn't care` },

    update: (t, dt, particles) => {
      if (t.state === "LEVITATING" && Math.random() < 16 * dt) {
        const { x, y, w, h } = t.rect;
        spark(
          particles,
          x + w * Math.random(),
          y + h - 10,
          Math.random() < 0.5 ? "#c9a7ff" : "#8a5cf5",
          30,
          0.5,
        );
      }
    },
  },

  // A pressure plate: down while a stone rests on it.
  plate: {
    w: 80,
    h: 80,
    initial: "UP",
    solid: () => false,
    active: (t) => t.state === "DOWN",
    hit: (r) => r,
    flat: () => true,

    update: (t, _dt, particles, things) => {
      const pressed = things.some(
        (b) =>
          b.kind === "block" &&
          b.state === "REST" &&
          b.rect.x + b.rect.w / 2 > t.rect.x &&
          b.rect.x + b.rect.w / 2 < t.rect.x + t.rect.w &&
          b.rect.y + b.rect.h / 2 > t.rect.y &&
          b.rect.y + b.rect.h / 2 < t.rect.y + t.rect.h,
      );
      const next = pressed ? "DOWN" : "UP";
      if (t.state === next) return;

      setState(t, next);
      const f = focusPoint(t);
      for (let i = 0; i < 12; ++i) spark(particles, f.x, f.y, "#9ad7ff", 90);
    },
  },

  // A wall of flame: solid while it blazes. Only Glacius puts it out.
  fire: {
    w: 80,
    h: 80,
    initial: "BLAZING",
    solid: (t) => t.state === "BLAZING",
    active: (t) => t.state === "OUT",
    hit: (r) => r,
    targetable: (t) => t.state === "BLAZING",
    flat: (t) => t.state === "OUT", // the ash lies on the floor

    react: (_t, spell) => {
      if (spell === "glacius") {
        return { state: "OUT", text: "Glacius! The flames die with a hiss" };
      }

      return {
        text:
          spell === "pyra"
            ? "Pyra: the fire only roars louder"
            : `${spell}: no effect on fire`,
      };
    },

    update: (t, dt, particles) => {
      const { x, y, w, h } = t.rect;
      const tiles = Math.max(1, Math.round((w * h) / 6400));

      if (t.state === "BLAZING") {
        for (let i = 0; i < tiles; ++i) {
          if (Math.random() < 14 * dt) {
            spark(particles, x + w * Math.random(), y + h * 0.5, "#ffd23f", 40, 0.6);
          }
        }
      } else if (t.age < 1.2) {
        // a little smoke after the flames die
        for (let i = 0; i < tiles; ++i) {
          if (Math.random() < 20 * dt) {
            spark(particles, x + w * Math.random(), y + h * 0.6, "#8a8a99", 20, 0.9);
          }
        }
      }
    },
  },

  // Spiked floor: the wizard can't cross it, but bolts and floating stones can.
  spikes: {
    w: 80,
    h: 80,
    initial: "UP",
    solid: () => true,
    active: () => false,
    hit: (r) => r,
    flat: () => true,
  },
};

export const isSolid = (t: Thing) => KINDS[t.kind].solid(t);
export const isActive = (t: Thing) => KINDS[t.kind].active(t);
export const hitRect = (t: Thing) => KINDS[t.kind].hit(t.rect);
export const isFlat = (t: Thing) => KINDS[t.kind].flat?.(t) ?? false;
export const isTargetable = (t: Thing) =>
  !!KINDS[t.kind].react && (KINDS[t.kind].targetable?.(t) ?? true);

export const focusPoint = (t: Thing) => {
  const h = hitRect(t);
  return {
    x: h.x + h.w / 2,
    y: h.y + h.h / 2,
  };
};

export type ThingDef = {
  id: string;
  kind: Kind;
  x: number;
  y: number;
  w?: number;
  h?: number;
  state?: string;
  needs?: string[];
};

export type Level = {
  title: string;
  start: { x: number; y: number };
  things: ThingDef[];
  hint: string; // tutorial line shown in the bottom bar
  runes: RuneName[]; // runes listed in the bottom bar
};

export function makeThing(d: ThingDef): Thing {
  const k = KINDS[d.kind];
  const t: Thing = {
    id: d.id,
    kind: d.kind,
    rect: {
      x: d.x,
      y: d.y,
      w: d.w ?? k.w,
      h: d.h ?? k.h,
    },
    state: d.state ?? k.initial,
    needs: d.needs,
    fade: 0,
    age: 0,
  };
  t.fade = isActive(t) ? 1 : 0;
  return t;
}

export const LEVEL_1: Level = {
  title: "First Light",
  start: {
    x: 640,
    y: 620,
  },
  things: [
    { id: "torch", kind: "torch", x: 200, y: 260 },
    { id: "door", kind: "door", x: 560, y: 0, needs: ["torch"] },
  ],
  hint: "WASD to move. Draw a ^ with the mouse to cast Pyra, aim, then click to fire it at the torch.",
  runes: ["pyra", "glacius"],
};

export const LEVEL_2: Level = {
  title: "The Barricade",
  start: {
    x: 640,
    y: 620,
  },
  things: [
    { id: "torch", kind: "torch", x: 1000, y: 260, state: "LIT" },
    { id: "door", kind: "door", x: 560, y: 0, state: "OPEN" },
    { id: "gate", kind: "barricade", x: 560, y: 160, w: 160 },
  ],
  hint: "Fire burns wood. Burn the barricade, then walk through the door. Right-click or Esc cancels a spell.",
  runes: ["pyra", "glacius"],
};

export const LEVEL_3: Level = {
  title: "The Floating Stone",
  start: {
    x: 520,
    y: 600,
  },
  things: [
    { id: "door", kind: "door", x: 560, y: 0, needs: ["plate", "torch"] },
    // flames wall off the doorway: only ice will do
    { id: "fire", kind: "fire", x: 560, y: 160, w: 160 },
    // the stone sits behind a wooden wall...
    { id: "gate", kind: "barricade", x: 320, y: 160, w: 80, h: 480 },
    { id: "stone", kind: "block", x: 160, y: 360 },
    // ...and the plate and torch lie beyond a field of spikes
    { id: "spikes", kind: "spikes", x: 720, y: 160, w: 80, h: 480 },
    { id: "plate", kind: "plate", x: 960, y: 380 },
    { id: "torch", kind: "torch", x: 1050, y: 240 },
  ],
  hint: "Pyra burns wood. A spiral (Vectra) lifts the stone over the spikes onto the plate. Pyra lights the far torch. Glacius puts out the flames at the door.",
  runes: ["pyra", "vectra", "glacius"],
};

export const LEVELS: Level[] = [LEVEL_1, LEVEL_2, LEVEL_3];
