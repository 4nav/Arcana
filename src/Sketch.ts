import { W, H, TILE, MIN_SCORE, FADE_TIME, CLICK_MAX } from "./constants";
import { pathLength, recognize, type Point } from "./spellrecogniser";
import type { RuneName } from "./templates";
import { IDLE_COLOR } from "./spells";

type Fade = {
  points: Point[];
  color: string;
  age: number;
};

type SketchHooks = {
  shoot: (name: RuneName) => castRes;
  canDraw: () => boolean;
  holding: () => boolean;
  fire: () => void;
  cancel: () => void;
};

type castRes = {
  text: string;
  color: string;
};

export class Sketch {
  private drawing: Point[] | null = null;
  private fades: Fade[] = [];
  private readout = { text: "", age: 99 };
  private canvas: HTMLCanvasElement;
  mouse: Point = { x: W / 2, y: H / 2 };
  private hooks: SketchHooks;

  constructor(canvas: HTMLCanvasElement, hooks: SketchHooks) {
    this.canvas = canvas;
    this.hooks = hooks;
  }
  start() {
    this.canvas.addEventListener("pointerdown", this.onDown);
    this.canvas.addEventListener("pointermove", this.onMove);
    this.canvas.addEventListener("pointerup", this.onUp);
    this.canvas.addEventListener("pointercancel", this.onUp);
    this.canvas.addEventListener("contextmenu", this.onContext);
  }

  destroy() {
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerup", this.onUp);
    this.canvas.removeEventListener("pointercancel", this.onUp);
    this.canvas.removeEventListener("contextmenu", this.onContext);
  }

  reset() {
    this.drawing = null;
    this.fades = [];
    this.readout = { text: "", age: 99 };
  }

  showMessage(text: string) {
    this.readout = { text, age: 0 };
  }
  update(dt: number) {
    for (const f of this.fades) f.age += dt;
    this.fades = this.fades.filter((f) => f.age < FADE_TIME);
    this.readout.age += dt;
  }

  get isDrawing() {
    return this.drawing !== null;
  }
  private toLogical(e: PointerEvent): Point {
    const r = this.canvas.getBoundingClientRect();

    return {
      x: ((e.clientX - r.left) * W) / r.width,
      y: ((e.clientY - r.top) * H) / r.height,
    };
  }

  private onDown = (e: PointerEvent) => {
    if (!this.hooks.canDraw()) return;

    if (e.button === 2) {
      this.hooks.cancel();
      return;
    }

    if (e.button !== 0) return;

    this.canvas.setPointerCapture(e.pointerId);
    this.drawing = [this.toLogical(e)];
  };

  private onMove = (e: PointerEvent) => {
    this.mouse = this.toLogical(e);
    this.drawing?.push(this.toLogical(e));
  };

  private onContext = (e: Event) => e.preventDefault();

  private onUp = () => {
    if (!this.drawing) return;

    const points = this.drawing;
    this.drawing = null;

    if (this.hooks.holding() && pathLength(points) < CLICK_MAX) {
      this.hooks.fire();
      return;
    }

    const res = recognize(points);
    let text = "too short";
    let color = IDLE_COLOR;

    if (res) {
      const tag = `${res.name} ${res.score.toFixed(2)}`;

      if (res.score < MIN_SCORE) {
        text = `no match (closest: ${tag})`;
      } else {
        const cast = this.hooks.shoot(res.name);
        text = `${cast.text} (${res.score.toFixed(2)})`;
        color = cast.color;
      }
    }

    this.fades.push({ points, color, age: 0 });
    this.readout = { text, age: 0 };
  };

  drawTrail(
    ctx: CanvasRenderingContext2D,
    pts: Point[],
    color: string,
    alpha: number,
  ) {
    if (pts.length < 2) return;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);

    for (const p of pts) {
      ctx.lineTo(p.x, p.y);
    }

    ctx.stroke();
    ctx.restore();
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (const f of this.fades) {
      this.drawTrail(ctx, f.points, f.color, 1 - f.age / FADE_TIME);
    }

    if (this.drawing) {
      this.drawTrail(ctx, this.drawing, "#9ad7ff", 1);
    }

    if (this.readout.age > 3) return;

    ctx.save();
    ctx.globalAlpha = Math.min(1, 3 - this.readout.age);
    ctx.font = "20px monospace";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#ffe9b0";
    ctx.fillText(this.readout.text, TILE + 20, H - TILE - 40);
    ctx.restore();
  }
}
