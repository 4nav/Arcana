const SCALE = 5;
type Sheet = "dungeon" | "props";
const img = {} as Record<Sheet, HTMLImageElement>;

export function loadTiles(): Promise<void> {
  return Promise.all(
    (["dungeon", "props"] as Sheet[]).map(
      (n) =>
        new Promise<void>((res, rej) => {
          const i = new Image();
          i.onload = () => res();
          i.onerror = () => rej(new Error(`Missing sprite: ${n}.png`));
          i.src = `/sprites/${n}.png`;
          img[n] = i;
        }),
    ),
  ).then(() => undefined);
}

export function drawTiles(
  c: CanvasRenderingContext2D,
  sheet: Sheet,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  scale = SCALE,
) {
  c.drawImage(
    img[sheet],
    sx,
    sy,
    sw,
    sh,
    Math.round(dx),
    Math.round(dy),
    sw * scale,
    sh * scale,
  );
}

export const FLOOR = {
  plain: [16, 64],
  cracks: [
    [32, 64],
    [48, 64],
  ],
  decor: [
    [16, 80],
    [32, 80],
    [48, 80],
    [16, 96],
    [32, 96],
  ],
} as const;

export const WALL = {
  top: [32, 0],
  mid: [32, 16],
} as const;

export const TORCH = {
  x: 0,
  y: 48,
  frames: 3,
  stride: 24,
} as const;
