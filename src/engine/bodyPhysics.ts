import type { CatPack, CatZone } from "./types";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

interface SpringScalar {
  val: number;
  vel: number;
}

/** 160 Hz sub-stepped damped harmonic oscillator for rock-solid spring feel at any FPS */
function stepSpring(s: SpringScalar, target: number, dt: number, freqHz: number, zeta: number) {
  const steps = Math.max(1, Math.ceil(dt * 160));
  const h = dt / steps;
  const w = 2 * Math.PI * freqHz;
  const w2 = w * w;
  for (let i = 0; i < steps; i++) {
    s.vel += (w2 * (target - s.val) - 2 * w * zeta * s.vel) * h;
    s.val += s.vel * h;
  }
}

interface MeshVertex {
  u: number;
  v: number;
  pile: number;
  earTop: number;
  earBot: number;
  headWeight: number;
  rumpWeight: number;
  spineWeight: number;
}

export interface HandContact {
  active: boolean;
  pressing: boolean;
  u: number;
  v: number;
  vx: number;
  vy: number;
  speed: number;
  zone: CatZone;
}

export interface AttentionTarget {
  active: boolean;
  u: number;
  v: number;
  excitement: number;
}

/**
 * Real-time soft-body + fur-combing physics solver driving the 76×48 mesh.
 * Models:
 * - Finger indentation groove (`trail`) with organic recovery
 * - Persistent directional fur combing (`combX`, `combY`) & against-grain ruffling (`raised`)
 * - Skin/flesh shear sliding under hand movement (`shearX`, `shearY`)
 * - Breathing chest rise, head turn toward toys, ear flicks, big stretch, laser pounce, and butt-pat bounce
 */
export class BodyPhysics {
  readonly cols: number;
  readonly rows: number;
  readonly vertCount: number;

  readonly xy: Float32Array;
  readonly lighting: Float32Array;
  readonly lift: Float32Array;

  private vertices: MeshVertex[] = [];
  private trail: Float32Array;
  private combX: Float32Array;
  private combY: Float32Array;
  private raised: Float32Array;

  private loadS: SpringScalar = { val: 0, vel: 0 };
  private shearXS: SpringScalar = { val: 0, vel: 0 };
  private shearYS: SpringScalar = { val: 0, vel: 0 };
  private headAngleS: SpringScalar = { val: 0, vel: 0 };
  private bodyCurveS: SpringScalar = { val: 0, vel: 0 };
  private earTopS: SpringScalar = { val: 0, vel: 0 };
  private earBotS: SpringScalar = { val: 0, vel: 0 };
  private patBounceS: SpringScalar = { val: 0, vel: 0 };
  private stretchS: SpringScalar = { val: 0, vel: 0 };
  private pounceXS: SpringScalar = { val: 0, vel: 0 };
  private pounceYS: SpringScalar = { val: 0, vel: 0 };

  private cat: CatPack | null = null;
  private longCoat = false;
  private aspect = 0.62;

  time = 0;
  stretchTimer = 0;
  pounceTimer = 0;
  private pounceDirX = 0;
  private pounceDirY = 0;

