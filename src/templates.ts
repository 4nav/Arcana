export type Pts = [number, number][];
export type RuneName = "pyra" | "vectra" | "glacius";

const caret: Pts = [
  [0, 100],
  [25, 50],
  [50, 0],
  [75, 50],
  [100, 100],
];

const spiral = (dir: 1 | -1): Pts =>
  Array.from({ length: 40 }, (_, i) => {
    const t = (i / 39) * Math.PI * 3.5;
    const r = 10 * t + 6;
    return [Math.cos(t * dir) * r, Math.sin(t * dir) * r];
  });

export const TEMPLATES: Record<RuneName, Pts[]> = {
  pyra: [caret, [...caret].reverse()],
  vectra: [spiral(1), spiral(-1)],
  glacius: [
    [
      [0, 100],
      [0, 0],
      [100, 100],
      [100, 0],
    ],
  ],
};
