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
  const canvas=await packageCanvas(file,crop,turns,barcode?1800:2800,barcode&&!crop?1:2);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  signal.throwIfAborted();
  if (mode==='barcode' && globalThis.BarcodeDetector) {
    try {
      const [hit]=await new BarcodeDetector().detect(canvas);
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
    async function recognize(image=canvas){
      const blob=await new Promise(r=>image.toBlob(r,'image/png'));
      return job('recognize',{image:new Uint8Array(await blob.arrayBuffer()),options:{tessedit_pageseg_mode:'6'},output:{text:true,blocks:true}});
    }
    const first=await recognize();
    const score=result=>Math.min(...(labelColumns(result.text).length?labelColumns(result.text):['portion']).map((_,i)=>Object.keys(parseLabel(result.text,i,result.blocks)).length));
    if(score(first)===4)return first;
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    for(let i=0;i<pixels.data.length;i+=4){
      const gray=(pixels.data[i]*0.299+pixels.data[i+1]*0.587+pixels.data[i+2]*0.114-128)*1.6+128;
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=gray;
    }
    ctx.putImageData(pixels,0,0);
    const retryCanvas=document.createElement('canvas');
    retryCanvas.width=Math.max(1,Math.round(canvas.width*.75));
    retryCanvas.height=Math.max(1,Math.round(canvas.height*.75));
    retryCanvas.getContext('2d').drawImage(canvas,0,0,retryCanvas.width,retryCanvas.height);
    const retry=await recognize(retryCanvas);
    return score(retry)>score(first)?retry:first;
  }finally{worker.terminate();}
}
