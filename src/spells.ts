import type { RuneName } from "./templates";

export type BoltSpell = "pyra" | "glacius" | "vectra";

export const isBoltSpell = (n: RuneName): n is BoltSpell =>
  n === "pyra" || n === "glacius" || n === "vectra";

export const BOLT_LABEL: Record<BoltSpell, string> = {
  pyra: "Pyra",
  glacius: "Glacius",
  vectra: "Vectra",
};

export const IDLE_COLOR = "#7a7a99";

export const BOLT_COLOR: Record<BoltSpell, string> = {
  pyra: "#ffb347",
  glacius: "#9ad7ff",
  vectra: "#c9a7ff",
};

export const BOLT_RIM: Record<BoltSpell, string> = {
  pyra: "#ff7b1c",
  glacius: "#5aa9e6",
  vectra: "#8a5cf5",
};

export const BOLT_BODY: [number, number][] = [
  [-5, 0],
  [5, 0],
  [0, -5],
  [0, 5],
];

export const BOLT_FRINGE: [number, number][] = [
  [-10, 0],
  [10, 0],
  [0, -10],
  [0, 10],
  [-5, -5],
  [5, -5],
  [-5, 5],
  [5, 5],
];
