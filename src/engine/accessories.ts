import type { AccessoryId, CatRigAnchors } from "./types";

export interface AccessoryDrawState {
  time: number;
  headAngle: number;
  stretch: number;
  moonlit: boolean;
}

/**
 * Procedural Canvas 2D accessories anchored dynamically to the cat's deformed head/neck/back
 * coordinates so accessories track breathing, head turns, stretches, and pounces seamlessly.
 */
export function drawAccessory(
  ctx: CanvasRenderingContext2D,
  accessory: AccessoryId,
  rig: CatRigAnchors,
  headPos: { x: number; y: number },
  neckPos: { x: number; y: number },
  backPos: { x: number; y: number },
  catWidthPx: number,
  state: AccessoryDrawState
) {
  if (accessory === "none") return;
  const unit = catWidthPx * 0.056;

  ctx.save();
  if (state.moonlit) {
    ctx.filter = "brightness(0.84) saturate(0.88)";
  }

  switch (accessory) {
    case "mikan": {
      // Classic cozy winter tangerine balanced on top of the cat's head!
      ctx.translate(headPos.x + unit * 0.12, headPos.y);
      ctx.rotate(state.headAngle * 1.1);
      const r = unit * 0.54;

      ctx.fillStyle = "rgba(32, 16, 4, 0.28)";
      ctx.beginPath();
      ctx.ellipse(r * 0.16, r * 0.18, r * 1.05, r * 0.96, 0, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.08, 0, 0, r);
      grad.addColorStop(0, "#ffc764");
      grad.addColorStop(0.55, "#f28118");
      grad.addColorStop(1, "#c44d06");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.03, r * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny citrus dimples
      ctx.fillStyle = "rgba(165, 55, 5, 0.24)";
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.4;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.52, r * 0.06, 0, Math.PI * 2);
        ctx.fill();
      }

      // Little green stem + leaf
      ctx.fillStyle = "#4d7c2b";
      ctx.beginPath();
      ctx.ellipse(r * 0.26, -r * 0.12, r * 0.34, r * 0.15, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3a5e1f";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case "crown": {
      ctx.translate(headPos.x + unit * 0.16, headPos.y);
      ctx.rotate(state.headAngle * 1.15 - Math.PI / 2);
      const r = unit * 0.58;

      ctx.fillStyle = "rgba(32, 18, 4, 0.26)";
      ctx.beginPath();
      ctx.ellipse(0, r * 0.16, r * 0.88, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();

      const gold = ctx.createLinearGradient(-r, -r, r, r * 0.4);
      gold.addColorStop(0, "#fff2a6");
      gold.addColorStop(0.45, "#f2b82e");
      gold.addColorStop(1, "#b87408");
      ctx.fillStyle = gold;
      ctx.strokeStyle = "#8a5204";
      ctx.lineWidth = Math.max(1.2, unit * 0.04);

      ctx.beginPath();
      ctx.moveTo(-r * 0.72, r * 0.15);
      ctx.lineTo(-r * 0.85, -r * 0.55);
      ctx.lineTo(-r * 0.32, -r * 0.15);
      ctx.lineTo(0, -r * 0.78);
      ctx.lineTo(r * 0.32, -r * 0.15);
      ctx.lineTo(r * 0.85, -r * 0.55);
      ctx.lineTo(r * 0.72, r * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny ruby & pearls
      const gems = [
        { x: 0, y: -r * 0.12, color: "#e63946", rad: r * 0.14 },
        { x: -r * 0.44, y: -r * 0.04, color: "#4ea8de", rad: r * 0.1 },
        { x: r * 0.44, y: -r * 0.04, color: "#4ea8de", rad: r * 0.1 },
      ];
      for (const g of gems) {
        ctx.fillStyle = g.color;
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.rad, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case "sunglasses": {
      ctx.translate(headPos.x - unit * 0.32, headPos.y);
      ctx.rotate(state.headAngle * 1.15);
      const lensH = unit * 0.56;
      const lensW = unit * 0.34;
      const gap = unit * 0.12;

      // Bridge & temples
      ctx.strokeStyle = "#19191d";
      ctx.lineWidth = Math.max(2, unit * 0.09);
      ctx.beginPath();
      ctx.moveTo(0, -gap);
      ctx.lineTo(0, gap);
      ctx.moveTo(0, -(gap + lensH));
      ctx.lineTo(unit * 0.88, -(gap + lensH * 0.86));
      ctx.moveTo(0, gap + lensH);
      ctx.lineTo(unit * 0.88, gap + lensH * 0.86);
      ctx.stroke();

      for (const sign of [-1, 1]) {
        const cy = sign * (gap + lensH * 0.52);
        ctx.fillStyle = "#14161f";
        ctx.strokeStyle = "#2d303e";
        ctx.lineWidth = Math.max(1.5, unit * 0.055);
        ctx.beginPath();
        ctx.roundRect(-lensW * 0.5, cy - lensH * 0.48, lensW, lensH * 0.96, lensW * 0.35);
        ctx.fill();
        ctx.stroke();

        // Diagonal lens reflection highlight
        ctx.strokeStyle = "rgba(255,255,255,0.34)";
        ctx.lineWidth = Math.max(1.2, unit * 0.05);
        ctx.beginPath();
        ctx.moveTo(-lensW * 0.25, cy - lensH * 0.25);
        ctx.lineTo(lensW * 0.18, cy + lensH * 0.15);
        ctx.stroke();
      }
      break;
    }

    case "bell": {
      // Cozy red Japanese collar + golden bell at the neck
      ctx.translate(neckPos.x, neckPos.y);
      ctx.rotate(state.headAngle * 0.45);
      const collarSpan = unit * 2.15;

      ctx.strokeStyle = "rgba(26, 12, 8, 0.26)";
      ctx.lineWidth = unit * 0.28 + 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(unit * 0.15, -collarSpan * 0.48);
      ctx.quadraticCurveTo(-unit * 0.28, 0, unit * 0.15, collarSpan * 0.48);
      ctx.stroke();

      ctx.strokeStyle = "#c9322c";
      ctx.lineWidth = unit * 0.26;
      ctx.beginPath();
      ctx.moveTo(unit * 0.1, -collarSpan * 0.48);
      ctx.quadraticCurveTo(-unit * 0.32, 0, unit * 0.1, collarSpan * 0.48);
      ctx.stroke();

      // Golden bell dangling gently on top
      const sway = Math.sin(state.time * 3.1) * unit * 0.05;
      const bx = -unit * 0.28;
      const by = sway;
      const br = unit * 0.28;
      const bellGrad = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, br * 0.1, bx, by, br);
      bellGrad.addColorStop(0, "#fff4b8");
      bellGrad.addColorStop(0.55, "#f2b830");
      bellGrad.addColorStop(1, "#9a6408");
      ctx.fillStyle = bellGrad;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#6e4604";
      ctx.lineWidth = Math.max(1, br * 0.15);
      ctx.beginPath();
      ctx.moveTo(bx - br * 0.6, by);
      ctx.lineTo(bx + br * 0.6, by);
      ctx.stroke();
      break;
    }

    case "bow": {
      ctx.translate(neckPos.x - unit * 0.05, neckPos.y);
      ctx.rotate(state.headAngle * 0.55);
      const s = unit * 0.64;

      ctx.fillStyle = "rgba(35, 12, 16, 0.24)";
      ctx.beginPath();
      ctx.ellipse(s * 0.12, s * 0.12, s * 0.52, s * 0.96, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#e05a6d";
      ctx.strokeStyle = "#9c2f40";
      ctx.lineWidth = Math.max(1.2, unit * 0.04);

      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-s * 0.45, dir * s * 0.35, -s * 0.42, dir * s * 0.98, 0, dir * s * 0.85);
        ctx.bezierCurveTo(s * 0.42, dir * s * 0.98, s * 0.45, dir * s * 0.35, 0, 0);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = "#f2798b";
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case "hachimaki": {
      ctx.translate(headPos.x - unit * 0.12, headPos.y);
      ctx.rotate(state.headAngle * 1.12);
      const span = unit * 1.6;
      const w = unit * 0.25;

      ctx.strokeStyle = "rgba(28, 16, 10, 0.25)";
      ctx.lineWidth = w + 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(unit * 0.24, -span * 0.5);
      ctx.quadraticCurveTo(-unit * 0.26, 0, unit * 0.24, span * 0.5);
      ctx.stroke();

      ctx.strokeStyle = "#faf6f0";
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(unit * 0.2, -span * 0.5);
      ctx.quadraticCurveTo(-unit * 0.3, 0, unit * 0.2, span * 0.5);
      ctx.stroke();

      ctx.strokeStyle = "#d92626";
      ctx.lineWidth = w * 0.82;
      ctx.setLineDash([unit * 0.2, unit * 0.2]);
      ctx.beginPath();
      ctx.moveTo(unit * 0.2, -span * 0.5);
      ctx.quadraticCurveTo(-unit * 0.3, 0, unit * 0.2, span * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // Fluttering knot tails
      const flutter = Math.sin(state.time * 4.8) * unit * 0.08;
      ctx.fillStyle = "#faf6f0";
      ctx.strokeStyle = "#d92626";
      ctx.lineWidth = Math.max(1.2, unit * 0.045);
      ctx.beginPath();
      ctx.moveTo(unit * 0.22, -span * 0.45);
      ctx.lineTo(unit * 0.82, -span * 0.66 + flutter);
      ctx.lineTo(unit * 0.68, -span * 0.4 + flutter);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case "sakura": {
      const petals = [
        { x: headPos.x + unit * 0.1, y: headPos.y - unit * 0.18, rot: 0.4, sc: 0.95 },
        { x: neckPos.x + unit * 0.4, y: neckPos.y + unit * 0.38, rot: 1.8, sc: 0.82 },
        { x: backPos.x - unit * 0.4, y: backPos.y - unit * 0.48, rot: 2.5, sc: 1.04 },
        { x: backPos.x + unit * 0.65, y: backPos.y + unit * 0.22, rot: -0.7, sc: 0.88 },
        { x: backPos.x + unit * 1.25, y: backPos.y - unit * 0.25, rot: 1.1, sc: 0.78 },
      ];
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        const wobble = Math.sin(state.time * 2.1 + i * 1.3) * 0.07;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot + wobble);
        const s = unit * 0.34 * p.sc;
        ctx.fillStyle = "rgba(40, 18, 24, 0.16)";
        ctx.beginPath();
        ctx.ellipse(s * 0.15, s * 0.15, s * 0.9, s * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();

        const g = ctx.createRadialGradient(-s * 0.2, 0, s * 0.1, 0, 0, s);
        g.addColorStop(0, "#ffe4ec");
        g.addColorStop(0.65, "#ffb3c8");
        g.addColorStop(1, "#e87a9a");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-s * 0.85, 0);
        ctx.bezierCurveTo(-s * 0.35, -s * 0.85, s * 0.55, -s * 0.72, s * 0.95, -s * 0.18);
        ctx.lineTo(s * 0.62, 0);
        ctx.lineTo(s * 0.95, s * 0.18);
        ctx.bezierCurveTo(s * 0.55, s * 0.72, -s * 0.35, s * 0.85, -s * 0.85, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      break;
    }
  }

  ctx.restore();
  void rig;
}
