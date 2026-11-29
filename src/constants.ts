import type { Rect } from "./geometry";

export const W = 1280;
export const H = 720;

export const TILE = 80;

export const PLAYER_SPEED = 200;
export const HIT_W = 36;
export const HIT_H = 24;

export const MIN_SCORE = 0.65;
export const FADE_TIME = 0.6;

export const BOLT_SPEED = 520;
export const BOLT_R = 10;
export const CAST_HEIGHT = 60;
export const AIM_R = 70;
export const CLICK_MAX = 15;

export const WALLS: Rect[] = [
  { x: 0, y: 0, w: 560, h: 2 * TILE },
  { x: 720, y: 0, w: 560, h: 2 * TILE },
  { x: 0, y: H - TILE, w: W, h: TILE },
  { x: 0, y: 0, w: TILE, h: H },
  { x: W - TILE, y: 0, w: TILE, h: H },
];

export const WIZARD = {
  y: 160,
  w: 16,
  h: 32,
  idle: { x: 128, frames: 4 },
  run: { x: 192, frames: 4 },
};
