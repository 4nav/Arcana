export const FRAME_W = 231;
export const FRAME_H = 190;

export const ANCHOR_X = 105;
export const FEET_Y = 141;

const SHEETS = {
  idle: { file: "Idle.png", frames: 6, fps: 8, loop: true },
  run: { file: "Run.png", frames: 8, fps: 12, loop: true },
  cast: { file: "Attack2.png", frames: 8, fps: 14, loop: false },
  bigCast: { file: "Attack1.png", frames: 8, fps: 10, loop: false },
  hit: { file: "Hit.png", frames: 4, fps: 10, loop: false },
  death: { file: "Death.png", frames: 7, fps: 8, loop: false },
  jump: { file: "Jump.png", frames: 2, fps: 6, loop: true },
  fall: { file: "Fall.png", frames: 2, fps: 6, loop: true },
} as const;

export type AnimName = keyof typeof SHEETS;
const image = {} as Record<AnimName, HTMLImageElement>;

export function loadSprites(): Promise<void> {
  const names = Object.keys(SHEETS) as AnimName[];
  return Promise.all(
    names.map(
      (n) =>
        new Promise<void>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () =>
            reject(new Error(`Missing sprite: ${SHEETS[n].file}`));
          img.src = `/sprites/${SHEETS[n].file}`;
          image[n] = img;
        }),
    ),
  ).then(() => undefined);
}

export function animDone(anim: AnimName, t: number): boolean {
  const s = SHEETS[anim];
  return !s.loop && t * s.fps >= s.frames;
}

export function drawSprite(
  c: CanvasRenderingContext2D,
  anim: AnimName,
  t: number,
  x: number,
  y: number,
  scale: number,
  flip: boolean,
) {
  const s = SHEETS[anim];
  const raw = Math.floor(t * s.fps);
  const frame = s.loop ? raw % s.frames : Math.min(raw, s.frames - 1);
  c.save();
  c.translate(Math.round(x), Math.round(y));
  if (flip) c.scale(-1, 1);
  c.drawImage(
    image[anim],
    frame * FRAME_W,
    0,
    FRAME_W,
    FRAME_H,
    -ANCHOR_X * scale,
    -FEET_Y * scale,
    FRAME_W * scale,
    FRAME_H * scale,
  );
  c.restore();
}