  constructor(cols = 76, rows = 48) {
    this.cols = cols;
    this.rows = rows;
    this.vertCount = (cols + 1) * (rows + 1);
    this.xy = new Float32Array(this.vertCount * 2);
    this.lighting = new Float32Array(this.vertCount * 2);
    this.lift = new Float32Array(this.vertCount);
    this.trail = new Float32Array(this.vertCount);
    this.combX = new Float32Array(this.vertCount);
    this.combY = new Float32Array(this.vertCount);
    this.raised = new Float32Array(this.vertCount);

    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        this.vertices.push({
          u: c / cols,
          v: r / rows,
          pile: 1,
          earTop: 0,
          earBot: 0,
          headWeight: 0,
          rumpWeight: 0,
          spineWeight: 0,
        });
      }
    }
    this.resetArrays();
  }

  setCat(cat: CatPack) {
    this.cat = cat;
    this.longCoat = cat.coat === "long";
    this.aspect = cat.rig.canvasHeight / Math.max(1, cat.rig.canvasWidth);
    const rig = cat.rig;

    for (const v of this.vertices) {
      const dTop = Math.hypot(v.u - rig.earTopU, (v.v - rig.earTopV) * this.aspect);
      const dBot = Math.hypot(v.u - rig.earBottomU, (v.v - rig.earBottomV) * this.aspect);
      v.earTop = Math.exp(-((dTop / 0.055) ** 2));
      v.earBot = Math.exp(-((dBot / 0.055) ** 2));
      v.headWeight = 1 - smoothstep(rig.neckU - 0.05, rig.neckU + 0.09, v.u);
      v.rumpWeight = smoothstep(rig.rumpU - 0.22, rig.rumpU + 0.05, v.u);
      v.spineWeight = smoothstep(rig.headU, rig.neckU + 0.05, v.u) * (1 - smoothstep(rig.tailRootU, rig.tailRootU + 0.06, v.u));
      // Fur pile depth is plush along neck/back/rump, shorter on ears & nose
      const bodyFade = smoothstep(rig.headU - 0.04, rig.neckU + 0.04, v.u) * (1 - smoothstep(rig.tailRootU + 0.02, rig.tailRootU + 0.09, v.u));
      v.pile = (this.longCoat ? 0.25 + 0.75 * bodyFade : 0.18 + 0.82 * bodyFade) * (1 - 0.85 * Math.max(v.earTop, v.earBot));
    }

    this.reset();
  }

  reset() {
    this.time = 0;
    this.stretchTimer = 0;
    this.pounceTimer = 0;
    this.loadS = { val: 0, vel: 0 };
    this.shearXS = { val: 0, vel: 0 };
    this.shearYS = { val: 0, vel: 0 };
    this.headAngleS = { val: 0, vel: 0 };
    this.bodyCurveS = { val: 0, vel: 0 };
    this.earTopS = { val: 0, vel: 0 };
    this.earBotS = { val: 0, vel: 0 };
    this.patBounceS = { val: 0, vel: 0 };
    this.stretchS = { val: 0, vel: 0 };
    this.pounceXS = { val: 0, vel: 0 };
    this.pounceYS = { val: 0, vel: 0 };
    this.trail.fill(0);
    this.combX.fill(0);
    this.combY.fill(0);
    this.raised.fill(0);
    this.resetArrays();
  }

  private resetArrays() {
    for (let i = 0; i < this.vertCount; i++) {
      this.xy[i * 2] = this.vertices[i].u;
      this.xy[i * 2 + 1] = this.vertices[i].v;
      this.lighting[i * 2] = 0;
      this.lighting[i * 2 + 1] = 0;
      this.lift[i] = 0;
    }
  }

  triggerButtPat(intensity = 1) {
    this.patBounceS.vel += 6.2 * intensity;
    this.earTopS.vel += 2.2;
    this.earBotS.vel -= 2.2;
  }

  triggerEarTwitch(side: "top" | "bottom" | "both" = "both") {
    if (side === "top" || side === "both") this.earTopS.vel += 7.5;
    if (side === "bottom" || side === "both") this.earBotS.vel -= 7.5;
  }

  triggerBigStretch() {
    this.stretchTimer = 2.6;
  }

  triggerPounce(targetU: number, targetV: number) {
    if (!this.cat) return;
    this.pounceTimer = 0.72;
    const dx = targetU - this.cat.rig.headU;
    const dy = targetV - this.cat.rig.headV;
    const len = Math.hypot(dx, dy) || 1;
    this.pounceDirX = clamp((dx / len) * 0.065, -0.075, 0.075);
    this.pounceDirY = clamp((dy / len) * 0.085, -0.09, 0.09);
    this.pounceXS.vel += this.pounceDirX * 14;
    this.pounceYS.vel += this.pounceDirY * 14;
  }

  getHeadAngle() {
    return this.headAngleS.val;
  }

  getBodyCurve() {
    return this.bodyCurveS.val;
  }

  getStretch() {
    return this.stretchS.val;
  }

  getPatBounce() {
    return clamp(this.patBounceS.val, -0.4, 1.4);
  }

  step(
    dtRaw: number,
    contact: HandContact,
    attention: AttentionTarget,
    happiness: number,
    isSleeping: boolean
  ) {
    const dt = Math.min(dtRaw, 0.04);
    this.time += dt;
    if (!this.cat) return;
    const rig = this.cat.rig;

    // 1. Update high-level animated impulses (stretch & pounce)
    let stretchTarget = 0;
    if (this.stretchTimer > 0) {
      this.stretchTimer = Math.max(0, this.stretchTimer - dt);
      const p = 1 - this.stretchTimer / 2.6;
      stretchTarget = Math.sin(Math.min(1, p) * Math.PI);
    }
    stepSpring(this.stretchS, stretchTarget, dt, 2.6, 0.72);

    if (this.pounceTimer > 0) {
      this.pounceTimer = Math.max(0, this.pounceTimer - dt);
    }
    const pounceActive = this.pounceTimer > 0.28 ? 1 : 0;
    stepSpring(this.pounceXS, pounceActive ? this.pounceDirX : 0, dt, 5.2, 0.58);
    stepSpring(this.pounceYS, pounceActive ? this.pounceDirY : 0, dt, 5.2, 0.58);

    // 2. Contact load & skin shear under petting hand
    const loadTarget = contact.active ? (contact.pressing ? 1.0 : 0.42) : 0;
    stepSpring(this.loadS, loadTarget, dt, 5.4, 0.72);

    const shearTargetX = contact.active ? clamp(contact.vx * 0.024, -0.022, 0.022) : 0;
    const shearTargetY = contact.active ? clamp(contact.vy * 0.024, -0.026, 0.026) : 0;
    stepSpring(this.shearXS, shearTargetX, dt, 6.2, 0.65);
    stepSpring(this.shearYS, shearTargetY, dt, 6.2, 0.65);

    // 3. Head orientation & subtle spinal bend toward toys or petting hand
    let headTarget = 0;
    let curveTarget = 0;
    if (attention.active) {
      const dy = attention.v - rig.headV;
      const dx = attention.u - rig.headU;
      headTarget = clamp(Math.atan2(dy, Math.abs(dx) + 0.35) * 0.55, -0.36, 0.36);
      curveTarget = clamp(dy * 0.48, -0.22, 0.22);
    } else if (contact.active && (contact.zone === "head" || contact.zone === "ears")) {
      // Lean cheek affectionately into the hand!
      headTarget = clamp((contact.v - rig.headV) * 0.75, -0.22, 0.22);
      curveTarget = clamp((contact.v - 0.5) * 0.12, -0.08, 0.08);
    } else {
      // Calm idle subtle head sway
      headTarget = Math.sin(this.time * 0.42) * (isSleeping ? 0.015 : 0.035);
    }
    stepSpring(this.headAngleS, headTarget, dt, 3.2, 0.75);
    stepSpring(this.bodyCurveS, curveTarget, dt, 2.5, 0.78);

    // 4. Ears & Butt-pat spring
    const earFlat = contact.active && contact.zone === "head" ? 0.22 : 0;
    stepSpring(this.earTopS, earFlat, dt, 8.5, 0.55);
    stepSpring(this.earBotS, -earFlat, dt, 8.5, 0.55);
    stepSpring(this.patBounceS, 0, dt, 7.2, 0.48);

    // 5. Decay & paint per-vertex fur combing, indentation trail, and against-grain ruffling
    const trailDecay = Math.exp(-dt * 1.85);
    const combDecay = Math.exp(-dt * (this.longCoat ? 0.42 : 0.58));
    const liftDecay = Math.exp(-dt * (this.longCoat ? 0.52 : 0.75));

    const hasStroke = contact.active && this.loadS.val > 0.08;
    const strokeDirX = contact.speed > 0.02 ? contact.vx / contact.speed : 1;
    const strokeDirY = contact.speed > 0.02 ? contact.vy / contact.speed : 0;
    // Fur naturally grows head -> tail (+X). Stroking right-to-left (-X) ruffles against grain!
    const againstGrain = clamp(-strokeDirX, 0, 1) * clamp(contact.speed * 1.4, 0, 1);

    const breatheRate = isSleeping ? 0.21 : 0.33 + (happiness / 100) * 0.09;
    const breathe = Math.sin(this.time * Math.PI * 2 * breatheRate);
    const purrVib =
      happiness > 28
        ? Math.sin(this.time * 26 * Math.PI * 2) * 0.00055 * smoothstep(28, 95, happiness)
        : 0;

    const stretchVal = this.stretchS.val;
    const patVal = clamp(this.patBounceS.val, -0.35, 1.2);
    const curve = this.bodyCurveS.val;
    const headAngle = this.headAngleS.val;
    const pX = this.pounceXS.val;
    const pY = this.pounceYS.val;

    const radiusU = this.longCoat ? 0.056 : 0.048;
    const radiusV = radiusU / this.aspect;

    // 4 anatomical fingertip contact pads matching our overhead right hand silhouette
    // Produces delicate parallel finger parting grooves & silky fur ridges while stroking!
    const fingerPads = [
      { du: -0.028, dv: -0.022, w: 0.85 }, // index
      { du: -0.008, dv: -0.036, w: 1.00 }, // middle
      { du: 0.013, dv: -0.026, w: 0.92 },  // ring
      { du: 0.030, dv: -0.006, w: 0.72 },  // pinky
    ];

    for (let i = 0; i < this.vertCount; i++) {
      const vert = this.vertices[i];
      let tr = this.trail[i] * trailDecay;
      let cx = this.combX[i] * combDecay;
      let cy = this.combY[i] * combDecay;
      let lf = this.raised[i] * liftDecay;

      let localPress = 0;
      let padPushU = 0;
      let padPushV = 0;
      if (hasStroke) {
        // Quick coarse bounding check around hand center
        const cdu = vert.u - contact.u;
        const cdv = (vert.v - contact.v) * this.aspect;
        if (cdu * cdu + cdv * cdv < 0.035) {
          for (let f = 0; f < fingerPads.length; f++) {
            const pad = fingerPads[f];
            const pu = vert.u - (contact.u + pad.du);
            const pv = vert.v - (contact.v + pad.dv);
            const nu = pu / radiusU;
            const nv = pv / radiusV;
            const r2 = nu * nu + nv * nv;
            if (r2 < 4.5) {
              const fw = Math.exp(-r2 * 1.45) * pad.w * this.loadS.val;
              localPress = Math.max(localPress, fw);
              padPushU += pu * fw * 0.42;
              padPushV += pv * fw * 0.42;
            }
          }
          if (localPress > 0.015) {
            tr = Math.min(1, tr + localPress * dt * 8.0);
            if (contact.speed > 0.02 && vert.pile > 0.05) {
              const brush = localPress * vert.pile * clamp(contact.speed * 2.0, 0, 1.5) * dt * 6.8;
              cx = clamp(cx + (strokeDirX - cx) * Math.min(1, brush), -1, 1);
              cy = clamp(cy + (strokeDirY - cy) * Math.min(1, brush), -1, 1);
              if (againstGrain > 0.12) {
                lf = Math.min(1, lf + localPress * vert.pile * againstGrain * dt * 5.8);
              } else if (strokeDirX > 0.18) {
                lf = Math.max(0, lf - localPress * dt * 5.0);
              }
            }
          }
        }
      }

      this.trail[i] = tr;
      this.combX[i] = cx;
      this.combY[i] = cy;
      this.raised[i] = lf;

      // Compute final displaced vertex position in canonical [0..1] space
      let x = vert.u;
      let y = vert.v;

      // a) Whole-body soft breathing expansion around torso center
      const dxMid = vert.u - 0.48;
      const dyMid = vert.v - 0.50;
      const torsoEnv = Math.exp(-((dxMid / 0.22) ** 2 + (dyMid / 0.25) ** 2));
      y += dyMid * breathe * 0.026 * torsoEnv;
      x += dxMid * breathe * 0.008 * torsoEnv;

      // b) Subtle spinal curve + head pivot when tracking laser/feather
      const spineParam = vert.u - 0.50;
      y += curve * (spineParam * spineParam * 1.45 - 0.14) + curve * -spineParam * 0.32;
      if (vert.headWeight > 0.001) {
        const hx = vert.u - rig.neckU;
        const hy = vert.v - rig.neckV;
        const ca = Math.cos(headAngle * vert.headWeight);
        const sa = Math.sin(headAngle * vert.headWeight);
        x += (hx * ca - hy * sa - hx) * 0.72;
        y += (hx * sa + hy * ca - hy) * 0.72;
      }

      // c) Cute independent ear twitches
      if (vert.earTop > 0.01) {
        x += this.earTopS.val * 0.014 * vert.earTop;
        y -= this.earTopS.val * 0.022 * vert.earTop;
      }
      if (vert.earBot > 0.01) {
        x -= this.earBotS.val * 0.014 * vert.earBot;
        y -= this.earBotS.val * 0.022 * vert.earBot;
      }

      // d) Big Stretch! Head reaches left, rump reaches right, waist narrows & dips
      if (stretchVal > 0.001) {
        x += (vert.u - 0.5) * 0.14 * stretchVal;
        y += (vert.v - 0.5) * (-0.095 * torsoEnv + 0.04 * vert.rumpWeight) * stretchVal;
      }

      // e) Butt-pat "elevator butt" bounce!
      if (Math.abs(patVal) > 0.001 && vert.rumpWeight > 0.01) {
        y -= patVal * 0.032 * vert.rumpWeight;
        x -= patVal * 0.01 * vert.rumpWeight;
        y += (vert.v - 0.5) * patVal * 0.055 * vert.rumpWeight;
      }

      // f) Laser / Feather pounce lunge
      x += pX * (0.55 + 0.45 * vert.headWeight);
      y += pY * (0.55 + 0.45 * vert.headWeight);

      // g) Direct skin/flesh shear & indentation displacement under petting palm
      const softMove = (0.35 * tr + 0.65 * localPress) * (0.45 + 0.55 * vert.pile);
      x += this.shearXS.val * softMove + cx * 0.0075 * vert.pile;
      y += this.shearYS.val * softMove + cy * 0.011 * vert.pile + purrVib;

      // Delicate fingertip parting displacement pushing fur strands softly around each finger
      if (localPress > 0.015) {
        x += padPushU * 0.11;
        y += padPushV * 0.11;
      }

      this.xy[i * 2] = x;
      this.xy[i * 2 + 1] = y;

      // Per-vertex shader lighting:
      // light.x: concave fingertip indentation darkening + subtle plush rim
      // light.y: combing nap shift (+ when smoothed head->tail, - when ruffled tail->head)
      const indentDark = -0.26 * localPress - 0.09 * tr + 0.08 * patVal * vert.rumpWeight;
      const napShift = clamp(cx * 0.85 + Math.abs(cy) * 0.28 - lf * 0.65, -1, 1) * vert.pile;
      this.lighting[i * 2] = clamp(indentDark, -0.38, 0.24);
      this.lighting[i * 2 + 1] = napShift;
      this.lift[i] = clamp(lf * (this.longCoat ? 1.0 : 0.72) + Math.abs(cy) * 0.28 * vert.pile, 0, 1);
    }
  }
}
