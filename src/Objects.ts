import type { RuneName } from "./templates";

export type Rect = { x: number; y: number; w: number; h: number };

export type Kind = "torch" | "door";

export type Thing = {
  id: string;
  kind: Kind;
  rect: Rect;
  state: string;
  needs?: string[];
  fade: number;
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
};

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
  },

  door: {
    w: 160,
    h: 160,
    initial: "LOCKED",
    solid: (t) => t.state === "LOCKED",
    active: (t) => t.state === "OPEN",
    hit: (r) => r,
  },
};

export const isSolid = (t: Thing) => KINDS[t.kind].solid(t);
export const isActive = (t: Thing) => KINDS[t.kind].active(t);
export const hitRect = (t: Thing) => KINDS[t.kind].hit(t.rect);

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
      w: k.w,
      h: k.h,
    },
    state: d.state ?? k.initial,
    needs: d.needs,
    fade: 0,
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
