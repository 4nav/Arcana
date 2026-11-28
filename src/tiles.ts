const SCALE = 5;
type Sheet = "dungeon" | "props";
const img = {} as Record<Sheet, HTMLImageElement>;
let unlit: HTMLCanvasElement;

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
  ).then(buildUnlitTorch);
}

function buildUnlitTorch() {
  unlit = document.createElement("canvas");
  unlit.width = 16;
  unlit.height = 16;

  const x = unlit.getContext("2d")!;
  x.drawImage(img.props, TORCH.x, TORCH.y, 16, 16, 0, 0, 16, 16);

  const px = x.getImageData(0, 0, 16, 16);
  for (let i = 0; i < 256; ++i) {
    const o = 4 * i;
    if (i < 96) {
      px.data[o + 3] = 0;
    } else if (px.data[o] > 240 && px.data[o + 1] > 200) {
      px.data[o] = 0x3a;
      px.data[o + 1] = 0x24;
      px.data[o + 2] = 0x30;
    }
  }
  x.putImageData(px, 0, 0);
}

export function drawUnlitTorch(
  c: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  scale = SCALE,
) {
  c.drawImage(unlit, Math.round(dx), Math.round(dy), 16 * scale, 16 * scale);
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
  stride: 16,
} as const;
