import { hexToRgb01, parseCellFraction, parseSlatUnit } from './savarraConfig';

export interface SlatLayerConfig {
  gamma?: number;
  blackPoint?: number;
  whitePoint?: number;
  threshold?: number;
  xSquares?: number;
  ySquares?: number;
  minSquareWidth?: number | string;
  maxSquareWidth?: number | string;
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
  bgOpacity?: number;
  fillOpacity?: number;
}

export interface SlatLayerInput {
  type: 'image' | 'video' | 'canvas';
  src?: string;
  el?: HTMLCanvasElement | HTMLImageElement;
  uv?: [number, number, number, number];
  flipX?: boolean;
  flipY?: boolean;
  loop?: boolean;
  cut?: number;
  fade?: number;
  config: SlatLayerConfig;
}

export interface SlatCanvasOptions {
  bg: string;
  fill: string;
  reducedMotion?: boolean;
}

export interface SlatCanvasHandle {
  canvas: HTMLCanvasElement;
  layers: SlatLayerInput[];
  renderNow: () => void;
  destroy: () => void;
  ready: Promise<void>;
}

// ============================================================================
// Shared video pool (1 <video> element per URL, reference-counted playback)
// ============================================================================

interface SharedVideoEntry {
  video: HTMLVideoElement;
  refCount: number;
  loop: boolean;
  hasPlayedOnce: boolean;
}

const sharedVideos = new Map<string, SharedVideoEntry>();

function getSharedVideo(src: string, loop: boolean): SharedVideoEntry {
  let entry = sharedVideos.get(src);
  if (!entry) {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.preload = 'auto';
    video.loop = loop;
    video.src = src;
    video.load();

    entry = {
      video,
      refCount: 0,
      loop,
      hasPlayedOnce: false,
    };

    if (!loop) {
      video.addEventListener('ended', () => {
        if (entry) entry.hasPlayedOnce = true;
      });
    }

    sharedVideos.set(src, entry);
  }
  return entry;
}

function retainVideo(entry: SharedVideoEntry, reducedMotion: boolean) {
  entry.refCount += 1;
  if (reducedMotion) return;
  if (entry.refCount === 1) {
    if (!entry.loop && entry.hasPlayedOnce) return;
    const p = entry.video.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Autoplay may wait for metadata/user gesture; retry once canplay fires
      });
    }
  }
}

function releaseVideo(entry: SharedVideoEntry) {
  entry.refCount = Math.max(0, entry.refCount - 1);
  if (entry.refCount === 0 && !entry.video.paused) {
    entry.video.pause();
  }
}

export function resetSharedVideos() {
  for (const entry of sharedVideos.values()) {
    entry.video.pause();
    entry.refCount = 0;
  }
  sharedVideos.clear();
}

// ============================================================================
// Grid-averaging downsampler (repeated halving onto (xSquares*3) x (ySquares*3))
// ============================================================================

interface DownsampleScratch {
  a: HTMLCanvasElement;
  actx: CanvasRenderingContext2D;
  b: HTMLCanvasElement;
  bctx: CanvasRenderingContext2D;
}

let scratchPool: DownsampleScratch | null = null;

function getScratch(): DownsampleScratch | null {
  if (scratchPool) return scratchPool;
  const a = document.createElement('canvas');
  const b = document.createElement('canvas');
  const actx = a.getContext('2d');
  const bctx = b.getContext('2d');
  if (!actx || !bctx) return null;
  scratchPool = { a, actx, b, bctx };
  return scratchPool;
}

