import { TEMPLATES, type RuneName } from "./templates";

export interface Point {
  x: number;
  y: number;
}

export interface Recognition {
  name: RuneName;
  score: number;
}

const N = 64;
const SIZE = 250;
const MIN_PATH = 40;
const HALF_DIAG = 0.5 * Math.sqrt(2 * SIZE * SIZE);

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function pathLength(pts: Point[]): number {
  let d = 0;
  for (let i = 1; i < pts.length; ++i) {
    d += dist(pts[i - 1], pts[i]);
  }
  return d;
}

function resample(input: Point[], n: number): Point[] {
  const step = pathLength(input) / (n - 1);
  const src = [...input];
  const out: Point[] = [src[0]];
  let acc = 0;
  for (let i = 1; i < src.length; ++i) {
    const d = dist(src[i - 1], src[i]);
    if (d > 0 && acc + d >= step) {
      const t = (step - acc) / d;
      const q = {
        x: src[i - 1].x + t * (src[i].x - src[i - 1].x),
        y: src[i - 1].y + t * (src[i].y - src[i - 1].y),
      };
      out.push(q);

      src.splice(i, 0, q);
      acc = 0;
    } else {
      acc += d;
    }
  }
  while (out.length < n) {
    out.push(src[src.length - 1]);
  }
  return out.slice(0, n);
}

function normalize(raw: Point[]): Point[] {
  let pts = resample(raw, N);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);

  //something abt a one dollar recogniser (EBK if u know abt this)
  const m = Math.max(w, h, 1);
  const sw = Math.max(w, m * 0.3);
  const sh = Math.max(h, m * 0.3);

  pts = pts.map((p) => ({
    x: (p.x * SIZE) / sw,
    y: (p.y * SIZE) / sh,
  }));

  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return pts.map((p) => ({ x: p.x - cx, y: p.y - cy }));
}

const COMPILED = (Object.keys(TEMPLATES) as RuneName[]).flatMap((name) =>
  TEMPLATES[name].map((t) => ({
    name,
    pts: normalize(t.map(([x, y]) => ({ x, y }))),
  })),
);

function vectraDistance(pts: Point[], template: Point[]): number {
  let best = Infinity;

  for (let step = 0; step < 72; step++) {
    const angle = (step * Math.PI) / 36;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let forward = 0;
    let reverse = 0;

    for (let i = 0; i < N; i++) {
      const p = pts[i];
      const rotated = {
        x: p.x * cos - p.y * sin,
        y: p.x * sin + p.y * cos,
      };
      forward += dist(rotated, template[i]);
      reverse += dist(rotated, template[N - 1 - i]);
    }

    best = Math.min(best, forward / N, reverse / N);
  }

  return best;
}

export function recognize(raw: Point[]): Recognition | null {
  if (raw.length < 2 || pathLength(raw) < MIN_PATH) return null;

  const pts = normalize(raw);
  let best: { name: RuneName; d: number } = { name: "pyra", d: Infinity };

  for (const t of COMPILED) {
    let d: number;
    if (t.name === "vectra") {
      d = vectraDistance(pts, t.pts);
    } else {
      d = 0;
      for (let i = 0; i < N; i++) {
        d += dist(pts[i], t.pts[i]);
      }
      d /= N;
    }

    if (d < best.d) best = { name: t.name, d };
  }

  return { name: best.name, score: Math.max(0, 1 - best.d / HALF_DIAG) };
}
