import type { RuneName } from "./templates";
import type { Rect } from "./geometry";
import { burst, spark, type Particle } from "./Particles";

export type Kind = "torch" | "door" | "barricade";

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
  update?: (t: Thing, dt: number, particles: Particle[]) => void;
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

      if (Math.random() < 40 * dt) {
        const { x, y, w } = t.rect;
        spark(
          particles,
          x + w * Math.random(),
          y + 20 + 30 * Math.random(),
          Math.random() < 0.5 ? "#ff7a1a" : "#ffd23f",
          40,
          0.5,
        );
      }

      if (t.age >= BURN_TIME) {
        setState(t, "DESTROYED");
        const f = focusPoint(t);
        burst(
          particles,
          f.x,
          f.y,
          {
            color: "#ff7a1a",
            rim: "#ffd23f",
          },
          24,
          180,
        );
      }
    },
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
};

export const LEVELS: Level[] = [LEVEL_1, LEVEL_2];
