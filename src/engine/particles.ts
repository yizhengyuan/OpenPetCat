export type ParticleKind = "heart" | "sparkle" | "pat-ring" | "zzz" | "crumb" | "note";

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  kind: ParticleKind;
  color: string;
  rotation: number;
  vRot: number;
}

export interface DroppedTreat {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  progress: number; // 0..1 arc drop, then 1..2 eaten
  eaten: boolean;
}

export class ParticleSystem {
  particles: Particle[] = [];
  treats: DroppedTreat[] = [];

  spawn(
    x: number,
    y: number,
    count: number,
    kind: ParticleKind,
    color: string,
    spread = 28
  ) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 140) this.particles.shift();
      const angle = Math.random() * Math.PI * 2;
      const spd = kind === "pat-ring" ? 0 : (0.3 + Math.random() * 0.8) * spread;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * spd * 0.5,
        vy:
          kind === "pat-ring"
            ? 0
            : kind === "crumb"
              ? -30 - Math.random() * 45
              : -24 - Math.random() * 34,
        age: 0,
        life:
          kind === "pat-ring"
            ? 0.42
            : kind === "zzz"
              ? 1.9
              : kind === "crumb"
                ? 0.65
                : 0.95 + Math.random() * 0.45,
        size:
          kind === "pat-ring"
            ? 18
            : kind === "zzz"
              ? 15
              : kind === "crumb"
                ? 3.5 + Math.random() * 2.5
                : 8 + Math.random() * 6,
        kind,
        color,
        rotation: (Math.random() - 0.5) * 0.5,
        vRot: (Math.random() - 0.5) * 1.4,
      });
    }
  }

  dropTreat(startX: number, startY: number, targetX: number, targetY: number) {
    this.treats.push({
      x: startX,
      y: startY,
      targetX,
      targetY,
      progress: 0,
      eaten: false,
    });
  }

  step(dt: number, onTreatEat?: (x: number, y: number) => void) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === "crumb") {
        p.vy += 170 * dt;
      } else if (p.kind === "zzz") {
        p.vx = Math.sin(p.age * 3.2) * 14;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
    }

    for (let i = this.treats.length - 1; i >= 0; i--) {
      const t = this.treats[i];
      t.progress += dt * 1.65;
      if (t.progress >= 1 && !t.eaten) {
        t.eaten = true;
        this.spawn(t.targetX, t.targetY, 9, "crumb", "#e29d4c", 55);
        this.spawn(t.targetX, t.targetY - 12, 4, "heart", "#e77c72", 34);
        onTreatEat?.(t.targetX, t.targetY);
      }
      if (t.progress >= 1.35) {
        this.treats.splice(i, 1);
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    // Draw falling fish treats
    for (const t of this.treats) {
      if (t.eaten) continue;
      const u = Math.min(1, t.progress);
      const ease = 1 - (1 - u) * (1 - u);
      const x = t.x + (t.targetX - t.x) * ease;
      const y = t.y + (t.targetY - t.y) * ease - Math.sin(u * Math.PI) * 75;
      const scale = 1.15 - u * 0.25;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(u * 2.2 - 0.8);
      ctx.scale(scale, scale);

      // Cute crispy fish biscuit!
      ctx.fillStyle = "rgba(35, 18, 6, 0.22)";
      ctx.beginPath();
      ctx.ellipse(3, 5, 16, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#e39b47";
      ctx.strokeStyle = "#9c5e1b";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(-2, 0, 13, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tail fin
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(18, -7);
      ctx.lineTo(18, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny eye
      ctx.fillStyle = "#5c330d";
      ctx.beginPath();
      ctx.arc(-8, -1.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw particles
    for (const p of this.particles) {
      const t = p.age / p.life;
      const alpha = p.kind === "pat-ring" ? (1 - t) * 0.65 : Math.sin(Math.min(1, t * 4) * Math.PI * 0.5) * (1 - t);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.kind === "pat-ring") {
        const rad = p.size + t * 52;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3.2 * (1 - t);
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === "heart") {
        const s = p.size * (0.7 + 0.35 * Math.sin(t * Math.PI));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.35);
        ctx.bezierCurveTo(-s * 0.85, -s * 0.2, -s * 0.45, -s * 0.95, 0, -s * 0.35);
        ctx.bezierCurveTo(s * 0.45, -s * 0.95, s * 0.85, -s * 0.2, 0, s * 0.35);
        ctx.fill();
      } else if (p.kind === "sparkle") {
        const s = p.size * (0.5 + 0.6 * (1 - t));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
          ctx.lineTo(Math.cos(a + Math.PI / 4) * s * 0.28, Math.sin(a + Math.PI / 4) * s * 0.28);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === "zzz") {
        ctx.fillStyle = p.color;
        ctx.font = `600 ${Math.round(p.size + t * 6)}px system-ui, sans-serif`;
        ctx.fillText("z", 0, 0);
      } else if (p.kind === "crumb") {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "note") {
        ctx.fillStyle = p.color;
        ctx.font = `700 ${Math.round(p.size + 4)}px system-ui, sans-serif`;
        ctx.fillText("♪", 0, 0);
      }

      ctx.restore();
    }
  }
}
