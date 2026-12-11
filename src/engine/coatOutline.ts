import type { CatRigAnchors, CatZone } from "./types";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Extracts a lightweight blurred alpha coverage mask & hit-zone classifier
 * from any top-down cat cutout image. Works both for bundled CatPacks and
 * future user-uploaded cats (BYOC).
 */
export class CoatOutline {
  readonly maskWidth: number;
  readonly maskHeight: number;
  readonly padMask: Uint8Array;
  readonly aspect: number;
  private rig: CatRigAnchors;

  constructor(img: HTMLImageElement | HTMLCanvasElement, rig: CatRigAnchors) {
    this.rig = rig;
    const nw = "naturalWidth" in img ? img.naturalWidth || img.width : img.width;
    const nh = "naturalHeight" in img ? img.naturalHeight || img.height : img.height;
    this.aspect = nh / Math.max(1, nw);

    this.maskWidth = 280;
    this.maskHeight = Math.max(1, Math.round(this.maskWidth * this.aspect));

    const canvas = document.createElement("canvas");
    canvas.width = this.maskWidth;
    canvas.height = this.maskHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    this.padMask = new Uint8Array(this.maskWidth * this.maskHeight);

    if (ctx) {
      ctx.clearRect(0, 0, this.maskWidth, this.maskHeight);
      ctx.filter = "blur(2.5px)";
      ctx.drawImage(img, 0, 0, this.maskWidth, this.maskHeight);
      const data = ctx.getImageData(0, 0, this.maskWidth, this.maskHeight).data;
      for (let i = 0; i < this.padMask.length; i++) {
        this.padMask[i] = data[i * 4 + 3];
      }
    }
  }

  /** Bilinearly samples cat body alpha coverage in [0..1] */
  coverage(u: number, v: number): number {
    const w = this.maskWidth;
    const h = this.maskHeight;
    const fx = u * w - 0.5;
    const fy = v * h - 0.5;
    if (fx < 0 || fy < 0 || fx >= w - 1 || fy >= h - 1) return 0;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const dx = fx - x0;
    const dy = fy - y0;
    const idx = y0 * w + x0;
    const top = this.padMask[idx] + (this.padMask[idx + 1] - this.padMask[idx]) * dx;
    const bot = this.padMask[idx + w] + (this.padMask[idx + w + 1] - this.padMask[idx + w]) * dx;
    return clamp((top + (bot - top) * dy) / 255, 0, 1);
  }

  /** Classifies a normalized body coordinate (u, v) into an interactive zone */
  classify(u: number, v: number): { inside: boolean; coverage: number; zone: CatZone } {
    const cov = this.coverage(u, v);
    if (cov < 0.22) {
      return { inside: false, coverage: cov, zone: "none" };
    }

    const r = this.rig;
    const dEarTop = Math.hypot(u - r.earTopU, (v - r.earTopV) * this.aspect);
    const dEarBot = Math.hypot(u - r.earBottomU, (v - r.earBottomV) * this.aspect);
    if (dEarTop < 0.068 || dEarBot < 0.068) {
      return { inside: true, coverage: cov, zone: "ears" };
    }

    if (u < r.neckU + 0.015) {
      return { inside: true, coverage: cov, zone: "head" };
    }
    if (u > r.rumpU - 0.085) {
      return { inside: true, coverage: cov, zone: "rump" };
    }
    return { inside: true, coverage: cov, zone: "back" };
  }
}
