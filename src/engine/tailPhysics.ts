import type { CatRigAnchors } from "./types";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

interface TailNode {
  /** Current position in canonical cat canvas [0..1] */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Rest offset relative to previous node */
  segLen: number;
  restAngle: number;
}

export interface TailSimInput {
  dt: number;
  time: number;
  rootX: number;
  rootY: number;
  rootAngleOffset: number;
  happiness: number; // 0..100
  excitement: number; // 0..1 (laser/feather hunting)
  patLift: number; // 0..1 (elevator butt lift!)
  stretch: number; // 0..1
  /** Optional pointer pull target in canonical cat UV [0..1] */
  pullTarget: { u: number; v: number; strength: number } | null;
  protestTimer: number; // >0 lashes angrily
}

/**
 * 9-node articulated tail chain with distance-constrained angular springs +
 * affine-warped textured quad ribbon rendering so any real tail photo bends
 * smoothly without breaking or stretching.
 */
export class TailPhysics {
  private nodes: TailNode[] = [];
  private rig: CatRigAnchors | null = null;
  private restCanonical: Array<{ x: number; y: number }> = [];

  setRig(rig: CatRigAnchors) {
    this.rig = rig;
    const tb = rig.tailBox;
    this.restCanonical = rig.tailRestNodes.map((p) => ({
      x: tb.u + p.u * tb.w,
      y: tb.v + p.v * tb.h,
    }));
    this.reset();
  }

  reset() {
    if (!this.restCanonical.length) return;
    this.nodes = this.restCanonical.map((p, i) => {
      let segLen = 0.03;
      let restAngle = 0;
      if (i > 0) {
        const prev = this.restCanonical[i - 1];
        const dx = p.x - prev.x;
        const dy = p.y - prev.y;
        segLen = Math.hypot(dx, dy) || 0.02;
        restAngle = Math.atan2(dy, dx);
      }
      return { x: p.x, y: p.y, vx: 0, vy: 0, segLen, restAngle };
    });
  }