function downsampleRepeatedHalving(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  destCanvas: HTMLCanvasElement,
  destCtx: CanvasRenderingContext2D,
  targetW: number,
  targetH: number,
) {
  if (srcW <= 0 || srcH <= 0 || targetW <= 0 || targetH <= 0) return;

  if (destCanvas.width !== targetW || destCanvas.height !== targetH) {
    destCanvas.width = targetW;
    destCanvas.height = targetH;
  }

  let curSource: CanvasImageSource = source;
  let cw = srcW;
  let ch = srcH;
  const scratch = getScratch();

  if (scratch && (cw > targetW * 2 || ch > targetH * 2)) {
    let toggle = false;
    while (cw > targetW * 2 || ch > targetH * 2) {
      const nw = Math.max(targetW, Math.round(cw * 0.5));
      const nh = Math.max(targetH, Math.round(ch * 0.5));
      const nextCanvas = toggle ? scratch.b : scratch.a;
      const nextCtx = toggle ? scratch.bctx : scratch.actx;

      if (nextCanvas.width !== nw || nextCanvas.height !== nh) {
        nextCanvas.width = nw;
        nextCanvas.height = nh;
      }

      nextCtx.fillStyle = '#000000';
      nextCtx.fillRect(0, 0, nw, nh);
      nextCtx.imageSmoothingEnabled = true;
      nextCtx.imageSmoothingQuality = 'high';
      nextCtx.drawImage(curSource, 0, 0, cw, ch, 0, 0, nw, nh);

      curSource = nextCanvas;
      cw = nw;
      ch = nh;
      toggle = !toggle;
    }
  }

  destCtx.fillStyle = '#000000';
  destCtx.fillRect(0, 0, targetW, targetH);
  destCtx.imageSmoothingEnabled = true;
  destCtx.imageSmoothingQuality = 'high';
  destCtx.drawImage(curSource, 0, 0, cw, ch, 0, 0, targetW, targetH);
}

// ============================================================================
// WebGL Shaders
// ============================================================================

const VERT_SRC = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;

uniform sampler2D u_tex;
uniform vec2 u_texSize;
uniform vec4 u_rect;       // bx, by, bw, bh in GL pixels
uniform vec4 u_uvRect;     // u0, v0, uw, vh
uniform vec2 u_grid;       // xSquares, ySquares
uniform float u_flipX;
uniform float u_flipY;
uniform float u_cut;
uniform float u_gamma;
uniform float u_blackPoint;
uniform float u_whitePoint;
uniform float u_threshold;
uniform float u_minW;
uniform float u_maxW;
uniform float u_fade;
uniform vec3 u_bg;
uniform float u_bgOpacity;
uniform vec3 u_fill;
uniform float u_fillOpacity;

bool isCut(vec4 c) {
  if (c.a < 0.01) return true;
  if (u_cut > 0.0001 && c.r < u_cut && c.g < u_cut && c.b < u_cut) return true;
  return false;
}

