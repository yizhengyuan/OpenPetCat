import { drawAccessory } from "./accessories";
import { BodyPhysics, type AttentionTarget, type HandContact } from "./bodyPhysics";
import { CoatOutline } from "./coatOutline";
import { FurSurface } from "./furSurface";
import { HandRenderer } from "./handRenderer";
import { ParticleSystem } from "./particles";
import { TailPhysics } from "./tailPhysics";
import type {
  AppearanceSettings,
  CatPack,
  CatZone,
  EngineCallbacks,
  HandStyleId,
  MoodId,
  ToolId,
} from "./types";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

interface CatImages {
  body: HTMLImageElement;
  tail: HTMLImageElement;
}

/**
 * Main interactive engine for OpenPetCat.
 * Framework-agnostic: mount onto any <canvas> element and drive via clean methods.
 */
export class CatStageEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private offscreenBodyCanvas: HTMLCanvasElement;
  private shadowCanvas: HTMLCanvasElement;
  private shadowCtx: CanvasRenderingContext2D | null;
  private furSurface: FurSurface;
  private bodyPhysics: BodyPhysics;
  private tailPhysics: TailPhysics;
  private handRenderer: HandRenderer;
  private particles: ParticleSystem;

  private callbacks: EngineCallbacks;
  private cat: CatPack | null = null;
  private catImages: CatImages | null = null;
  private outline: CoatOutline | null = null;
  private roomImg: HTMLImageElement | null = null;
  private imageCache = new Map<string, HTMLImageElement>();

  private tool: ToolId = "hand";
  private appearance: AppearanceSettings = {
    sizeScale: 1.0,
    widthScale: 1.0,
    handStyle: "slim",
    handTone: 50,
    accessory: "none",
    moonlit: false,
  };

  private rafId = 0;
  private disposed = false;
  private lastFrameMs = 0;
  private time = 0;
  private catFade = 0;
  private pendingCatId: string | null = null;
  private stageW = 960;
  private stageH = 600;
  private dpr = 1;

  // Pointer & keyboard state
  private pointerX = 480;
  private pointerY = 320;
  private prevPointerX = 480;
  private prevPointerY = 320;
  private pointerVX = 0;
  private pointerVY = 0;
  private pointerInside = false;
  private pointerDown = false;
  private autoPetTimer = 0;
  private autoPetMode: "back" | "tail" | null = null;

  // Cat emotional & gameplay state
  private happiness = 18;
  private idleSeconds = 0;
  private activeZone: CatZone = "none";
  private combo = 0;
  private comboIdle = 0;
  private buttPatBurst = 0;
  private patImpact = 0;
  private tailProtestTimer = 0;
  private tailStrokeAcc = 0;
  private earTickleAcc = 0;
  private strokeAccumDist = 0;
  private toyLureTime = 0;
  private pounceCooldown = 0;
  private sleepZzzTimer = 0;
  private snapshotTimer = 0;
  private purrBlissTriggered = false;
  private midnightNapTriggered = false;
  private started = true;

  private resizeObs: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks = {}) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas context unavailable");
    this.ctx = ctx;

    this.offscreenBodyCanvas = document.createElement("canvas");
    this.shadowCanvas = document.createElement("canvas");
    this.shadowCanvas.width = 320;
    this.shadowCanvas.height = 200;
    this.shadowCtx = this.shadowCanvas.getContext("2d");
    this.furSurface = new FurSurface(this.offscreenBodyCanvas, 76, 48);
    this.bodyPhysics = new BodyPhysics(76, 48);
    this.tailPhysics = new TailPhysics();
    this.handRenderer = new HandRenderer();
    this.particles = new ParticleSystem();
    this.callbacks = callbacks;

    this.bindEvents();
  }

  async init(cat: CatPack, roomUrl: string, handOpenUrl: string, handGripUrl: string, handStyle: HandStyleId = "slim") {
    this.updateCanvasSize();
    // Start rendering immediately so room & cat appear progressively as soon as each asset lands
    this.startLoop();
    await Promise.all([
      this.setRoomUrl(roomUrl).catch(() => {}),
      this.setCat(cat).catch(() => {}),
      this.handRenderer.load(handOpenUrl, handGripUrl, handStyle).catch(() => {}),
    ]);
  }

  /** Warm up secondary cats & alternate hand sprites gently one-by-one after first paint */
  async prefetchSecondary(cats: CatPack[], altHands: Array<{ style: HandStyleId; open: string; grip: string }>) {
    for (const h of altHands) {
      if (this.disposed) return;
      this.handRenderer.prefetch(h.open, h.grip, h.style);
    }
    for (const c of cats) {
      if (this.disposed) return;
      if (c.id === this.cat?.id) continue;
      await this.loadImage(c.bodyUrl).catch(() => {});
      if (this.disposed) return;
      await this.loadImage(c.tailUrl).catch(() => {});
    }
  }

  async setHandSprites(openUrl: string, gripUrl: string, styleKey: HandStyleId) {
    await this.handRenderer.load(openUrl, gripUrl, styleKey);
  }

  startSession() {
    this.started = true;
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    const cached = this.imageCache.get(url);
    if (cached) return Promise.resolve(cached);
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (/^https?:\/\//i.test(url)) img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => {
        this.imageCache.set(url, img);
        resolve(img);
      };
      img.onerror = (err) => reject(err);
      img.src = url;
    });
  }

  async setCat(cat: CatPack) {
    this.pendingCatId = cat.id;
    const [body, tail] = await Promise.all([
      this.loadImage(cat.bodyUrl),
      this.loadImage(cat.tailUrl),
    ]);
    if (this.disposed || this.pendingCatId !== cat.id) return;
    const firstLoad = !this.cat;
    this.cat = cat;
    this.catImages = { body, tail };
    this.outline = new CoatOutline(body, cat.rig);
    this.furSurface.setImage(body, cat.coat === "long");
    this.bodyPhysics.setCat(cat);
    this.tailPhysics.setRig(cat.rig);
    this.catFade = firstLoad ? 0 : 0.35;
    this.happiness = Math.max(18, this.happiness * 0.6);
    this.combo = 0;
    this.buttPatBurst = 0;
    this.tailProtestTimer = 0;
    this.purrBlissTriggered = false;
  }

  async setRoomUrl(url: string) {
    const img = await this.loadImage(url);
    if (this.disposed) return;
    this.roomImg = img;
  }

  setTool(tool: ToolId) {
    this.tool = tool;
    this.toyLureTime = 0;
  }

  setAppearance(patch: Partial<AppearanceSettings>) {
    const prevMoon = this.appearance.moonlit;
    this.appearance = { ...this.appearance, ...patch };
    if (patch.moonlit !== undefined && patch.moonlit !== prevMoon) {
      this.midnightNapTriggered = false;
    }
  }

  triggerBigStretch() {
    this.bodyPhysics.triggerBigStretch();
    this.idleSeconds = 0;
    this.happiness = clamp(this.happiness + 12, 0, 100);
    const rect = this.getCatRect();
    const head = this.canonicalToWorld(this.cat?.rig.headU ?? 0.25, this.cat?.rig.headV ?? 0.5, rect);
    this.particles.spawn(head.x, head.y - 24, 6, "sparkle", "#f5be52", 42);
    this.callbacks.onStretch?.({ catId: this.cat?.id ?? "" });
    this.callbacks.onEasterEgg?.("big-stretch");
  }

  feedTreat() {
    if (!this.cat) return;
    const rect = this.getCatRect();
    const mouth = this.canonicalToWorld(
      Math.max(0.08, this.cat.rig.headU - 0.055),
      this.cat.rig.headV + 0.04,
      rect
    );
    const startX = mouth.x - 40 + (Math.random() - 0.5) * 60;
    const startY = Math.max(24, mouth.y - 160);
    this.particles.dropTreat(startX, startY, mouth.x, mouth.y);
    this.idleSeconds = 0;
  }

  /** Captures a clean snapshot of the current stage canvas for postcard sharing */
  captureStageImage(): HTMLCanvasElement {
    const copy = document.createElement("canvas");
    copy.width = this.canvas.width;
    copy.height = this.canvas.height;
    const cctx = copy.getContext("2d")!;
    cctx.drawImage(this.canvas, 0, 0);
    return copy;
  }

  private getCatRect() {
    const baseAspect = this.cat
      ? this.cat.rig.canvasHeight / Math.max(1, this.cat.rig.canvasWidth)
      : 9 / 16;

    // Fit cat generously inside stage while honoring sizeScale & chonky widthScale
    const maxW = this.stageW * 0.88 * this.appearance.sizeScale;
    const maxH = this.stageH * 0.84 * this.appearance.sizeScale;
    let w = maxW;
    let h = w * baseAspect;
    if (h > maxH) {
      h = maxH;
      w = h / baseAspect;
    }
    const chonkyH = h * this.appearance.widthScale;
    return {
      x: (this.stageW - w) * 0.5,
      y: (this.stageH - chonkyH) * 0.5,
      w,
      h: chonkyH,
    };
  }

  private worldToCanonical(wx: number, wy: number, rect: { x: number; y: number; w: number; h: number }) {
    return {
      u: (wx - rect.x) / Math.max(1, rect.w),
      v: (wy - rect.y) / Math.max(1, rect.h),
    };
  }

  private canonicalToWorld(u: number, v: number, rect: { x: number; y: number; w: number; h: number }) {
    return {
      x: rect.x + u * rect.w,
      y: rect.y + v * rect.h,
    };
  }

  private updateCanvasSize() {
    const bounds = this.canvas.getBoundingClientRect();
    this.stageW = Math.max(320, Math.round(bounds.width));
    this.stageH = Math.max(240, Math.round(bounds.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(this.stageW * this.dpr);
    const ph = Math.round(this.stageH * this.dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
  }

  private handleButtPatAt(wx: number, wy: number) {
    if (!this.cat) return;
    const rect = this.getCatRect();
    const rump = this.canonicalToWorld(this.cat.rig.rumpU, this.cat.rig.rumpV, rect);
    const px = (wx + rump.x) * 0.5;
    const py = (wy + rump.y) * 0.5;

    this.bodyPhysics.triggerButtPat(1.0);
    this.patImpact = 1.0;
    this.idleSeconds = 0;
    this.combo += 1;
    this.comboIdle = 0;
    this.buttPatBurst += 1;

    const patLove = this.cat.personality.patLove;
    this.happiness = clamp(this.happiness + 4.8 * patLove, 0, 100);
    vibrate(14);

    this.particles.spawn(px, py, 1, "pat-ring", this.appearance.moonlit ? "#f6d594" : "#e58e49");
    this.particles.spawn(px, py - 10, 2, "heart", "#e77c72", 26);

    this.callbacks.onButtPat?.({
      catId: this.cat.id,
      combo: this.combo,
      burst: this.buttPatBurst,
    });

    if (this.buttPatBurst === 12) {
      this.particles.spawn(px, py - 18, 9, "sparkle", "#f5be52", 52);
      this.callbacks.onEasterEgg?.("butt-pat-mania");
    }
  }

  private bindEvents() {
    this.resizeObs = new ResizeObserver(() => this.updateCanvasSize());
    this.resizeObs.observe(this.canvas);

    const updatePos = (ev: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      this.pointerX = ev.clientX - r.left;
      this.pointerY = ev.clientY - r.top;
    };

    const onEnter = (ev: PointerEvent) => {
      this.pointerInside = true;
      updatePos(ev);
      this.prevPointerX = this.pointerX;
      this.prevPointerY = this.pointerY;
    };

    const onMove = (ev: PointerEvent) => {
      this.pointerInside = true;
      updatePos(ev);
      this.idleSeconds = 0;
    };

    const onDown = (ev: PointerEvent) => {
      this.pointerInside = true;
      this.pointerDown = true;
      updatePos(ev);
      this.prevPointerX = this.pointerX;
      this.prevPointerY = this.pointerY;
      this.idleSeconds = 0;
      this.started = true;
      try {
        this.canvas.setPointerCapture(ev.pointerId);
      } catch {
        // ignore
      }

      if (this.tool === "pat") {
        this.handleButtPatAt(this.pointerX, this.pointerY);
      } else if (this.tool === "laser" && this.pounceCooldown <= 0) {
        this.triggerLaserOrFeatherPounce("laser");
      }
    };

    const onUp = (ev: PointerEvent) => {
      this.pointerDown = false;
      try {
        if (this.canvas.hasPointerCapture(ev.pointerId)) {
          this.canvas.releasePointerCapture(ev.pointerId);
        }
      } catch {
        // ignore
      }
    };

    const onLeave = () => {
      if (!this.pointerDown) {
        this.pointerInside = false;
      }
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (
        ev.target instanceof HTMLInputElement ||
        ev.target instanceof HTMLTextAreaElement ||
        ev.metaKey ||
        ev.ctrlKey ||
        ev.altKey
      ) {
        return;
      }
      const key = ev.key.toLowerCase();
      if (key === " ") {
        ev.preventDefault();
        if (!this.started) void this.startSession();
        this.autoPetMode = "back";
        this.autoPetTimer = 0.85;
      } else if (key === "t") {
        if (!this.started) void this.startSession();
        this.autoPetMode = "tail";
        this.autoPetTimer = 0.75;
      } else if (key === "p") {
        if (!this.started) void this.startSession();
        const rect = this.getCatRect();
        const rump = this.canonicalToWorld(
          this.cat?.rig.rumpU ?? 0.65,
          this.cat?.rig.rumpV ?? 0.5,
          rect
        );
        this.handleButtPatAt(rump.x, rump.y);
      }
    };

    this.canvas.addEventListener("pointerenter", onEnter);
    this.canvas.addEventListener("pointermove", onMove);
    this.canvas.addEventListener("pointerdown", onDown);
    this.canvas.addEventListener("pointerup", onUp);
    this.canvas.addEventListener("pointercancel", onUp);
    this.canvas.addEventListener("pointerleave", onLeave);
    window.addEventListener("keydown", onKeyDown);

    this.cleanupListeners = () => {
      this.canvas.removeEventListener("pointerenter", onEnter);
      this.canvas.removeEventListener("pointermove", onMove);
      this.canvas.removeEventListener("pointerdown", onDown);
      this.canvas.removeEventListener("pointerup", onUp);
      this.canvas.removeEventListener("pointercancel", onUp);
      this.canvas.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("keydown", onKeyDown);
    };
  }

  private cleanupListeners: () => void = () => {};

  private triggerLaserOrFeatherPounce(tool: "laser" | "feather") {
    if (!this.cat) return;
    const rect = this.getCatRect();
    const targetWorld =
      tool === "feather"
        ? this.handRenderer.getFeatherTip()
        : { x: this.pointerX, y: this.pointerY };
    const uv = this.worldToCanonical(targetWorld.x, targetWorld.y, rect);

    this.bodyPhysics.triggerPounce(uv.u, uv.v);
    this.pounceCooldown = 1.45;
    this.toyLureTime = 0;
    this.happiness = clamp(this.happiness + 9 * this.cat.personality.playfulness, 0, 100);
    this.particles.spawn(targetWorld.x, targetWorld.y, 7, "sparkle", "#ff7575", 45);
    this.callbacks.onPounce?.({ catId: this.cat.id, tool });
    if (tool === "laser") {
      this.callbacks.onEasterEgg?.("laser-pounce");
    }
  }

  private startLoop() {
    if (this.disposed) return;
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      const dt = clamp((now - this.lastFrameMs) / 1000, 0.001, 0.05);
      this.lastFrameMs = now;
      this.update(dt);
      this.render();
      if (!this.disposed) {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number) {
    this.time += dt;
    if (this.catImages && this.catFade < 1) {
      this.catFade = Math.min(1, this.catFade + dt * 5.2);
    }
    this.idleSeconds += dt;
    this.patImpact = Math.max(0, this.patImpact - dt * 5.5);
    this.tailProtestTimer = Math.max(0, this.tailProtestTimer - dt);
    this.pounceCooldown = Math.max(0, this.pounceCooldown - dt);

    if (this.combo > 0) {
      this.comboIdle += dt;
      if (this.comboIdle > 1.7) {
        this.combo = 0;
        this.buttPatBurst = 0;
      }
    }

    const rect = this.getCatRect();

    // Optional keyboard auto-petting animation (Space = back stroke, T = tail tickle)
    let activeX = this.pointerX;
    let activeY = this.pointerY;
    let isVirtualPressing = false;
    if (this.autoPetTimer > 0 && this.cat) {
      this.autoPetTimer = Math.max(0, this.autoPetTimer - dt);
      isVirtualPressing = true;
      const p = 1 - this.autoPetTimer / 0.85;
      if (this.autoPetMode === "back") {
        const u = 0.25 + p * 0.42;
        const v = this.cat.rig.headV + Math.sin(p * Math.PI * 2) * 0.03;
        const pt = this.canonicalToWorld(u, v, rect);
        activeX = pt.x;
        activeY = pt.y;
      } else {
        const tip = this.tailPhysics.getTipCanonical();
        const pt = this.canonicalToWorld(tip.x, tip.y, rect);
        activeX = pt.x;
        activeY = pt.y;
      }
    }

    // Smooth pointer velocity
    const rawVX = (activeX - this.prevPointerX) / dt;
    const rawVY = (activeY - this.prevPointerY) / dt;
    this.pointerVX += (rawVX - this.pointerVX) * Math.min(1, dt * 16);
    this.pointerVY += (rawVY - this.pointerVY) * Math.min(1, dt * 16);
    this.prevPointerX = activeX;
    this.prevPointerY = activeY;

    // Update feather wand dangling string
    this.handRenderer.stepToys(dt, activeX, activeY);

    // Hit test cat body & tail
    const uv = this.worldToCanonical(activeX, activeY, rect);
    const bodyHit = this.outline ? this.outline.classify(uv.u, uv.v) : { inside: false, coverage: 0, zone: "none" as CatZone };
    const tailHit = this.tailPhysics.hitTest(uv.u, uv.v);

    let zone: CatZone = bodyHit.inside ? bodyHit.zone : tailHit.hit ? "tail" : "none";
    this.activeZone = zone;

    const uvVX = this.pointerVX / Math.max(1, rect.w);
    const uvVY = this.pointerVY / Math.max(1, rect.h);
    const uvSpeed = Math.hypot(uvVX, uvVY);

    const handActive =
      (this.pointerInside || isVirtualPressing) &&
      (this.tool === "hand" || this.tool === "pat") &&
      bodyHit.inside;
    const isPressing = this.pointerDown || isVirtualPressing;

    // Process petting strokes! (Notice: even gentle hover-gliding over the cat pets softly; pressing strokes deeper!)
    const isPettingStroke =
      this.cat &&
      this.tool === "hand" &&
      (this.pointerInside || isVirtualPressing) &&
      uvSpeed > 0.06 &&
      (bodyHit.inside || tailHit.hit);

    let strokeGain = 0;
    if (isPettingStroke && this.cat) {
      const pressureMult = isPressing ? 1.35 : 0.78;
      this.strokeAccumDist += uvSpeed * dt * pressureMult;
      strokeGain = clamp(uvSpeed * pressureMult * 0.45, 0, 1);

      if (zone === "ears") {
        this.earTickleAcc += dt * pressureMult;
        if (Math.random() < dt * 7) {
          this.bodyPhysics.triggerEarTwitch(uv.v < this.cat.rig.headV ? "top" : "bottom");
        }
        if (this.earTickleAcc > 1.1) {
          this.earTickleAcc = 0;
          this.particles.spawn(activeX, activeY - 12, 3, "heart", "#f0857c", 24);
          this.callbacks.onEarTickle?.({ catId: this.cat.id });
          this.callbacks.onEasterEgg?.("ear-tickle");
        }
      } else if (zone === "tail") {
        this.tailStrokeAcc += dt * pressureMult;
        if (this.tailStrokeAcc > 0.85 / this.cat.personality.sass) {
          this.tailStrokeAcc = 0;
          this.tailProtestTimer = 1.4;
          vibrate(20);
          this.particles.spawn(activeX, activeY - 14, 4, "sparkle", "#e66752", 34);
          this.callbacks.onTailProtest?.({ catId: this.cat.id });
          this.callbacks.onEasterEgg?.("tail-protest");
        }
      }

      if (this.strokeAccumDist >= 0.24) {
        this.strokeAccumDist = 0;
        const isAgainstGrain = uvVX < -0.18;
        const zoneBonus = zone === "head" || zone === "ears" ? 1.3 : zone === "tail" ? 0.35 : 1.0;
        this.happiness = clamp(this.happiness + 3.4 * zoneBonus, 0, 100);

        if (Math.random() < 0.45) {
          this.particles.spawn(
            activeX,
            activeY - 16,
            1,
            this.happiness > 72 ? "note" : "heart",
            this.happiness > 72 ? "#e59a45" : "#e67b73",
            22
          );
        }
        // Pure silent tactile petting experience
        this.callbacks.onStroke?.({
          catId: this.cat.id,
          zone,
          intensity: pressureMult,
          isAgainstGrain,
        });
      }
    }

    // Laser & Feather toy tracking + automatic pounce trigger
    const toyActive =
      this.pointerInside && (this.tool === "laser" || this.tool === "feather") && Boolean(this.cat);
    let excitement = 0;
    let attention: AttentionTarget = { active: false, u: 0.5, v: 0.5, excitement: 0 };

    if (toyActive && this.cat) {
      const targetWorld =
        this.tool === "feather" ? this.handRenderer.getFeatherTip() : { x: activeX, y: activeY };
      const tuv = this.worldToCanonical(targetWorld.x, targetWorld.y, rect);
      const dist = Math.hypot(tuv.u - this.cat.rig.headU, (tuv.v - this.cat.rig.headV) * 0.62);
      excitement = clamp((1.1 - dist) * this.cat.personality.playfulness, 0.25, 1.0);
      attention = { active: true, u: tuv.u, v: tuv.v, excitement };

      if (uvSpeed > 0.08 && dist < 0.55) {
        this.toyLureTime += dt * this.cat.personality.playfulness;
        this.happiness = clamp(this.happiness + dt * 5.2, 0, 100);
        if (this.toyLureTime > 1.35 && this.pounceCooldown <= 0) {
          this.triggerLaserOrFeatherPounce(this.tool === "feather" ? "feather" : "laser");
        }
      }
    }

    // Natural calm decay when idle + moonlight sleepy state
    if (this.idleSeconds > 3.5) {
      this.happiness = Math.max(12, this.happiness - dt * 1.4);
    }
    const isSleeping = this.appearance.moonlit && this.idleSeconds > 5.5;
    if (isSleeping) {
      this.sleepZzzTimer += dt;
      if (this.sleepZzzTimer > 1.5 && this.cat) {
        this.sleepZzzTimer = 0;
        const headW = this.canonicalToWorld(this.cat.rig.headU, this.cat.rig.headV, rect);
        this.particles.spawn(headW.x - 10, headW.y - 24, 1, "zzz", "#c9d6f2", 8);
      }
      if (!this.midnightNapTriggered && this.idleSeconds > 9) {
        this.midnightNapTriggered = true;
        this.callbacks.onEasterEgg?.("midnight-nap");
      }
    }

    // Peak happiness easter egg
    if (this.happiness >= 96 && !this.purrBlissTriggered) {
      this.purrBlissTriggered = true;
      this.callbacks.onEasterEgg?.("purr-bliss");
    }

    // Step soft-body fur mesh solver
    const contact: HandContact = {
      active: handActive,
      pressing: isPressing,
      u: uv.u,
      v: uv.v,
      vx: uvVX,
      vy: uvVY,
      speed: uvSpeed,
      zone,
    };
    this.bodyPhysics.step(dt, contact, attention, this.happiness, isSleeping);

    // Step articulated tail attached to the deformed rump vertex
    if (this.cat) {
      const [rootX, rootY] = this.furSurface.sampleField(
        this.bodyPhysics.xy,
        this.cat.rig.tailRootU,
        this.cat.rig.tailRootV
      );
      this.tailPhysics.step({
        dt,
        time: this.time,
        rootX,
        rootY,
        rootAngleOffset: this.bodyPhysics.getBodyCurve() * 0.55,
        happiness: this.happiness,
        excitement,
        patLift: Math.max(0, this.bodyPhysics.getPatBounce()),
        stretch: this.bodyPhysics.getStretch(),
        pullTarget:
          this.tool === "hand" && tailHit.hit && (this.pointerDown || uvSpeed > 0.15)
            ? { u: uv.u, v: uv.v, strength: isPressing ? 1.0 : 0.45 }
            : null,
        protestTimer: this.tailProtestTimer,
      });
    }

    // Step particles & dropped treats
    this.particles.step(dt, () => {
      if (!this.cat) return;
      this.happiness = clamp(this.happiness + 14 * this.cat.personality.appetite, 0, 100);
      vibrate([10, 35, 10]);
      this.bodyPhysics.triggerEarTwitch("both");
      this.callbacks.onTreatEaten?.({ catId: this.cat.id });
      this.callbacks.onEasterEgg?.("treat-fed");
    });

    // Periodic UI snapshot callback (~12 Hz)
    this.snapshotTimer += dt;
    if (this.snapshotTimer >= 0.085) {
      this.snapshotTimer = 0;
      const mood: MoodId =
        this.tailProtestTimer > 0
          ? "annoyed"
          : isSleeping
            ? "sleepy"
            : toyActive
              ? "playful"
              : this.happiness > 72
                ? "purring"
                : this.happiness > 38
                  ? "happy"
                  : "calm";
      this.callbacks.onSnapshot?.({
        happiness: Math.round(this.happiness),
        mood,
        combo: this.combo,
        activeZone: this.activeZone,
        isStretching: this.bodyPhysics.stretchTimer > 0,
        isSleeping,
      });
    }
  }

  private render() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.stageW, this.stageH);

    // 1. Background room (object-fit: cover)
    if (this.roomImg) {
      const iw = this.roomImg.naturalWidth || this.roomImg.width;
      const ih = this.roomImg.naturalHeight || this.roomImg.height;
      const scale = Math.max(this.stageW / Math.max(1, iw), this.stageH / Math.max(1, ih));
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = (this.stageW - dw) * 0.5;
      const dy = (this.stageH - dh) * 0.5;

      ctx.save();
      if (this.appearance.moonlit) {
        ctx.filter = "brightness(0.56) saturate(0.55) hue-rotate(192deg) contrast(1.06)";
      }
      ctx.drawImage(this.roomImg, dx, dy, dw, dh);
      ctx.restore();
    } else {
      ctx.fillStyle = this.appearance.moonlit ? "#1f2433" : "#d9c8b4";
      ctx.fillRect(0, 0, this.stageW, this.stageH);
    }

    const rect = this.getCatRect();

    // 2. Render deformed body first into offscreen WebGL buffer so we can cast an EXACT
    //    real silhouette contact AO shadow directly from the live body + wagging tail!
    if (this.cat && this.catImages?.body) {
      this.furSurface.draw(
        this.bodyPhysics.xy,
        this.bodyPhysics.lighting,
        this.bodyPhysics.lift,
        this.stageW,
        this.stageH,
        this.dpr,
        rect
      );
    }

    // Cast true silhouette-shaped dual-layer contact AO shadow (tight belly occlusion + soft ambient spread)
    if (this.cat && this.catImages?.body && this.shadowCtx) {
      const sw = 320;
      const sh = Math.max(1, Math.round((sw * this.stageH) / Math.max(1, this.stageW)));
      if (this.shadowCanvas.width !== sw || this.shadowCanvas.height !== sh) {
        this.shadowCanvas.width = sw;
        this.shadowCanvas.height = sh;
      }
      const sctx = this.shadowCtx;
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, sw, sh);
      sctx.globalCompositeOperation = "source-over";
      // Draw live tail silhouette + live body silhouette into tiny shadow map
      if (this.catImages.tail) {
        const sx = sw / Math.max(1, this.stageW);
        const sy = sh / Math.max(1, this.stageH);
        this.tailPhysics.draw(sctx, this.catImages.tail, {
          x: rect.x * sx,
          y: rect.y * sy,
          w: rect.w * sx,
          h: rect.h * sy,
        });
      }
      sctx.drawImage(this.offscreenBodyCanvas, 0, 0, sw, sh);
      sctx.globalCompositeOperation = "source-in";
      sctx.fillStyle = this.appearance.moonlit ? "#070b18" : "#241307";
      sctx.fillRect(0, 0, sw, sh);
      sctx.globalCompositeOperation = "source-over";

      // Pass A: soft plush contact occlusion right beneath belly, paws, and tail
      ctx.save();
      ctx.globalAlpha = (this.appearance.moonlit ? 0.42 : 0.24) * this.catFade;
      ctx.filter = "blur(9px)";
      ctx.drawImage(this.shadowCanvas, 3, 6, this.stageW, this.stageH);
      ctx.restore();

      // Pass B: wider soft daylight cushion shadow offset diagonally away from top-left sun
      ctx.save();
      ctx.globalAlpha = (this.appearance.moonlit ? 0.28 : 0.18) * this.catFade;
      ctx.filter = "blur(22px)";
      ctx.drawImage(this.shadowCanvas, 10, 16, this.stageW, this.stageH);
      ctx.restore();
    }

    // 3. Articulated Tail (drawn behind rump edge for seamless join)
    if (this.cat && this.catImages?.tail) {
      ctx.save();
      ctx.globalAlpha = this.catFade;
      if (this.appearance.moonlit) {
        ctx.filter = "brightness(0.76) saturate(0.74) hue-rotate(10deg)";
      }
      this.tailPhysics.draw(ctx, this.catImages.tail, rect);
      ctx.restore();
    }

    // 4. Composite WebGL Real-Time Fur-Flow & Soft-Body Deformed Cat Body
    if (this.cat && this.catImages?.body) {
      ctx.save();
      ctx.globalAlpha = this.catFade;
      if (this.appearance.moonlit) {
        ctx.filter = "brightness(0.78) saturate(0.76)";
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.offscreenBodyCanvas, 0, 0);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.restore();

      // 5. Procedural Accessories tracked dynamically to deformed head/neck/back
      if (this.appearance.accessory !== "none") {
        // Crown of the head sits cleanly centered between both ears
        const crownU = (this.cat.rig.earTopU + this.cat.rig.earBottomU) * 0.5;
        const crownV = (this.cat.rig.earTopV + this.cat.rig.earBottomV) * 0.5;
        const [hu, hv] = this.furSurface.sampleField(
          this.bodyPhysics.xy,
          crownU,
          crownV
        );
        const [nu, nv] = this.furSurface.sampleField(
          this.bodyPhysics.xy,
          this.cat.rig.neckU,
          this.cat.rig.neckV
        );
        const [bu, bv] = this.furSurface.sampleField(this.bodyPhysics.xy, 0.48, 0.5);
        drawAccessory(
          ctx,
          this.appearance.accessory,
          this.cat.rig,
          this.canonicalToWorld(hu, hv, rect),
          this.canonicalToWorld(nu, nv, rect),
          this.canonicalToWorld(bu, bv, rect),
          rect.w,
          {
            time: this.time,
            headAngle: this.bodyPhysics.getHeadAngle(),
            stretch: this.bodyPhysics.getStretch(),
            moonlit: this.appearance.moonlit,
          }
        );
      }
    }

    // 6. Unified Atmospheric Scene Lighting (soft afternoon window sunbeams across BOTH cushion & cat!)
    if (this.appearance.moonlit) {
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = "rgba(128, 156, 212, 0.24)";
      ctx.fillRect(0, 0, this.stageW, this.stageH);
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalCompositeOperation = "soft-light";
      const sunGrad = ctx.createLinearGradient(0, 0, this.stageW * 0.92, this.stageH * 0.88);
      sunGrad.addColorStop(0.0, "rgba(255, 240, 206, 0.22)");
      sunGrad.addColorStop(0.28, "rgba(255, 242, 214, 0.04)");
      sunGrad.addColorStop(0.46, "rgba(255, 238, 198, 0.16)");
      sunGrad.addColorStop(0.68, "rgba(255, 242, 214, 0.03)");
      sunGrad.addColorStop(0.84, "rgba(255, 236, 196, 0.12)");
      sunGrad.addColorStop(1.0, "rgba(70, 44, 24, 0.08)");
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, this.stageW, this.stageH);
      ctx.restore();
    }

    // 7. Particles & dropped fish treats
    this.particles.draw(ctx);

    // 8. Interactive Hand / Feather Wand / Laser Dot
    const showTool = this.pointerInside || this.autoPetTimer > 0;
    if (showTool && this.started) {
      this.handRenderer.draw(ctx, {
        x: this.prevPointerX,
        y: this.prevPointerY,
        vx: this.pointerVX,
        vy: this.pointerVY,
        pressing: this.pointerDown || this.autoPetTimer > 0,
        tool: this.tool,
        handTone: this.appearance.handTone,
        moonlit: this.appearance.moonlit,
        stageW: this.stageW,
        stageH: this.stageH,
        time: this.time,
        patImpact: this.patImpact,
      });
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObs?.disconnect();
    this.cleanupListeners();
    this.furSurface.dispose();
  }
}

function vibrate(pattern: number | number[]) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore unsupported
    }
  }
}
