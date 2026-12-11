/* global importScripts, ZXing */
// Reads a retail barcode (EAN/UPC) from a photo on this device.
// A barcode is often small or sideways in a full photo, so after the whole
// picture this tries sharper crops cut from the original pixels (centre,
// then overlapping tiles), each upright and turned, plus a glare-flattened
// copy. It stops after a time budget so it stays quick on a phone.
importScripts('../vendor/food-scan/zxing.min.js');

const BUDGET_MS = 4500;
const hints = new Map([[ZXing.DecodeHintType.TRY_HARDER, true],
  [ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.EAN_8, ZXing.BarcodeFormat.UPC_A, ZXing.BarcodeFormat.UPC_E, ZXing.BarcodeFormat.QR_CODE]]]);
const reader = new ZXing.MultiFormatReader();
reader.setHints(hints);

// Grey copy of a region, scaled so its long edge is at most `edge` pixels.
function region(lum, width, height, x, y, w, h, edge) {
  const scale = Math.min(1, edge / Math.max(w, h));
  const ow = Math.max(1, Math.round(w * scale)), oh = Math.max(1, Math.round(h * scale));
  const out = new Uint8ClampedArray(ow * oh);
  for (let j = 0; j < oh; j++) {
    const sy = Math.min(height - 1, Math.floor(y + j / scale));
    for (let i = 0; i < ow; i++) out[j * ow + i] = lum[sy * width + Math.min(width - 1, Math.floor(x + i / scale))];
  }
  return { px: out, w: ow, h: oh };
}
function turned({ px, w, h }) {
  const out = new Uint8ClampedArray(px.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[x * h + h - 1 - y] = px[y * w + x];
  return { px: out, w: h, h: w };
}
// Divides out slow brightness changes (glare, shadow on a curved tub), then stretches contrast.
function flattened({ px, w, h }) {
  const r = Math.max(8, Math.round(Math.min(w, h) / 12));
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += px[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; } }
  const out = new Uint8ClampedArray(px.length);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      out[y * w + x] = Math.max(0, Math.min(255, 128 + (px[y * w + x] - mean) * 2.2));
    }
  }
  return { px: out, w, h };
}
function productCode(hit) {
  const value = hit.getText().trim();
  if (hit.getBarcodeFormat() !== ZXing.BarcodeFormat.QR_CODE) return value;
  if (/^(?:\d{8}|\d{12,14})$/.test(value)) return value;
  try {
    const url = new URL(value);
    // A GS1 Digital Link carries its product identifier in the /01/ segment.
    return url.protocol === 'https:' ? /(?:^|\/)01\/(\d{14})(?:\/|$)/.exec(url.pathname)?.[1] : null;
  } catch { return null; }
}

function decode({ px, w, h }, global) {
  const source = new ZXing.RGBLuminanceSource(px, w, h);
  const binary = new ZXing.BinaryBitmap(global ? new ZXing.GlobalHistogramBinarizer(source) : new ZXing.HybridBinarizer(source));
  try { return productCode(reader.decodeWithState(binary)); } catch { return null; } finally { reader.reset(); }
}

self.onmessage = ({ data: { payload } }) => {
  const started = Date.now();
  try {
    const { width, height, data } = payload;
    const lum = new Uint8ClampedArray(width * height);
    for (let i = 0; i < lum.length; i++) lum[i] = (data[i * 4] + 2 * data[i * 4 + 1] + data[i * 4 + 2]) / 4;
    // Candidate regions, most likely first. Crops keep a margin around the bars.
    const regions = [[0, 0, width, height, 1600], [width * .2, height * .2, width * .6, height * .6, 1600]];
    for (const [cols, rows] of [[2, 2], [3, 3]]) {
      const tw = width / cols * 1.5, th = height / rows * 1.5; // tiles overlap by half
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        regions.push([Math.max(0, Math.min(width - tw, c * width / cols - tw / 6)), Math.max(0, Math.min(height - th, r * height / rows - th / 6)), Math.min(tw, width), Math.min(th, height), 1400]);
      }
    }
    let tries = 0;
    for (const [x, y, w, h, edge] of regions) {
      const base = region(lum, width, height, Math.round(x), Math.round(y), Math.round(w), Math.round(h), edge);
      const variants = [() => base, () => turned(base), () => flattened(base), () => turned(flattened(base))];
      for (const make of variants) {
        if (tries++ && Date.now() - started > BUDGET_MS) throw new Error('budget');
        const image = make();
        const code = decode(image) || (tries <= 2 ? decode(image, true) : null);
        if (code) { self.postMessage({ status: 'resolve', data: code }); return; }
      }
    }
    throw new Error('none');
  } catch {
    self.postMessage({ status: 'reject', data: 'Couldn’t read a barcode in this photo. Crop closer to the bars, or type the number under them.' });
  }
};
