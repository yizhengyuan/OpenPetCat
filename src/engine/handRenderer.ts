import type { HandStyleId, ToolId } from "./types";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface HandDrawOptions {
  x: number;
  y: number;
  vx: number;
  vy: number;
  pressing: boolean;
  tool: ToolId;
  handTone: number; // 0 (light) .. 100 (deep)
  moonlit: boolean;
  stageW: number;
  stageH: number;
  time: number;
  patImpact: number; // 0..1 squash bounce on butt pat
}

/**
 * Renders the top-down human hand (open & gripped sprites with real-time skin-tone
 * CSS filter grading and soft contact shadow), plus the Feather Wand & Laser Pointer visuals.
 */
export class HandRenderer {
  private styleCache = new Map<string, { open: HTMLImageElement; grip: HTMLImageElement | null }>();
  private openImg: HTMLImageElement | null = null;
  private gripImg: HTMLImageElement | null = null;
  private currentKey = "";
  private ready = false;

  // Feather wand dangling physics state
  private featherX = 0;
  private featherY = 0;
  private featherVX = 0;
  private featherVY = 0;
  private featherInit = false;

  private fetchImg(url: string): Promise<HTMLImageElement> {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      if (/^https?:\/\//i.test(url)) img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  /**
   * Loads open hand immediately so the cursor renders ASAP; loads grip pose lazily
   * right after so it never competes with first-paint cat/room bandwidth.
   */
  async load(openUrl: string, gripUrl: string, styleKey: HandStyleId | string = openUrl) {
    const cached = this.styleCache.get(styleKey);
    if (cached) {
      this.openImg = cached.open;
      this.gripImg = cached.grip;
      this.currentKey = styleKey;
      this.ready = true;
      if (!cached.grip) {
        void this.fetchImg(gripUrl).then((g) => {
          cached.grip = g;
          if (this.currentKey === styleKey) this.gripImg = g;
        }).catch(() => {});
      }
      return;
    }

    this.currentKey = styleKey;
    const o = await this.fetchImg(openUrl);
    const entry: { open: HTMLImageElement; grip: HTMLImageElement | null } = { open: o, grip: null };
    this.styleCache.set(styleKey, entry);
    if (this.currentKey === styleKey) {
      this.openImg = o;
      this.gripImg = null;
      this.ready = true;
    }

    // Load cupped grip sprite right after without blocking initial paint
    void this.fetchImg(gripUrl).then((g) => {
      entry.grip = g;
      if (this.currentKey === styleKey) this.gripImg = g;
    }).catch(() => {});
  }

  /** Silently warms up another hand style in browser cache during idle time */
  prefetch(openUrl: string, gripUrl: string, styleKey: HandStyleId) {
    if (this.styleCache.has(styleKey)) return;
    void Promise.all([this.fetchImg(openUrl), this.fetchImg(gripUrl)])
      .then(([open, grip]) => {
        if (!this.styleCache.has(styleKey)) {
          this.styleCache.set(styleKey, { open, grip });
        }
      })
      .catch(() => {});
  }

  stepToys(dt: number, pointerX: number, pointerY: number) {
    if (!this.featherInit) {
      this.featherX = pointerX;
      this.featherY = pointerY + 32;
      this.featherInit = true;
      return;
    }
    const targetX = pointerX - 10;
    const targetY = pointerY + 26;
    const k = 32;
    const d = 5.2;
    const ax = (targetX - this.featherX) * k - this.featherVX * d;
    const ay = (targetY - this.featherY) * k - this.featherVY * d;
    this.featherVX += ax * dt;
    this.featherVY += ay * dt;
    this.featherX += this.featherVX * dt;
    this.featherY += this.featherVY * dt;
  }

  getFeatherTip(): { x: number; y: number } {
    return { x: this.featherX, y: this.featherY };
  }

  draw(ctx: CanvasRenderingContext2D, opts: HandDrawOptions) {
    if (opts.tool === "laser") {
      this.drawLaser(ctx, opts);
      return;
    }
    if (opts.tool === "feather") {
      this.drawFeatherWand(ctx, opts);
      return;
    }
    this.drawHandSprite(ctx, opts);
  }

  private buildSkinToneFilter(handTone: number, moonlit: boolean): string {
    // 50 is neutral natural tone of our studio photo
    const delta = (handTone - 50) / 50; // -1 (lighter) .. +1 (deeper)
    const brightness = clamp(1 - delta * 0.34, 0.56, 1.18) * (moonlit ? 0.78 : 1.0);
    const contrast = clamp(1 + Math.max(0, delta) * 0.14, 0.94, 1.18);
    const saturate = clamp(1 + delta * 0.16, 0.82, 1.24) * (moonlit ? 0.85 : 1.0);
    const sepia = clamp(Math.max(0, delta) * 0.18, 0, 0.22);
    return `brightness(${brightness.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${saturate.toFixed(3)}) sepia(${sepia.toFixed(3)})`;
  }

  private drawHandSprite(ctx: CanvasRenderingContext2D, opts: HandDrawOptions) {
    const img = opts.pressing && this.gripImg ? this.gripImg : this.openImg;
    if (!this.ready || !img) return;

    // Subtle authentic anatomical scale difference between masculine & feminine hands
    const styleScale = this.currentKey === "woman" ? 0.90 : 1.04;
    const handH = clamp(opts.stageH * 0.76 * styleScale, 310, 640);
    const handW = handH * (img.naturalWidth / Math.max(1, img.naturalHeight));

    // Anchor fingertip/palm hotspot (~42% down from top of 2:3 studio photo, centered horizontally)
    const anchorX = handW * 0.49;
    const anchorY = handH * 0.43;

    // Gentle natural wrist tilt based on horizontal position & velocity
    const posTilt = ((opts.x / Math.max(1, opts.stageW)) - 0.5) * 0.24;
    const velTilt = clamp(opts.vx * 0.00022, -0.13, 0.13);
    const patTilt = opts.tool === "pat" ? -0.11 - opts.patImpact * 0.16 : 0;
    const angle = posTilt + velTilt + patTilt;

    // Lift scale when hovering vs pressed down into fur
    const scale = (opts.pressing ? 0.96 : 1.0) * (1 - opts.patImpact * 0.045);
    const shadowOffset = opts.pressing ? 7 : 18;
    const shadowBlur = opts.pressing ? 12 : 24;

    ctx.save();
    ctx.translate(opts.x, opts.y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    ctx.save();
    ctx.filter = `drop-shadow(${shadowOffset * 0.7}px ${shadowOffset}px ${shadowBlur}px rgba(24, 14, 8, ${opts.pressing ? 0.38 : 0.24})) ${this.buildSkinToneFilter(opts.handTone, opts.moonlit)}`;
    ctx.drawImage(img, -anchorX, -anchorY, handW, handH);

    // Extend the ribbed sweater sleeve seamlessly off the bottom edge of the stage
    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    const sliceSrcY = Math.round(srcH * 0.88);
    const sliceSrcH = Math.max(8, srcH - sliceSrcY - 2);
    const destJoinY = handH - anchorY - 4;
    const extendH = opts.stageH * 0.75;
    ctx.drawImage(
      img,
      0,
      sliceSrcY,
      srcW,
      sliceSrcH,
      -anchorX,
      destJoinY,
      handW,
      extendH
    );
    ctx.restore();

    ctx.restore();
  }

  private drawLaser(ctx: CanvasRenderingContext2D, opts: HandDrawOptions) {
    const pulse = 1 + Math.sin(opts.time * 18) * 0.14;
    const r = (opts.pressing ? 16 : 12) * pulse;

    ctx.save();
    // Subtle outer halo
    const g1 = ctx.createRadialGradient(opts.x, opts.y, 0, opts.x, opts.y, r * 2.2);
    g1.addColorStop(0, "rgba(255, 52, 52, 0.95)");
    g1.addColorStop(0.24, "rgba(255, 36, 48, 0.55)");
    g1.addColorStop(0.6, "rgba(255, 20, 40, 0.14)");
    g1.addColorStop(1, "rgba(255, 20, 40, 0)");
    ctx.fillStyle = g1;
    ctx.beginPath();
    ctx.arc(opts.x, opts.y, r * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Hot white-pink laser core
    const g2 = ctx.createRadialGradient(opts.x, opts.y, 0, opts.x, opts.y, r * 0.52);
    g2.addColorStop(0, "#ffffff");
    g2.addColorStop(0.45, "#ff7b82");
    g2.addColorStop(1, "rgba(255, 42, 42, 0)");
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(opts.x, opts.y, r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawFeatherWand(ctx: CanvasRenderingContext2D, opts: HandDrawOptions) {
    const handleX = opts.x + 170;
    const handleY = opts.y + 185;
    const tipX = opts.x;
    const tipY = opts.y;
    const fx = this.featherX;
    const fy = this.featherY;

    ctx.save();
    if (opts.moonlit) ctx.filter = "brightness(0.84)";

    // Soft wand shadow
    ctx.strokeStyle = "rgba(28, 16, 8, 0.18)";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(handleX + 8, handleY + 14);
    ctx.lineTo(tipX + 8, tipY + 14);
    ctx.stroke();

    // Wooden wand rod
    const rodGrad = ctx.createLinearGradient(handleX, handleY, tipX, tipY);
    rodGrad.addColorStop(0, "#6f4124");
    rodGrad.addColorStop(0.5, "#a46a40");
    rodGrad.addColorStop(1, "#c89566");
    ctx.strokeStyle = rodGrad;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(handleX, handleY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Springy nylon string from wand tip to feather charm
    const midX = (tipX + fx) * 0.5 + this.featherVX * 0.015;
    const midY = (tipY + fy) * 0.5 + 10;
    ctx.strokeStyle = "rgba(245, 236, 224, 0.82)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.quadraticCurveTo(midX, midY, fx, fy);
    ctx.stroke();

    // Colorful plume of 3 soft feathers + tiny brass bell
    const angle = Math.atan2(fy - tipY, fx - tipX) - Math.PI * 0.5;
    ctx.translate(fx, fy);
    ctx.rotate(angle + Math.sin(opts.time * 7) * 0.08);

    const plumes = [
      { rot: -0.42, len: 34, w: 10, c1: "#e67348", c2: "#f5be78" },
      { rot: 0.42, len: 32, w: 9.5, c1: "#3d8b8c", c2: "#8ad4cf" },
      { rot: 0.0, len: 40, w: 11, c1: "#d94f3d", c2: "#f7c873" },
    ];
    for (const p of plumes) {
      ctx.save();
      ctx.rotate(p.rot);
      const fg = ctx.createLinearGradient(0, 0, 0, p.len);
      fg.addColorStop(0, p.c1);
      fg.addColorStop(1, p.c2);
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-p.w, p.len * 0.48, 0, p.len);
      ctx.quadraticCurveTo(p.w, p.len * 0.48, 0, 0);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.lineTo(0, p.len * 0.9);
      ctx.stroke();
      ctx.restore();
    }

    // Little gold bell at feather base
    ctx.fillStyle = "#f2b830";
    ctx.strokeStyle = "#8a5c08";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
