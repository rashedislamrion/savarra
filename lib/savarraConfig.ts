export const BP = 992;

export const TIMING = {
  durS: 0.4,
  durL: 1.2,
  stagger: 0.1,
  delayReveal: 0.2,
} as const;

export const EASES = {
  InOut: '0.76,0,0.24,1',
  Out: '0.25,1,0.5,1',
  In: '0.5,0,0.75,0',
} as const;

export const COLORS = {
  dark: '#120c07',
  deep: '#29190c',
  stage: '#edd9cf',
  cream: '#f0e2d4',
  ember: '#c9926a',
  clay: '#6d4638',
  ink: '#1c120a',
  sand: '#c09272',
  slatInk: '#29190c',
  labelBrown: '#3a2618',
} as const;

export const CF_BASE =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/';

export const RAW_FILES = {
  dolly: 'hf_20261127_075326_45e42d39-00f4-4c74-9c90-5ba233fb43f4.mp4',
  herd: 'hf_20261127_075332_3402758d-81b7-4c2f-a15e-4af2c1d39f3b.mp4',
  grow: 'hf_20261127_075342_e4d5673d-dce5-4f3a-bbf6-b954479997e2.mp4',
  egrets: 'hf_20261127_075346_035c9c3b-fa18-4c20-8e09-5b3ab8ae5c0b.mp4',
  plate: 'hf_20261127_075131_03af1295-d235-4be2-98ac-3762e8b10de0.png',
  acacia: 'hf_20261127_075134_28bc20a4-7a98-45c6-8c50-9ab46dfa7187.png',
  hills: 'hf_20261127_090756_1f4f07e2-2ea7-49d7-b623-a0587dd288f5.png',
  ridge: 'hf_20261127_090759_edf571ce-eb55-4986-96dd-4ece3a90470a.png',
  huts: 'hf_20261127_090801_6b5e67c6-077f-4ba6-9179-86abaebda375.png',
  cloud: 'hf_20261127_090805_2a28cc34-c9b1-448e-aba8-6abc89cc2de6.png',
  cards: 'hf_20261127_075144_175f1302-11c1-4f72-b7ef-35320b7d50e1.png',
} as const;

export function wrapHiggsImage(file: string, width = 2048, quality = 90): string {
  const resultUrl = `${CF_BASE}${file}`;
  return `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(resultUrl)}&w=${width}&q=${quality}`;
}

export const ASSETS = {
  dolly: `${CF_BASE}${RAW_FILES.dolly}`,
  herd: `${CF_BASE}${RAW_FILES.herd}`,
  grow: `${CF_BASE}${RAW_FILES.grow}`,
  egrets: `${CF_BASE}${RAW_FILES.egrets}`,
  plateDesktop: wrapHiggsImage(RAW_FILES.plate, 2048),
  plateMobile: wrapHiggsImage(RAW_FILES.plate, 1400),
  acacia: wrapHiggsImage(RAW_FILES.acacia, 2048),
  hills: wrapHiggsImage(RAW_FILES.hills, 2048),
  ridge: wrapHiggsImage(RAW_FILES.ridge, 2048),
  huts: wrapHiggsImage(RAW_FILES.huts, 2048),
  cloud: wrapHiggsImage(RAW_FILES.cloud, 2048),
  cards: wrapHiggsImage(RAW_FILES.cards, 2048),
} as const;

/**
 * Deterministic Park-Miller LCG matching the spec:
 * seed = (seed * 16807) % 2147483647
 */
