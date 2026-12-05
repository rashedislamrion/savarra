import { computeBandWaveHeight, createSeededRng } from './savarraConfig';

/**
 * Builds the 2400x440 wordmark texture canvas:
 * 1. Black fill. Draw "SAVARRA" in white Syncopate 700 300px on baseline 352,
 *    scaled 98% horizontally and x1.08 vertically.
 * 2. Split into `cols` columns (desktop 240, mobile 150). Each column gets
 *    random brightness 0.7-0.9 (seeded LCG, seed 7).
 * 3. Random drips up to 60px above top-most letter pixel and up to 90px below
 *    bottom-most (rand * rand), centered stripe 34% of the column wide.
 */
export function buildWordmarkTexture(cols: number): HTMLCanvasElement {
  const W = 2400;
  const H = 440;

  // Step 1: Render crisp white "SAVARRA" into a mask canvas
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = W;
  maskCanvas.height = H;
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!mctx) return maskCanvas;

  mctx.fillStyle = '#000000';
  mctx.fillRect(0, 0, W, H);

  mctx.save();
  mctx.font = '700 300px Syncopate, Arial, sans-serif';
  mctx.textAlign = 'center';
  mctx.textBaseline = 'alphabetic';
  const measured = mctx.measureText('SAVARRA').width || W * 0.9;
  const scaleX = (W * 0.98) / measured;
  const scaleY = 1.08;
  mctx.translate(W / 2, 352);
  mctx.scale(scaleX, scaleY);
  mctx.fillStyle = '#ffffff';
  mctx.fillText('SAVARRA', 0, 0);
  mctx.restore();

  const imgData = mctx.getImageData(0, 0, W, H).data;

  // Step 2 & 3: Build final output canvas with per-column brightness and drips
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  const rng = createSeededRng(7);
  const colW = W / cols;

  for (let c = 0; c < cols; c++) {
    const x0 = Math.floor(c * colW);
    const x1 = Math.max(x0 + 1, Math.floor((c + 1) * colW));
    const midX = Math.min(W - 1, Math.floor((x0 + x1) / 2));

    const brightness = 0.7 + rng() * 0.2; // 0.7 - 0.9
    const rUp = rng();
    const rDown = rng();
    const dripUp = Math.round(rUp * rUp * 60);
    const dripDown = Math.round(rDown * rDown * 90);

    // Scan column for topmost and bottommost lit letter pixels
    let topY = -1;
    let botY = -1;
    for (let y = 0; y < H; y++) {
      // Sample across the column width (left, center, right) so thin strokes aren't missed
      const idxMid = (y * W + midX) * 4;
      const idxL = (y * W + x0) * 4;
      const idxR = (y * W + Math.min(W - 1, x1 - 1)) * 4;
      if (imgData[idxMid] > 32 || imgData[idxL] > 32 || imgData[idxR] > 32) {
        if (topY === -1) topY = y;
        botY = y;
      }
    }

    if (topY === -1) continue;

    // Draw column slice of the letter with its seeded brightness
    const colSliceW = x1 - x0;
    ctx.save();
    ctx.globalAlpha = brightness;
    ctx.drawImage(maskCanvas, x0, 0, colSliceW, H, x0, 0, colSliceW, H);
    ctx.restore();

    // Draw drips: centered stripe 34% of column wide
    const shade = Math.round(brightness * 255);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    const stripeW = Math.max(1, colW * 0.34);
    const stripeX = c * colW + (colW - stripeW) / 2;

    if (dripUp > 0) {
      const yStart = Math.max(0, topY - dripUp);
      ctx.fillRect(stripeX, yStart, stripeW, topY - yStart + 1);
    }
    if (dripDown > 0) {
      const yEnd = Math.min(H, botY + dripDown);
      ctx.fillRect(stripeX, botY, stripeW, yEnd - botY);
    }
  }

  return out;
}

/**
 * Builds the 600x200 band-strip texture canvas:
 * Per-column vertical gradient:
 *   rgb(4,4,4) at top -> rgb(60,60,60) at wavy height -> rgb(255,255,255) at bottom.
 * Seeded with 11.
 */
export function buildBandTexture(): HTMLCanvasElement {
  const W = 600;
  const H = 200;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const rng = createSeededRng(11);

  for (let i = 0; i < W; i++) {
    const wave = computeBandWaveHeight(i, W, rng());
    const stop = Math.max(0.05, Math.min(0.95, wave));
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgb(4,4,4)');
    grad.addColorStop(stop, 'rgb(60,60,60)');
    grad.addColorStop(1, 'rgb(255,255,255)');
    ctx.fillStyle = grad;
    ctx.fillRect(i, 0, 1, H);
  }

  return canvas;
}