  /** Tests if a canonical UV point (u, v) touches the tail */
  hitTest(u: number, v: number): { hit: boolean; t: number; dist: number } {
    if (this.nodes.length < 2) return { hit: false, t: 0, dist: 999 };
    let bestDist = 999;
    let bestT = 0;
    for (let i = 1; i < this.nodes.length; i++) {
      const a = this.nodes[i - 1];
      const b = this.nodes[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy + 1e-8;
      const proj = clamp(((u - a.x) * dx + (v - a.y) * dy) / len2, 0, 1);
      const px = a.x + dx * proj;
      const py = a.y + dy * proj;
      const d = Math.hypot(u - px, (v - py) * 0.62);
      if (d < bestDist) {
        bestDist = d;
        bestT = (i - 1 + proj) / (this.nodes.length - 1);
      }
    }
    return { hit: bestDist < 0.048, t: bestT, dist: bestDist };
  }

  step(input: TailSimInput) {
    if (!this.nodes.length || !this.rig) return;
    const dt = Math.min(input.dt, 0.04);
    const n = this.nodes.length;

    // Anchor root tightly to deformed rump vertex
    this.nodes[0].x = input.rootX;
    this.nodes[0].y = input.rootY;
    this.nodes[0].vx = 0;
    this.nodes[0].vy = 0;

    // Harmonic sway frequency & amplitude react to mood
    const isProtest = input.protestTimer > 0;
    const freq = isProtest
      ? 9.5
      : 1.55 + input.excitement * 4.4 + (input.happiness / 100) * 0.45;
    const baseAmp = isProtest
      ? 0.38
      : 0.065 + input.excitement * 0.21 + (input.happiness / 100) * 0.05;

    let cumAngle = input.rootAngleOffset - input.patLift * 0.26;
    const stiffness = isProtest ? 58 : 34;
    const damping = isProtest ? 7.2 : 6.4;

    for (let i = 1; i < n; i++) {
      const node = this.nodes[i];
      const prev = this.nodes[i - 1];
      const frac = i / (n - 1);

      // Propagating S-wave along the tail spine
      const phase = input.time * freq - frac * (isProtest ? 3.4 : 2.3);
      const sway =
        Math.sin(phase) * baseAmp * (0.28 + 0.92 * frac * frac) +
        Math.sin(phase * 0.47 + 1.3) * 0.035 * frac;

      // Subtle upward curl when stretching or enjoying butt pats
      const curlBias = -input.patLift * 0.16 * frac + input.stretch * 0.12 * frac;
      const targetAngle = node.restAngle + cumAngle + sway + curlBias;
      cumAngle *= 0.88;

      const stretchScale = 1 + input.stretch * 0.08;
      const targetX = prev.x + Math.cos(targetAngle) * node.segLen * stretchScale;
      const targetY = prev.y + Math.sin(targetAngle) * node.segLen * stretchScale;

      let fx = (targetX - node.x) * stiffness;
      let fy = (targetY - node.y) * stiffness;

      // Hand pulling/stroking tail drags middle/tip nodes smoothly
      if (input.pullTarget && input.pullTarget.strength > 0) {
        const pullWeight = Math.pow(frac, 0.7) * input.pullTarget.strength;
        fx += (input.pullTarget.u - node.x) * 28 * pullWeight;
        fy += (input.pullTarget.v - node.y) * 28 * pullWeight;
      }

      node.vx += (fx - node.vx * damping) * dt;
      node.vy += (fy - node.vy * damping) * dt;
      node.x += node.vx * dt;
      node.y += node.vy * dt;

      // Exact segment length constraint preserves natural tail proportions
      const dx = node.x - prev.x;
      const dy = node.y - prev.y;
      const dist = Math.hypot(dx, dy) || 1e-5;
      const desired = node.segLen * stretchScale;
      node.x = prev.x + (dx / dist) * desired;
      node.y = prev.y + (dy / dist) * desired;
    }
  }

  /**
   * Renders the tail image warped cleanly along the 9 simulated spine nodes
   * using affine-mapped overlapping triangles in Canvas 2D.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    tailImg: HTMLImageElement | HTMLCanvasElement,
    rect: { x: number; y: number; w: number; h: number }
  ) {
    if (!this.rig || this.nodes.length < 2) return;

    const iw = "naturalWidth" in tailImg ? tailImg.naturalWidth || tailImg.width : tailImg.width;
    const ih = "naturalHeight" in tailImg ? tailImg.naturalHeight || tailImg.height : tailImg.height;
    if (iw <= 0 || ih <= 0) return;

    const rest = this.rig.tailRestNodes;
    const n = Math.min(this.nodes.length, rest.length);
    const tb = this.rig.tailBox;

    // Half-width of the textured strip in source pixels & world pixels
    const halfSrcPx = Math.max(24, this.rig.tailHalfWidth * ih * 1.45);
    const worldScaleX = rect.w * tb.w;
    const worldScaleY = rect.h * tb.h;
    const halfWorldPx = (halfSrcPx / ih) * worldScaleY;

    // Build source strip corners (left/right normals along rest curve) and dest corners
    const srcPts: Array<{ lx: number; ly: number; rx: number; ry: number }> = [];
    const dstPts: Array<{ lx: number; ly: number; rx: number; ry: number }> = [];

    for (let i = 0; i < n; i++) {
      // Source tangent in tailImg pixel space
      const pPrev = rest[Math.max(0, i - 1)];
      const pNext = rest[Math.min(n - 1, i + 1)];
      const stx = (pNext.u - pPrev.u) * iw;
      const sty = (pNext.v - pPrev.v) * ih;
      const slen = Math.hypot(stx, sty) || 1;
      const snx = -sty / slen;
      const sny = stx / slen;
      const scx = rest[i].u * iw;
      const scy = rest[i].v * ih;
      // Slightly extend end caps so tail root & tip are never clipped
      const endPad = i === 0 ? -halfSrcPx * 0.28 : i === n - 1 ? halfSrcPx * 0.35 : 0;
      const ecx = scx + (stx / slen) * endPad;
      const ecy = scy + (sty / slen) * endPad;

      srcPts.push({
        lx: ecx + snx * halfSrcPx,
        ly: ecy + sny * halfSrcPx,
        rx: ecx - snx * halfSrcPx,
        ry: ecy - sny * halfSrcPx,
      });

      // Destination tangent in stage world pixels
      const dPrev = this.nodes[Math.max(0, i - 1)];
      const dNext = this.nodes[Math.min(n - 1, i + 1)];
      const dtx = (dNext.x - dPrev.x) * rect.w;
      const dty = (dNext.y - dPrev.y) * rect.h;
      const dlen = Math.hypot(dtx, dty) || 1;
      const dnx = -dty / dlen;
      const dny = dtx / dlen;
      const dcx = rect.x + this.nodes[i].x * rect.w;
      const dcy = rect.y + this.nodes[i].y * rect.h;
      const dEndPad = i === 0 ? -halfWorldPx * 0.28 : i === n - 1 ? halfWorldPx * 0.35 : 0;
      const decx = dcx + (dtx / dlen) * dEndPad;
      const decy = dcy + (dty / dlen) * dEndPad;

      // Subtle width compensation if aspect changed (chonky slider)
      const avgScale = 0.5 * (worldScaleX / iw + worldScaleY / ih);
      const hw = halfSrcPx * avgScale;

      dstPts.push({
        lx: decx + dnx * hw,
        ly: decy + dny * hw,
        rx: decx - dnx * hw,
        ry: decy - dny * hw,
      });
    }

    // Draw each quad segment as two affine-mapped triangles with tiny 0.6px seam inflation
    for (let i = 0; i < n - 1; i++) {
      const s0 = srcPts[i];
      const s1 = srcPts[i + 1];
      const d0 = dstPts[i];
      const d1 = dstPts[i + 1];

      drawTexturedTriangle(
        ctx,
        tailImg,
        s0.lx, s0.ly, s1.lx, s1.ly, s0.rx, s0.ry,
        d0.lx, d0.ly, d1.lx, d1.ly, d0.rx, d0.ry
      );
      drawTexturedTriangle(
        ctx,
        tailImg,
        s1.lx, s1.ly, s1.rx, s1.ry, s0.rx, s0.ry,
        d1.lx, d1.ly, d1.rx, d1.ry, d0.rx, d0.ry
      );
    }
  }

  getTipCanonical(): { x: number; y: number } {
    const tip = this.nodes[this.nodes.length - 1];
    return tip ? { x: tip.x, y: tip.y } : { x: 0.85, y: 0.6 };
  }
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  u0: number, v0: number,
  u1: number, v1: number,
  u2: number, v2: number,
  x0: number, y0: number,
  x1: number, y1: number,
  x2: number, y2: number
) {
  const denom = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1);
  if (Math.abs(denom) < 1e-4) return;

  // Slightly expand clip triangle around its centroid to prevent subpixel hairline seams
  const cx = (x0 + x1 + x2) / 3;
  const cy = (y0 + y1 + y2) / 3;
  const expand = (px: number, py: number) => {
    const dx = px - cx;
    const dy = py - cy;
    const l = Math.hypot(dx, dy) || 1;
    return [px + (dx / l) * 0.7, py + (dy / l) * 0.7] as const;
  };
  const [ex0, ey0] = expand(x0, y0);
  const [ex1, ey1] = expand(x1, y1);
  const [ex2, ey2] = expand(x2, y2);

  const a = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / denom;
  const b = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / denom;
  const c = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / denom;
  const d = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / denom;
  const e =
    (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / denom;
  const f =
    (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / denom;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ex0, ey0);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}
