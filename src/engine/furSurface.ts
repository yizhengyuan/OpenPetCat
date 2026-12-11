const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const VERTEX_SHADER_SRC = `
attribute vec2 a_texel;
attribute vec2 a_position;
attribute vec2 a_lighting;
attribute float a_lift;

varying vec2 v_uv;
varying vec2 v_light;
varying float v_raised;

uniform vec4 u_rect;

void main() {
  v_uv = a_texel;
  v_light = a_lighting;
  v_raised = a_lift;
  vec2 ndc = (u_rect.xy + a_position * u_rect.zw) * vec2(2.0, -2.0) + vec2(-1.0, 1.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
precision mediump float;

varying vec2 v_uv;
varying vec2 v_light;
varying float v_raised;

uniform sampler2D u_photo;
uniform sampler2D u_fibres;

void main() {
  vec4 fur = texture2D(u_fibres, v_uv);

  // Part and shift silky fur locks along local fibre vectors when fingers ruffle/comb through
  vec2 lockOffset = (fur.gb - vec2(128.0 / 255.0)) * vec2(0.024, 0.040) * v_raised;
  vec4 p = texture2D(u_photo, clamp(v_uv + lockOffset, vec2(0.0), vec2(1.0)));

  // High-frequency directional fur strand grain (-1 .. +1) & plush lock ridges
  float nap = fur.r * 2.0 - 1.0;
  float ridge = (fur.a - 128.0 / 255.0) * 0.44 * v_raised;

  // Anisotropic silky fur sheen:
  // - v_light.x < 0: warm plush shadow directly inside fingertip press groove
  // - v_light.y > 0: smooth head-to-tail combing catches warm silky sunlit sheen
  // - v_light.y < 0: against-the-grain ruffling reveals deeper strand texture & parted roots
  float smoothStroke = max(v_light.y, 0.0);
  float ruffledStroke = max(-v_light.y, 0.0);

  vec3 warmSpec = vec3(1.0, 0.96, 0.89);
  float strandContrast = 1.0 + 0.92 * v_light.x + ridge + ruffledStroke * nap * 0.14;
  float silkyGloss =
      0.068 * max(v_light.x, 0.0)
    + 0.048 * smoothStroke * (0.55 + 0.45 * max(nap, 0.0))
    + 0.036 * ruffledStroke * max(nap, 0.0)
    + abs(v_light.y) * 0.022 * nap;

  vec3 c = p.rgb * strandContrast + p.a * warmSpec * silkyGloss;

  // Keep valid premultiplied alpha bounds so dark/light fur edges stay razor clean
  gl_FragColor = vec4(clamp(c, vec3(0.0), vec3(p.a)), p.a);
}
`;

/**
 * Offscreen WebGL 1.0 triangulated fur-deformation renderer (with Canvas 2D fallback).
 *
 * From a single high-resolution top-down cat cutout photo, it computes:
 * - Native-resolution directional high-pass fur strand grain (R channel)
 * - Oriented fur-lock parting vectors (G/B) & plush ridge map (A)
 */
export class FurSurface {
  readonly canvas: HTMLCanvasElement;
  readonly cols: number;
  readonly rows: number;
  readonly uv: Float32Array;
  readonly idx: Uint16Array;

  sw = 1;
  sh = 1;
  src: Uint8ClampedArray = new Uint8ClampedArray(4);
  private strand: Uint8Array = new Uint8Array(1);
  private locks: Uint8Array | null = null;
  private img: HTMLImageElement | HTMLCanvasElement | null = null;

  private gl: WebGLRenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private lost = false;

  private program: WebGLProgram | null = null;
  private xyBuffer: WebGLBuffer | null = null;
  private lightBuffer: WebGLBuffer | null = null;
  private liftBuffer: WebGLBuffer | null = null;
  private photoTex: WebGLTexture | null = null;
  private fibreTex: WebGLTexture | null = null;
  private rectLoc: WebGLUniformLocation | null = null;