export function createSeededRng(initialSeed: number): () => number {
  let s = initialSeed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Converts a 6-char hex string (#rrggbb) into normalized [r, g, b] floats in 0..1.
 */
export function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

/**
 * Parses a slat unit value:
 * - "%": percentage of axisSize (canvas GL width or height)
 * - "vw": percentage relative to canvas CSS width (mapped to GL width)
 * - number or "px": scaled by dpr into GL pixels
 */
export function parseSlatUnit(
  value: number | string,
  axisGlPx: number,
  canvasGlWidth: number,
  dpr = 1,
): number {
  if (typeof value === 'number') {
    return value * dpr;
  }
  const trimmed = value.trim();
  if (trimmed.endsWith('%')) {
    return (parseFloat(trimmed) / 100) * axisGlPx;
  }
  if (trimmed.endsWith('vw')) {
    return (parseFloat(trimmed) / 100) * canvasGlWidth;
  }
  if (trimmed.endsWith('px')) {
    return parseFloat(trimmed) * dpr;
  }
  return parseFloat(trimmed) * dpr;
}

/**
 * Parses bar width percentage strings like "-2%" or "102%" into cell fractions (-0.02, 1.02).
 */
export function parseCellFraction(value: number | string): number {
  if (typeof value === 'number') return value;
  const trimmed = value.trim();
  if (trimmed.endsWith('%')) {
    return parseFloat(trimmed) / 100;
  }
  return parseFloat(trimmed);
}

export interface CoverCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Computes source crop rectangle for cover-fitting a source image/video into a destination canvas,
 * with optional vertical crop ratios (e.g. hero plate 40/2048 top, 1152/2048 height).
 */
export function computeCoverCrop(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  cropTopRatio = 0,
  cropHeightRatio = 1,
): CoverCropRect {
  const baseY = srcH * cropTopRatio;
  const baseH = srcH * cropHeightRatio;
  const baseW = srcW;

  const srcAspect = baseW / baseH;
  const dstAspect = dstW / dstH;

  if (srcAspect > dstAspect) {
    const sw = baseH * dstAspect;
    const sx = (baseW - sw) / 2;
    return { sx, sy: baseY, sw, sh: baseH };
  } else {
    const sh = baseW / dstAspect;
    const sy = baseY + (baseH - sh) / 2;
    return { sx: 0, sy, sw: baseW, sh };
  }
}

export interface PercentRect {
  x: string;
  y: string;
  width: string;
  height: string;
  xNum: number;
  yNum: number;
  wNum: number;
  hNum: number;
}

/**
 * Converts a [x, y, w, h] rect in 1440x900 design units into live viewport % strings,
 * preserving uniform scaling (u = min(vw/1440, vh/900)) centered on the viewport.
 */
export function designRectToViewportPercent(
  rect: readonly [number, number, number, number],
  vw: number,
  vh: number,
): PercentRect {
  const [dx, dy, dw, dh] = rect;
  const u = Math.min(vw / 1440, vh / 900);
  const originX = (vw - 1440 * u) / 2;
  const originY = (vh - 900 * u) / 2;

  const xNum = ((originX + dx * u) / vw) * 100;
  const yNum = ((originY + dy * u) / vh) * 100;
  const wNum = ((dw * u) / vw) * 100;
  const hNum = ((dh * u) / vh) * 100;

  return {
    x: `${xNum}%`,
    y: `${yNum}%`,
    width: `${wNum}%`,
    height: `${hNum}%`,
    xNum,
    yNum,
    wNum,
    hNum,
  };
}

/**
 * Computes the band-strip wavy height fraction for column i out of totalCols (600).
 * lift = 0.5 + 0.3 * sin(i/600 * 2.2*PI + 1.3) + rand * 0.12
 * wave = 0.6 - lift * 0.4
 */
export function computeBandWaveHeight(
  colIndex: number,
  totalCols: number,
  randVal: number,
): number {
  const lift =
    0.5 + 0.3 * Math.sin((colIndex / totalCols) * 2.2 * Math.PI + 1.3) + randVal * 0.12;
  return 0.6 - lift * 0.4;
}

export interface CardInitialTransform {
  x: number;
  xPercent: number;
  yPercent: number;
  rotation: number;
}

/**
 * Computes the seeded starting transform for each Section 3 card.
 * r.x = (10*rand + 20) * +-1
 * r.y = 5 * +-1
 * r.rot = (5*rand + 5) * +-1
 * from: x = vw - cardLeft + 40, xPercent = r.x, yPercent = r.y + 75 +/- 15 (+15 even, -15 odd), rotation = r.rot
 */
export function computeCardInitialTransform(
  index: number,
  viewportWidth: number,
  cardLeft: number,
  rng: () => number,
): CardInitialTransform {
  const sign = () => (rng() < 0.5 ? -1 : 1);
  const rx = (10 * rng() + 20) * sign();
  const ry = 5 * sign();
  const rrot = (5 * rng() + 5) * sign();
  const parityOffset = index % 2 === 0 ? 15 : -15;

  return {
    x: viewportWidth - cardLeft + 40,
    xPercent: rx,
    yPercent: ry + 75 + parityOffset,
    rotation: rrot,
  };
}

export const WHY_DESIGN_RECTS = {
  egrets: [130, 102, 317, 316] as const,
  topAcacia: [1110, 35, 300, 452] as const,
  bottomAcacia: [15, 560, 200, 301] as const,
};

export const PROLOGUE_QUOTE =
  'WHERE THE PLAINS STRETCH GOLD TO THE EDGE OF THE SKY AND THE NIGHT FIRE GATHERS OLD STORIES, SAVARRA OPENS A DOOR TO THE WILD THAT NEVER CLOSES';
