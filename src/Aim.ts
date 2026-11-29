import { AIM_R, CAST_HEIGHT } from "./constants";
import { spark, type Particle } from "./Particles";
import type { Player } from "./Player";
import type { Point } from "./spellrecogniser";
import { BOLT_COLOR, type BoltSpell } from "./spells";

export type Shot = { spell: BoltSpell; from: Point; angle: number };

export class Aim {
  private spell: BoltSpell | null = null;
  private angle = 0;

  get holding() {
    return this.spell !== null;
  }

  begin(spell: BoltSpell, facing: 1 | -1) {
    this.spell = spell;
    this.angle = facing === 1 ? 0 : Math.PI;
  }

  cancel() {
    this.spell = null;
  }

  private origin(p: Player): Point {
    return { x: p.x, y: p.y - CAST_HEIGHT };
  }

  update(dt: number, player: Player, mouse: Point, particles: Particle[]) {
    if (!this.spell) return;
    const o = this.origin(player);
    this.angle = Math.atan2(mouse.y - o.y, mouse.x - o.x);
    player.facing = Math.cos(this.angle) >= 0 ? 1 : -1;

    if (Math.random() < 20 * dt) {
      spark(
        particles,
        o.x + Math.cos(this.angle) * AIM_R,
        o.y + Math.sin(this.angle) * AIM_R,
        BOLT_COLOR[this.spell],
        30,
        0.3,
      );
    }
  }

  take(player: Player): Shot | null {
    if (!this.spell) return null;
    const shot = {
      spell: this.spell,
      from: this.origin(player),
      angle: this.angle,
    };
    this.spell = null;
    return shot;
  }

  draw(ctx: CanvasRenderingContext2D, player: Player) {
    if (!this.spell) return;
    const o = this.origin(player);
    const col = BOLT_COLOR[this.spell];
    const dx = Math.cos(this.angle);
    const dy = Math.sin(this.angle);

    ctx.save();
    ctx.strokeStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 12;
    ctx.lineWidth = 3;

    ctx.globalAlpha = 0.45;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.arc(o.x, o.y, AIM_R, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.9;
    ctx.setLineDash([6, 10]);
    ctx.beginPath();
    ctx.moveTo(o.x + dx * AIM_R, o.y + dy * AIM_R);
    ctx.lineTo(o.x + dx * (AIM_R + 140), o.y + dy * (AIM_R + 140));
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(o.x + dx * AIM_R, o.y + dy * AIM_R, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