  constructor(canvas: HTMLCanvasElement, cols = 76, rows = 48) {
    this.canvas = canvas;
    this.cols = cols;
    this.rows = rows;

    const vertCount = (cols + 1) * (rows + 1);
    this.uv = new Float32Array(vertCount * 2);
    this.idx = new Uint16Array(cols * rows * 6);

    let ptr = 0;
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const vIdx = r * (cols + 1) + c;
        this.uv[vIdx * 2] = c / cols;
        this.uv[vIdx * 2 + 1] = r / rows;
        if (r < rows && c < cols) {
          this.idx[ptr++] = vIdx;
          this.idx[ptr++] = vIdx + 1;
          this.idx[ptr++] = vIdx + cols + 1;
          this.idx[ptr++] = vIdx + 1;
          this.idx[ptr++] = vIdx + cols + 2;
          this.idx[ptr++] = vIdx + cols + 1;
        }
      }
    }

    const gl = canvas.getContext("webgl", {
      alpha: true,
      depth: false,
      stencil: false,
      antialias: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });

    if (gl) {
      this.gl = gl;
      try {
        this.initGL();
        canvas.addEventListener("webglcontextlost", (ev) => {
          ev.preventDefault();
          this.lost = true;
        });
        canvas.addEventListener("webglcontextrestored", () => {
          this.lost = false;
          try {
            this.initGL();
            if (this.img) this.uploadTextures();
          } catch {
            this.gl = null;
            this.ctx2d = canvas.getContext("2d");
          }
        });
      } catch {
        // Fallback cleanly to Canvas 2D if a mobile GPU rejects shader/context setup
        this.gl = null;
        this.ctx2d = canvas.getContext("2d");
      }
    } else {
      this.ctx2d = canvas.getContext("2d");
    }
  }

  private initGL() {
    const gl = this.gl;
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error(`Shader compile error: ${gl.getShaderInfoLog(s)}`);
      }
      return s;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`Program link error: ${gl.getProgramInfoLog(prog)}`);
    }

    gl.useProgram(prog);
    this.program = prog;

    const makeAttr = (name: string, data: Float32Array, usage: number, size = 2) => {
      const buf = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      const loc = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return buf;
    };

    makeAttr("a_texel", this.uv, gl.STATIC_DRAW, 2);
    this.xyBuffer = makeAttr("a_position", new Float32Array(this.uv.length), gl.DYNAMIC_DRAW, 2);
    this.lightBuffer = makeAttr("a_lighting", new Float32Array(this.uv.length), gl.DYNAMIC_DRAW, 2);
    this.liftBuffer = makeAttr(
      "a_lift",
      new Float32Array(this.uv.length / 2),
      gl.DYNAMIC_DRAW,
      1
    );

    const ebo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.idx, gl.STATIC_DRAW);

    this.rectLoc = gl.getUniformLocation(prog, "u_rect");

    const initTex = (unit: number, uniformName: string) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(gl.getUniformLocation(prog, uniformName), unit);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    };

    this.photoTex = initTex(0, "u_photo");
    this.fibreTex = initTex(1, "u_fibres");
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }

  /** Analyzes the loaded cat image at full detail and builds the fur-fibre texture */
  setImage(img: HTMLImageElement | HTMLCanvasElement, longCoat: boolean) {
    this.img = img;
    const nw = "naturalWidth" in img ? img.naturalWidth || img.width : img.width;
    const nh = "naturalHeight" in img ? img.naturalHeight || img.height : img.height;

    // Preserve native Retina crispness up to 1440px wide
    const maxW = this.gl ? 1440 : 600;
    const sw = (this.sw = Math.min(nw, maxW));
    const sh = (this.sh = Math.max(1, Math.round((sw * nh) / Math.max(1, nw))));

    const tmp = document.createElement("canvas");
    tmp.width = sw;
    tmp.height = sh;
    const tctx = tmp.getContext("2d", { willReadFrequently: true })!;
    tctx.drawImage(img, 0, 0, sw, sh);
    const src = (this.src = tctx.getImageData(0, 0, sw, sh).data);

    const lum = new Uint8Array(sw * sh);
    const strand = (this.strand = new Uint8Array(sw * sh));
    for (let i = 0; i < lum.length; i++) {
      const o = i * 4;
      lum[i] = (2 * src[o] + 5 * src[o + 1] + src[o + 2]) * 0.125;
      strand[i] = 128;
    }

    // Fine directional high-pass extracts silky individual hair micro-texture
    for (let y = 1; y < sh - 1; y++) {
      for (let x = 1; x < sw - 1; x++) {
        const i = y * sw + x;
        const prev = lum[i - sw - 1];
        const next = lum[i + sw + 1];
        const cur = lum[i];
        const val = (2.3 * (cur - 0.5 * (prev + next)) + 0.7 * (next - prev)) / (11 + 0.085 * cur);
        strand[i] = Math.round(128 + 127 * clamp(val, -1, 1));
      }
    }

    // Build oriented fur-lock parting map (subtle for short-coat, lush for long-coat!)
    const locks = new Uint8Array(sw * sh * 4);
    const step = Math.max(1, Math.round((longCoat ? 0.0032 : 0.0018) * sw));
    const pad = 2 * step + 2;
    const lockAmp = longCoat ? 115 : 54;

    for (let y = 0; y < sh; y++) {
      const fy = clamp((y / sh - 0.5) * 3.1, -1, 1);
      const len = Math.hypot(0.84, fy);
      const ux = 0.84 / len;
      const uy = fy / len;
      const dAlong = Math.round(step * ux) + sw * Math.round(step * uy);
      const dCross = Math.round(-step * uy) + sw * Math.round(step * ux);

      for (let x = 0; x < sw; x++) {
        const idx = y * sw + x;
        const o = idx * 4;
        locks[o] = strand[idx];
        locks[o + 1] = 128;
        locks[o + 2] = 128;
        locks[o + 3] = 128;

        if (x < pad || x >= sw - pad || y < pad || y >= sh - pad || src[o + 3] < 24) {
          continue;
        }

        const gCross = (lum[idx + dCross] - lum[idx - dCross]) / (16 + 0.11 * lum[idx]);
        const gAlong = (lum[idx + dAlong] - lum[idx - dAlong]) / (20 + 0.13 * lum[idx]);
        const wave = Math.sin(x * 0.10 + y * 0.22) * (longCoat ? 0.28 : 0.12);
        locks[o + 1] = Math.round(128 + lockAmp * clamp(gCross * ux - 0.35 * gAlong + wave, -1, 1));
        locks[o + 2] = Math.round(128 + lockAmp * clamp(gCross * uy + 0.35 * gAlong, -1, 1));
        locks[o + 3] = Math.round(
          128 + lockAmp * clamp((lum[idx] - 0.5 * (lum[idx + dCross] + lum[idx - dCross])) / 15, -1, 1)
        );
      }
    }
    this.locks = locks;

    if (this.gl && !this.lost) {
      this.uploadTextures();
    }
  }

  private uploadTextures() {
    const gl = this.gl;
    if (!gl || !this.img || !this.photoTex || !this.fibreTex || !this.locks) return;

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.img);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.fibreTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      this.sw,
      this.sh,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.locks
    );
  }

  draw(
    xy: Float32Array,
    lighting: Float32Array,
    lift: Float32Array,
    stageW: number,
    stageH: number,
    dpr: number,
    rect: { x: number; y: number; w: number; h: number }
  ) {
    const pw = Math.max(1, Math.round(stageW * dpr));
    const ph = Math.max(1, Math.round(stageH * dpr));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }

    if (this.gl && !this.lost && this.program) {
      const gl = this.gl;
      gl.viewport(0, 0, pw, ph);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.xyBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, xy);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.lightBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, lighting);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.liftBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, lift);

      gl.uniform4f(
        this.rectLoc,
        rect.x / stageW,
        rect.y / stageH,
        rect.w / stageW,
        rect.h / stageH
      );

      gl.drawElements(gl.TRIANGLES, this.idx.length, gl.UNSIGNED_SHORT, 0);
      return;
    }

    if (this.ctx2d && this.img) {
      const ctx = this.ctx2d;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, pw, ph);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(this.img, rect.x, rect.y, rect.w, rect.h);
    }
  }

  sampleField(field: Float32Array, u: number, v: number): [number, number] {
    const fu = clamp(u * this.cols, 0, this.cols - 1e-5);
    const fv = clamp(v * this.rows, 0, this.rows - 1e-5);
    const c = Math.floor(fu);
    const r = Math.floor(fv);
    const du = fu - c;
    const dv = fv - r;
    const stride = (this.cols + 1) * 2;
    const i00 = r * stride + c * 2;
    const i10 = i00 + 2;
    const i01 = i00 + stride;
    const i11 = i01 + 2;

    const xTop = field[i00] + (field[i10] - field[i00]) * du;
    const xBot = field[i01] + (field[i11] - field[i01]) * du;
    const yTop = field[i00 + 1] + (field[i10 + 1] - field[i00 + 1]) * du;
    const yBot = field[i01 + 1] + (field[i11 + 1] - field[i01 + 1]) * du;

    return [xTop + (xBot - xTop) * dv, yTop + (yBot - yTop) * dv];
  }

  dispose() {
    const gl = this.gl;
    if (gl) {
      if (this.photoTex) gl.deleteTexture(this.photoTex);
      if (this.fibreTex) gl.deleteTexture(this.fibreTex);
      if (this.xyBuffer) gl.deleteBuffer(this.xyBuffer);
      if (this.lightBuffer) gl.deleteBuffer(this.lightBuffer);
      if (this.liftBuffer) gl.deleteBuffer(this.liftBuffer);
      if (this.program) gl.deleteProgram(this.program);
    }
  }
}
