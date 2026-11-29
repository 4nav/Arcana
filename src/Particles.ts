export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: string;
};

export type ParticleColors = {
  color: string;
  rim: string;
};

export function emit(
  particles: Particle[],
  x: number,
  y: number,
  vx: number,
  vy: number,
  color: string,
  life: number,
) {
  particles.push({ x, y, vx, vy, age: 0, life, color });
}

export function spark(
  particles: Particle[],
  x: number,
  y: number,
  color: string,
  speed: number,
  life?: number,
) {
  const a = Math.random() * Math.PI * 2;
  const s = Math.random() * speed;

  emit(
    particles,
    x,
    y,
    Math.cos(a) * s,
    Math.sin(a) * s - 40,
    color,
    life ?? 0.4 + Math.random() * 0.7,
  );
}

export function burst(
  particles: Particle[],
  x: number,
  y: number,
  colors: ParticleColors,
  n: number,
  speed: number,
) {
  for (let i = 0; i < n; ++i) {
    const r = Math.random();

    const color = r < 0.2 ? "#ffffff" : r < 0.45 ? colors.rim : colors.color;

    spark(particles, x, y, color, speed);
  }
}

export function updateParticles(particles: Particle[], dt: number) {
  for (const p of particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy -= 120 * dt;
  }

  return particles.filter((p) => p.age < p.life);
}

export function drawParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
) {
  for (const p of particles) {
    ctx.globalAlpha = 1 - p.age / p.life;
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x / 5) * 5, Math.round(p.y / 5) * 5, 5, 5);
  }

  ctx.globalAlpha = 1;
}