void main() {
  float px = gl_FragCoord.x;
  float py = gl_FragCoord.y;

  if (px < u_rect.x || px > u_rect.x + u_rect.z || py < u_rect.y || py > u_rect.y + u_rect.w) {
    discard;
  }

  vec2 lc = vec2(
    (px - u_rect.x) / max(1.0, u_rect.z),
    (py - u_rect.y) / max(1.0, u_rect.w)
  );

  vec2 ci = floor(lc * u_grid);
  vec2 cc0 = (ci + 0.5) / u_grid;

  vec2 suv = cc0;
  if (u_flipX > 0.5) suv.x = 1.0 - suv.x;
  if (u_flipY > 0.5) suv.y = 1.0 - suv.y;
  suv = u_uvRect.xy + suv * u_uvRect.zw;

  vec4 c = texture2D(u_tex, suv);
  if (isCut(c)) discard;

  if (u_cut > 0.0001) {
    vec2 t = 1.0 / max(u_texSize, vec2(1.0));
    if (isCut(texture2D(u_tex, clamp(suv + vec2(-t.x, -t.y), 0.0, 1.0)))) discard;
    if (isCut(texture2D(u_tex, clamp(suv + vec2( 0.0, -t.y), 0.0, 1.0)))) discard;
    if (isCut(texture2D(u_tex, clamp(suv + vec2( t.x, -t.y), 0.0, 1.0)))) discard;
    if (isCut(texture2D(u_tex, clamp(suv + vec2(-t.x,  0.0), 0.0, 1.0)))) discard;
    if (isCut(texture2D(u_tex, clamp(suv + vec2( t.x,  0.0), 0.0, 1.0)))) discard;
    if (isCut(texture2D(u_tex, clamp(suv + vec2(-t.x,  t.y), 0.0, 1.0)))) discard;
    if (isCut(texture2D(u_tex, clamp(suv + vec2( 0.0,  t.y), 0.0, 1.0)))) discard;
    if (isCut(texture2D(u_tex, clamp(suv + vec2( t.x,  t.y), 0.0, 1.0)))) discard;
  }

  vec3 rgb = c.rgb;
  if (abs(u_gamma - 1.0) > 0.0001) {
    rgb = pow(max(rgb, vec3(0.0)), vec3(u_gamma));
  }

  float denom = u_whitePoint - u_blackPoint;
  if (abs(denom) < 0.0001) {
    denom = denom < 0.0 ? -0.0001 : 0.0001;
  }

  rgb = clamp((rgb * 255.0 - u_blackPoint) / denom, 0.0, 1.0);
  float br = ((rgb.r + rgb.g + rgb.b) / 3.0) * c.a;

  if (u_fade > 0.0001) {
    br = mix(br, 1.0, 1.0 - smoothstep(0.0, u_fade, lc.y));
  }

  if (br > u_threshold / 255.0) {
    if (u_bgOpacity <= 0.0001) discard;
    gl_FragColor = vec4(u_bg, u_bgOpacity);
    return;
  }

  float lw = (1.0 - br) * (u_maxW - u_minW) + u_minW;
  float cellLocalX = fract(lc.x * u_grid.x);

  if (abs(cellLocalX - 0.5) < lw * 0.5) {
    if (u_fillOpacity <= 0.0001) discard;
    gl_FragColor = vec4(u_fill, u_fillOpacity);
  } else {
    if (u_bgOpacity <= 0.0001) discard;
    gl_FragColor = vec4(u_bg, u_bgOpacity);
  }
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Slat shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('Slat program link error:', gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

// ============================================================================
// Main slatCanvas renderer
// ============================================================================

interface RuntimeLayer {
  input: SlatLayerInput;
  texture: WebGLTexture | null;
  smallCanvas: HTMLCanvasElement;
  smallCtx: CanvasRenderingContext2D | null;
  texW: number;
  texH: number;
  ready: boolean;
  videoEntry?: SharedVideoEntry;
  lastVideoTime: number;
  cutValue: number;
}

export function slatCanvas(
  canvas: HTMLCanvasElement,
  layers: SlatLayerInput[],
  options: SlatCanvasOptions,
): SlatCanvasHandle {
  const reducedMotion = Boolean(options.reducedMotion);
  const bgRgb = hexToRgb01(options.bg);
  const fillRgb = hexToRgb01(options.fill);

  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
    powerPreference: 'default',
  });

  if (!gl) {
    return {
      canvas,
      layers,
      renderNow: () => {},
      destroy: () => {},
      ready: Promise.resolve(),
    };
  }

  const prog = createProgram(gl);
  if (!prog) {
    return {
      canvas,
      layers,
      renderNow: () => {},
      destroy: () => {},
      ready: Promise.resolve(),
    };
  }

  gl.useProgram(prog);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);

  // Fullscreen quad
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const aPos = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  // Uniform locations
  const uTex = gl.getUniformLocation(prog, 'u_tex');
  const uTexSize = gl.getUniformLocation(prog, 'u_texSize');
  const uRect = gl.getUniformLocation(prog, 'u_rect');
  const uUvRect = gl.getUniformLocation(prog, 'u_uvRect');
  const uGrid = gl.getUniformLocation(prog, 'u_grid');
  const uFlipX = gl.getUniformLocation(prog, 'u_flipX');
  const uFlipY = gl.getUniformLocation(prog, 'u_flipY');
  const uCut = gl.getUniformLocation(prog, 'u_cut');
  const uGamma = gl.getUniformLocation(prog, 'u_gamma');
  const uBlackPoint = gl.getUniformLocation(prog, 'u_blackPoint');
  const uWhitePoint = gl.getUniformLocation(prog, 'u_whitePoint');
  const uThreshold = gl.getUniformLocation(prog, 'u_threshold');
  const uMinW = gl.getUniformLocation(prog, 'u_minW');
  const uMaxW = gl.getUniformLocation(prog, 'u_maxW');
  const uFade = gl.getUniformLocation(prog, 'u_fade');
  const uBg = gl.getUniformLocation(prog, 'u_bg');
  const uBgOpacity = gl.getUniformLocation(prog, 'u_bgOpacity');
  const uFill = gl.getUniformLocation(prog, 'u_fill');
  const uFillOpacity = gl.getUniformLocation(prog, 'u_fillOpacity');

  gl.uniform1i(uTex, 0);
  gl.uniform3f(uBg, bgRgb[0], bgRgb[1], bgRgb[2]);
  gl.uniform3f(uFill, fillRgb[0], fillRgb[1], fillRgb[2]);

  function makeTexture(): WebGLTexture | null {
    if (!gl) return null;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  // Detect software WebGL (e.g. SwiftShader in headless Chromium) for smooth pacing
  let isSoftwareGl = false;
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const rendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      isSoftwareGl = /swiftshader|llvmpipe|software|basic render/i.test(rendererStr);
    }
  } catch {
    isSoftwareGl = false;
  }

  let destroyed = false;
  let isVisible = false;
  let rafId = 0;
  let timerId = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.0 : 1.5);
  let retainedVideos = false;
  let forceRedraw = true;
  let lastRenderKey = '';

  const runtimeLayers: RuntimeLayer[] = [];
  const loadPromises: Promise<void>[] = [];

  function uploadCanvasToLayer(rl: RuntimeLayer) {
    if (destroyed || !gl || !rl.texture) return;
    gl.bindTexture(gl.TEXTURE_2D, rl.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      rl.smallCanvas,
    );
    rl.texW = rl.smallCanvas.width;
    rl.texH = rl.smallCanvas.height;
    rl.ready = true;
    forceRedraw = true;
  }

  for (const input of layers) {
    const xSquares = input.config.xSquares ?? 100;
    const ySquares = input.config.ySquares ?? 100;
    const targetW = Math.max(1, Math.round(xSquares * 3));
    const targetH = Math.max(1, Math.round(ySquares * 3));

    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = targetW;
    smallCanvas.height = targetH;
    const smallCtx = smallCanvas.getContext('2d');

    const defaultCut =
      input.type === 'image' ? 0.035 : input.type === 'video' ? 0.01 : 0.0;

    const rl: RuntimeLayer = {
      input,
      texture: makeTexture(),
      smallCanvas,
      smallCtx,
      texW: targetW,
      texH: targetH,
      ready: false,
      lastVideoTime: -1,
      cutValue: input.cut !== undefined ? input.cut : defaultCut,
    };
    runtimeLayers.push(rl);

    if (input.type === 'canvas' && input.el) {
      const srcEl = input.el;
      const sw = srcEl instanceof HTMLCanvasElement ? srcEl.width : srcEl.naturalWidth;
      const sh = srcEl instanceof HTMLCanvasElement ? srcEl.height : srcEl.naturalHeight;
      if (smallCtx && sw > 0 && sh > 0) {
        downsampleRepeatedHalving(srcEl, sw, sh, smallCanvas, smallCtx, targetW, targetH);
        uploadCanvasToLayer(rl);
      }
      loadPromises.push(Promise.resolve());
    } else if (input.type === 'image' && input.src) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      const p = new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 8000);
        img.onload = () => {
          window.clearTimeout(timer);
          if (!destroyed && smallCtx) {
            downsampleRepeatedHalving(
              img,
              img.naturalWidth,
              img.naturalHeight,
              smallCanvas,
              smallCtx,
              targetW,
              targetH,
            );
            uploadCanvasToLayer(rl);
            drawFrame(true);
          }
          resolve();
        };
        img.onerror = () => {
          window.clearTimeout(timer);
          resolve();
        };
      });
      img.src = input.src;
      loadPromises.push(p);
    } else if (input.type === 'video' && input.src) {
      const loop = input.loop !== undefined ? input.loop : true;
      const entry = getSharedVideo(input.src, loop);
      rl.videoEntry = entry;

      const p = new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 8000);
        const onReady = () => {
          window.clearTimeout(timer);
          if (!destroyed && entry.video.readyState >= 2 && smallCtx) {
            downsampleRepeatedHalving(
              entry.video,
              entry.video.videoWidth,
              entry.video.videoHeight,
              smallCanvas,
              smallCtx,
              targetW,
              targetH,
            );
            rl.lastVideoTime = entry.video.currentTime;
            uploadCanvasToLayer(rl);
            drawFrame(true);
          }
          if (isVisible && !reducedMotion && (!entry.loop ? !entry.hasPlayedOnce : true)) {
            const playP = entry.video.play();
            if (playP && typeof playP.catch === 'function') playP.catch(() => {});
          }
          resolve();
        };

        if (entry.video.readyState >= 2) {
          onReady();
        } else {
          entry.video.addEventListener('loadeddata', onReady, { once: true });
          entry.video.addEventListener('canplay', onReady, { once: true });
        }
      });
      loadPromises.push(p);
    }
  }

  function resizeCanvas() {
    if (destroyed || !gl) return;
    dpr = Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.0 : 1.5);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      forceRedraw = true;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    drawFrame(true);
  }

  function drawFrame(force = false) {
    if (destroyed || !gl) return;
    const W = canvas.width;
    const H = canvas.height;
    if (W <= 0 || H <= 0) return;

    let videoUpdated = false;
    let key = `${W}x${H}`;

    for (const rl of runtimeLayers) {
      if (rl.videoEntry && rl.smallCtx) {
        const v = rl.videoEntry.video;
        if (v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
          if (!rl.ready || v.currentTime !== rl.lastVideoTime) {
            const cfg = rl.input.config;
            const tw = Math.max(1, Math.round((cfg.xSquares ?? 100) * 3));
            const th = Math.max(1, Math.round((cfg.ySquares ?? 100) * 3));
            downsampleRepeatedHalving(
              v,
              v.videoWidth,
              v.videoHeight,
              rl.smallCanvas,
              rl.smallCtx,
              tw,
              th,
            );
            rl.lastVideoTime = v.currentTime;
            uploadCanvasToLayer(rl);
            videoUpdated = true;
          }
        }
      }
      const cfg = rl.input.config;
      key += `|${rl.ready ? 1 : 0},${cfg.x},${cfg.y},${cfg.width},${cfg.height},${cfg.blackPoint},${cfg.whitePoint},${cfg.threshold},${cfg.bgOpacity},${cfg.fillOpacity}`;
    }

    // Compute visible viewport slice of the canvas so offscreen portions of 200vh canvases are never shaded
    const rect = canvas.getBoundingClientRect();
    const visTopCss = Math.max(0, -rect.top);
    const visBotCss = Math.min(rect.height, window.innerHeight - rect.top);
    const visTopGl = Math.max(0, Math.floor(visTopCss * dpr));
    const visBotGl = Math.min(H, Math.ceil(visBotCss * dpr));
    // Convert top-down visTopGl..visBotGl to GL bottom-up scY0..scY1
    const vpY0 = Math.max(0, H - visBotGl);
    const vpY1 = Math.min(H, H - visTopGl);

    key += `|vp:${vpY0}:${vpY1}`;

    if (!force && !forceRedraw && !videoUpdated && key === lastRenderKey) {
      return;
    }
    forceRedraw = false;
    lastRenderKey = key;

    gl.viewport(0, 0, W, H);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (vpY1 <= vpY0) return;

    gl.useProgram(prog);
    gl.enable(gl.SCISSOR_TEST);

    for (const rl of runtimeLayers) {
      if (!rl.ready || !rl.texture) continue;

      const cfg = rl.input.config;
      const xSquares = cfg.xSquares ?? 100;
      const ySquares = cfg.ySquares ?? 100;
      const bx = parseSlatUnit(cfg.x ?? 0, W, W, dpr);
      const yTop = parseSlatUnit(cfg.y ?? 0, H, W, dpr);
      const bw = parseSlatUnit(cfg.width ?? '100%', W, W, dpr);
      const bh = parseSlatUnit(cfg.height ?? '100%', H, W, dpr);
      const by = H - yTop - bh;

      // Intersect layer bounds with visible viewport slice
      const sx0 = Math.max(0, Math.floor(bx));
      const sx1 = Math.min(W, Math.ceil(bx + bw));
      const sy0 = Math.max(vpY0, Math.floor(by));
      const sy1 = Math.min(vpY1, Math.ceil(by + bh));
      if (sx1 <= sx0 || sy1 <= sy0) continue;

      gl.scissor(sx0, sy0, sx1 - sx0, sy1 - sy0);

      const minW = parseCellFraction(cfg.minSquareWidth ?? '-2%');
      const maxW = parseCellFraction(cfg.maxSquareWidth ?? '102%');
      const uv = rl.input.uv ?? [0, 0, 1, 1];

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rl.texture);

      gl.uniform2f(uTexSize, rl.texW, rl.texH);
      gl.uniform4f(uRect, bx, by, bw, bh);
      gl.uniform4f(uUvRect, uv[0], uv[1], uv[2], uv[3]);
      gl.uniform2f(uGrid, xSquares, ySquares);
      gl.uniform1f(uFlipX, rl.input.flipX ? 1.0 : 0.0);
      gl.uniform1f(uFlipY, rl.input.flipY ? 1.0 : 0.0);
      gl.uniform1f(uCut, rl.cutValue);
      gl.uniform1f(uGamma, cfg.gamma ?? 1.0);
      gl.uniform1f(uBlackPoint, cfg.blackPoint ?? 0.0);
      gl.uniform1f(uWhitePoint, cfg.whitePoint ?? 255.0);
      gl.uniform1f(uThreshold, cfg.threshold ?? 255.0);
      gl.uniform1f(uMinW, minW);
      gl.uniform1f(uMaxW, maxW);
      gl.uniform1f(uFade, rl.input.fade ?? 0.0);
      gl.uniform1f(uBgOpacity, cfg.bgOpacity ?? 1.0);
      gl.uniform1f(uFillOpacity, cfg.fillOpacity ?? 1.0);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    gl.disable(gl.SCISSOR_TEST);
  }

  function scheduleNext() {
    if (destroyed || !isVisible || reducedMotion) return;
    if (isSoftwareGl) {
      timerId = window.setTimeout(() => {
        timerId = 0;
        if (!destroyed && isVisible) {
          rafId = window.requestAnimationFrame(tick);
        }
      }, 32);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function tick() {
    rafId = 0;
    if (destroyed || !isVisible) return;
    drawFrame(false);
    scheduleNext();
  }

  function setVisible(visible: boolean) {
    if (visible === isVisible) return;
    isVisible = visible;

    if (visible) {
      if (!retainedVideos) {
        retainedVideos = true;
        for (const rl of runtimeLayers) {
          if (rl.videoEntry) retainVideo(rl.videoEntry, reducedMotion);
        }
      }
      if (!rafId && !timerId) {
        if (reducedMotion) {
          drawFrame(true);
        } else {
          rafId = window.requestAnimationFrame(tick);
        }
      }
    } else {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (timerId) {
        window.clearTimeout(timerId);
        timerId = 0;
      }
      if (retainedVideos) {
        retainedVideos = false;
        for (const rl of runtimeLayers) {
          if (rl.videoEntry) releaseVideo(rl.videoEntry);
        }
      }
    }
  }

  const ro = new ResizeObserver(() => resizeCanvas());
  ro.observe(canvas);
  resizeCanvas();

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.target === canvas) {
          setVisible(entry.isIntersecting);
        }
      }
    },
    { rootMargin: '20% 0px 20% 0px' },
  );
  io.observe(canvas);

  return {
    canvas,
    layers,
    renderNow: () => drawFrame(true),
    ready: Promise.all(loadPromises).then(() => {
      drawFrame(true);
    }),
    destroy: () => {
      destroyed = true;
      setVisible(false);
      ro.disconnect();
      io.disconnect();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (timerId) {
        window.clearTimeout(timerId);
        timerId = 0;
      }
      for (const rl of runtimeLayers) {
        if (rl.texture) gl.deleteTexture(rl.texture);
      }
      if (quadBuf) gl.deleteBuffer(quadBuf);
      gl.deleteProgram(prog);
    },
  };
}
