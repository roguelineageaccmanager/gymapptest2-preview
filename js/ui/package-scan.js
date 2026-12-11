import {labelColumns,parseLabel} from '../domain/food-label.js';
import {scriptURL} from '../core/dom.js';

export async function packageCanvas(file,crop,turns,maxEdge,maxScale=1) {
  if(file.size > 12*1024*1024)throw Error('Choose an image smaller than 12 MB.');
  const bitmap=await createImageBitmap(file);
  try {
    const x=(crop?.x??0)*bitmap.width, y=(crop?.y??0)*bitmap.height;
    const w=(crop?.w??1)*bitmap.width, h=(crop?.h??1)*bitmap.height;
    const scale=Math.min(maxScale,maxEdge/Math.max(w,h));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round((turns%2?h:w)*scale));
    canvas.height=Math.max(1,Math.round((turns%2?w:h)*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(turns*Math.PI/2);
    ctx.drawImage(bitmap,x,y,w,h,-w*scale/2,-h*scale/2,w*scale,h*scale);
    return canvas;
  } finally {bitmap.close();}
}

export async function scanPackage(file, mode, signal, crop, turns=0) {
  const barcode=mode==='barcode';
  // Barcodes: keep the photo's full detail (small bars vanish when shrunk); the worker cuts crops from it.
  // Labels: about 1400 px keeps text near the size OCR reads best, and keeps each pass quick on a phone.
  const canvas=await packageCanvas(file,crop,turns,barcode?2600:1600,barcode&&!crop?1:2);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  signal.throwIfAborted();
  if (mode==='barcode' && globalThis.BarcodeDetector) {
    try {
      const formats=(await BarcodeDetector.getSupportedFormats?.())?.filter(f=>/^(ean_13|ean_8|upc_a|upc_e)$/.test(f));
      const detector=new BarcodeDetector(formats?.length?{formats}:undefined);
      const hits=await detector.detect(canvas);
      const hit=hits.find(h=>/^\d{8,14}$/.test(h.rawValue))||hits[0];
      if(hit)return hit.rawValue;
    } catch { /* Try the local decoder. */ }
  }
  const worker=new Worker(scriptURL(mode==='barcode'?'js/barcode-worker.js':'vendor/food-scan/worker.min.js'));
  async function job(action,payload) {
    signal.throwIfAborted();
    return new Promise((resolve,reject)=>{
      const abort=()=>reject(new DOMException('Cancelled','AbortError'));
      signal.addEventListener('abort',abort,{once:true});
      const finish=(callback,value)=>{signal.removeEventListener('abort',abort); callback(value);};
      worker.onerror=e=>finish(reject,Error(e.message));
      worker.onmessage=({data})=>{
        if(data.status==='resolve')finish(resolve,data.data);
        if(data.status==='reject')finish(reject,Error(String(data.data)));
      };
      worker.postMessage({jobId:action,workerId:'food-label',action,payload});
    });
  }
  try {
    if(mode==='barcode')return await job('barcode',ctx.getImageData(0,0,canvas.width,canvas.height));
    const base=new URL('../../vendor/food-scan/',import.meta.url);
    await job('load',{options:{corePath:new URL('core.wasm.js',base).href,lstmOnly:true}});
    await job('loadLanguage',{langs:'deu+eng',options:{langPath:base.href,gzip:true,cacheMethod:'none',lstmOnly:true}});
    await job('initialize',{langs:'deu+eng',oem:1});
    async function recognize(image, pageMode){
      const blob=await new Promise(r=>image.toBlob(r,'image/png'));
      return job('recognize',{image:new Uint8Array(await blob.arrayBuffer()),options:{tessedit_pageseg_mode:pageMode},output:{text:true,blocks:true}});
    }
    // At most three passes (each takes seconds on a phone): as shot, a cleaned copy
    // (glare flattened, light-on-dark flipped), then one sideways turn if both read almost nothing.
    const score=result=>Math.min(...(labelColumns(result.text).length?labelColumns(result.text):['portion']).map((_,i)=>Object.keys(parseLabel(result.text,i,result.blocks)).length));
    let best=null, bestScore=-1;
    const attempt=async (image, pageMode='6')=>{const r=await recognize(image,pageMode);const n=score(r);if(n>bestScore){best=r;bestScore=n;}return n;};
    if(await attempt(canvas)===4)return best;
    const cleaned=cleanLabel(canvas);
    if(await attempt(cleaned)===4)return best;
    if(bestScore>=2) await attempt(cleaned,'11');
    else await attempt(cleanLabel(await packageCanvas(file,crop,(turns+1)%4,1600,2)));
    return best;
  }finally{worker.terminate();}
}

/**
 * Cleans a label photo for OCR: flattens uneven light (glare on a curved tub),
 * turns light-on-dark text dark-on-light, makes it black and white, erases long
 * thin leader lines ("Fett ______ 4,5 g") that glue words to numbers, and adds a
 * white margin. Works on a copy; the original pixels stay for other tries.
 */
export function cleanLabel(source, { soft = true, gain = 4 } = {}) {
  const w = source.width, h = source.height;
  const src = source.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = src[i * 4] * .299 + src[i * 4 + 1] * .587 + src[i * 4 + 2] * .114;
  // Local mean over a window a bit larger than a line of text.
  const r = Math.max(10, Math.round(Math.min(w, h) / 25));
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; } }
  const diff = new Float32Array(w * h);
  let light = 0, dark = 0;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const d = g[y * w + x] - mean;
      diff[y * w + x] = d;
      if (d > 35) light++; else if (d < -35) dark++;
    }
  }
  // Text is the side with the strong outliers: light text on a dark label gets flipped.
  const flip = light > dark * 1.15;
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < ink.length; i++) ink[i] = (flip ? diff[i] > 18 : diff[i] < -18) ? 1 : 0;
  // Erase leader lines: long horizontal ink runs that are only a few pixels tall.
  const long = Math.max(40, Math.round(w * 0.06)), thin = Math.max(3, Math.round(h / 120));
  for (let y = 0; y < h; y++) {
    let start = -1;
    for (let x = 0; x <= w; x++) {
      const on = x < w && ink[y * w + x];
      if (on && start < 0) start = x;
      if (!on && start >= 0) {
        if (x - start >= long) {
          // Thin = little ink just above and below this run.
          let thick = 0;
          for (let k = start; k < x; k += 4) { let t = 0; for (let dy = -thin; dy <= thin; dy++) if (ink[(Math.min(h - 1, Math.max(0, y + dy))) * w + k]) t++; if (t > thin + 1) thick++; }
          if (thick < (x - start) / 4 * 0.35) for (let dy = -thin; dy <= thin; dy++) { const yy = y + dy; if (yy >= 0 && yy < h) for (let k = start; k < x; k++) ink[yy * w + k] = 0; }
        }
        start = -1;
      }
    }
  }
  const pad = Math.round(Math.min(w, h) * 0.04);
  const out = document.createElement('canvas');
  out.width = w + pad * 2; out.height = h + pad * 2;
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(out.width, out.height);
  img.data.fill(255);
  // Soft: grey levels by how strongly a pixel stands out (Tesseract thresholds it
  // better than we can); leader lines stay erased because their ink was cleared.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let v = 255;
    if (soft) { const d = flip ? diff[i] : -diff[i]; if (ink[i] || d > 30) v = Math.max(0, 255 - Math.max(0, d) * gain); }
    else if (ink[i]) v = 0;
    const o = ((y + pad) * out.width + x + pad) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}
